import type { CommitFile, CommitRecord, ReviewInput, ReviewMetrics, ReviewPacket } from "./types";

export function buildReviewPacket(input: ReviewInput): ReviewPacket {
  return {
    input,
    metrics: computeMetrics(input),
  };
}

export function computeMetrics(input: ReviewInput): ReviewMetrics {
  const includedFiles = input.commits.flatMap((commit) => commit.files.filter((file) => !file.excluded));
  const includedAdditions = sum(includedFiles.map((file) => file.additions));
  const includedDeletions = sum(includedFiles.map((file) => file.deletions));
  const sortedCommits = [...input.commits].sort(
    (a, b) => Date.parse(a.authoredAt) - Date.parse(b.authoredAt),
  );
  const cadence = computeCadence(sortedCommits);
  const largeCommits = input.commits
    .map((commit) => ({
      hash: commit.hash,
      subject: commit.subject,
      includedChurn: commit.files
        .filter((file) => !file.excluded)
        .reduce((total, file) => total + file.additions + file.deletions, 0),
    }))
    .filter((commit) => commit.includedChurn >= 300)
    .sort((a, b) => b.includedChurn - a.includedChurn)
    .slice(0, 5);

  const metrics: ReviewMetrics = {
    includedFilesChanged: includedFiles.length,
    includedAdditions,
    includedDeletions,
    testFilesChanged: includedFiles.filter(isTestFile).length,
    docsFilesChanged: includedFiles.filter(isDocsFile).length,
    codeFilesChanged: includedFiles.filter(isCodeFile).length,
    configFilesChanged: includedFiles.filter(isConfigFile).length,
    largeCommits,
    fileTypeBreakdown: buildFileTypeBreakdown(includedFiles),
    cadence,
    effortEstimate: estimateHours(input.commits, includedFiles, cadence),
    riskSignals: buildRiskSignals(input.commits, includedFiles, largeCommits),
  };

  return metrics;
}

function computeCadence(commits: CommitRecord[]): ReviewMetrics["cadence"] {
  if (commits.length === 0) {
    return {
      activeSpanHours: 0,
      longestGapHours: 0,
      commitDays: 0,
    };
  }

  const times = commits.map((commit) => Date.parse(commit.authoredAt));
  const first = times[0];
  const last = times.at(-1);

  if (first === undefined || last === undefined) {
    return {
      activeSpanHours: 0,
      longestGapHours: 0,
      commitDays: 0,
    };
  }

  let longestGapHours = 0;
  for (let index = 1; index < times.length; index += 1) {
    const previous = times[index - 1];
    const current = times[index];
    if (previous === undefined || current === undefined) {
      continue;
    }

    longestGapHours = Math.max(longestGapHours, (current - previous) / 3_600_000);
  }

  const days = new Set(commits.map((commit) => commit.authoredAt.slice(0, 10)));

  const firstCommitAt = commits[0]?.authoredAt;
  const lastCommitAt = commits[commits.length - 1]?.authoredAt;

  return {
    ...(firstCommitAt ? { firstCommitAt } : {}),
    ...(lastCommitAt ? { lastCommitAt } : {}),
    activeSpanHours: round((last - first) / 3_600_000, 1),
    longestGapHours: round(longestGapHours, 1),
    commitDays: days.size,
  };
}

function estimateHours(
  commits: CommitRecord[],
  files: CommitFile[],
  cadence: ReviewMetrics["cadence"],
): ReviewMetrics["effortEstimate"] {
  if (commits.length === 0) {
    return {
      hoursLow: 0,
      hoursHigh: 0,
      confidence: "high",
      basis: ["No commits were found in the selected window."],
    };
  }

  const churn = sum(files.map((file) => file.additions + file.deletions));
  const codeFiles = files.filter(isCodeFile).length;
  const testFiles = files.filter(isTestFile).length;
  const commitComponent = commits.length * 0.45;
  const churnComponent = churn / 90;
  const fileComponent = codeFiles * 0.35 + testFiles * 0.2;
  const cadenceCap = Math.min(Math.max(cadence.activeSpanHours, commits.length * 0.5), 42);
  const midpoint = Math.max(0.5, Math.min(cadenceCap, commitComponent + churnComponent + fileComponent));
  const spread = Math.max(1, midpoint * (commits.length <= 2 ? 0.75 : 0.45));

  const confidence = commits.length >= 4 && cadence.commitDays >= 2 ? "medium" : "low";

  return {
    hoursLow: round(Math.max(0.25, midpoint - spread / 2), 1),
    hoursHigh: round(midpoint + spread / 2, 1),
    confidence,
    basis: [
      `${commits.length} commit(s) across ${cadence.commitDays} day(s).`,
      `${churn} included line changes across ${files.length} included file(s).`,
      `Active commit span is ${cadence.activeSpanHours} hour(s), capped to avoid treating idle time as work time.`,
    ],
  };
}

function buildRiskSignals(
  commits: CommitRecord[],
  files: CommitFile[],
  largeCommits: ReviewMetrics["largeCommits"],
): string[] {
  const signals: string[] = [];
  const codeFiles = files.filter(isCodeFile);
  const testFiles = files.filter(isTestFile);

  if (codeFiles.length > 0 && testFiles.length === 0) {
    signals.push("Code files changed without matching test file changes.");
  }

  if (largeCommits.length > 0) {
    signals.push("One or more commits have high included churn and may need closer review.");
  }

  if (commits.some((commit) => /fix|bug|hotfix|revert/i.test(`${commit.subject} ${commit.body}`))) {
    signals.push("Commit messages mention fixes, bugs, hotfixes, or reverts.");
  }

  if (files.some((file) => /auth|security|payment|billing|migration|schema/i.test(file.path))) {
    signals.push("Sensitive or high-impact paths changed.");
  }

  return signals;
}

function buildFileTypeBreakdown(files: CommitFile[]): ReviewMetrics["fileTypeBreakdown"] {
  const groups = new Map<string, { files: number; additions: number; deletions: number }>();

  for (const file of files) {
    const label = classifyFile(file.path);
    const group = groups.get(label) ?? { files: 0, additions: 0, deletions: 0 };
    group.files += 1;
    group.additions += file.additions;
    group.deletions += file.deletions;
    groups.set(label, group);
  }

  return [...groups.entries()]
    .map(([label, group]) => ({ label, ...group }))
    .sort((a, b) => b.additions + b.deletions - (a.additions + a.deletions));
}

function classifyFile(path: string): string {
  if (isTestFile({ path } as CommitFile)) {
    return "Tests";
  }

  if (isDocsFile({ path } as CommitFile)) {
    return "Docs";
  }

  if (isConfigFile({ path } as CommitFile)) {
    return "Config";
  }

  if (isCodeFile({ path } as CommitFile)) {
    return "Code";
  }

  return "Other";
}

function isCodeFile(file: CommitFile): boolean {
  return /\.(ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|kt|swift|rb|php|cs|cpp|c|h|css|scss|html)$/i.test(file.path);
}

function isTestFile(file: CommitFile): boolean {
  return /(^|\/)(__tests__|tests?|spec)\//i.test(file.path) || /\.(test|spec)\.(ts|tsx|js|jsx|py|go|rs)$/i.test(file.path);
}

function isDocsFile(file: CommitFile): boolean {
  return /(^|\/)(docs?|dev-docs)\//i.test(file.path) || /\.(md|mdx|rst|adoc)$/i.test(file.path);
}

function isConfigFile(file: CommitFile): boolean {
  return /(^|\/)(package\.json|tsconfig\.json|eslint\.config\..+|next\.config\..+|vite\.config\..+|biome\.json|\.github\/)/i.test(file.path);
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function round(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

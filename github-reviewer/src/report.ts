import type { ReviewPacket, ReviewReport } from "./types";

export function buildHeuristicReport(packet: ReviewPacket, model = "heuristic-local"): ReviewReport {
  const { input, metrics } = packet;
  const score = computeHeuristicScore(packet);

  return {
    title: "Code Analyzer Report",
    generatedAt: input.generatedAt,
    repository: input.repo,
    since: input.since,
    model,
    summary:
      input.commits.length === 0
        ? "No commits were found in the selected window, so there is no code quality or effort evidence to analyze."
        : `Analyzed ${input.commits.length} commit(s), ${metrics.includedFilesChanged} included file change(s), and ${metrics.includedAdditions + metrics.includedDeletions} included line change(s). The local estimate is based on commit cadence, churn, file mix, and risk signals.`,
    qualityScore: score,
    qualityScoreReason: buildScoreReason(packet),
    estimatedHours: {
      low: metrics.effortEstimate.hoursLow,
      high: metrics.effortEstimate.hoursHigh,
      confidence: metrics.effortEstimate.confidence,
      reasoning: metrics.effortEstimate.basis.join(" "),
    },
    findings: buildHeuristicFindings(packet),
    strengths: buildStrengths(packet),
    assumptions: [
      "Commit history is used as evidence, but it cannot prove exact working time.",
      "Generated files, lockfiles, dependency folders, build outputs, and binary-like files are excluded or downweighted.",
      "Large local edits before a commit may compress many hours into one timestamp.",
    ],
    metrics,
  };
}

export function renderMarkdownReport(report: ReviewReport): string {
  const lines = [
    `# ${report.title}`,
    "",
    `Repository: ${report.repository}`,
    `Since: ${report.since}`,
    `Generated: ${report.generatedAt}`,
    `Model: ${report.model}`,
    "",
    "## Summary",
    "",
    report.summary,
    "",
    "## Quality",
    "",
    `Score: ${report.qualityScore}/100`,
    "",
    report.qualityScoreReason,
    "",
    "## Estimated Hours",
    "",
    `${report.estimatedHours.low}-${report.estimatedHours.high} hours (${report.estimatedHours.confidence} confidence)`,
    "",
    report.estimatedHours.reasoning,
    "",
    "## Findings",
    "",
  ];

  if (report.findings.length === 0) {
    lines.push("No findings for the selected window.", "");
  } else {
    for (const finding of report.findings) {
      lines.push(
        `### [${finding.severity.toUpperCase()}] ${finding.title}`,
        "",
        `Evidence: ${finding.evidence}`,
        "",
        `Recommendation: ${finding.recommendation}`,
        "",
      );
    }
  }

  lines.push("## Strengths", "");
  for (const strength of report.strengths) {
    lines.push(`- ${strength}`);
  }

  lines.push("", "## Assumptions", "");
  for (const assumption of report.assumptions) {
    lines.push(`- ${assumption}`);
  }

  lines.push("", "## Metrics", "");
  lines.push(`- Included files changed: ${report.metrics.includedFilesChanged}`);
  lines.push(`- Included additions: ${report.metrics.includedAdditions}`);
  lines.push(`- Included deletions: ${report.metrics.includedDeletions}`);
  lines.push(`- Test files changed: ${report.metrics.testFilesChanged}`);
  lines.push(`- Docs files changed: ${report.metrics.docsFilesChanged}`);
  lines.push(`- Code files changed: ${report.metrics.codeFilesChanged}`);
  lines.push(`- Active span: ${report.metrics.cadence.activeSpanHours} hours`);
  lines.push(`- Longest commit gap: ${report.metrics.cadence.longestGapHours} hours`);

  if (report.rawModelOutput) {
    lines.push("", "## Raw Model Output", "", "```json", report.rawModelOutput, "```");
  }

  return lines.join("\n");
}

function computeHeuristicScore(packet: ReviewPacket): number {
  const { input, metrics } = packet;
  if (input.commits.length === 0) {
    return 0;
  }

  let score = 78;

  if (metrics.codeFilesChanged > 0 && metrics.testFilesChanged === 0) {
    score -= 12;
  }

  if (metrics.largeCommits.length > 0) {
    score -= 8;
  }

  if (metrics.riskSignals.some((signal) => /Sensitive|high-impact/i.test(signal))) {
    score -= 8;
  }

  if (metrics.testFilesChanged > 0) {
    score += 7;
  }

  if (metrics.docsFilesChanged > 0) {
    score += 3;
  }

  return Math.max(0, Math.min(100, score));
}

function buildScoreReason(packet: ReviewPacket): string {
  const { metrics } = packet;
  const reasons = [
    `${metrics.includedAdditions + metrics.includedDeletions} included line changes across ${metrics.includedFilesChanged} included files.`,
  ];

  if (metrics.testFilesChanged === 0 && metrics.codeFilesChanged > 0) {
    reasons.push("No test files changed with code changes.");
  }

  if (metrics.largeCommits.length > 0) {
    reasons.push("Large commits increase review risk.");
  }

  if (metrics.riskSignals.length > 0) {
    reasons.push(`Risk signals: ${metrics.riskSignals.join(" ")}`);
  }

  return reasons.join(" ");
}

function buildHeuristicFindings(packet: ReviewPacket): ReviewReport["findings"] {
  const { metrics } = packet;
  const findings: ReviewReport["findings"] = [];

  if (metrics.codeFilesChanged > 0 && metrics.testFilesChanged === 0) {
    findings.push({
      severity: "medium",
      title: "Code changed without test updates",
      evidence: `${metrics.codeFilesChanged} code file(s) changed and 0 test files changed.`,
      recommendation: "Add or update focused tests for the changed behavior before relying on the result.",
    });
  }

  for (const commit of metrics.largeCommits) {
    findings.push({
      severity: "medium",
      title: "Large commit needs closer review",
      evidence: `${commit.hash.slice(0, 12)} ${commit.subject} has ${commit.includedChurn} included line changes.`,
      recommendation: "Review this commit separately and consider splitting future changes into smaller units.",
    });
  }

  for (const signal of metrics.riskSignals) {
    findings.push({
      severity: /Sensitive|high-impact/i.test(signal) ? "high" : "low",
      title: signal,
      evidence: signal,
      recommendation: "Use this as a review checklist item when validating the final changes.",
    });
  }

  return findings.slice(0, 8);
}

function buildStrengths(packet: ReviewPacket): string[] {
  const { metrics, input } = packet;
  const strengths: string[] = [];

  if (input.commits.length > 1) {
    strengths.push("Multiple commits give some cadence evidence instead of a single opaque snapshot.");
  }

  if (metrics.testFilesChanged > 0) {
    strengths.push("Test files changed alongside implementation files.");
  }

  if (metrics.docsFilesChanged > 0) {
    strengths.push("Documentation or planning files were updated.");
  }

  if (metrics.largeCommits.length === 0 && input.commits.length > 0) {
    strengths.push("No very large included commits were detected.");
  }

  return strengths.length > 0 ? strengths : ["No strong positive quality signals were detected from commit metadata alone."];
}

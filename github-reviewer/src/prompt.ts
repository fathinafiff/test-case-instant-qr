import type { ReviewPacket } from "./types";

const MAX_PROMPT_DIFF_CHARS = 60_000;

export function buildAnalysisPrompt(packet: ReviewPacket): string {
  const compactCommits = packet.input.commits.map((commit) => ({
    hash: commit.hash,
    subject: commit.subject,
    body: commit.body,
    authoredAt: commit.authoredAt,
    author: `${commit.authorName} <${commit.authorEmail}>`,
    files: commit.files.map((file) => ({
      path: file.path,
      additions: file.additions,
      deletions: file.deletions,
      excluded: file.excluded,
      exclusionReason: file.exclusionReason,
    })),
  }));

  const diffs = truncate(
    packet.input.commits
      .map((commit) => `commit ${commit.hash} ${commit.subject}\n${commit.includedDiff}`)
      .join("\n\n---\n\n"),
    MAX_PROMPT_DIFF_CHARS,
  );

  return `You are a senior code reviewer and engineering manager reviewing a developer's local git commits from the past week.

Analyze code quality and estimate the realistic hours spent writing the code. Be careful: git history is evidence, not a time tracker. Separate evidence from inference.

Required output:
- Return only valid JSON.
- Use this exact top-level shape:
{
  "summary": "2-4 sentence executive summary",
  "qualityScore": 0,
  "qualityScoreReason": "why the score is justified",
  "estimatedHours": {
    "low": 0,
    "high": 0,
    "confidence": "low|medium|high",
    "reasoning": "explain evidence and uncertainty"
  },
  "findings": [
    {
      "severity": "high|medium|low",
      "title": "short finding",
      "evidence": "specific commit/file/diff evidence",
      "recommendation": "specific next action"
    }
  ],
  "strengths": ["specific positive quality signals"],
  "assumptions": ["important assumptions and uncertainty"]
}

Scoring guidance:
- 90-100: focused, tested, low-risk, clear design.
- 70-89: generally solid with moderate gaps.
- 50-69: useful but meaningful quality or maintainability risks.
- Below 50: serious correctness, safety, or maintainability concerns.

Hours guidance:
- Use commit cadence, active span, churn, file count, complexity, tests/docs, and commit message intent.
- Do not count long idle gaps as work.
- Squashed commits or very few commits must reduce confidence.
- The estimate should be a range, not a single number.

Repository metadata:
${JSON.stringify(
  {
    repo: packet.input.repo,
    since: packet.input.since,
    author: packet.input.author,
    generatedAt: packet.input.generatedAt,
    totals: packet.input.totals,
    metrics: packet.metrics,
  },
  null,
  2,
)}

Commits:
${JSON.stringify(compactCommits, null, 2)}

Included diffs:
${diffs}
`;
}

function truncate(value: string, maxChars: number): string {
  if (value.length <= maxChars) {
    return value;
  }

  return `${value.slice(0, maxChars)}\n\n[Prompt diffs truncated at ${maxChars} characters]`;
}

import { expect, test } from "bun:test";
import { buildAnalysisPrompt } from "./prompt";
import { buildHeuristicReport } from "./report";
import { buildReviewPacket } from "./metrics";
import type { ReviewInput } from "./types";

test("builds metrics and prompt from local git input", () => {
  const packet = buildReviewPacket(makeInput());

  expect(packet.metrics.includedFilesChanged).toBe(2);
  expect(packet.metrics.includedAdditions).toBe(15);
  expect(packet.metrics.testFilesChanged).toBe(1);
  expect(packet.metrics.docsFilesChanged).toBe(0);
  expect(packet.metrics.effortEstimate.hoursHigh).toBeGreaterThan(0);

  const prompt = buildAnalysisPrompt(packet);
  expect(prompt).toContain("Return only valid JSON");
  expect(prompt).toContain("src/index.ts");
  expect(prompt).toContain("index.test.ts");
  expect(prompt).not.toContain("package-lock.json\\n+lock");
});

test("builds a heuristic report when a model is not used", () => {
  const report = buildHeuristicReport(buildReviewPacket(makeInput()));

  expect(report.title).toBe("Code Analyzer Report");
  expect(report.qualityScore).toBeGreaterThan(0);
  expect(report.estimatedHours.high).toBeGreaterThanOrEqual(report.estimatedHours.low);
  expect(report.strengths.length).toBeGreaterThan(0);
});

function makeInput(): ReviewInput {
  return {
    repo: "/tmp/example",
    since: "7 days ago",
    generatedAt: "2026-06-17T00:00:00.000Z",
    commits: [
      {
        hash: "abc123456789",
        authorName: "Tester",
        authorEmail: "tester@example.com",
        authoredAt: "2026-06-16T10:00:00+07:00",
        subject: "Add analyzer",
        body: "",
        files: [
          {
            path: "src/index.ts",
            additions: 10,
            deletions: 2,
            binary: false,
            excluded: false,
          },
          {
            path: "src/index.test.ts",
            additions: 5,
            deletions: 0,
            binary: false,
            excluded: false,
          },
          {
            path: "package-lock.json",
            additions: 200,
            deletions: 0,
            binary: false,
            excluded: true,
            exclusionReason: "generated, dependency, lockfile, build output, or binary-like path",
          },
        ],
        includedDiff: "diff --git a/src/index.ts b/src/index.ts\n+export const value = 1;\n\ndiff --git a/src/index.test.ts b/src/index.test.ts\n+expect(value).toBe(1);",
      },
    ],
    totals: {
      commits: 1,
      filesChanged: 3,
      additions: 215,
      deletions: 2,
      excludedFiles: 1,
    },
  };
}

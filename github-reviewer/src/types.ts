export type CliOptions = {
  repo: string;
  since: string;
  author?: string;
  json: boolean;
  dryRun: boolean;
  markdown?: string;
  pdf?: string;
  model?: string;
};

export type CommitFile = {
  path: string;
  additions: number;
  deletions: number;
  binary: boolean;
  excluded: boolean;
  exclusionReason?: string;
};

export type CommitRecord = {
  hash: string;
  authorName: string;
  authorEmail: string;
  authoredAt: string;
  subject: string;
  body: string;
  files: CommitFile[];
  includedDiff: string;
};

export type ReviewInput = {
  repo: string;
  since: string;
  author?: string;
  generatedAt: string;
  commits: CommitRecord[];
  totals: {
    commits: number;
    filesChanged: number;
    additions: number;
    deletions: number;
    excludedFiles: number;
  };
};

export type ReviewMetrics = {
  includedFilesChanged: number;
  includedAdditions: number;
  includedDeletions: number;
  testFilesChanged: number;
  docsFilesChanged: number;
  codeFilesChanged: number;
  configFilesChanged: number;
  largeCommits: Array<{
    hash: string;
    subject: string;
    includedChurn: number;
  }>;
  fileTypeBreakdown: Array<{
    label: string;
    files: number;
    additions: number;
    deletions: number;
  }>;
  cadence: {
    firstCommitAt?: string;
    lastCommitAt?: string;
    activeSpanHours: number;
    longestGapHours: number;
    commitDays: number;
  };
  effortEstimate: {
    hoursLow: number;
    hoursHigh: number;
    confidence: "low" | "medium" | "high";
    basis: string[];
  };
  riskSignals: string[];
};

export type ReviewPacket = {
  input: ReviewInput;
  metrics: ReviewMetrics;
};

export type ReviewFinding = {
  severity: "high" | "medium" | "low";
  title: string;
  evidence: string;
  recommendation: string;
};

export type ReviewReport = {
  title: string;
  generatedAt: string;
  repository: string;
  since: string;
  model: string;
  summary: string;
  qualityScore: number;
  qualityScoreReason: string;
  estimatedHours: {
    low: number;
    high: number;
    confidence: "low" | "medium" | "high";
    reasoning: string;
  };
  findings: ReviewFinding[];
  strengths: string[];
  assumptions: string[];
  metrics: ReviewMetrics;
  rawModelOutput?: string;
};

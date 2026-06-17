import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import type { CliOptions, CommitFile, CommitRecord, ReviewInput } from "./types";

const execFileAsync = promisify(execFile);

const FIELD_SEPARATOR = "\x1f";
const RECORD_SEPARATOR = "\x1e";
const MAX_DIFF_CHARS_PER_COMMIT = 20_000;

const EXCLUDED_PATH_PATTERNS = [
  /(^|\/)node_modules\//,
  /(^|\/)\.next\//,
  /(^|\/)dist\//,
  /(^|\/)build\//,
  /(^|\/)coverage\//,
  /(^|\/)\.turbo\//,
  /(^|\/)\.cache\//,
  /(^|\/)bun\.lockb?$/,
  /(^|\/)package-lock\.json$/,
  /(^|\/)pnpm-lock\.yaml$/,
  /(^|\/)yarn\.lock$/,
  /(^|\/)Cargo\.lock$/,
  /(^|\/)poetry\.lock$/,
  /(^|\/)uv\.lock$/,
  /\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|tar|mp4|mov|woff2?|ttf|otf)$/i,
];

export async function collectGitReviewInput(options: CliOptions): Promise<ReviewInput> {
  const repo = resolve(options.repo);
  await assertGitRepo(repo);

  const hashes = await listCommitHashes(repo, options);
  const commits = await Promise.all(hashes.map((hash) => readCommit(repo, hash)));

  return {
    repo,
    since: options.since,
    ...(options.author ? { author: options.author } : {}),
    generatedAt: new Date().toISOString(),
    commits,
    totals: summarize(commits),
  };
}

async function assertGitRepo(repo: string): Promise<void> {
  try {
    await git(repo, ["rev-parse", "--show-toplevel"]);
  } catch {
    throw new Error(`Not a git repository: ${repo}`);
  }
}

async function listCommitHashes(repo: string, options: CliOptions): Promise<string[]> {
  const args = ["log", `--since=${options.since}`, "--format=%H"];
  if (options.author) {
    args.push(`--author=${options.author}`);
  }

  const { stdout } = await git(repo, args);
  return stdout.split("\n").map((line) => line.trim()).filter(Boolean);
}

async function readCommit(repo: string, hash: string): Promise<CommitRecord> {
  const [{ stdout: metadata }, files, includedDiff] = await Promise.all([
    git(repo, ["show", "--quiet", `--format=%H%x1f%an%x1f%ae%x1f%aI%x1f%s%x1f%b%x1e`, hash]),
    readCommitFiles(repo, hash),
    readIncludedDiff(repo, hash),
  ]);

  const [commitHash, authorName, authorEmail, authoredAt, subject, body = ""] = metadata
    .replace(RECORD_SEPARATOR, "")
    .split(FIELD_SEPARATOR);

  if (!commitHash || !authorName || !authorEmail || !authoredAt || !subject) {
    throw new Error(`Could not parse commit metadata for ${hash}`);
  }

  return {
    hash: commitHash,
    authorName,
    authorEmail,
    authoredAt,
    subject,
    body: body.trim(),
    files,
    includedDiff,
  };
}

async function readCommitFiles(repo: string, hash: string): Promise<CommitFile[]> {
  const { stdout } = await git(repo, ["show", "--numstat", "--format=", "--no-renames", hash]);

  return stdout
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [rawAdditions, rawDeletions, path] = line.split("\t");
      if (!rawAdditions || !rawDeletions || !path) {
        throw new Error(`Could not parse numstat line for ${hash}: ${line}`);
      }

      const binary = rawAdditions === "-" || rawDeletions === "-";
      const exclusionReason = getExclusionReason(path, binary);

      return {
        path,
        additions: binary ? 0 : Number(rawAdditions),
        deletions: binary ? 0 : Number(rawDeletions),
        binary,
        excluded: Boolean(exclusionReason),
        ...(exclusionReason ? { exclusionReason } : {}),
      };
    });
}

async function readIncludedDiff(repo: string, hash: string): Promise<string> {
  const { stdout } = await git(repo, ["show", "--format=", "--no-ext-diff", "--no-renames", "--unified=80", hash]);
  const included = filterDiff(stdout);

  if (included.length <= MAX_DIFF_CHARS_PER_COMMIT) {
    return included;
  }

  return `${included.slice(0, MAX_DIFF_CHARS_PER_COMMIT)}\n\n[Diff truncated at ${MAX_DIFF_CHARS_PER_COMMIT} characters]`;
}

function filterDiff(diff: string): string {
  const lines = diff.split("\n");
  const chunks: string[] = [];
  let current: string[] = [];
  let includeCurrent = true;

  for (const line of lines) {
    if (line.startsWith("diff --git ")) {
      if (current.length > 0 && includeCurrent) {
        chunks.push(current.join("\n"));
      }

      current = [line];
      const match = line.match(/^diff --git a\/(.+) b\/(.+)$/);
      const path = match?.[2] ?? "";
      includeCurrent = !getExclusionReason(path, false);
      continue;
    }

    current.push(line);
  }

  if (current.length > 0 && includeCurrent) {
    chunks.push(current.join("\n"));
  }

  return chunks.join("\n");
}

function getExclusionReason(path: string, binary: boolean): string | undefined {
  if (binary) {
    return "binary file";
  }

  if (EXCLUDED_PATH_PATTERNS.some((pattern) => pattern.test(path))) {
    return "generated, dependency, lockfile, build output, or binary-like path";
  }

  return undefined;
}

function summarize(commits: CommitRecord[]): ReviewInput["totals"] {
  const files = commits.flatMap((commit) => commit.files);

  return {
    commits: commits.length,
    filesChanged: files.length,
    additions: files.reduce((sum, file) => sum + file.additions, 0),
    deletions: files.reduce((sum, file) => sum + file.deletions, 0),
    excludedFiles: files.filter((file) => file.excluded).length,
  };
}

async function git(cwd: string, args: string[]): Promise<{ stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync("git", args, {
      cwd,
      maxBuffer: 20 * 1024 * 1024,
      encoding: "utf8",
    });

    return { stdout, stderr };
  } catch (error) {
    if (error && typeof error === "object" && "stderr" in error) {
      const stderr = String(error.stderr).trim();
      throw new Error(stderr || `git ${args.join(" ")} failed`);
    }

    throw error;
  }
}

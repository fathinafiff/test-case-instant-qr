#!/usr/bin/env bun
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { loadDotEnv } from "./env";
import { collectGitReviewInput } from "./git";
import { buildReviewPacket } from "./metrics";
import { analyzeWithOpenRouter } from "./openrouter";
import { writePdfReport } from "./pdf";
import { buildAnalysisPrompt } from "./prompt";
import { buildHeuristicReport, renderMarkdownReport } from "./report";
import type { CliOptions, ReviewInput, ReviewReport } from "./types";

const DEFAULT_SINCE = "7 days ago";

async function main() {
  loadDotEnv();

  const options = parseArgs(Bun.argv.slice(2));
  const input = await collectGitReviewInput(options);
  const packet = buildReviewPacket(input);
  const prompt = buildAnalysisPrompt(packet);

  if (options.json) {
    console.log(JSON.stringify(packet, null, 2));
    return;
  }

  if (options.dryRun) {
    console.log(prompt);
    return;
  }

  const report =
    input.commits.length === 0
      ? buildHeuristicReport(packet, "no-commits")
      : await analyzeWithOpenRouter({
          prompt,
          metrics: packet.metrics,
          repository: input.repo,
          since: input.since,
          generatedAt: input.generatedAt,
          ...(options.model ? { model: options.model } : {}),
        });

  const markdown = renderMarkdownReport(report);
  console.log(markdown);

  if (options.markdown) {
    await writeText(options.markdown, markdown);
    console.error(`Markdown report written to ${resolve(options.markdown)}`);
  }

  if (options.pdf) {
    const pdfPath = await writePdfReport(report, options.pdf);
    console.error(`PDF report written to ${pdfPath}`);
  }
}

function parseArgs(args: string[]): CliOptions {
  const options: CliOptions = {
    repo: process.cwd(),
    since: DEFAULT_SINCE,
    json: false,
    dryRun: false,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    if (arg === "--json") {
      options.json = true;
      continue;
    }

    if (arg === "--dry-run") {
      options.dryRun = true;
      continue;
    }

    if (arg === "--repo" || arg === "--since" || arg === "--author" || arg === "--markdown" || arg === "--pdf" || arg === "--model") {
      const value = args[index + 1];
      if (!value) {
        throw new Error(`Missing value for ${arg}`);
      }

      if (arg === "--repo") {
        options.repo = value;
      } else if (arg === "--since") {
        options.since = value;
      } else if (arg === "--author") {
        options.author = value;
      } else if (arg === "--markdown") {
        options.markdown = value;
      } else if (arg === "--pdf") {
        options.pdf = value;
      } else {
        options.model = value;
      }

      index += 1;
      continue;
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  return options;
}

function printHelp() {
  console.log(`Usage: bun run src/index.ts [options]

Options:
  --repo <path>       Local git repository to analyze. Defaults to the current directory.
  --since <date>      Git-compatible date window. Defaults to "7 days ago".
  --author <pattern>  Filter commits by git author pattern.
  --model <model>     OpenRouter model. Defaults to OPENROUTER_MODEL or the built-in default.
  --markdown <path>   Write the final report as Markdown.
  --pdf <path>        Write the final report as a PDF.
  --dry-run           Print the analysis prompt without calling OpenRouter.
  --json              Print collected review packet as JSON without calling OpenRouter.
  -h, --help          Show this help.
`);
}

async function writeText(path: string, content: string): Promise<void> {
  const resolved = resolve(path);
  await mkdir(dirname(resolved), { recursive: true });
  await writeFile(resolved, content, "utf8");
}

export function renderSummary(input: ReviewInput): string {
  const report = buildHeuristicReport(buildReviewPacket(input));
  return renderMarkdownReport(report);
}

export type { ReviewReport };

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});

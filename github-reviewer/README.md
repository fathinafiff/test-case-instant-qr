# GitHub Reviewer

Bun CLI for analyzing commits from a local git checkout. It collects commit evidence from the past week, builds code-quality and effort metrics, sends a structured prompt to OpenRouter, and can export the final Code Analyzer report as Markdown and PDF.

## Setup

Create `.env`:

```bash
OPENROUTER_API_KEY=your_key_here
```

Optional:

```bash
OPENROUTER_MODEL=openai/gpt-4.1-mini
```

## Usage

```bash
bun run review --repo /path/to/repo --markdown output/report.md --pdf output/pdf/report.pdf
```

Options:

- `--repo <path>`: local git repository to analyze. Defaults to the current directory.
- `--since <date>`: git-compatible date window. Defaults to `7 days ago`.
- `--author <pattern>`: optional git author filter.
- `--model <model>`: OpenRouter model. Defaults to `OPENROUTER_MODEL` or `openai/gpt-4.1-mini`.
- `--markdown <path>`: write the final report as Markdown.
- `--pdf <path>`: write the final report as a PDF.
- `--dry-run`: print the prompt without calling OpenRouter.
- `--json`: print the collected review packet as JSON without calling OpenRouter.

## Behavior

- Local git repositories only.
- Excludes generated, dependency, lockfile, build output, and binary-like paths from collected diffs.
- Estimates hours as a range with confidence, not as an exact time tracker.
- Keeps assumptions explicit because commit timestamps cannot prove exact working time.
- If no commits are found, it returns a local no-commits report without calling OpenRouter.

## Verification

```bash
bun run typecheck
bun test
```

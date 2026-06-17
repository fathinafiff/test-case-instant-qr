# Phased Plan

## Goal

Build a Bun CLI script that analyzes a local git repository's commits from the past week, estimates code quality and effort, sends a carefully structured prompt to OpenRouter for the final review, and produces a polished PDF report.

## Assumptions

- The script runs against a local git checkout, defaulting to the current working directory.
- The user will provide `OPENROUTER_API_KEY` in `.env`.
- `OPENROUTER_MODEL` is optional; the script will provide a sensible default.
- Generated files, lockfiles, and dependency folders should be excluded or downweighted.
- Hour estimates are approximate and must be reported with confidence and reasoning.
- The final review should be exportable as a Code Analyzer-style PDF report.

## Open Questions

- None blocking.

## Phases

### Phase 1: Local Git Collector

Goal:
Create a working Bun CLI that finds commits from the past 7 days in a local repo and extracts auditable metadata.

Status:
Complete.

Tasks:

- Scaffold `github-reviewer` as a Bun TypeScript CLI.
- Add CLI options for `--repo`, `--since`, `--author`, and `--json`.
- Collect commit hashes, author/date metadata, subjects, changed files, stats, and relevant diffs.
- Exclude noisy paths such as `node_modules`, lockfiles, build outputs, and binary files.

Files:

- `package.json`
- `src/index.ts`
- `src/git.ts`
- `src/types.ts`
- `README.md`

Test:

- Run the CLI against a real local git repo and verify empty/non-empty commit windows behave correctly.
- Completed with disposable local git repos, strict typecheck, invalid repo handling, empty window handling, JSON output, and noisy-file exclusion.

Approval gate:
Approved and completed.

### Phase 2: Metrics and Prompt Builder

Goal:
Turn git data into a compact analysis packet and a high-signal OpenRouter prompt.

Status:
Complete.

Tasks:

- Compute churn, file type mix, commit cadence, largest diffs, test/doc/code ratios, and risky patterns.
- Add an hour-estimation heuristic based on active commit spans, diff size, complexity, and commit gaps.
- Build a prompt that asks the model to separate evidence from inference and give confidence levels.
- Add a dry-run mode that prints the prompt without calling OpenRouter.

Files:

- `src/metrics.ts`
- `src/prompt.ts`
- `src/index.ts`
- `README.md`

Test:

- Verify prompt output is bounded, excludes noisy files, and includes enough evidence for review.
- Completed with unit tests and disposable-repo dry-run output.

Approval gate:
Completed under user approval to finish all phases.

### Phase 3: OpenRouter Review

Goal:
Call OpenRouter and return a useful code-quality and hours-spent report.

Status:
Complete.

Tasks:

- Load `.env` and require `OPENROUTER_API_KEY` only when analysis is requested.
- Call OpenRouter's chat completions endpoint with configurable model and timeout.
- Render a concise Markdown report with quality findings, effort estimate, assumptions, and confidence.
- Add error handling for missing key, invalid repo, no commits, and API failures.

Files:

- `src/openrouter.ts`
- `src/index.ts`
- `.env.example`
- `README.md`

Test:

- Run dry-run without a key.
- Run live analysis with a key.
- Run against a repo with no commits in the selected window.
- Live OpenRouter review completed against a disposable repo.
- No-commits path completed without calling OpenRouter and produced Markdown/PDF output.

Approval gate:
Completed under user approval to finish all phases.

### Phase 4: PDF Report Output

Goal:
Generate a polished PDF report from the same structured review result.

Status:
Complete.

Tasks:

- Define a report schema that separates summary, quality findings, effort estimate, evidence, assumptions, and confidence.
- Add a `--pdf <path>` option that writes the report to PDF after analysis.
- Create a clean Code Analyzer-style layout with title, repo metadata, score/summary panel, findings, effort estimate, and appendices.
- Keep Markdown or JSON output available if PDF generation fails.
- Render and inspect the PDF pages before final delivery.

Files:

- `src/report.ts`
- `src/pdf.ts`
- `src/index.ts`
- `output/pdf/`
- `README.md`

Test:

- Generate a sample PDF from fixture review data.
- Render the PDF to PNG and verify spacing, legibility, headers, footers, and page breaks.
- Generated `output/pdf/test-report.pdf`, rendered it to PNG, and visually inspected both pages.

Approval gate:
Completed under user approval to finish all phases.

# GitHub Reviewer Script

## Current Understanding

Build a Bun-based script in `github-reviewer/` that reads commits from a local git checkout over the past week and produces an analysis of code quality and estimated hours spent, with a polished PDF report output.

## Decisions

- Use `github-reviewer/` as a new standalone project: The directory is currently empty, so there is no existing package to extend.
- Prefer Bun: Workspace instructions require Bun for JavaScript and TypeScript workflows.
- Analyze local git only: The user chose local checkout analysis instead of GitHub API access.
- Use OpenRouter for final analysis: The user will provide `OPENROUTER_API_KEY` in `.env`.
- Keep analysis prompt explicit about uncertainty: Hours spent cannot be measured exactly from commits alone, so the script should estimate from commit timing, diff size, file types, and complexity signals.
- Generate a PDF report after review: The user wants the final result to look like a Code Analyzer sample report in PDF format.

## Open Questions

- What exact visual style should the sample PDF follow?

## Edge Cases

- Empty commit window: Report that no commits were found and skip model analysis.
- Squashed or force-pushed history: Flag that time estimates may be unreliable.
- Large generated files or lockfiles: Exclude or downweight them in quality and effort analysis.
- Non-git directory: Print a clear error with expected usage.
- PDF generation failure: Keep the Markdown/JSON review result available so the analysis is not lost.

## Next Action

Update the phased implementation plan to include PDF report generation.

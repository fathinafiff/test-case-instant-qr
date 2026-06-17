import { execFile } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { promisify } from "node:util";
import type { ReviewReport } from "./types";

const execFileAsync = promisify(execFile);
const DEFAULT_PYTHON = "/Users/tinapyp/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3";
const SCRIPT_PATH = new URL("../scripts/render_report_pdf.py", import.meta.url).pathname;

export async function writePdfReport(report: ReviewReport, outputPath: string): Promise<string> {
  const resolvedOutput = resolve(outputPath);
  const tempDir = resolve("tmp/pdfs");
  const tempJson = resolve(tempDir, "latest-report.json");

  await mkdir(dirname(resolvedOutput), { recursive: true });
  await mkdir(tempDir, { recursive: true });
  await writeFile(tempJson, JSON.stringify(report, null, 2), "utf8");

  try {
    await execFileAsync(process.env.PYTHON ?? DEFAULT_PYTHON, [SCRIPT_PATH, tempJson, resolvedOutput], {
      maxBuffer: 10 * 1024 * 1024,
    });
  } catch (error) {
    if (error && typeof error === "object" && "stderr" in error) {
      throw new Error(String(error.stderr).trim() || "PDF generation failed.");
    }
    throw error;
  } finally {
    await rm(tempJson, { force: true });
  }

  return resolvedOutput;
}

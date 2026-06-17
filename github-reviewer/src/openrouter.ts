import type { ReviewMetrics, ReviewReport } from "./types";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
export const DEFAULT_OPENROUTER_MODEL = "openai/gpt-4.1-mini";

type OpenRouterChoice = {
  message?: {
    content?: string;
  };
};

type OpenRouterResponse = {
  choices?: OpenRouterChoice[];
  error?: {
    message?: string;
  };
};

type ModelReportPayload = {
  summary?: unknown;
  qualityScore?: unknown;
  qualityScoreReason?: unknown;
  estimatedHours?: {
    low?: unknown;
    high?: unknown;
    confidence?: unknown;
    reasoning?: unknown;
  };
  findings?: Array<{
    severity?: unknown;
    title?: unknown;
    evidence?: unknown;
    recommendation?: unknown;
  }>;
  strengths?: unknown[];
  assumptions?: unknown[];
};

export async function analyzeWithOpenRouter(args: {
  prompt: string;
  metrics: ReviewMetrics;
  repository: string;
  since: string;
  generatedAt: string;
  model?: string;
}): Promise<ReviewReport> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("Missing OPENROUTER_API_KEY. Add it to .env or pass --dry-run to inspect the prompt.");
  }

  const model = args.model ?? process.env.OPENROUTER_MODEL ?? DEFAULT_OPENROUTER_MODEL;
  const response = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://local.github-reviewer",
      "X-Title": "GitHub Reviewer",
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "user",
          content: args.prompt,
        },
      ],
      temperature: 0.1,
      response_format: { type: "json_object" },
    }),
    signal: AbortSignal.timeout(90_000),
  });

  const payload = (await response.json().catch(() => ({}))) as OpenRouterResponse;
  if (!response.ok) {
    throw new Error(payload.error?.message ?? `OpenRouter request failed with HTTP ${response.status}`);
  }

  const content = payload.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("OpenRouter response did not include message content.");
  }

  return normalizeModelReport({
    content,
    metrics: args.metrics,
    repository: args.repository,
    since: args.since,
    generatedAt: args.generatedAt,
    model,
  });
}

function normalizeModelReport(args: {
  content: string;
  metrics: ReviewMetrics;
  repository: string;
  since: string;
  generatedAt: string;
  model: string;
}): ReviewReport {
  const parsed = parseJsonObject(args.content);

  return {
    title: "Code Analyzer Report",
    generatedAt: args.generatedAt,
    repository: args.repository,
    since: args.since,
    model: args.model,
    summary: asString(parsed.summary, "No summary returned."),
    qualityScore: clampScore(asNumber(parsed.qualityScore, 0)),
    qualityScoreReason: asString(parsed.qualityScoreReason, "No quality score reasoning returned."),
    estimatedHours: {
      low: asNumber(parsed.estimatedHours?.low, args.metrics.effortEstimate.hoursLow),
      high: asNumber(parsed.estimatedHours?.high, args.metrics.effortEstimate.hoursHigh),
      confidence: asConfidence(parsed.estimatedHours?.confidence, args.metrics.effortEstimate.confidence),
      reasoning: asString(parsed.estimatedHours?.reasoning, args.metrics.effortEstimate.basis.join(" ")),
    },
    findings: Array.isArray(parsed.findings)
      ? parsed.findings.slice(0, 12).map((finding) => ({
          severity: asSeverity(finding.severity, "medium"),
          title: asString(finding.title, "Untitled finding"),
          evidence: asString(finding.evidence, "No evidence provided."),
          recommendation: asString(finding.recommendation, "Review this item manually."),
        }))
      : [],
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths.map((value) => asString(value, "")).filter(Boolean) : [],
    assumptions: Array.isArray(parsed.assumptions)
      ? parsed.assumptions.map((value) => asString(value, "")).filter(Boolean)
      : ["Model did not return assumptions."],
    metrics: args.metrics,
    rawModelOutput: args.content,
  };
}

function parseJsonObject(content: string): ModelReportPayload {
  const trimmed = content.trim();
  try {
    return JSON.parse(trimmed) as ModelReportPayload;
  } catch {
    const match = trimmed.match(/\{[\s\S]*\}/);
    if (!match) {
      throw new Error("OpenRouter response was not valid JSON.");
    }

    return JSON.parse(match[0]) as ModelReportPayload;
  }
}

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asConfidence(value: unknown, fallback: "low" | "medium" | "high"): "low" | "medium" | "high" {
  return value === "low" || value === "medium" || value === "high" ? value : fallback;
}

function asSeverity(value: unknown, fallback: "high" | "medium" | "low"): "high" | "medium" | "low" {
  return value === "high" || value === "medium" || value === "low" ? value : fallback;
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

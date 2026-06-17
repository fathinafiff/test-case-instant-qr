export const DEFAULT_MODEL = "perplexity/sonar";

export const CHAT_MODELS = [
  {
    id: "perplexity/sonar",
    label: "Perplexity Sonar",
    note: "Provider-qualified Sonar ID",
  },
  {
    id: "perplexity/sonar-pro",
    label: "Sonar Pro",
    note: "Higher quality nutrition search",
  },
  {
    id: "perplexity/sonar-pro-search",
    label: "Sonar Pro Search",
    note: "Search-focused multimodal Sonar",
  },
  {
    id: "openai/gpt-5-mini",
    label: "GPT-5 mini",
    note: "Fast follow-up chat",
  },
  {
    id: "google/gemini-2.5-flash",
    label: "Gemini Flash",
    note: "Fast multimodal fallback",
  },
] as const;

export function isAllowedModel(model: string) {
  return CHAT_MODELS.some((item) => item.id === model);
}

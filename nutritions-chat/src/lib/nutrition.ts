export type NutritionFact = {
  label: string;
  amount: string;
  dailyValue?: string;
};

export type NutritionLabel = {
  foodName: string;
  servingSize: string;
  servingsPerContainer: string;
  calories: string;
  facts: NutritionFact[];
  ingredientsLikely: string[];
  assumptions: string[];
  confidence: "low" | "medium" | "high";
  sources: string[];
};

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type FoodChatResponse = {
  sessionId?: string;
  label: NutritionLabel | null;
  reply: string;
  needsClarification: boolean;
};

const REQUIRED_FACTS = [
  "Total Fat",
  "Saturated Fat",
  "Trans Fat",
  "Cholesterol",
  "Sodium",
  "Total Carbohydrate",
  "Dietary Fiber",
  "Total Sugars",
  "Added Sugars",
  "Protein",
  "Vitamin D",
  "Calcium",
  "Iron",
  "Potassium",
];

export function normalizeNutritionLabel(input: Partial<NutritionLabel>): NutritionLabel {
  const facts = Array.isArray(input.facts) ? input.facts : [];
  const mergedFacts = REQUIRED_FACTS.map((label) => {
    const found = facts.find((fact) => fact?.label?.toLowerCase() === label.toLowerCase());

    return {
      label,
      amount: found?.amount || "Not enough information",
      dailyValue: found?.dailyValue || "",
    };
  });

  return {
    foodName: input.foodName || "Unidentified food",
    servingSize: input.servingSize || "Estimated from image",
    servingsPerContainer: input.servingsPerContainer || "1",
    calories: input.calories || "Unknown",
    facts: mergedFacts,
    ingredientsLikely: Array.isArray(input.ingredientsLikely) ? input.ingredientsLikely : [],
    assumptions: Array.isArray(input.assumptions) ? input.assumptions : [],
    confidence: input.confidence === "high" || input.confidence === "medium" || input.confidence === "low" ? input.confidence : "low",
    sources: Array.isArray(input.sources) ? input.sources : [],
  };
}

export function extractJsonObject(text: string) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  const candidate = fenced || text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);

  if (!candidate.trim()) {
    throw new Error("Model did not return JSON.");
  }

  return JSON.parse(candidate) as Partial<FoodChatResponse>;
}

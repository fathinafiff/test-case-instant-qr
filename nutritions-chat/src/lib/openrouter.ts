import { OpenRouter } from "@openrouter/sdk";
import type { ChatMessages } from "@openrouter/sdk/models";

import { DEFAULT_MODEL, isAllowedModel } from "@/lib/models";
import {
  type ChatMessage,
  type FoodChatResponse,
  extractJsonObject,
  normalizeNutritionLabel,
} from "@/lib/nutrition";

const ANALYSIS_SYSTEM_PROMPT = `You are a careful nutrition chat assistant for a food photo webapp.

Use the image and current nutrition knowledge to estimate an FDA-style Nutrition Facts label. Be transparent when the image cannot prove portion size, hidden ingredients, cooking oil, sauces, or brand. If the image is ambiguous, ask one brief clarifying question and still provide the safest partial estimate.

Return only valid JSON matching this shape:
{
  "label": {
    "foodName": "string",
    "servingSize": "string",
    "servingsPerContainer": "string",
    "calories": "string",
    "facts": [{"label": "Total Fat", "amount": "string", "dailyValue": "string"}],
    "ingredientsLikely": ["string"],
    "assumptions": ["string"],
    "confidence": "low" | "medium" | "high",
    "sources": ["short source name or URL if available"]
  },
  "reply": "natural conversational answer, 1-3 short paragraphs",
  "needsClarification": boolean
}

Use these Nutrition Facts rows when possible: Total Fat, Saturated Fat, Trans Fat, Cholesterol, Sodium, Total Carbohydrate, Dietary Fiber, Total Sugars, Added Sugars, Protein, Vitamin D, Calcium, Iron, Potassium.`;

const CHAT_SYSTEM_PROMPT = `You are a careful nutrition chat assistant continuing a conversation about food the user already uploaded.

Answer naturally in plain text. Do not return JSON. Keep replies practical, warm, and concise. If the user asks for diet advice, avoid medical claims and explain tradeoffs: calories, satiety, fiber, protein, meal balance, and portion size.`;

function getClient() {
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not configured.");
  }

  return new OpenRouter({
    apiKey,
    appTitle: "Nutrition Chat",
    appCategories: "health,food,nutrition",
    timeoutMs: 60_000,
  });
}

function toSdkMessages(messages: ChatMessage[]): ChatMessages[] {
  return messages.map((message) => ({
    role: message.role,
    content: message.content,
  }));
}

export async function askFoodModel({
  imageDataUrl,
  messages,
  model,
}: {
  imageDataUrl?: string;
  messages: ChatMessage[];
  model?: string;
}): Promise<FoodChatResponse> {
  const selectedModel = model && isAllowedModel(model) ? model : DEFAULT_MODEL;
  const latestUserMessage = messages.filter((message) => message.role === "user").at(-1)?.content || "Analyze this food.";
  const priorMessages = messages.slice(0, -1);
  const isImageAnalysis = Boolean(imageDataUrl);

  const sdkMessages: ChatMessages[] = [
    {
      role: "system",
      content: isImageAnalysis ? ANALYSIS_SYSTEM_PROMPT : CHAT_SYSTEM_PROMPT,
    },
    ...toSdkMessages(priorMessages),
    {
      role: "user",
      content: imageDataUrl
        ? [
            {
              type: "text",
              text: latestUserMessage,
            },
            {
              type: "image_url",
              imageUrl: {
                url: imageDataUrl,
                detail: "high",
              },
            },
          ]
        : latestUserMessage,
    },
  ];

  const result = await getClient().chat.send({
    chatRequest: {
      messages: sdkMessages,
      model: selectedModel,
      temperature: 0.3,
      maxTokens: 1800,
      stream: false,
    },
  });

  const content = result.choices[0]?.message?.content;
  const text = typeof content === "string" ? content : JSON.stringify(content);

  if (!isImageAnalysis) {
    return {
      label: null,
      reply: text || "I could not produce a response. Try asking again with a little more detail.",
      needsClarification: false,
    };
  }

  const parsed = extractJsonObject(text);

  return {
    label: parsed.label ? normalizeNutritionLabel(parsed.label) : null,
    reply: parsed.reply || "I analyzed the food, but I could not produce a complete response.",
    needsClarification: Boolean(parsed.needsClarification),
  };
}

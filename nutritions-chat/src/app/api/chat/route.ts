import { NextResponse } from "next/server";

import { ensureChatSession, replaceSessionMessages, saveNutritionEstimate } from "@/db/queries";
import { DEFAULT_MODEL, isAllowedModel } from "@/lib/models";
import { askFoodModel } from "@/lib/openrouter";
import type { ChatMessage } from "@/lib/nutrition";

export const runtime = "nodejs";

type ChatRequest = {
  sessionId?: string;
  imageDataUrl?: string;
  image?: {
    name?: string;
    mimeType?: string;
    sizeBytes?: number;
  };
  messages?: ChatMessage[];
  model?: string;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ChatRequest;
    const messages = Array.isArray(body.messages) ? body.messages : [];

    if (messages.length === 0) {
      return NextResponse.json({ error: "Send at least one message." }, { status: 400 });
    }

    if (!body.imageDataUrl && messages.length <= 1) {
      return NextResponse.json({ error: "Upload a food image before the first analysis." }, { status: 400 });
    }

    const model = body.model && isAllowedModel(body.model) ? body.model : DEFAULT_MODEL;

    const response = await askFoodModel({
      imageDataUrl: body.imageDataUrl,
      messages,
      model,
    });

    let sessionId = body.sessionId;

    try {
      sessionId = await ensureChatSession({
        sessionId,
        model,
        image: body.image,
      });

      const persistedMessages: ChatMessage[] = [...messages, { role: "assistant", content: response.reply }];
      await replaceSessionMessages(sessionId, persistedMessages);

      if (response.label) {
        await saveNutritionEstimate(sessionId, response.label);
      }
    } catch (dbError) {
      console.warn("Nutrition chat persistence skipped:", dbError);
    }

    return NextResponse.json({ ...response, sessionId });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Something went wrong.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

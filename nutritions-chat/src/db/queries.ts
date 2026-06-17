import { eq, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { chatMessages, chatSessions, nutritionEstimates } from "@/db/schema";
import type { ChatMessage, NutritionLabel } from "@/lib/nutrition";

type ImageMetadata = {
  name?: string;
  mimeType?: string;
  sizeBytes?: number;
};

export async function ensureChatSession({
  sessionId,
  model,
  image,
}: {
  sessionId?: string;
  model: string;
  image?: ImageMetadata;
}) {
  if (sessionId) {
    await db
      .update(chatSessions)
      .set({
        model,
        updatedAt: sql`now()`,
      })
      .where(eq(chatSessions.id, sessionId));

    return sessionId;
  }

  const [session] = await db
    .insert(chatSessions)
    .values({
      model,
      imageName: image?.name,
      imageMimeType: image?.mimeType,
      imageSizeBytes: image?.sizeBytes,
    })
    .returning({ id: chatSessions.id });

  return session.id;
}

export async function replaceSessionMessages(sessionId: string, messages: ChatMessage[]) {
  await db.delete(chatMessages).where(eq(chatMessages.sessionId, sessionId));

  if (messages.length === 0) {
    return;
  }

  await db.insert(chatMessages).values(
    messages.map((message, index) => ({
      sessionId,
      role: message.role,
      content: message.content,
      sequence: index,
    })),
  );
}

export async function saveNutritionEstimate(sessionId: string, label: NutritionLabel) {
  await db.insert(nutritionEstimates).values({
    sessionId,
    foodName: label.foodName,
    servingSize: label.servingSize,
    calories: label.calories,
    confidence: label.confidence,
    label,
  });

  await db
    .update(chatSessions)
    .set({
      title: label.foodName,
      mealSummary: `${label.foodName}, ${label.servingSize}, ${label.calories} calories`,
      updatedAt: sql`now()`,
    })
    .where(eq(chatSessions.id, sessionId));
}

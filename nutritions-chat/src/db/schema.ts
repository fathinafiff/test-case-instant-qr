import { sql } from "drizzle-orm";
import {
  customType,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import type { NutritionLabel } from "@/lib/nutrition";

const vector = customType<{ data: number[]; driverData: string }>({
  dataType() {
    return "vector(1536)";
  },
  toDriver(value) {
    return `[${value.join(",")}]`;
  },
});

export const messageRoleEnum = pgEnum("message_role", ["user", "assistant"]);
export const confidenceEnum = pgEnum("nutrition_confidence", ["low", "medium", "high"]);

export const chatSessions = pgTable(
  "chat_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: varchar("title", { length: 160 }).notNull().default("Food chat"),
    model: varchar("model", { length: 120 }).notNull(),
    imageName: varchar("image_name", { length: 255 }),
    imageMimeType: varchar("image_mime_type", { length: 120 }),
    imageSizeBytes: integer("image_size_bytes"),
    mealSummary: text("meal_summary"),
    mealEmbedding: vector("meal_embedding"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    createdAtIdx: index("chat_sessions_created_at_idx").on(table.createdAt),
  }),
);

export const nutritionEstimates = pgTable(
  "nutrition_estimates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => chatSessions.id, { onDelete: "cascade" }),
    foodName: varchar("food_name", { length: 180 }).notNull(),
    servingSize: varchar("serving_size", { length: 180 }).notNull(),
    calories: varchar("calories", { length: 80 }).notNull(),
    confidence: confidenceEnum("confidence").notNull(),
    label: jsonb("label").$type<NutritionLabel>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    sessionIdx: index("nutrition_estimates_session_id_idx").on(table.sessionId),
  }),
);

export const chatMessages = pgTable(
  "chat_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => chatSessions.id, { onDelete: "cascade" }),
    role: messageRoleEnum("role").notNull(),
    content: text("content").notNull(),
    sequence: integer("sequence").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    sessionSequenceIdx: index("chat_messages_session_sequence_idx").on(table.sessionId, table.sequence),
  }),
);

export const enableVectorExtension = sql`CREATE EXTENSION IF NOT EXISTS vector`;

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "@/db/schema";

const connectionString =
  process.env.DATABASE_URL ||
  "postgres://nutrition:nutrition@localhost:5432/nutrition_chat";

declare global {
  var nutritionChatSql: postgres.Sql | undefined;
}

const sql = globalThis.nutritionChatSql ?? postgres(connectionString, { max: 1 });

if (process.env.NODE_ENV !== "production") {
  globalThis.nutritionChatSql = sql;
}

export const db = drizzle(sql, { schema });

/**
 * Strat AI. Proprietar: partea 3.
 */
import { integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";

/** Log al fiecărui apel AI (obligatoriu pentru apelurile către API-uri externe). */
export const aiCallLog = pgTable("ai_call_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  provider: text("provider").notNull(), // "ollama" | "anthropic" | "openai"
  model: text("model").notNull(),
  purpose: text("purpose").notNull(), // ex. "report.monthly", "flows.personalize"
  external: integer("external").notNull().default(0), // 1 dacă datele au ieșit din PC
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

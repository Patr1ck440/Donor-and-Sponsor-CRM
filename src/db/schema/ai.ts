/**
 * Strat AI. Proprietar: partea 3.
 */
import {
  date,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { supporter } from "./crm";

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

/** Propuneri de etichete AI (industrie, oraș, interes) care așteaptă confirmarea utilizatorului. */
export const aiTagSuggestion = pgTable(
  "ai_tag_suggestion",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    supporterId: uuid("supporter_id")
      .notNull()
      .references(() => supporter.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // "industry" | "city" | "interest"
    value: text("value").notNull(),
    status: text("status").notNull().default("pending"), // "pending" | "accepted" | "dismissed"
    decidedBy: text("decided_by").references(() => user.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("ai_tag_suggestion_unique").on(t.supporterId, t.kind, t.value)],
);

/** Etichetele confirmate ale unui susținător (scrise doar după acceptarea unei propuneri). */
export const supporterTag = pgTable(
  "supporter_tag",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    supporterId: uuid("supporter_id")
      .notNull()
      .references(() => supporter.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    value: text("value").notNull(),
    source: text("source").notNull().default("ai"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("supporter_tag_unique").on(t.supporterId, t.kind, t.value)],
);

/** Jobul zilnic AI: risc de pierdere + next best action pentru fiecare susținător. */
export const aiDailyInsight = pgTable(
  "ai_daily_insight",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    day: date("day").notNull(),
    supporterId: uuid("supporter_id")
      .notNull()
      .references(() => supporter.id, { onDelete: "cascade" }),
    riskScore: integer("risk_score").notNull(),
    reasonRo: text("reason_ro").notNull(),
    reasonEn: text("reason_en").notNull(),
    nextActionRo: text("next_action_ro").notNull(),
    nextActionEn: text("next_action_en").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("ai_daily_insight_unique").on(t.day, t.supporterId)],
);

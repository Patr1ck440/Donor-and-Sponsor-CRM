/**
 * Obiective pe categorie (O1 Sprint 2) + rapoarte pentru board. Proprietar: partea 3.
 */
import {
  date,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { category } from "./crm";

export const objective = pgTable(
  "objective",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => category.id, { onDelete: "cascade" }),
    year: integer("year").notNull(),
    /** Țintă în moneda de bază */
    targetAmount: numeric("target_amount", { precision: 14, scale: 2 }).notNull(),
    targetSupporters: integer("target_supporters").notNull().default(0),
    notes: text("notes"),
    /** Când s-a emis objective.half_reached / objective.reached (o singură dată per obiectiv). */
    halfReachedAt: timestamp("half_reached_at", { withTimezone: true }),
    reachedAt: timestamp("reached_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("objective_category_year").on(t.categoryId, t.year)],
);

/** Raport salvat pentru board (lunar sau trimestrial), cu paragraful AI și datele structurate. */
export const boardReport = pgTable("board_report", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: text("kind").notNull(), // "monthly" | "quarterly"
  year: integer("year").notNull(),
  /** Luna (1-12) sau trimestrul (1-4), în funcție de kind. */
  period: integer("period").notNull(),
  periodStart: date("period_start").notNull(),
  periodEnd: date("period_end").notNull(),
  locale: text("locale").notNull().default("ro"),
  data: jsonb("data").notNull(),
  narrative: text("narrative").notNull(),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

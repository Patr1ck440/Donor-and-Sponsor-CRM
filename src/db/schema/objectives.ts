/**
 * Obiective pe categorie (O1 Sprint 2). Proprietar: partea 3.
 * Adăugați aici tabelele voastre (ex. snapshot-uri de progres, rapoarte salvate).
 */
import { integer, numeric, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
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
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("objective_category_year").on(t.categoryId, t.year)],
);

/**
 * CRM: susținători, donații, activitate. Proprietar: partea 2.
 *
 * Tabelele de mai jos sunt CONTRACTUL minim pe care îl citesc părțile 3 și 4.
 * Partea 2 poate adăuga coloane și tabele (contacts, tags, reminders, saved_filters...),
 * dar nu redenumiți/ștergeți coloanele existente fără să anunțați echipa.
 */
import { date, index, numeric, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";

export const supporterType = pgEnum("supporter_type", [
  "individual",
  "company",
  "foundation",
  "partner",
]);

export const category = pgTable("category", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** cheie stabilă, ex. "individual_donors", "corporate_sponsors" */
  key: text("key").notNull().unique(),
  nameRo: text("name_ro").notNull(),
  nameEn: text("name_en").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const supporter = pgTable(
  "supporter",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type: supporterType("type").notNull().default("individual"),
    categoryId: uuid("category_id").references(() => category.id, { onDelete: "set null" }),
    /** Persoană: prenume + nume. Firmă: doar displayName. */
    firstName: text("first_name"),
    lastName: text("last_name"),
    displayName: text("display_name").notNull(),
    email: text("email"),
    phone: text("phone"),
    city: text("city"),
    /** limba preferată pentru comunicare: "ro" | "en" */
    locale: text("locale").notNull().default("ro"),
    notes: text("notes"),
    ownerId: text("owner_id").references(() => user.id, { onDelete: "set null" }),
    lastContactAt: timestamp("last_contact_at", { withTimezone: true }),
    /** GDPR: anonimizat la cerere */
    anonymizedAt: timestamp("anonymized_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("supporter_category_idx").on(t.categoryId)],
);

export const donation = pgTable(
  "donation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    supporterId: uuid("supporter_id")
      .notNull()
      .references(() => supporter.id, { onDelete: "cascade" }),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    /** ISO 4217: "RON", "EUR", "USD"... */
    currency: text("currency").notNull().default("RON"),
    /** Suma convertită în moneda de bază, la cursul din ziua donației */
    amountBase: numeric("amount_base", { precision: 14, scale: 2 }).notNull(),
    baseCurrency: text("base_currency").notNull().default("RON"),
    exchangeRate: numeric("exchange_rate", { precision: 18, scale: 6 }).notNull().default("1"),
    receivedOn: date("received_on").notNull(),
    project: text("project"),
    /** ex. "one_time" | "recurring" | "in_memoriam" */
    kind: text("kind").notNull().default("one_time"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("donation_supporter_idx").on(t.supporterId, t.receivedOn)],
);

export const activityType = pgEnum("activity_type", [
  "call",
  "email",
  "meeting",
  "donation",
  "note",
  "automated_message",
  "whatsapp",
]);

/** Timeline-ul susținătorului. Partea 4 scrie aici fiecare mesaj trimis automat. */
export const activity = pgTable(
  "activity",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    supporterId: uuid("supporter_id")
      .notNull()
      .references(() => supporter.id, { onDelete: "cascade" }),
    type: activityType("type").notNull(),
    summary: text("summary").notNull(),
    body: text("body"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    /** ex. "flow:<id>" sau "gmail:<messageId>" */
    source: text("source"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("activity_supporter_idx").on(t.supporterId, t.occurredAt)],
);

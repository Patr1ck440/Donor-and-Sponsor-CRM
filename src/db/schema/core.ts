/**
 * Tabele de platformă folosite de toate modulele. Proprietar: partea 1.
 */
import {
  date,
  index,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";

/** Drepturile acordate explicit unui utilizator (administratorii au implicit toate drepturile). */
export const userPermission = pgTable(
  "user_permission",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Cheie din src/lib/permissions.ts, ex. "donations.view" */
    permission: text("permission").notNull(),
    grantedBy: text("granted_by").references(() => user.id, { onDelete: "set null" }),
    grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.permission] })],
);

/** Cine a modificat ce și când. Scrieți aici prin src/lib/audit.ts. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    action: text("action").notNull(), // ex. "supporter.update"
    entity: text("entity").notNull(), // ex. "supporter"
    entityId: text("entity_id"),
    changes: jsonb("changes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_log_entity_idx").on(t.entity, t.entityId)],
);

/** Setări globale cheie/valoare (monedă de bază, provider AI, reguli anti-spam etc.). */
export const setting = pgTable("setting", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Curs de schimb pe zi: 1 unitate din `currency` = `rate` RON (sursă BNR). */
export const exchangeRate = pgTable(
  "exchange_rate",
  {
    day: date("day").notNull(),
    currency: text("currency").notNull(),
    rate: numeric("rate", { precision: 18, scale: 6 }).notNull(),
    source: text("source").notNull().default("BNR"),
  },
  (t) => [primaryKey({ columns: [t.day, t.currency] })],
);

/**
 * Jurnalul evenimentelor de domeniu (outbox). Emiteți prin src/lib/events.ts,
 * nu scrieți direct aici.
 */
export const domainEvent = pgTable(
  "domain_event",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    payload: jsonb("payload").notNull(),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("domain_event_name_idx").on(t.name, t.createdAt)],
);

/**
 * Operații lungi (AI, recalculări) rulate în fundal, ca interfața să rămână liberă.
 * Pornite și urmărite prin src/lib/jobs.ts + GET /api/jobs/[id].
 */
export const backgroundJob = pgTable(
  "background_job",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind").notNull(), // ex. "ai.daily-insights", "reports.board", "reports.ask"
    /** "running" | "done" | "failed" */
    status: text("status").notNull().default("running"),
    result: jsonb("result"),
    error: text("error"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("background_job_kind_idx").on(t.kind, t.createdAt)],
);

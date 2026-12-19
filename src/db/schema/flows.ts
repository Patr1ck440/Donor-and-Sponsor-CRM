import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { supporter } from "./crm";
import { user } from "./auth";

export const flowStatus = pgEnum("flow_status", ["draft", "active", "paused"]);
export const flowTrigger = pgEnum("flow_trigger", [
  "donation.created",
  "supporter.tag_added",
  "objective.reached",
  "supporter.inactive",
  "donation.anniversary",
  "manual",
]);
export const flowStepType = pgEnum("flow_step_type", [
  "email",
  "whatsapp",
  "delay",
  "condition",
  "create_task",
]);
export const templateChannel = pgEnum("template_channel", ["email", "whatsapp"]);
export const flowRunStatus = pgEnum("flow_run_status", [
  "pending",
  "running",
  "completed",
  "cancelled",
  "failed",
]);
export const messageChannel = pgEnum("message_channel", ["email", "whatsapp"]);
export const messageStatus = pgEnum("message_status", [
  "draft",
  "pending",
  "pending_approval",
  "sent",
  "delivered",
  "opened",
  "replied",
  "failed",
  "cancelled",
]);
export const consentStatus = pgEnum("consent_status", ["opted_in", "opted_out", "pending"]);

export const template = pgTable(
  "template",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    channel: templateChannel("channel").notNull(),
    locale: text("locale").notNull().default("ro"),
    subject: text("subject"),
    body: text("body").notNull(),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("template_channel_locale_idx").on(t.channel, t.locale)],
);

export const flow = pgTable(
  "flow",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    description: text("description"),
    status: flowStatus("status").notNull().default("draft"),
    triggerType: flowTrigger("trigger_type").notNull().default("manual"),
    triggerConfig: jsonb("trigger_config").notNull().default("{}"),
    maxMessagesPerMonth: integer("max_messages_per_month").notNull().default(100),
    excludeAnonymized: boolean("exclude_anonymized").notNull().default(true),
    excludeOptedOut: boolean("exclude_opted_out").notNull().default(true),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("flow_status_idx").on(t.status), index("flow_trigger_idx").on(t.triggerType)],
);

export const flowStep = pgTable(
  "flow_step",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    flowId: uuid("flow_id")
      .notNull()
      .references(() => flow.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    type: flowStepType("type").notNull(),
    templateId: uuid("template_id").references(() => template.id, { onDelete: "set null" }),
    subject: text("subject"),
    body: text("body"),
    delayDays: integer("delay_days").notNull().default(0),
    config: jsonb("config").notNull().default("{}"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("flow_step_flow_idx").on(t.flowId, t.position)],
);


export const flowRun = pgTable(
  "flow_run",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    flowId: uuid("flow_id")
      .notNull()
      .references(() => flow.id, { onDelete: "cascade" }),
    supporterId: uuid("supporter_id")
      .notNull()
      .references(() => supporter.id, { onDelete: "cascade" }),
    status: flowRunStatus("status").notNull().default("pending"),
    currentStep: integer("current_step").notNull().default(0),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }),
    context: jsonb("context").notNull().default("{}"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("flow_run_flow_idx").on(t.flowId, t.status),
    index("flow_run_supporter_idx").on(t.supporterId, t.createdAt),
  ],
);

export const message = pgTable(
  "message",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    flowRunId: uuid("flow_run_id").references(() => flowRun.id, { onDelete: "set null" }),
    supporterId: uuid("supporter_id")
      .notNull()
      .references(() => supporter.id, { onDelete: "cascade" }),
    channel: messageChannel("channel").notNull(),
    recipient: text("recipient").notNull(),
    subject: text("subject"),
    body: text("body").notNull(),
    status: messageStatus("status").notNull().default("draft"),
    providerMessageId: text("provider_message_id"),
    error: text("error"),
    approvedBy: text("approved_by").references(() => user.id, { onDelete: "set null" }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("message_supporter_idx").on(t.supporterId, t.createdAt),
    index("message_status_idx").on(t.status),
  ],
);

export const consent = pgTable(
  "consent",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    supporterId: uuid("supporter_id")
      .notNull()
      .references(() => supporter.id, { onDelete: "cascade" }),
    channel: messageChannel("channel").notNull(),
    status: consentStatus("status").notNull().default("pending"),
    source: text("source").notNull().default("manual"),
    updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("consent_supporter_channel_idx").on(t.supporterId, t.channel),
  ],
);

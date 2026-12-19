"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { consent, flow, flowStep, template } from "@/db/schema";
import { audit } from "@/lib/audit";
import { requirePermission } from "@/lib/session";
import { approveQueuedMessage, sendFlowTest } from "@/modules/flows/engine";

const FLOW_PATH = "/flows";

const createFlowSchema = z.object({
  name: z.string().trim().min(1),
  description: z.string().trim().optional(),
  triggerType: z.enum([
    "donation.created",
    "supporter.tag_added",
    "objective.reached",
    "supporter.inactive",
    "donation.anniversary",
    "manual",
  ]),
  waitDays: z.coerce.number().int().min(0).max(3650),
  maxMessagesPerMonth: z.coerce.number().int().min(1).max(100),
  excludeAnonymized: z.coerce.boolean().optional(),
  excludeOptedOut: z.coerce.boolean().optional(),
  categoryKey: z.string().trim().optional(),
  condition: z.string().trim().optional(),
});

const createTemplateSchema = z.object({
  name: z.string().trim().min(1),
  channel: z.enum(["email", "whatsapp"]),
  locale: z.enum(["ro", "en"]),
  subject: z.string().trim().optional(),
  body: z.string().trim().min(1),
});

const addStepSchema = z.object({
  flowId: z.uuid(),
  type: z.enum(["email", "whatsapp", "delay", "condition", "create_task"]),
  templateId: z.uuid().optional(),
  subject: z.string().trim().optional(),
  body: z.string().trim().optional(),
  delayDays: z.coerce.number().int().min(0).max(3650),
});

export async function createFlowAction(form: FormData) {
  const user = await requirePermission("flows.edit");
  const input = createFlowSchema.parse({
    ...Object.fromEntries(form),
    excludeAnonymized: form.has("excludeAnonymized"),
    excludeOptedOut: form.has("excludeOptedOut"),
  });

  const [created] = await db
    .insert(flow)
    .values({
      name: input.name,
      description: input.description || null,
      triggerType: input.triggerType,
      triggerConfig: {
        waitDays: input.waitDays,
        categoryKey: input.categoryKey || null,
        condition: input.condition || null,
      },
      maxMessagesPerMonth: input.maxMessagesPerMonth,
      excludeAnonymized: input.excludeAnonymized,
      excludeOptedOut: input.excludeOptedOut,
      createdBy: user.id,
    })
    .returning({ id: flow.id });

  await audit({
    userId: user.id,
    action: "flow.create",
    entity: "flow",
    entityId: created.id,
    changes: input,
  });
  revalidatePath(FLOW_PATH);
}

export async function createTemplateAction(form: FormData) {
  const user = await requirePermission("flows.edit");
  const input = createTemplateSchema.parse(Object.fromEntries(form));
  const [created] = await db
    .insert(template)
    .values({ ...input, subject: input.subject || null, createdBy: user.id })
    .returning({ id: template.id });

  await audit({
    userId: user.id,
    action: "flow_template.create",
    entity: "template",
    entityId: created.id,
    changes: input,
  });
  revalidatePath(FLOW_PATH);
}

export async function addFlowStepAction(form: FormData) {
  const user = await requirePermission("flows.edit");
  const values = Object.fromEntries(form);
  const input = addStepSchema.parse({
    ...values,
    templateId: values.templateId ? String(values.templateId) : undefined,
  });

  const existing = await db
    .select({ id: flowStep.id })
    .from(flowStep)
    .where(eq(flowStep.flowId, input.flowId));
  await db.insert(flowStep).values({
    flowId: input.flowId,
    position: existing.length,
    type: input.type,
    templateId: input.templateId || null,
    subject: input.subject || null,
    body: input.body || null,
    delayDays: input.delayDays,
  });

  await audit({
    userId: user.id,
    action: "flow_step.create",
    entity: "flow",
    entityId: input.flowId,
    changes: input,
  });
  revalidatePath(FLOW_PATH);
}

export async function setFlowStatusAction(flowId: string, status: "draft" | "active" | "paused") {
  const user = await requirePermission("flows.edit");
  await db.update(flow).set({ status, updatedAt: new Date() }).where(eq(flow.id, flowId));
  await audit({
    userId: user.id,
    action: "flow.status",
    entity: "flow",
    entityId: flowId,
    changes: { status },
  });
  revalidatePath(FLOW_PATH);
}

export async function setConsentAction(
  supporterId: string,
  channel: "email" | "whatsapp",
  status: "opted_in" | "opted_out" | "pending",
) {
  const user = await requirePermission("flows.edit");
  await db
    .insert(consent)
    .values({ supporterId, channel, status, source: "manual", updatedBy: user.id })
    .onConflictDoUpdate({
      target: [consent.supporterId, consent.channel],
      set: { status, source: "manual", updatedBy: user.id, updatedAt: new Date() },
    });
  await audit({
    userId: user.id,
    action: "consent.update",
    entity: "supporter",
    entityId: supporterId,
    changes: { channel, status },
  });
  revalidatePath(FLOW_PATH);
}

export async function approveMessageAction(messageId: string) {
  const user = await requirePermission("messages.approve");
  await approveQueuedMessage(messageId, user.id);
  await audit({
    userId: user.id,
    action: "message.approve",
    entity: "message",
    entityId: messageId,
  });
  revalidatePath(FLOW_PATH);
}

export interface FlowTestState {
  ok?: boolean;
  recipient?: string;
  error?: string;
}

/** „Trimite test”: primul mesaj al fluxului către un susținător ales (în Mailpit în modul test). */
export async function sendFlowTestAction(_prev: FlowTestState, form: FormData): Promise<FlowTestState> {
  const user = await requirePermission("flows.edit");
  const flowId = String(form.get("flowId") ?? "");
  const supporterId = String(form.get("supporterId") ?? "");
  if (!flowId || !supporterId) return { error: "missing" };
  try {
    const r = await sendFlowTest(flowId, supporterId);
    await audit({ userId: user.id, action: "flow.test", entity: "flow", entityId: flowId, changes: { supporterId } });
    revalidatePath(FLOW_PATH);
    return { ok: true, recipient: r.recipient };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "failed" };
  }
}

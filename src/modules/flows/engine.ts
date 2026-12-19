import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  activity,
  consent,
  donation,
  flow,
  flowRun,
  flowStep,
  message,
  supporter,
  template,
} from "@/db/schema";
import { emit } from "@/lib/events";
import { getBoss } from "@/lib/queue";
import { getSetting } from "@/lib/settings";
import { personalizeMessage } from "@/modules/ai";
import { sendEmail, sendWhatsApp } from "./sending";

export type FlowContext = {
  donationId?: string;
  supporterId: string;
  kind?: "thank-you" | "impact" | "reactivation";
};

export function render(text: string, values: Record<string, string>) {
  return Object.entries(values).reduce(
    (result, [key, value]) => result.replaceAll(`{{${key}}}`, value),
    text,
  );
}

export async function supporterContext(supporterId: string, donationId?: string) {
  const person = await db.query.supporter.findFirst({
    where: eq(supporter.id, supporterId),
  });
  if (!person) return null;

  const latestDonation = donationId
    ? await db.query.donation.findFirst({ where: eq(donation.id, donationId) })
    : await db.query.donation.findFirst({
        where: eq(donation.supporterId, supporterId),
        orderBy: [desc(donation.receivedOn)],
      });

  const firstName =
    person.firstName ||
    person.displayName.split(/\s+/)[0] ||
    (person.locale === "en" ? "friend" : "draga");
  const values: Record<string, string> = {
    prenume: firstName,
    nume: person.displayName,
    suma: latestDonation ? formatAmount(latestDonation.amount) : "",
    moneda: latestDonation?.currency ?? "RON",
    data_donatiei: latestDonation?.receivedOn
      ? latestDonation.receivedOn.split("-").reverse().join(".")
      : "",
    proiect: latestDonation?.project ?? "",
  };
  return { person, latestDonation, values };
}

async function hasConsent(supporterId: string, channel: "email" | "whatsapp") {
  const row = await db.query.consent.findFirst({
    where: and(eq(consent.supporterId, supporterId), eq(consent.channel, channel)),
  });
  return row?.status === "opted_in";
}

async function frequencyAllowed(supporterId: string, flowId: string) {
  const selectedFlow = await db.query.flow.findFirst({ where: eq(flow.id, flowId) });
  if (!selectedFlow) return false;

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const sentCount = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(message)
    .where(
      and(
        eq(message.supporterId, supporterId),
        gte(message.createdAt, monthStart),
        inArray(message.status, ["sent", "delivered", "opened", "replied"]),
      ),
    );

  if ((sentCount[0]?.count ?? 0) >= selectedFlow.maxMessagesPerMonth) return false;

  const activeRuns = await db
    .select({ id: flowRun.id })
    .from(flowRun)
    .where(and(eq(flowRun.supporterId, supporterId), eq(flowRun.status, "running")));
  return activeRuns.length === 0;
}

async function quietHoursAllowed() {
  const settings = await getSetting("flows.quiet_hours", {
    start: 21,
    end: 8,
  });
  const hour = new Date().getHours();
  if (settings.start > settings.end) return hour >= settings.end && hour < settings.start;
  return hour < settings.start || hour >= settings.end;
}

export async function startFlow(
  context: FlowContext,
  trigger:
    | "donation.created"
    | "objective.reached"
    | "supporter.inactive"
    | "manual",
) {
  const baseContext = await supporterContext(context.supporterId, context.donationId);
  if (!baseContext) return;
  if (baseContext.person.anonymizedAt) return;
  if (context.kind === "reactivation") {
    const lastActivity = await db.query.activity.findFirst({
      where: eq(activity.supporterId, context.supporterId),
      orderBy: [desc(activity.occurredAt)],
    });
    const lastDonation = baseContext.latestDonation;
    const cutoff = Date.now() - 180 * 86400000;
    const activityTime = lastActivity?.occurredAt.getTime() ?? 0;
    const donationTime = lastDonation
      ? new Date(`${lastDonation.receivedOn}T00:00:00Z`).getTime()
      : 0;
    if (Math.max(activityTime, donationTime) > cutoff) return;
  }

  const candidates = await db
    .select()
    .from(flow)
    .where(and(eq(flow.status, "active"), eq(flow.triggerType, trigger)));

  for (const selectedFlow of candidates) {
    if (!(await frequencyAllowed(context.supporterId, selectedFlow.id))) continue;
    if (context.kind === "thank-you" && selectedFlow.triggerType !== "donation.created") continue;

    const [run] = await db
      .insert(flowRun)
      .values({
        flowId: selectedFlow.id,
        supporterId: context.supporterId,
        status: "running",
        currentStep: 0,
        nextRunAt: new Date(),
        context,
        startedAt: new Date(),
      })
      .returning();

    await processFlowRun(run.id);
  }
}

export async function processFlowRun(runId: string) {
  const run = await db.query.flowRun.findFirst({ where: eq(flowRun.id, runId) });
  if (!run || !run.supporterId || !["pending", "running"].includes(run.status)) return;

  const selectedFlow = await db.query.flow.findFirst({ where: eq(flow.id, run.flowId) });
  if (!selectedFlow || selectedFlow.status !== "active") return;
  if (!(await quietHoursAllowed())) {
    const tomorrow = new Date();
    tomorrow.setHours(8, 0, 0, 0);
    if (tomorrow <= new Date()) tomorrow.setDate(tomorrow.getDate() + 1);
    await db.update(flowRun).set({ nextRunAt: tomorrow }).where(eq(flowRun.id, runId));
    const boss = await getBoss();
    await boss.send("flows.process-run", { runId }, { startAfter: tomorrow });
    return;
  }

  const steps = await db
    .select()
    .from(flowStep)
    .where(eq(flowStep.flowId, run.flowId))
    .orderBy(flowStep.position);
  const step = steps[run.currentStep];
  if (!step) {
    await db
      .update(flowRun)
      .set({ status: "completed", completedAt: new Date() })
      .where(eq(flowRun.id, runId));
    return;
  }

  if (step.type === "delay") {
    await db
      .update(flowRun)
      .set({ currentStep: run.currentStep + 1, nextRunAt: new Date(Date.now() + step.delayDays * 86400000) })
      .where(eq(flowRun.id, runId));
    const boss = await getBoss();
    await boss.send(
      "flows.process-run",
      { runId },
      { startAfter: new Date(Date.now() + step.delayDays * 86400000) },
    );
    return;
  }

  if (step.type === "condition") {
    const context = run.context as FlowContext;
    if (context.donationId) {
      const hasNewDonation = await db.query.donation.findFirst({
        where: eq(donation.supporterId, context.supporterId),
        orderBy: [desc(donation.receivedOn)],
      });
      if (hasNewDonation?.id !== context.donationId) {
        await db
          .update(flowRun)
          .set({ status: "cancelled", completedAt: new Date() })
          .where(eq(flowRun.id, runId));
        return;
      }
    }
  }

  if (step.type === "create_task") {
    await db
      .update(flowRun)
      .set({ currentStep: run.currentStep + 1, nextRunAt: new Date() })
      .where(eq(flowRun.id, runId));
    await processFlowRun(runId);
    return;
  }

  if (step.type === "email" || step.type === "whatsapp") {
    const person = await supporterContext(run.supporterId, (run.context as FlowContext).donationId);
    if (!person) return;
    const channel = step.type;
    if (!(await hasConsent(run.supporterId, channel))) {
      await db
        .update(flowRun)
        .set({ status: "cancelled", completedAt: new Date() })
        .where(eq(flowRun.id, runId));
      return;
    }

    let body = step.body ?? "";
    let subject = step.subject ?? "";
    if (step.templateId) {
      const selectedTemplate = await db.query.template.findFirst({
        where: eq(template.id, step.templateId),
      });
      if (selectedTemplate) {
        body = selectedTemplate.body;
        subject = selectedTemplate.subject ?? subject;
      }
    }
    body = render(body, person.values);
    subject = render(subject, person.values);

    const useAi = await getSetting("flows.use_ai", false);
    if (useAi) {
      body = await personalizeMessage({
        template: body,
        supporterSummary: `${person.person.displayName}; ultima donație: ${person.latestDonation?.amount ?? "necunoscută"} ${person.latestDonation?.currency ?? "RON"}`,
        locale: person.person.locale === "en" ? "en" : "ro",
      });
    }

    const recipient =
      channel === "email"
        ? person.person.email
        : person.person.phone;
    if (!recipient) {
      await db
        .update(flowRun)
        .set({ status: "cancelled", completedAt: new Date() })
        .where(eq(flowRun.id, runId));
      return;
    }

    const requireApproval = await getSetting("flows.require_approval", true);
    const [queuedMessage] = await db
      .insert(message)
      .values({
        flowRunId: runId,
        supporterId: run.supporterId,
        channel,
        recipient,
        subject: channel === "email" ? subject : null,
        body,
        status: requireApproval ? "pending_approval" : "pending",
      })
      .returning();

    if (!requireApproval) await sendQueuedMessage(queuedMessage.id);
  }
}

export async function sendQueuedMessage(messageId: string) {
  const queued = await db.query.message.findFirst({ where: eq(message.id, messageId) });
  if (!queued || queued.status === "sent" || queued.status === "delivered") return;

  const unsubscribe = `${process.env.BETTER_AUTH_URL ?? "http://localhost:3000"}/api/webhooks/unsubscribe/${queued.supporterId}`;
  const bodyWithFooter =
    queued.channel === "email"
      ? `${queued.body}\n\n<a href="${unsubscribe}">Dezabonare / Unsubscribe</a>`
      : queued.body;

  try {
    let providerMessageId: string | null = null;
    if (queued.channel === "email") {
      providerMessageId = await sendEmail({
        to: queued.recipient,
        subject: queued.subject ?? "",
        text: bodyWithFooter,
      });
    } else {
      providerMessageId = await sendWhatsApp({
        to: queued.recipient,
        body: bodyWithFooter,
      });
    }

    await db
      .update(message)
      .set({
        status: "sent",
        providerMessageId,
        sentAt: new Date(),
        error: null,
      })
      .where(eq(message.id, messageId));

    await db.insert(activity).values({
      supporterId: queued.supporterId,
      type: queued.channel === "email" ? "automated_message" : "whatsapp",
      summary: queued.channel === "email" ? "Mesaj automat trimis prin email" : "Mesaj automat trimis prin WhatsApp",
      body: queued.body,
      source: queued.flowRunId ? `flow:${queued.flowRunId}` : null,
    });
    await emit("message.sent", {
      messageId: queued.id,
      supporterId: queued.supporterId,
      channel: queued.channel,
    });

    if (queued.flowRunId) {
      const run = await db.query.flowRun.findFirst({ where: eq(flowRun.id, queued.flowRunId) });
      if (run) {
        await db
          .update(flowRun)
          .set({ currentStep: run.currentStep + 1, nextRunAt: new Date() })
          .where(eq(flowRun.id, run.id));
        await processFlowRun(run.id);
      }
    }
  } catch (error) {
    await db
      .update(message)
      .set({ status: "failed", error: error instanceof Error ? error.message : "Unknown error" })
      .where(eq(message.id, messageId));
  }
}

export async function approveQueuedMessage(messageId: string, userId: string) {
  await db
    .update(message)
    .set({ status: "pending", approvedBy: userId, approvedAt: new Date() })
    .where(and(eq(message.id, messageId), eq(message.status, "pending_approval")));
  await sendQueuedMessage(messageId);
}

/**
 * Trimite acum primul mesaj al unui flux către un susținător ales, ca test
 * (în modul test ajunge în Mailpit). Nu pornește fluxul și nu ține cont de limite.
 */
export async function sendFlowTest(flowId: string, supporterId: string) {
  const steps = await db
    .select()
    .from(flowStep)
    .where(eq(flowStep.flowId, flowId))
    .orderBy(flowStep.position);
  const step = steps.find((s) => s.type === "email" || s.type === "whatsapp");
  if (!step) throw new Error("Fluxul nu are încă un pas de email sau WhatsApp");
  const ctx = await supporterContext(supporterId);
  if (!ctx) throw new Error("Susținător inexistent");
  let body = step.body ?? "";
  let subject = step.subject ?? "";
  if (step.templateId) {
    const t = await db.query.template.findFirst({ where: eq(template.id, step.templateId) });
    if (t) {
      body = t.body;
      subject = t.subject ?? subject;
    }
  }
  const channel = step.type === "whatsapp" ? "whatsapp" : "email";
  const recipient = channel === "email" ? ctx.person.email : ctx.person.phone;
  if (!recipient) throw new Error("Susținătorul nu are email / telefon");
  const [queued] = await db
    .insert(message)
    .values({
      supporterId,
      channel,
      recipient,
      subject: channel === "email" ? `[TEST] ${render(subject, ctx.values)}` : null,
      body: render(body, ctx.values),
      status: "pending",
    })
    .returning();
  await sendQueuedMessage(queued.id);
  const sent = await db.query.message.findFirst({ where: eq(message.id, queued.id) });
  if (sent?.status === "failed") throw new Error(sent.error ?? "Trimiterea a eșuat");
  return { recipient, subject: queued.subject, body: queued.body };
}

/** 250.00 → „250”, 1234.5 → „1.234,50” (format românesc, fără zecimale inutile). */
function formatAmount(value: string | number) {
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  return new Intl.NumberFormat("ro-RO", {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(n);
}

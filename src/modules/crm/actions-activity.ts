"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activity, donation, supporter } from "@/db/schema";
import { audit } from "@/lib/audit";
import { COMMON_CURRENCIES } from "@/lib/currency";
import { emit } from "@/lib/events";
import { syncBnrRates, toBaseCurrency } from "@/lib/exchange-rates";
import { requirePermission } from "@/lib/session";
import { isIsoDate, isoDayToDate, todayIso } from "./dates";
import type { ActionState } from "./types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}
function nullableText(fd: FormData, key: string, max = 2000): string | null {
  const v = text(fd, key);
  if (!v) return null;
  return v.slice(0, max);
}

const activitySchema = z.object({
  supporterId: z.string().regex(UUID_RE),
  type: z.enum(["call", "email", "meeting", "note"]),
  summary: z.string().trim().min(1).max(300),
  body: z.string().trim().max(5000).nullable(),
  occurredAt: z.string().trim().optional(),
});

export async function logActivityAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const me = await requirePermission("supporters.edit");
  const parsed = activitySchema.safeParse({
    supporterId: text(formData, "supporterId"),
    type: text(formData, "type") || "note",
    summary: text(formData, "summary"),
    body: nullableText(formData, "body", 5000),
    occurredAt: text(formData, "occurredAt"),
  });
  if (!parsed.success) return { error: "invalid_input" };
  const data = parsed.data;

  let occurredAt = new Date();
  if (data.occurredAt) {
    const parsedDate = new Date(data.occurredAt);
    if (Number.isNaN(parsedDate.getTime())) return { error: "invalid_date" };
    occurredAt = parsedDate;
  }

  const [sup] = await db
    .select({
      id: supporter.id,
      anonymizedAt: supporter.anonymizedAt,
      lastContactAt: supporter.lastContactAt,
    })
    .from(supporter)
    .where(eq(supporter.id, data.supporterId))
    .limit(1);
  if (!sup) return { error: "not_found" };
  if (sup.anonymizedAt) return { error: "already_anonymized" };

  const [created] = await db
    .insert(activity)
    .values({
      supporterId: data.supporterId,
      type: data.type,
      summary: data.summary,
      body: data.body,
      occurredAt,
      userId: me.id,
    })
    .returning({ id: activity.id });

  const nextContact =
    sup.lastContactAt && sup.lastContactAt > occurredAt ? sup.lastContactAt : occurredAt;
  await db
    .update(supporter)
    .set({ lastContactAt: nextContact, updatedAt: new Date() })
    .where(eq(supporter.id, data.supporterId));

  await audit({
    userId: me.id,
    action: "activity.create",
    entity: "activity",
    entityId: created.id,
    changes: { supporterId: data.supporterId, type: data.type },
  });
  await emit(
    "activity.logged",
    { activityId: created.id, supporterId: data.supporterId, type: data.type },
    me.id,
  );
  revalidatePath("/supporters");
  revalidatePath(`/supporters/${data.supporterId}`);
  revalidatePath("/");
  return { ok: true };
}

const donationSchema = z.object({
  supporterId: z.string().regex(UUID_RE),
  amount: z.number().finite().positive().max(1_000_000_000_000),
  currency: z.enum(COMMON_CURRENCIES),
  receivedOn: z.string().refine(isIsoDate),
  method: z.enum(["transfer", "card", "cash", "redirect_3_5"]),
  kind: z.enum(["one_time", "recurring", "in_memoriam"]),
  project: z.string().trim().max(300).nullable(),
});

export async function addDonationAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const me = await requirePermission("donations.edit");
  const parsed = donationSchema.safeParse({
    supporterId: text(formData, "supporterId"),
    amount: Number(text(formData, "amount").replace(",", ".")),
    currency: text(formData, "currency").toUpperCase(),
    receivedOn: text(formData, "receivedOn"),
    method: text(formData, "method") || "transfer",
    kind: text(formData, "kind") || "one_time",
    project: nullableText(formData, "project", 300),
  });
  if (!parsed.success) return { error: "invalid_input" };
  const data = parsed.data;

  const [sup] = await db
    .select({
      id: supporter.id,
      anonymizedAt: supporter.anonymizedAt,
      lastContactAt: supporter.lastContactAt,
    })
    .from(supporter)
    .where(eq(supporter.id, data.supporterId))
    .limit(1);
  if (!sup) return { error: "not_found" };
  if (sup.anonymizedAt) return { error: "already_anonymized" };

  let rate;
  try {
    rate = await toBaseCurrency(data.amount, data.currency, data.receivedOn);
  } catch {
    try {
      await syncBnrRates();
      rate = await toBaseCurrency(data.amount, data.currency, data.receivedOn);
    } catch {
      return { error: "rate_missing" };
    }
  }

  const amountStr = data.amount.toFixed(2);
  const amountBaseStr = rate.amountBase.toFixed(2);

  const [created] = await db
    .insert(donation)
    .values({
      supporterId: data.supporterId,
      amount: amountStr,
      currency: data.currency,
      amountBase: amountBaseStr,
      baseCurrency: rate.baseCurrency,
      exchangeRate: rate.rate.toFixed(6),
      receivedOn: data.receivedOn,
      project: data.project,
      kind: data.kind,
      method: data.method,
      createdBy: me.id,
    })
    .returning({ id: donation.id });

  const occurredAt =
    data.receivedOn === todayIso() ? new Date() : isoDayToDate(data.receivedOn, { endOfDay: true });

  await db.insert(activity).values({
    supporterId: data.supporterId,
    type: "donation",
    summary: `${amountStr} ${data.currency} → ${amountBaseStr} ${rate.baseCurrency}`,
    body: data.project,
    occurredAt,
    userId: me.id,
    source: `donation:${created.id}`,
  });

  const nextContact =
    sup.lastContactAt && sup.lastContactAt > occurredAt ? sup.lastContactAt : occurredAt;
  await db
    .update(supporter)
    .set({ lastContactAt: nextContact, updatedAt: new Date() })
    .where(eq(supporter.id, data.supporterId));

  await audit({
    userId: me.id,
    action: "donation.create",
    entity: "donation",
    entityId: created.id,
    changes: {
      supporterId: data.supporterId,
      currency: data.currency,
      amountBase: amountBaseStr,
      method: data.method,
      receivedOn: data.receivedOn,
    },
  });
  await emit(
    "donation.created",
    {
      donationId: created.id,
      supporterId: data.supporterId,
      amount: amountStr,
      currency: data.currency,
      amountBase: amountBaseStr,
    },
    me.id,
  );
  revalidatePath("/supporters");
  revalidatePath(`/supporters/${data.supporterId}`);
  revalidatePath("/");
  return { ok: true };
}

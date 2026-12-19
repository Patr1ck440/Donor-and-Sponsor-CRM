import { NextRequest, NextResponse } from "next/server";
import { ilike } from "drizzle-orm";
import { db } from "@/db";
import { activity, supporter } from "@/db/schema";
import { emit } from "@/lib/events";

export async function POST(request: NextRequest) {
  const payload = await request.json() as {
    from?: string;
    to?: string;
    subject?: string;
    body?: string;
  };
  if (!payload.from) return NextResponse.json({ ok: true });

  const found = await db.query.supporter.findFirst({
    where: ilike(supporter.email, payload.from),
  });
  if (found) {
    await db.insert(activity).values({
      supporterId: found.id,
      type: "email",
      summary: "Email primit",
      body: payload.body ?? payload.subject ?? "",
      source: "gmail",
    });
  }
  await emit("email.received", {
    supporterId: found?.id ?? null,
    from: payload.from,
    subject: payload.subject ?? "",
  });
  return NextResponse.json({ ok: true });
}

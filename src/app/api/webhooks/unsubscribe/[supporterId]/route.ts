import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { consent } from "@/db/schema";
import { audit } from "@/lib/audit";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ supporterId: string }> },
) {
  const { supporterId } = await context.params;
  await db
    .insert(consent)
    .values([
      { supporterId, channel: "email", status: "opted_out", source: "unsubscribe_link" },
      { supporterId, channel: "whatsapp", status: "opted_out", source: "unsubscribe_link" },
    ])
    .onConflictDoUpdate({
      target: [consent.supporterId, consent.channel],
      set: { status: "opted_out", source: "unsubscribe_link", updatedAt: new Date() },
    });
  await audit({
    userId: null,
    action: "consent.unsubscribe",
    entity: "supporter",
    entityId: supporterId,
  });
  return new NextResponse(
    "<html><body><h1>Comunicările viitoare au fost dezactivate.</h1><p>Future communications have been disabled.</p></body></html>",
    { headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}

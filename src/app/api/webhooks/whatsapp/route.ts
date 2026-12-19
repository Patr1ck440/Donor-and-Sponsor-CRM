import { NextRequest, NextResponse } from "next/server";
import { eq, or } from "drizzle-orm";
import { db } from "@/db";
import { activity, message, supporter } from "@/db/schema";
import { emit } from "@/lib/events";
import { getSetting } from "@/lib/settings";

export async function GET(request: NextRequest) {
  const verifyToken = request.nextUrl.searchParams.get("hub.verify_token");
  const challenge = request.nextUrl.searchParams.get("hub.challenge");
  const configured = await getSetting<{ verifyToken?: string }>("integrations.whatsapp", {});
  if (verifyToken === configured.verifyToken) {
    return new NextResponse(challenge ?? "", { status: 200 });
  }
  return NextResponse.json({ error: "Invalid verification token" }, { status: 403 });
}

export async function POST(request: NextRequest) {
  const payload = await request.json();

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const statuses = change.value?.statuses ?? [];
      for (const status of statuses) {
        const externalId = status.id as string | undefined;
        if (!externalId) continue;
        const nextStatus =
          status.status === "delivered"
            ? "delivered"
            : status.status === "read"
              ? "opened"
              : status.status === "failed"
                ? "failed"
                : null;
        if (nextStatus) {
          await db
            .update(message)
            .set({
              status: nextStatus,
              error: status.status === "failed" ? JSON.stringify(status.errors ?? []) : null,
            })
            .where(eq(message.providerMessageId, externalId));
        }
      }

      const contacts = change.value?.contacts ?? [];
      for (const whatsappMessage of change.value?.messages ?? []) {
        const from = whatsappMessage.from as string;
        const text =
          whatsappMessage.text?.body ??
          whatsappMessage.button?.text ??
          whatsappMessage.interactive?.button_reply?.title ??
          "";
        const contact = contacts.find((item: { wa_id?: string }) => item.wa_id === from);
        const found = await db.query.supporter.findFirst({
          where: or(eq(supporter.phone, from), eq(supporter.phone, `+${from}`)),
        });

        if (found) {
          await db.insert(activity).values({
            supporterId: found.id,
            type: "whatsapp",
            summary: "Răspuns WhatsApp primit",
            body: text,
            source: `whatsapp:${whatsappMessage.id}`,
          });
        }
        await emit("whatsapp.received", {
          supporterId: found?.id ?? null,
          from: contact?.wa_id ?? from,
          text,
        });
      }
    }
  }

  return NextResponse.json({ ok: true });
}

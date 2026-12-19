import nodemailer from "nodemailer";
import { getSetting } from "@/lib/settings";

export async function sendEmail(input: { to: string; subject: string; text: string }) {
  const testMode = await getSetting("flows.test_mode", true);

  if (testMode) {
    const transporter = nodemailer.createTransport({
      url: process.env.SMTP_URL ?? "smtp://localhost:1025",
    });
    const result = await transporter.sendMail({
      from: process.env.GMAIL_FROM ?? "Hospice CRM <noreply@hospice.local>",
      to: input.to,
      subject: input.subject,
      text: input.text,
    });
    return result.messageId;
  }

  const gmail = await getSetting<{
    refreshToken?: string;
    accessToken?: string;
    from?: string;
  }>("integrations.gmail", {});
  if (!gmail.refreshToken && !gmail.accessToken) {
    throw new Error("Gmail OAuth nu este configurat");
  }

  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
      type: "OAuth2",
      user: gmail.from,
      accessToken: gmail.accessToken,
      refreshToken: gmail.refreshToken,
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    },
  });
  const result = await transporter.sendMail({
    from: gmail.from,
    to: input.to,
    subject: input.subject,
    text: input.text,
  });
  return result.messageId;
}

export async function sendWhatsApp(input: { to: string; body: string }) {
  const testMode = await getSetting("flows.test_mode", true);
  if (testMode) {
    await sendEmail({
      to: "whatsapp-test@localhost",
      subject: `[WhatsApp test] către ${input.to}`,
      text: input.body,
    });
    return `mailpit-whatsapp-${Date.now()}`;
  }

  const whatsapp = await getSetting<{
    token?: string;
    phoneNumberId?: string;
  }>("integrations.whatsapp", {});
  if (!whatsapp.token || !whatsapp.phoneNumberId) {
    throw new Error("WhatsApp Cloud API nu este configurat");
  }

  const response = await fetch(
    `https://graph.facebook.com/v22.0/${whatsapp.phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${whatsapp.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: input.to.replace(/[^\d]/g, ""),
        type: "text",
        text: { preview_url: false, body: input.body },
      }),
    },
  );
  if (!response.ok) {
    throw new Error(`WhatsApp API: ${response.status} ${await response.text()}`);
  }
  const data = (await response.json()) as { messages?: Array<{ id: string }> };
  if (!data.messages?.[0]?.id) throw new Error("WhatsApp API nu a returnat id mesaj");
  return data.messages[0].id;
}

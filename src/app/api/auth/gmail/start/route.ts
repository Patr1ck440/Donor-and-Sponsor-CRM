import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/session";

export async function GET(request: Request) {
  await requirePermission("settings.manage");
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return NextResponse.json({ error: "GOOGLE_CLIENT_ID lipsește din .env" }, { status: 400 });
  }
  const origin = new URL(request.url).origin;
  const redirectUri = `${origin}/api/auth/gmail/callback`;
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("scope", "openid email https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly");
  return NextResponse.redirect(url);
}

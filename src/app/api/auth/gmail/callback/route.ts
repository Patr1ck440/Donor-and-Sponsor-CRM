import { NextRequest, NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { setSetting } from "@/lib/settings";
import { requirePermission } from "@/lib/session";

export async function GET(request: NextRequest) {
  const user = await requirePermission("settings.manage");
  const code = request.nextUrl.searchParams.get("code");
  if (!code) {
    return NextResponse.redirect(new URL("/settings/integrations?gmail=error", request.url));
  }
  const redirectUri = `${request.nextUrl.origin}/api/auth/gmail/callback`;
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!response.ok) {
    return NextResponse.redirect(new URL("/settings/integrations?gmail=error", request.url));
  }
  const tokens = await response.json() as {
    access_token?: string;
    refresh_token?: string;
  };
  if (!tokens.refresh_token) {
    return NextResponse.redirect(new URL("/settings/integrations?gmail=missing_refresh", request.url));
  }

  const existing = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  }).then((r) => r.json()) as { email?: string };
  await setSetting(
    "integrations.gmail",
    {
      refreshToken: tokens.refresh_token,
      accessToken: tokens.access_token,
      from: existing.email,
    },
    user.id,
  );
  await audit({
    userId: user.id,
    action: "gmail.oauth.connect",
    entity: "integration",
    entityId: "gmail",
  });
  return NextResponse.redirect(new URL("/settings/integrations?gmail=connected", request.url));
}

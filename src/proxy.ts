import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Verificare rapidă: fără cookie de sesiune → /login.
 * Verificarea reală (sesiune validă, drepturi) se face pe server cu requireUser / requirePermission.
 */
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!login|api/auth|api/webhooks|_next|favicon.ico|Documentatie-Flows-Comunicare\\.pdf$).*)",
  ],
};

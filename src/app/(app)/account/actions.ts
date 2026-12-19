"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import type { ActionResult } from "@/lib/action-result";
import { audit } from "@/lib/audit";
import { auth } from "@/lib/auth";
import { requireUser } from "@/lib/session";

export async function changePasswordAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const me = await requireUser();

  const currentPassword = String(form.get("currentPassword") ?? "");
  const newPassword = String(form.get("newPassword") ?? "");
  const confirmPassword = String(form.get("confirmPassword") ?? "");

  if (newPassword.length < 8) return { ok: false, error: "passwordTooShort" };
  if (newPassword !== confirmPassword) return { ok: false, error: "passwordMismatch" };
  if (newPassword === currentPassword) return { ok: false, error: "passwordSame" };

  try {
    await auth.api.changePassword({
      body: { currentPassword, newPassword, revokeOtherSessions: true },
      headers: await headers(),
    });
  } catch {
    return { ok: false, error: "wrongCurrentPassword" };
  }

  await audit({
    userId: me.id,
    action: "user.password_change",
    entity: "user",
    entityId: me.id,
  });
  revalidatePath("/account");
  return { ok: true };
}

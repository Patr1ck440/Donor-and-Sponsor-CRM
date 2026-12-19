"use client";
import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ActionResult } from "@/lib/action-result";
import { changePasswordAction } from "./actions";

const ERROR_KEYS = {
  wrongCurrentPassword: "account.errors.wrongCurrentPassword",
  passwordTooShort: "account.errors.passwordTooShort",
  passwordMismatch: "account.errors.passwordMismatch",
  passwordSame: "account.errors.passwordSame",
  generic: "account.errors.generic",
} as const;

function errorKey(code: string): (typeof ERROR_KEYS)[keyof typeof ERROR_KEYS] {
  return ERROR_KEYS[code as keyof typeof ERROR_KEYS] ?? ERROR_KEYS.generic;
}

export function ChangePasswordForm() {
  const t = useTranslations("settings");
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(
    changePasswordAction,
    null as ActionResult | null,
  );

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="flex max-w-sm flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="currentPassword">{t("account.currentPassword")}</Label>
        <Input
          id="currentPassword"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="newPassword">{t("account.newPassword")}</Label>
        <Input
          id="newPassword"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="confirmPassword">{t("account.confirmPassword")}</Label>
        <Input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {t("account.submit")}
        </Button>
        {state?.ok && <p className="text-sm text-muted-foreground">{t("account.success")}</p>}
        {state && !state.ok && (
          <p role="alert" className="text-sm text-destructive">
            {t(errorKey(state.error))}
          </p>
        )}
      </div>
    </form>
  );
}

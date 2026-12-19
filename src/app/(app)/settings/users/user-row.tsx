"use client";
import { useOptimistic, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ActionResult } from "@/lib/action-result";
import { PERMISSIONS, permissionMessageKey } from "@/lib/permissions";
import {
  resetPasswordAction,
  setActiveAction,
  setPermissionAction,
  setRoleAction,
} from "./actions";

export interface UserRowData {
  id: string;
  name: string;
  email: string;
  role: "admin" | "user";
  active: boolean;
  permissions: string[];
}

const ERROR_KEYS = {
  lastAdmin: "users.errors.lastAdmin",
  cannotChangeOwnRole: "users.errors.cannotChangeOwnRole",
  cannotDeactivateSelf: "users.errors.cannotDeactivateSelf",
  unknownPermission: "users.errors.unknownPermission",
  userNotFound: "users.errors.userNotFound",
  passwordTooShort: "users.errors.passwordTooShort",
  resetSelfForbidden: "users.errors.resetSelfForbidden",
  generic: "users.errors.generic",
} as const;

function errorKey(code: string): (typeof ERROR_KEYS)[keyof typeof ERROR_KEYS] {
  return ERROR_KEYS[code as keyof typeof ERROR_KEYS] ?? ERROR_KEYS.generic;
}

export function UserRow({ u, isMe }: { u: UserRowData; isMe: boolean }) {
  const t = useTranslations("settings");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetPassword, setResetPassword] = useState("");
  const [resetDone, setResetDone] = useState(false);
  // Bifa se schimbă imediat; serverul confirmă în fundal.
  const [permissions, togglePermission] = useOptimistic(
    u.permissions,
    (current, change: { permission: string; granted: boolean }) =>
      change.granted
        ? [...current, change.permission]
        : current.filter((p) => p !== change.permission),
  );
  const isAdmin = u.role === "admin";

  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      setError(null);
      const result = await fn();
      if (!result.ok) setError(result.error);
    });

  const handleReset = async () => {
    setError(null);
    setResetDone(false);
    start(async () => {
      const result = await resetPasswordAction(u.id, resetPassword);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setResetPassword("");
      setResetOpen(false);
      setResetDone(true);
    });
  };

  return (
    <div className="rounded-lg border p-4" aria-busy={pending}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-medium">
            {u.name} {isMe && <span className="text-muted-foreground">({t("users.you")})</span>}
          </div>
          <div className="text-sm text-muted-foreground">{u.email}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{isAdmin ? t("users.admin") : t("users.user")}</Badge>
          {!u.active && <Badge className="text-destructive">{t("users.deactivate")}</Badge>}
          {!isMe && (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => run(() => setRoleAction(u.id, isAdmin ? "user" : "admin"))}
              >
                {isAdmin ? t("users.makeUser") : t("users.makeAdmin")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => run(() => setActiveAction(u.id, !u.active))}
              >
                {u.active ? t("users.deactivate") : t("users.activate")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => {
                  setResetOpen((open) => !open);
                  setResetDone(false);
                }}
              >
                {t("users.resetPassword")}
              </Button>
            </>
          )}
        </div>
      </div>

      {resetDone && (
        <p role="status" className="mt-2 text-sm text-muted-foreground">
          {t("users.resetSuccess")}
        </p>
      )}

      {resetOpen && !isMe && (
        <form
          className="mt-3 flex flex-wrap items-end gap-2 rounded-md bg-muted/50 p-3"
          onSubmit={(event) => {
            event.preventDefault();
            void handleReset();
          }}
        >
          <div className="flex min-w-56 flex-col gap-2">
            <Label htmlFor={`reset-password-${u.id}`}>{t("users.newPassword")}</Label>
            <Input
              id={`reset-password-${u.id}`}
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={resetPassword}
              onChange={(event) => setResetPassword(event.target.value)}
            />
          </div>
          <Button type="submit" size="sm" disabled={pending}>
            {t("users.resetPassword")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => {
              setResetOpen(false);
              setResetPassword("");
            }}
          >
            {t("users.cancel")}
          </Button>
        </form>
      )}

      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {t(errorKey(error))}
        </p>
      )}

      {isAdmin ? (
        <p className="mt-3 text-sm text-muted-foreground">{t("users.adminHasAll")}</p>
      ) : (
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {PERMISSIONS.map((p) => (
            <label key={p} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-[var(--primary)]"
                checked={permissions.includes(p)}
                onChange={(e) => {
                  const granted = e.target.checked;
                  setError(null);
                  start(async () => {
                    togglePermission({ permission: p, granted });
                    const result = await setPermissionAction(u.id, p, granted);
                    if (!result.ok) setError(result.error);
                  });
                }}
              />
              {t(`permissions.${permissionMessageKey(p)}` as "permissions.ai_use")}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

"use client";
import { useOptimistic, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PERMISSIONS, permissionMessageKey } from "@/lib/permissions";
import { setActiveAction, setPermissionAction, setRoleAction } from "./actions";

export interface UserRowData {
  id: string;
  name: string;
  email: string;
  role: "admin" | "user";
  active: boolean;
  permissions: string[];
}

export function UserRow({ u, isMe }: { u: UserRowData; isMe: boolean }) {
  const t = useTranslations("settings");
  const [pending, start] = useTransition();
  // Bifa se schimbă imediat; serverul confirmă în fundal.
  const [permissions, togglePermission] = useOptimistic(
    u.permissions,
    (current, change: { permission: string; granted: boolean }) =>
      change.granted
        ? [...current, change.permission]
        : current.filter((p) => p !== change.permission),
  );
  const isAdmin = u.role === "admin";

  return (
    <div className="rounded-lg border p-4" aria-busy={pending}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-medium">
            {u.name} {isMe && <span className="text-muted-foreground">({t("users.you")})</span>}
          </div>
          <div className="text-sm text-muted-foreground">{u.email}</div>
        </div>
        <div className="flex items-center gap-2">
          <Badge>{isAdmin ? t("users.admin") : t("users.user")}</Badge>
          {!u.active && <Badge className="text-destructive">{t("users.deactivate")}</Badge>}
          {!isMe && (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => start(() => setRoleAction(u.id, isAdmin ? "user" : "admin"))}
              >
                {isAdmin ? t("users.makeUser") : t("users.makeAdmin")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => start(() => setActiveAction(u.id, !u.active))}
              >
                {u.active ? t("users.deactivate") : t("users.activate")}
              </Button>
            </>
          )}
        </div>
      </div>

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
                  start(async () => {
                    togglePermission({ permission: p, granted });
                    await setPermissionAction(u.id, p, granted);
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

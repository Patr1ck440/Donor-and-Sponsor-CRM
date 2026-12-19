/**
 * Lista centrală de drepturi. Fiecare parte își adaugă cheile aici,
 * plus traducerea în messages/{ro,en}/settings.json → permissions.<cheie cu _ în loc de .>.
 *
 * Administratorul are implicit TOATE drepturile. Utilizatorul are doar ce i se acordă
 * din Setări → Utilizatori și permisiuni.
 */
export const PERMISSIONS = [
  // partea 2: CRM
  "supporters.view",
  "supporters.edit",
  "donations.view",
  "donations.edit",
  "data.import",
  "data.export",
  // partea 3: obiective, rapoarte, AI
  "objectives.view",
  "objectives.edit",
  "reports.view",
  "ai.use",
  "ai.settings",
  // partea 4: fluxuri și mesaje
  "flows.view",
  "flows.edit",
  "messages.send",
  "messages.approve",
  // partea 1: administrare
  "settings.manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];
export type Role = "admin" | "user";

/** Drepturi date automat unui utilizator nou. */
export const DEFAULT_USER_PERMISSIONS: Permission[] = [
  "supporters.view",
  "donations.view",
  "objectives.view",
  "reports.view",
  "flows.view",
];

export interface PermissionSubject {
  role: string;
  permissions: readonly string[];
}

export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}

/** `can(user, "donations.view")` — folosiți-l peste tot, în UI și pe server. */
export function can(user: PermissionSubject | null | undefined, permission: Permission): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  return user.permissions.includes(permission);
}

/** Cheia de traducere pentru o permisiune ("donations.view" → "donations_view"). */
export function permissionMessageKey(permission: Permission): string {
  return permission.replace(".", "_");
}

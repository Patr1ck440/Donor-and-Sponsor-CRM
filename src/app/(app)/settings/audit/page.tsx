import { and, asc, desc, eq, isNull, type SQL } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { db } from "@/db";
import { auditLog, user } from "@/db/schema";
import { requireAdmin } from "@/lib/session";

const LIMIT = 200;

function formatDate(date: Date, locale: string) {
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "ro-RO", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Bucharest",
  }).format(date);
}

/** Jurnal de audit (doar administrator): cine, ce acțiune, pe ce entitate, când. */
export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ user?: string; entity?: string }>;
}) {
  await requireAdmin();
  const t = await getTranslations("settings");
  const locale = await getLocale();
  const params = await searchParams;
  const userFilter = typeof params.user === "string" ? params.user : "";
  const entityFilter = typeof params.entity === "string" ? params.entity : "";

  const conditions: SQL[] = [];
  if (userFilter === "system") conditions.push(isNull(auditLog.userId));
  else if (userFilter) conditions.push(eq(auditLog.userId, userFilter));
  if (entityFilter) conditions.push(eq(auditLog.entity, entityFilter));

  const [users, entities, rows] = await Promise.all([
    db.select({ id: user.id, name: user.name, email: user.email }).from(user).orderBy(asc(user.name)),
    db
      .selectDistinct({ entity: auditLog.entity })
      .from(auditLog)
      .orderBy(asc(auditLog.entity)),
    db
      .select({
        id: auditLog.id,
        createdAt: auditLog.createdAt,
        action: auditLog.action,
        entity: auditLog.entity,
        entityId: auditLog.entityId,
        changes: auditLog.changes,
        userId: auditLog.userId,
        userName: user.name,
        userEmail: user.email,
      })
      .from(auditLog)
      .leftJoin(user, eq(auditLog.userId, user.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(auditLog.createdAt))
      .limit(LIMIT),
  ]);

  return (
    <>
      <PageHeader title={t("audit.title")} />
      <p className="mb-4 text-sm text-muted-foreground">{t("audit.description")}</p>

      <Card className="mb-4">
        <CardContent className="pt-5">
          <form method="get" className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-2">
              <label htmlFor="audit-user" className="text-sm font-medium">
                {t("audit.filterUser")}
              </label>
              <select
                id="audit-user"
                name="user"
                defaultValue={userFilter}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              >
                <option value="">{t("audit.all")}</option>
                <option value="system">{t("audit.system")}</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="audit-entity" className="text-sm font-medium">
                {t("audit.filterEntity")}
              </label>
              <select
                id="audit-entity"
                name="entity"
                defaultValue={entityFilter}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              >
                <option value="">{t("audit.all")}</option>
                {entities.map((e) => (
                  <option key={e.entity} value={e.entity}>
                    {e.entity}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" variant="outline">
              {t("audit.filter")}
            </Button>
            <a href="/settings/audit" className="text-sm text-muted-foreground underline">
              {t("audit.reset")}
            </a>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="overflow-x-auto pt-5">
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("audit.empty")}</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="py-2 pr-4 font-medium">{t("audit.when")}</th>
                  <th className="py-2 pr-4 font-medium">{t("audit.user")}</th>
                  <th className="py-2 pr-4 font-medium">{t("audit.action")}</th>
                  <th className="py-2 pr-4 font-medium">{t("audit.entity")}</th>
                  <th className="py-2 font-medium">{t("audit.details")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b align-top last:border-0">
                    <td className="whitespace-nowrap py-2 pr-4">
                      {formatDate(row.createdAt, locale)}
                    </td>
                    <td className="py-2 pr-4">
                      {row.userId ? (
                        <>
                          <div>{row.userName ?? row.userId}</div>
                          {row.userEmail && (
                            <div className="text-xs text-muted-foreground">{row.userEmail}</div>
                          )}
                        </>
                      ) : (
                        <span className="text-muted-foreground">{t("audit.system")}</span>
                      )}
                    </td>
                    <td className="py-2 pr-4 font-mono text-xs">{row.action}</td>
                    <td className="py-2 pr-4">
                      <div className="font-mono text-xs">{row.entity}</div>
                      {row.entityId && (
                        <div className="break-all font-mono text-xs text-muted-foreground">
                          {row.entityId}
                        </div>
                      )}
                    </td>
                    <td className="py-2">
                      {row.changes ? (
                        <details>
                          <summary className="cursor-pointer text-xs text-muted-foreground">
                            {t("audit.changes")}
                          </summary>
                          <pre className="mt-1 max-w-md overflow-x-auto whitespace-pre-wrap break-all rounded bg-muted p-2 text-xs">
                            {JSON.stringify(row.changes, null, 2)}
                          </pre>
                        </details>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </>
  );
}

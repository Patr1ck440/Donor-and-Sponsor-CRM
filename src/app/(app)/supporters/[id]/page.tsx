import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatMoney } from "@/lib/currency";
import { can } from "@/lib/permissions";
import { requirePermission } from "@/lib/session";
import { cn } from "@/lib/utils";
import { completeReminderAction, snoozeReminderAction } from "@/modules/crm/actions-reminders";
import { removeContactAction, removeTagAction } from "@/modules/crm/actions-supporters";
import { addDaysIso, todayIso } from "@/modules/crm/dates";
import { formatCrmDate } from "@/modules/crm/format";
import {
  getActiveUsers,
  getSupportersFilterOptions,
  getSupporterSummary,
} from "@/modules/crm/queries";
import { getSupporterRisk } from "@/modules/ai/daily-insights";
import { ActivityForm } from "./activity-form";
import { AnonymizeDialog } from "./anonymize-dialog";
import { ContactForm } from "./contact-form";
import { AddDonationDialog } from "./donation-dialog";
import { AddReminderDialog } from "./reminder-form";
import { TagForm } from "./tag-form";
import { EditSupporterDialog } from "../supporter-form-dialog";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SupporterPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePermission("supporters.view");
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();

  const t = await getTranslations("crm");
  const locale = (await getLocale()) === "en" ? "en" : "ro";
  const [summary, users, options, risk] = await Promise.all([
    getSupporterSummary(id),
    getActiveUsers(),
    getSupportersFilterOptions(),
    getSupporterRisk(id).catch(() => null),
  ]);
  if (!summary) notFound();

  const s = summary.supporter;
  const anonymized = Boolean(s.anonymizedAt);
  const canEdit = can(me, "supporters.edit");
  const canEditDonations = can(me, "donations.edit");
  const canViewDonations = can(me, "donations.view");
  const canExport = can(me, "data.export");
  const today = todayIso();

  const categories = options.categories.map((c) => ({
    id: c.id,
    name: locale === "en" ? c.nameEn : c.nameRo,
  }));
  const userOptions = users.map((u) => ({ id: u.id, name: u.name }));
  const categoryName = summary.category
    ? locale === "en"
      ? summary.category.nameEn
      : summary.category.nameRo
    : null;
  const nextReminderDate = summary.reminders[0]?.dueDate ?? null;

  const stats: Array<{ label: string; value: string }> = [
    {
      label: t("supporters.detail.totalDonated"),
      value: formatMoney(summary.totals.totalBase, summary.totals.baseCurrency, locale),
    },
    {
      label: t("supporters.detail.donationsCount"),
      value: String(summary.totals.count),
    },
    {
      label: t("supporters.detail.firstDonation"),
      value: formatCrmDate(summary.totals.firstDonationOn, locale),
    },
    {
      label: t("supporters.detail.lastDonation"),
      value: formatCrmDate(summary.totals.lastDonationOn, locale),
    },
    {
      label: t("supporters.detail.lastContact"),
      value: formatCrmDate(s.lastContactAt, locale, true),
    },
    {
      label: t("supporters.detail.nextReminder"),
      value: formatCrmDate(nextReminderDate, locale),
    },
    {
      label: t("supporters.detail.owner"),
      value: summary.ownerName ?? t("supporters.detail.noOwner"),
    },
    {
      label: t("supporters.detail.createdAt"),
      value: formatCrmDate(s.createdAt, locale),
    },
  ];

  return (
    <>
      <div className="mb-4">
        <Link href="/supporters" className="text-sm text-muted-foreground hover:underline">
          ← {t("supporters.detail.back")}
        </Link>
      </div>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{s.displayName}</h1>
            <Badge>{t(`supporters.types.${s.type}`)}</Badge>
            {categoryName && <Badge className="font-normal">{categoryName}</Badge>}
            {anonymized && (
              <Badge className="text-muted-foreground">{t("supporters.anonymized")}</Badge>
            )}
          </div>
          <div className="text-sm text-muted-foreground">
            {[s.email, s.phone, s.city].filter(Boolean).join(" · ") || t("supporters.none")}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && !anonymized && (
            <EditSupporterDialog
              supporter={{
                id: s.id,
                type: s.type,
                displayName: s.displayName,
                firstName: s.firstName,
                lastName: s.lastName,
                email: s.email,
                phone: s.phone,
                city: s.city,
                locale: s.locale,
                categoryId: s.categoryId,
                ownerId: s.ownerId,
                notes: s.notes,
              }}
              categories={categories}
              users={userOptions}
            />
          )}
          {canEditDonations && !anonymized && (
            <AddDonationDialog supporterId={s.id} defaultDate={today} />
          )}
        </div>
      </div>

      {anonymized && (
        <div className="mb-6 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          {t("supporters.detail.anonymizedNotice")}
        </div>
      )}

      {risk && !anonymized && risk.riskScore >= 30 && (
        <div
          className={cn(
            "reveal mb-6 flex flex-col gap-2 rounded-xl border p-4 sm:flex-row sm:items-start sm:gap-4",
            risk.riskScore >= 60
              ? "border-destructive/30 bg-destructive/5"
              : "border-warm/40 bg-warm/10",
          )}
          role="note"
          data-tour="risk"
        >
          <div className="flex shrink-0 items-center gap-2">
            <span
              className={cn(
                "pulse-soft inline-block size-2.5 rounded-full",
                risk.riskScore >= 60 ? "bg-destructive" : "bg-warm",
              )}
              aria-hidden
            />
            <span className="text-sm font-semibold">
              {t(risk.riskScore >= 60 ? "supporters.risk.high" : "supporters.risk.medium", {
                score: risk.riskScore,
              })}
            </span>
          </div>
          <div className="text-sm">
            <p>{locale === "en" ? risk.reasonEn : risk.reasonRo}</p>
            <p className="mt-1 text-muted-foreground">
              <span className="font-medium text-foreground">{t("supporters.risk.next")}:</span>{" "}
              {locale === "en" ? risk.nextActionEn : risk.nextActionRo}
            </p>
          </div>
        </div>
      )}

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((st) => (
          <Card key={st.label}>
            <CardContent className="py-4">
              <div className="text-xs text-muted-foreground">{st.label}</div>
              <div className="mt-1 text-lg font-semibold">{st.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="flex flex-col gap-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("supporters.detail.data")}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <span className="text-muted-foreground">{t("supporters.detail.email")}: </span>
                {s.email ?? t("supporters.none")}
              </div>
              <div>
                <span className="text-muted-foreground">{t("supporters.detail.phone")}: </span>
                {s.phone ?? t("supporters.none")}
              </div>
              <div>
                <span className="text-muted-foreground">{t("supporters.detail.city")}: </span>
                {s.city ?? t("supporters.none")}
              </div>
              <div>
                <span className="text-muted-foreground">{t("supporters.detail.locale")}: </span>
                {s.locale === "en" ? t("supporters.form.localeEn") : t("supporters.form.localeRo")}
              </div>
              <div className="sm:col-span-2">
                <span className="text-muted-foreground">{t("supporters.detail.notes")}: </span>
                <span className="whitespace-pre-line">{s.notes || t("supporters.none")}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("supporters.detail.contacts")}</CardTitle>
            </CardHeader>
            <CardContent>
              {summary.contacts.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("supporters.detail.noContacts")}</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {summary.contacts.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
                    >
                      <div>
                        <div className="font-medium">
                          {c.name}
                          {c.role && (
                            <span className="font-normal text-muted-foreground"> — {c.role}</span>
                          )}
                        </div>
                        <div className="text-muted-foreground">
                          {[c.email, c.phone].filter(Boolean).join(" · ") || t("supporters.none")}
                        </div>
                      </div>
                      {canEdit && !anonymized && (
                        <form action={removeContactAction}>
                          <input type="hidden" name="supporterId" value={s.id} />
                          <input type="hidden" name="contactId" value={c.id} />
                          <Button type="submit" size="sm" variant="ghost">
                            {t("supporters.detail.remove")}
                          </Button>
                        </form>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {canEdit && !anonymized && <ContactForm supporterId={s.id} />}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("supporters.detail.tags")}</CardTitle>
            </CardHeader>
            <CardContent>
              {summary.tags.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("supporters.detail.noTags")}</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {summary.tags.map((tg) => (
                    <span
                      key={tg.id}
                      className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs"
                    >
                      <span title={t(`supporters.tagGroups.${tg.group}`)}>{tg.name}</span>
                      {canEdit && !anonymized && (
                        <form action={removeTagAction}>
                          <input type="hidden" name="supporterId" value={s.id} />
                          <input type="hidden" name="tagId" value={tg.id} />
                          <button
                            type="submit"
                            aria-label={t("supporters.detail.remove")}
                            title={t("supporters.detail.remove")}
                            className="text-muted-foreground hover:text-destructive"
                          >
                            ✕
                          </button>
                        </form>
                      )}
                    </span>
                  ))}
                </div>
              )}
              {canEdit && !anonymized && <TagForm supporterId={s.id} />}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("supporters.detail.donations")}</CardTitle>
            </CardHeader>
            <CardContent>
              {!canViewDonations ? (
                <p className="text-sm text-muted-foreground">
                  {t("supporters.detail.donationsHidden")}
                </p>
              ) : summary.donations.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("supporters.detail.noDonations")}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("supporters.detail.donationDate")}</TableHead>
                        <TableHead>{t("supporters.detail.amount")}</TableHead>
                        <TableHead>
                          {t("supporters.detail.amountBase", {
                            currency: summary.totals.baseCurrency,
                          })}
                        </TableHead>
                        <TableHead>{t("supporters.detail.method")}</TableHead>
                        <TableHead>{t("supporters.detail.kind")}</TableHead>
                        <TableHead>{t("supporters.detail.project")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {summary.donations.map((d) => (
                        <TableRow key={d.id}>
                          <TableCell>{formatCrmDate(d.receivedOn, locale)}</TableCell>
                          <TableCell className="tabular-nums">
                            {formatMoney(d.amount, d.currency, locale)}
                          </TableCell>
                          <TableCell className="tabular-nums">
                            {formatMoney(d.amountBase, d.baseCurrency, locale)}
                          </TableCell>
                          <TableCell>{t(`methods.${d.method}` as "methods.transfer")}</TableCell>
                          <TableCell>{t(`kinds.${d.kind}` as "kinds.one_time")}</TableCell>
                          <TableCell>{d.project ?? t("supporters.none")}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("supporters.detail.timeline")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {summary.activities.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("supporters.detail.noActivity")}</p>
              ) : (
                <ol className="flex flex-col gap-3 border-l pl-4">
                  {summary.activities.map((a) => (
                    <li key={a.id} className="relative">
                      <span className="absolute top-1.5 -left-[21px] size-2 rounded-full bg-primary" />
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <Badge className="font-normal">{t(`activityTypes.${a.type}`)}</Badge>
                        <span>{formatCrmDate(a.occurredAt, locale, true)}</span>
                      </div>
                      <div className="mt-1 text-sm font-medium">{a.summary}</div>
                      {a.body && (
                        <div className="mt-1 whitespace-pre-line text-sm text-muted-foreground">
                          {a.body}
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
              )}
              {canEdit && !anonymized && <ActivityForm supporterId={s.id} />}
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base">{t("supporters.detail.reminders")}</CardTitle>
              {canEdit && !anonymized && (
                <AddReminderDialog
                  supporterId={s.id}
                  users={userOptions}
                  defaultDate={today}
                  defaultAssigneeId={s.ownerId}
                />
              )}
            </CardHeader>
            <CardContent>
              {summary.reminders.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("supporters.detail.noReminders")}
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {summary.reminders.map((r) => {
                    const reasonKey = r.reason.startsWith("rules.")
                      ? (`today.${r.reason}` as
                          "today.rules.thank_you_48h" | "today.rules.no_contact_90d")
                      : null;
                    const assignee = users.find((u) => u.id === r.assigneeId)?.name;
                    return (
                      <div key={r.id} className="rounded-md border p-3 text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{formatCrmDate(r.dueDate, locale)}</span>
                          {r.rule && <Badge className="font-normal">{t("today.auto")}</Badge>}
                          {r.status === "snoozed" && (
                            <Badge className="font-normal">{t(`reminderStatus.${r.status}`)}</Badge>
                          )}
                        </div>
                        <div className="mt-1">
                          {r.reason.startsWith("rules.") && reasonKey ? t(reasonKey) : r.reason}
                        </div>
                        {assignee && (
                          <div className="mt-1 text-xs text-muted-foreground">
                            {t("today.assignee", { name: assignee })}
                          </div>
                        )}
                        {canEdit && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <form action={completeReminderAction}>
                              <input type="hidden" name="reminderId" value={r.id} />
                              <Button type="submit" size="sm" variant="outline">
                                {t("today.markDone")}
                              </Button>
                            </form>
                            {[1, 3, 7].map((days) => (
                              <form key={days} action={snoozeReminderAction}>
                                <input type="hidden" name="reminderId" value={r.id} />
                                <input
                                  type="hidden"
                                  name="dueDate"
                                  value={addDaysIso(today, days)}
                                />
                                <Button type="submit" size="sm" variant="ghost">
                                  {t("today.snoozeShort", { days })}
                                </Button>
                              </form>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("supporters.detail.gdpr")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {canExport ? (
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`/supporters/${s.id}/export?format=json`}
                    className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                  >
                    {t("supporters.detail.gdprExportJson")}
                  </a>
                  <a
                    href={`/supporters/${s.id}/export?format=csv`}
                    className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                  >
                    {t("supporters.detail.gdprExportCsv")}
                  </a>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {t("supporters.detail.exportDenied")}
                </p>
              )}
              {canEdit && !anonymized && <AnonymizeDialog supporterId={s.id} />}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

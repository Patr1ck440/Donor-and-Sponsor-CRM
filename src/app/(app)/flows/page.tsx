import { getTranslations } from "next-intl/server";
import { asc, desc, eq, gte, sql } from "drizzle-orm";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { db } from "@/db";
import { consent, flow, flowStep, message, supporter, template } from "@/db/schema";
import { can } from "@/lib/permissions";
import { requirePermission } from "@/lib/session";
import {
  addFlowStepAction,
  createFlowAction,
  createTemplateAction,
  setFlowStatusAction,
  setConsentAction,
  approveMessageAction,
} from "./actions";

const TEMPLATE_VARIABLES = [
  "prenume",
  "nume",
  "suma",
  "moneda",
  "data_donatiei",
  "proiect",
] as const;

/** Editor și dashboard de fluxuri. Proprietar: partea 4 (issue #4). */
export default async function Page() {
  const user = await requirePermission("flows.view");
  const t = await getTranslations("flows");
  const canEdit = can(user, "flows.edit");
  const canApprove = can(user, "messages.approve");

  const [flows, templates, steps, supporters, consents, pendingMessages, dashboard] = await Promise.all([
    db.select().from(flow).orderBy(desc(flow.updatedAt)),
    db.select().from(template).orderBy(asc(template.name)),
    db.select().from(flowStep).orderBy(asc(flowStep.flowId), asc(flowStep.position)),
    db.select().from(supporter).orderBy(asc(supporter.displayName)).limit(20),
    db.select().from(consent),
    db.select().from(message).where(eq(message.status, "pending_approval")).orderBy(desc(message.createdAt)),
    db
      .select({
        status: message.status,
        count: sql<number>`count(*)::int`,
      })
      .from(message)
      .groupBy(message.status),
  ]);

  return (
    <>
      <PageHeader title={t("title")} />

      {canEdit && (
        <div className="mb-6 grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{t("createFlow")}</CardTitle>
            </CardHeader>
            <CardContent>
              <form action={createFlowAction} className="grid gap-3">
                <div className="grid gap-2">
                  <Label htmlFor="flow-name">{t("flowName")}</Label>
                  <Input id="flow-name" name="name" required />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="description">{t("description")}</Label>
                  <Input id="description" name="description" />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="trigger">{t("trigger")}</Label>
                  <select id="trigger" name="triggerType" className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                    <option value="donation.created">{t("triggers.donation")}</option>
                    <option value="objective.reached">{t("triggers.objective")}</option>
                    <option value="supporter.tag_added">{t("triggers.tag")}</option>
                    <option value="supporter.inactive">{t("triggers.inactive")}</option>
                    <option value="donation.anniversary">{t("triggers.anniversary")}</option>
                    <option value="manual">{t("triggers.manual")}</option>
                  </select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="grid gap-2">
                    <Label htmlFor="waitDays">{t("waitDays")}</Label>
                    <Input id="waitDays" name="waitDays" type="number" min="0" max="3650" defaultValue="0" required />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="maxMessages">{t("maxMessages")}</Label>
                    <Input id="maxMessages" name="maxMessagesPerMonth" type="number" min="1" max="100" defaultValue="100" required />
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="condition">{t("condition")}</Label>
                  <Input id="condition" name="condition" placeholder={t("conditionPlaceholder")} />
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="excludeAnonymized" defaultChecked />
                  {t("excludeAnonymized")}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="excludeOptedOut" defaultChecked />
                  {t("excludeOptedOut")}
                </label>
                <Button type="submit">{t("create")}</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("createTemplate")}</CardTitle>
            </CardHeader>
            <CardContent>
              <form action={createTemplateAction} className="grid gap-3">
                <div className="grid gap-2">
                  <Label htmlFor="template-name">{t("templateName")}</Label>
                  <Input id="template-name" name="name" required />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="grid gap-2">
                    <Label htmlFor="channel">{t("channel")}</Label>
                    <select id="channel" name="channel" className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                      <option value="email">Email</option>
                      <option value="whatsapp">WhatsApp</option>
                    </select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="locale">{t("language")}</Label>
                    <select id="locale" name="locale" className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                      <option value="ro">Română</option>
                      <option value="en">English</option>
                    </select>
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="subject">{t("subject")}</Label>
                  <Input id="subject" name="subject" />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="body">{t("body")}</Label>
                  <textarea id="body" name="body" required rows={5} className="rounded-md border border-input bg-background px-3 py-2 text-sm" />
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("variablesLabel")}{" "}
                  {TEMPLATE_VARIABLES.map((variable) => (
                    <code key={variable} className="mr-1 whitespace-nowrap rounded bg-muted px-1 py-0.5">
                      {"{{" + variable + "}}"}
                    </code>
                  ))}
                </p>
                <Button type="submit">{t("createTemplateButton")}</Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>{t("flowsList")}</CardTitle></CardHeader>
          <CardContent className="grid gap-3">
            {flows.length === 0 ? <p className="text-sm text-muted-foreground">{t("noFlows")}</p> : flows.map((item) => (
              <div key={item.id} className="rounded-md border p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{item.name}</p>
                    <p className="text-xs text-muted-foreground">{item.triggerType} · {item.status}</p>
                  </div>
                  {canEdit && (
                    <div className="flex gap-2">
                      {item.status !== "active" && (
                        <form action={setFlowStatusAction.bind(null, item.id, "active")}><Button size="sm" type="submit">{t("activate")}</Button></form>
                      )}
                      {item.status === "active" && (
                        <form action={setFlowStatusAction.bind(null, item.id, "paused")}><Button size="sm" variant="outline" type="submit">{t("pause")}</Button></form>
                      )}
                    </div>
                  )}
                </div>
                <p className="mt-2 text-xs">{t("maxMessages")}: {item.maxMessagesPerMonth}</p>
                {canEdit && (
                  <form action={addFlowStepAction} className="mt-3 grid gap-2 border-t pt-3">
                    <input type="hidden" name="flowId" value={item.id} />
                    <div className="grid grid-cols-2 gap-2">
                      <select name="type" className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                        <option value="email">Email</option>
                        <option value="whatsapp">WhatsApp</option>
                        <option value="delay">{t("delay")}</option>
                        <option value="condition">{t("condition")}</option>
                        <option value="create_task">{t("createTask")}</option>
                      </select>
                      <Input name="delayDays" type="number" min="0" max="3650" defaultValue="0" aria-label={t("delayDays")} />
                    </div>
                    <select name="templateId" className="h-9 rounded-md border border-input bg-background px-2 text-sm" defaultValue="">
                      <option value="">— {t("templateOptional")} —</option>
                      {templates.map((templateItem) => <option key={templateItem.id} value={templateItem.id}>{templateItem.name}</option>)}
                    </select>
                    <Input name="subject" placeholder={t("subject")} />
                    <textarea name="body" rows={3} placeholder={t("body")} className="rounded-md border border-input bg-background px-3 py-2 text-sm" />
                    <Button size="sm" type="submit" variant="outline">{t("addStep")}</Button>
                  </form>
                )}
                {steps.filter((step) => step.flowId === item.id).map((step) => (
                  <p key={step.id} className="mt-2 text-xs text-muted-foreground">• {step.position + 1}. {step.type} {step.delayDays ? `+${step.delayDays}d` : ""}</p>
                ))}
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>{t("templatesList")}</CardTitle></CardHeader>
          <CardContent className="grid gap-3">
            {templates.length === 0 ? <p className="text-sm text-muted-foreground">{t("noTemplates")}</p> : templates.map((item) => (
              <div key={item.id} className="rounded-md border p-3">
                <p className="font-medium">{item.name}</p>
                <p className="text-xs text-muted-foreground">{item.channel} · {item.locale}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm">{item.body}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {canEdit && supporters.length > 0 && (
        <Card className="mt-6">
          <CardHeader><CardTitle>{t("consentsTitle")}</CardTitle></CardHeader>
          <CardContent className="grid gap-3">
            {supporters.map((item) => (
              <div key={item.id} className="grid gap-3 rounded-md border p-3 lg:grid-cols-[minmax(180px,1fr)_minmax(230px,1fr)_minmax(230px,1fr)] lg:items-center">
                <p className="break-words font-medium">{item.displayName}</p>
                {(["email", "whatsapp"] as const).map((channel) => {
                  const status =
                    consents.find(
                      (consentItem) =>
                        consentItem.supporterId === item.id &&
                        consentItem.channel === channel,
                    )?.status ?? "pending";
                  const statusLabel =
                    status === "opted_in"
                      ? t("consentOptedIn")
                      : status === "opted_out"
                        ? t("consentOptedOut")
                        : t("consentPending");
                  return (
                    <div key={channel} className="grid gap-2 rounded-md bg-muted/40 p-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium capitalize">{channel}</span>
                        <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                          {statusLabel}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <form action={setConsentAction.bind(null, item.id, channel, "opted_in")}>
                          <Button size="sm" variant="outline" type="submit">{t("optIn")}</Button>
                        </form>
                        <form action={setConsentAction.bind(null, item.id, channel, "opted_out")}>
                          <Button size="sm" variant="destructive" type="submit">{t("optOut")}</Button>
                        </form>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {canApprove && pendingMessages.length > 0 && (
        <Card className="mt-6">
          <CardHeader><CardTitle>{t("approvalQueue")}</CardTitle></CardHeader>
          <CardContent className="grid gap-3">
            {pendingMessages.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-4 rounded-md border p-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{item.channel} · {item.recipient}</p>
                  {item.subject && <p className="text-sm">{item.subject}</p>}
                  <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{item.body}</p>
                </div>
                <form action={approveMessageAction.bind(null, item.id)}>
                  <Button size="sm" type="submit">{t("approve")}</Button>
                </form>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card className="mt-6">
        <CardHeader><CardTitle>{t("dashboard")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {dashboard.map((item) => (
            <div key={item.status} className="rounded-md border p-3">
              <p className="text-xs text-muted-foreground">{item.status}</p>
              <p className="text-2xl font-semibold">{item.count}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </>
  );
}

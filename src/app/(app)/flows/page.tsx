import { getTranslations } from "next-intl/server";
import { asc, desc, eq, sql } from "drizzle-orm";
import { ArrowRight, Clock, GitBranch, ListChecks, Mail, MessageCircle, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getSetting } from "@/lib/settings";
import { TestSend } from "./test-send";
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

  const [flows, templates, steps, supporters, consents, pendingMessages, dashboard] =
    await Promise.all([
      db.select().from(flow).orderBy(desc(flow.updatedAt)),
      db.select().from(template).orderBy(asc(template.name)),
      db.select().from(flowStep).orderBy(asc(flowStep.flowId), asc(flowStep.position)),
      db.select().from(supporter).orderBy(asc(supporter.displayName)).limit(300),
      db.select().from(consent),
      db
        .select()
        .from(message)
        .where(eq(message.status, "pending_approval"))
        .orderBy(desc(message.createdAt)),
      db
        .select({
          status: message.status,
          count: sql<number>`count(*)::int`,
        })
        .from(message)
        .groupBy(message.status),
    ]);

  const testMode = await getSetting("flows.test_mode", true);
  const recentMessages = await db
    .select({
      id: message.id,
      subject: message.subject,
      recipient: message.recipient,
      status: message.status,
      sentAt: message.sentAt,
      supporterName: supporter.displayName,
    })
    .from(message)
    .leftJoin(supporter, eq(supporter.id, message.supporterId))
    .orderBy(desc(message.createdAt))
    .limit(6);
  const optedIn = new Set(
    consents
      .filter((c) => c.channel === "email" && c.status === "opted_in")
      .map((c) => c.supporterId),
  );
  const testRecipients = supporters
    .filter((s) => optedIn.has(s.id) && s.email)
    .slice(0, 60)
    .map((s) => ({ id: s.id, name: s.displayName }));
  const count = (status: string) => dashboard.find((d) => d.status === status)?.count ?? 0;
  const triggerLabel = (type: string) =>
    ({
      "donation.created": t("triggers.donation"),
      "objective.reached": t("triggers.objective"),
      "supporter.tag_added": t("triggers.tag"),
      "supporter.inactive": t("triggers.inactive"),
      "donation.anniversary": t("triggers.anniversary"),
      manual: t("triggers.manual"),
    })[type] ?? type;
  const stepIcon = (type: string) =>
    type === "email"
      ? Mail
      : type === "whatsapp"
        ? MessageCircle
        : type === "delay"
          ? Clock
          : type === "condition"
            ? GitBranch
            : ListChecks;
  const stepLabel = (type: string, delayDays: number) =>
    type === "email"
      ? t("stepEmail")
      : type === "whatsapp"
        ? "WhatsApp"
        : type === "delay"
          ? t("stepWait", { days: delayDays })
          : type === "condition"
            ? t("condition")
            : t("createTask");

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />

      {testMode && (
        <div className="reveal mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warm/50 bg-warm/15 px-4 py-3 text-sm">
          <span>
            <strong className="font-semibold">{t("testModeTitle")}</strong> {t("testModeText")}
          </span>
          <a
            href="http://localhost:8025"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
          >
            {t("openMailpit")} <ArrowRight className="size-3.5" aria-hidden />
          </a>
        </div>
      )}

      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: t("statActive"), value: flows.filter((f) => f.status === "active").length },
          {
            label: t("statSent"),
            value: count("sent") + count("delivered") + count("opened") + count("replied"),
          },
          { label: t("statPending"), value: count("pending_approval") },
          { label: t("statFailed"), value: count("failed") },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent className="pt-5">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">{stat.label}</p>
              <p className="mt-1 font-display text-3xl font-semibold tabular-nums">{stat.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {canApprove && pendingMessages.length > 0 && (
        <Card className="mb-8 border-warm/60">
          <CardHeader>
            <CardTitle>{t("approvalQueue")}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            {pendingMessages.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-4 rounded-lg border p-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {item.channel} · {item.recipient}
                  </p>
                  {item.subject && <p className="text-sm">{item.subject}</p>}
                  <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                    {item.body}
                  </p>
                </div>
                <form action={approveMessageAction.bind(null, item.id)}>
                  <Button size="sm" type="submit">
                    {t("approve")}
                  </Button>
                </form>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <h2 className="mb-1 text-xl font-semibold" data-tour="flows">{t("yourFlows")}</h2>
      <p className="mb-4 text-sm text-muted-foreground">{t("yourFlowsHint")}</p>
      <div className="mb-10 grid gap-4 lg:grid-cols-2">
        {flows.length === 0 && <p className="text-sm text-muted-foreground">{t("noFlows")}</p>}
        {flows.map((item) => {
          const flowSteps = steps.filter((step) => step.flowId === item.id);
          const active = item.status === "active";
          return (
            <Card key={item.id} className={active ? "border-primary/40" : undefined}>
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <CardTitle className="text-base">{item.name}</CardTitle>
                    {item.description && (
                      <p className="mt-1 text-sm text-muted-foreground">{item.description}</p>
                    )}
                  </div>
                  <Badge
                    className={
                      active
                        ? "border-primary/30 bg-primary/10 text-primary"
                        : "text-muted-foreground"
                    }
                  >
                    {active && (
                      <span className="pulse-soft mr-1.5 inline-block size-1.5 rounded-full bg-primary" />
                    )}
                    {active
                      ? t("statusActive")
                      : item.status === "paused"
                        ? t("statusPaused")
                        : t("statusDraft")}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="grid gap-4">
                <ol className="flex flex-wrap items-center gap-1.5 text-xs" aria-label={t("steps")}>
                  <li className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 font-medium text-primary-foreground">
                    <Zap className="size-3" aria-hidden />
                    {triggerLabel(item.triggerType)}
                  </li>
                  {flowSteps.map((step) => {
                    const Icon = stepIcon(step.type);
                    return (
                      <li key={step.id} className="inline-flex items-center gap-1.5">
                        <ArrowRight className="size-3 text-muted-foreground" aria-hidden />
                        <span className="inline-flex items-center gap-1 rounded-full border bg-muted/50 px-2.5 py-1">
                          <Icon className="size-3" aria-hidden />
                          {stepLabel(step.type, step.delayDays)}
                        </span>
                      </li>
                    );
                  })}
                  {flowSteps.length === 0 && (
                    <li className="text-muted-foreground">{t("noSteps")}</li>
                  )}
                </ol>
                {canEdit && (
                  <div className="flex flex-wrap items-center gap-2 border-t pt-4">
                    {!active ? (
                      <form action={setFlowStatusAction.bind(null, item.id, "active")}>
                        <Button size="sm" type="submit">
                          {t("activate")}
                        </Button>
                      </form>
                    ) : (
                      <form action={setFlowStatusAction.bind(null, item.id, "paused")}>
                        <Button size="sm" variant="outline" type="submit">
                          {t("pause")}
                        </Button>
                      </form>
                    )}
                    <div className="min-w-[14rem] flex-1">
                      <TestSend flowId={item.id} supporters={testRecipients} />
                    </div>
                  </div>
                )}
                {canEdit && (
                  <details className="group rounded-lg border bg-muted/30 px-3 py-2 text-sm">
                    <summary className="cursor-pointer select-none font-medium text-muted-foreground group-open:text-foreground">
                      {t("addStep")}
                    </summary>
                    <form action={addFlowStepAction} className="mt-3 grid gap-2">
                      <input type="hidden" name="flowId" value={item.id} />
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          name="type"
                          aria-label={t("stepType")}
                          className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                        >
                          <option value="email">Email</option>
                          <option value="whatsapp">WhatsApp</option>
                          <option value="delay">{t("delay")}</option>
                          <option value="condition">{t("condition")}</option>
                          <option value="create_task">{t("createTask")}</option>
                        </select>
                        <Input
                          name="delayDays"
                          type="number"
                          min="0"
                          max="3650"
                          defaultValue="0"
                          aria-label={t("delayDays")}
                        />
                      </div>
                      <select
                        name="templateId"
                        aria-label={t("templateOptional")}
                        className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                        defaultValue=""
                      >
                        <option value="">— {t("templateOptional")} —</option>
                        {templates.map((templateItem) => (
                          <option key={templateItem.id} value={templateItem.id}>
                            {templateItem.name}
                          </option>
                        ))}
                      </select>
                      <Input name="subject" placeholder={t("subject")} aria-label={t("subject")} />
                      <textarea
                        name="body"
                        rows={3}
                        placeholder={t("body")}
                        aria-label={t("body")}
                        className="rounded-md border border-input bg-background px-3 py-2 text-sm"
                      />
                      <Button size="sm" type="submit" variant="outline">
                        {t("addStep")}
                      </Button>
                    </form>
                  </details>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {recentMessages.length > 0 && (
        <Card className="mb-10">
          <CardHeader>
            <CardTitle>{t("recentMessages")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {recentMessages.map((m) => (
                <li
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                >
                  <span className="min-w-0">
                    <span className="font-medium">{m.supporterName ?? m.recipient}</span>
                    <span className="text-muted-foreground"> · {m.subject ?? "WhatsApp"}</span>
                  </span>
                  <Badge
                    className={
                      m.status === "failed"
                        ? "text-destructive"
                        : m.status === "sent"
                          ? "text-primary"
                          : ""
                    }
                  >
                    {m.status}
                  </Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {canEdit && (
        <details className="group mb-6">
          <summary className="mb-4 cursor-pointer select-none text-xl font-semibold">
            {t("advanced")}
          </summary>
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
                    <select
                      id="trigger"
                      name="triggerType"
                      className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                    >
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
                      <Input
                        id="waitDays"
                        name="waitDays"
                        type="number"
                        min="0"
                        max="3650"
                        defaultValue="0"
                        required
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="maxMessages">{t("maxMessages")}</Label>
                      <Input
                        id="maxMessages"
                        name="maxMessagesPerMonth"
                        type="number"
                        min="1"
                        max="100"
                        defaultValue="100"
                        required
                      />
                    </div>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="condition">{t("condition")}</Label>
                    <Input
                      id="condition"
                      name="condition"
                      placeholder={t("conditionPlaceholder")}
                    />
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
                      <select
                        id="channel"
                        name="channel"
                        className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                      >
                        <option value="email">Email</option>
                        <option value="whatsapp">WhatsApp</option>
                      </select>
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="locale">{t("language")}</Label>
                      <select
                        id="locale"
                        name="locale"
                        className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                      >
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
                    <textarea
                      id="body"
                      name="body"
                      required
                      rows={5}
                      className="rounded-md border border-input bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t("variablesLabel")}{" "}
                    {TEMPLATE_VARIABLES.map((variable) => (
                      <code
                        key={variable}
                        className="mr-1 whitespace-nowrap rounded bg-muted px-1 py-0.5"
                      >
                        {"{{" + variable + "}}"}
                      </code>
                    ))}
                  </p>
                  <Button type="submit">{t("createTemplateButton")}</Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </details>
      )}

      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>{t("templatesList")}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            {templates.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noTemplates")}</p>
            ) : (
              templates.map((item) => (
                <div key={item.id} className="rounded-md border p-3">
                  <p className="font-medium">{item.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.channel} · {item.locale}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm">{item.body}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {canEdit && supporters.length > 0 && (
        <details className="group mt-6">
          <summary className="mb-4 cursor-pointer select-none text-xl font-semibold">
            {t("consentsTitle")}
          </summary>
          <Card>
            <CardContent className="grid max-h-[32rem] gap-3 overflow-y-auto pt-5">
              {supporters.map((item) => (
                <div
                  key={item.id}
                  className="grid gap-3 rounded-md border p-3 lg:grid-cols-[minmax(180px,1fr)_minmax(230px,1fr)_minmax(230px,1fr)] lg:items-center"
                >
                  <p className="break-words font-medium">{item.displayName}</p>
                  {(["email", "whatsapp"] as const).map((channel) => {
                    const status =
                      consents.find(
                        (consentItem) =>
                          consentItem.supporterId === item.id && consentItem.channel === channel,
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
                            <Button size="sm" variant="outline" type="submit">
                              {t("optIn")}
                            </Button>
                          </form>
                          <form action={setConsentAction.bind(null, item.id, channel, "opted_out")}>
                            <Button size="sm" variant="destructive" type="submit">
                              {t("optOut")}
                            </Button>
                          </form>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </CardContent>
          </Card>
        </details>
      )}
    </>
  );
}

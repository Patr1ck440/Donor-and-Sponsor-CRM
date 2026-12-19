"use client";
import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { ActionError } from "@/components/crm-action-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { logActivityAction } from "@/modules/crm/actions-activity";
import type { ActionState } from "@/modules/crm/types";

export function ActivityForm({ supporterId }: { supporterId: string }) {
  const t = useTranslations("crm");
  const [state, action, pending] = useActionState<ActionState, FormData>(
    logActivityAction,
    {},
  );
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3 rounded-lg border p-3">
      <input type="hidden" name="supporterId" value={supporterId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="activity-type">{t("supporters.detail.activityType")}</Label>
          <select
            id="activity-type"
            name="type"
            defaultValue="call"
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
          >
            <option value="call">{t("activityTypes.call")}</option>
            <option value="email">{t("activityTypes.email")}</option>
            <option value="meeting">{t("activityTypes.meeting")}</option>
            <option value="note">{t("activityTypes.note")}</option>
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="activity-occurredAt">{t("supporters.detail.occurredAt")}</Label>
          <Input id="activity-occurredAt" name="occurredAt" type="datetime-local" />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="activity-summary">{t("supporters.detail.activitySummary")}</Label>
        <Input id="activity-summary" name="summary" required maxLength={300} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="activity-body">{t("supporters.detail.activityBody")}</Label>
        <Textarea id="activity-body" name="body" maxLength={5000} />
      </div>
      <ActionError code={state.error} />
      <div>
        <Button type="submit" size="sm" disabled={pending}>
          {t("supporters.detail.addActivity")}
        </Button>
      </div>
    </form>
  );
}

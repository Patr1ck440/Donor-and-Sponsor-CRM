"use client";
import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { ActionError } from "@/components/crm-action-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addTagAction } from "@/modules/crm/actions-supporters";
import type { ActionState } from "@/modules/crm/types";

export function TagForm({ supporterId }: { supporterId: string }) {
  const t = useTranslations("crm");
  const [state, action, pending] = useActionState<ActionState, FormData>(
    addTagAction,
    {},
  );
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="mt-3 flex flex-col gap-3 rounded-lg border p-3">
      <input type="hidden" name="supporterId" value={supporterId} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-40 flex-1 flex-col gap-2">
          <Label htmlFor="tag-name">{t("supporters.detail.tagName")}</Label>
          <Input id="tag-name" name="name" required maxLength={80} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="tag-group">{t("supporters.detail.tagGroup")}</Label>
          <select
            id="tag-group"
            name="group"
            defaultValue="interest"
            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
          >
            <option value="industry">{t("supporters.tagGroups.industry")}</option>
            <option value="city">{t("supporters.tagGroups.city")}</option>
            <option value="interest">{t("supporters.tagGroups.interest")}</option>
          </select>
        </div>
        <Button type="submit" size="sm" disabled={pending}>
          {t("supporters.detail.addTag")}
        </Button>
      </div>
      <ActionError code={state.error} />
    </form>
  );
}

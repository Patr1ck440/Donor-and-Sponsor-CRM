"use client";
import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { ActionError } from "@/components/crm-action-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveFilterAction } from "@/modules/crm/actions-filters";
import type { ActionState, } from "@/modules/crm/types";

export function SaveFilterForm({
  q,
  type,
  categoryId,
  tagId,
  city,
  noContactMonths,
  sort,
  dir,
  pageSize,
}: {
  q: string;
  type: string;
  categoryId: string;
  tagId: string;
  city: string;
  noContactMonths: string;
  sort: string;
  dir: string;
  pageSize: string;
}) {
  const t = useTranslations("crm");
  const [state, action, pending] = useActionState<ActionState, FormData>(
    saveFilterAction,
    {},
  );
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="q" value={q} />
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="categoryId" value={categoryId} />
      <input type="hidden" name="tagId" value={tagId} />
      <input type="hidden" name="city" value={city} />
      <input type="hidden" name="noContactMonths" value={noContactMonths} />
      <input type="hidden" name="sort" value={sort} />
      <input type="hidden" name="dir" value={dir} />
      <input type="hidden" name="pageSize" value={pageSize} />
      <div className="flex flex-col gap-1">
        <Input
          name="name"
          placeholder={t("supporters.filters.saveName")}
          aria-label={t("supporters.filters.saveName")}
          required
          maxLength={120}
          className="w-56"
        />
      </div>
      <Button type="submit" variant="outline" disabled={pending}>
        {t("supporters.filters.save")}
      </Button>
      <ActionError code={state.error} />
    </form>
  );
}

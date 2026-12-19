"use client";
import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { ActionError } from "@/components/crm-action-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addContactAction } from "@/modules/crm/actions-supporters";
import type { ActionState } from "@/modules/crm/types";

export function ContactForm({ supporterId }: { supporterId: string }) {
  const t = useTranslations("crm");
  const [state, action, pending] = useActionState<ActionState, FormData>(
    addContactAction,
    {},
  );
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="mt-3 grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
      <input type="hidden" name="supporterId" value={supporterId} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="contact-name">{t("supporters.detail.contactName")}</Label>
        <Input id="contact-name" name="name" required maxLength={200} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="contact-role">{t("supporters.detail.contactRole")}</Label>
        <Input id="contact-role" name="role" maxLength={200} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="contact-email">{t("supporters.detail.email")}</Label>
        <Input id="contact-email" name="email" type="email" maxLength={320} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="contact-phone">{t("supporters.detail.phone")}</Label>
        <Input id="contact-phone" name="phone" type="tel" maxLength={80} />
      </div>
      <div className="sm:col-span-2">
        <ActionError code={state.error} />
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" size="sm" disabled={pending}>
          {t("supporters.detail.addContact")}
        </Button>
      </div>
    </form>
  );
}

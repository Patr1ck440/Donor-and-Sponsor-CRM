"use client";
import { useActionState, useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ActionError } from "@/components/crm-action-error";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { COMMON_CURRENCIES } from "@/lib/currency";
import { addDonationAction } from "@/modules/crm/actions-activity";
import type { ActionState } from "@/modules/crm/types";

function AddDonationForm({
  supporterId,
  defaultDate,
  onSuccess,
}: {
  supporterId: string;
  defaultDate: string;
  onSuccess: () => void;
}) {
  const t = useTranslations("crm");
  const [state, action, pending] = useActionState<ActionState, FormData>(
    addDonationAction,
    {},
  );
  useEffect(() => {
    if (state.ok) onSuccess();
  }, [state.ok, onSuccess]);

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="supporterId" value={supporterId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="donation-amount">{t("supporters.detail.amount")}</Label>
          <Input
            id="donation-amount"
            name="amount"
            type="number"
            min="0.01"
            step="0.01"
            required
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="donation-currency">{t("supporters.detail.currency")}</Label>
          <select
            id="donation-currency"
            name="currency"
            defaultValue="RON"
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
          >
            {COMMON_CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="donation-date">{t("supporters.detail.donationDate")}</Label>
          <Input
            id="donation-date"
            name="receivedOn"
            type="date"
            defaultValue={defaultDate}
            required
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="donation-method">{t("supporters.detail.method")}</Label>
          <select
            id="donation-method"
            name="method"
            defaultValue="transfer"
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
          >
            <option value="transfer">{t("methods.transfer")}</option>
            <option value="card">{t("methods.card")}</option>
            <option value="cash">{t("methods.cash")}</option>
            <option value="redirect_3_5">{t("methods.redirect_3_5")}</option>
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="donation-kind">{t("supporters.detail.kind")}</Label>
          <select
            id="donation-kind"
            name="kind"
            defaultValue="one_time"
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
          >
            <option value="one_time">{t("kinds.one_time")}</option>
            <option value="recurring">{t("kinds.recurring")}</option>
            <option value="in_memoriam">{t("kinds.in_memoriam")}</option>
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="donation-project">{t("supporters.detail.project")}</Label>
          <Input id="donation-project" name="project" maxLength={300} />
        </div>
      </div>
      <ActionError code={state.error} />
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {t("supporters.detail.addDonation")}
        </Button>
      </div>
    </form>
  );
}

export function AddDonationDialog({
  supporterId,
  defaultDate,
}: {
  supporterId: string;
  defaultDate: string;
}) {
  const t = useTranslations("crm");
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" data-tour="add-donation">
          {t("supporters.detail.addDonation")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("supporters.detail.addDonation")}</DialogTitle>
        </DialogHeader>
        <AddDonationForm
          supporterId={supporterId}
          defaultDate={defaultDate}
          onSuccess={close}
        />
      </DialogContent>
    </Dialog>
  );
}

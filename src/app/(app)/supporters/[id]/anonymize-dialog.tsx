"use client";
import { useActionState, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ActionError } from "@/components/crm-action-error";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { anonymizeSupporterAction } from "@/modules/crm/actions-supporters";
import type { ActionState } from "@/modules/crm/types";

function AnonymizeForm({
  supporterId,
  onSuccess,
}: {
  supporterId: string;
  onSuccess: () => void;
}) {
  const t = useTranslations("crm");
  const router = useRouter();
  const [state, action, pending] = useActionState<ActionState, FormData>(
    anonymizeSupporterAction,
    {},
  );
  useEffect(() => {
    if (state.ok) {
      router.refresh();
      onSuccess();
    }
  }, [state.ok, onSuccess, router]);

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="supporterId" value={supporterId} />
      <DialogDescription>{t("supporters.detail.anonymizeWarning")}</DialogDescription>
      <ActionError code={state.error} />
      <div className="flex justify-end">
        <Button type="submit" variant="destructive" disabled={pending}>
          {t("supporters.detail.anonymizeConfirm")}
        </Button>
      </div>
    </form>
  );
}

export function AnonymizeDialog({ supporterId }: { supporterId: string }) {
  const t = useTranslations("crm");
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="destructive" size="sm">
          {t("supporters.detail.anonymize")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("supporters.detail.anonymizeTitle")}</DialogTitle>
        </DialogHeader>
        <AnonymizeForm supporterId={supporterId} onSuccess={close} />
      </DialogContent>
    </Dialog>
  );
}

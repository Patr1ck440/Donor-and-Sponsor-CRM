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
import { createReminderAction } from "@/modules/crm/actions-reminders";
import type { ActionState } from "@/modules/crm/types";
import type { UserOption } from "../supporter-form-dialog";

function ReminderForm({
  supporterId,
  users,
  defaultDate,
  defaultAssigneeId,
  onSuccess,
}: {
  supporterId: string;
  users: UserOption[];
  defaultDate: string;
  defaultAssigneeId: string | null;
  onSuccess: () => void;
}) {
  const t = useTranslations("crm");
  const [state, action, pending] = useActionState<ActionState, FormData>(
    createReminderAction,
    {},
  );
  useEffect(() => {
    if (state.ok) onSuccess();
  }, [state.ok, onSuccess]);

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="supporterId" value={supporterId} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="reminder-due">{t("supporters.detail.reminderDate")}</Label>
        <Input
          id="reminder-due"
          name="dueDate"
          type="date"
          defaultValue={defaultDate}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="reminder-reason">{t("supporters.detail.reminderReason")}</Label>
        <Input id="reminder-reason" name="reason" required maxLength={300} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="reminder-assignee">{t("supporters.detail.assignee")}</Label>
        <select
          id="reminder-assignee"
          name="assigneeId"
          defaultValue={defaultAssigneeId ?? ""}
          className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
        >
          <option value="">{t("supporters.form.unassigned")}</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </div>
      <ActionError code={state.error} />
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {t("supporters.detail.addReminder")}
        </Button>
      </div>
    </form>
  );
}

export function AddReminderDialog({
  supporterId,
  users,
  defaultDate,
  defaultAssigneeId,
}: {
  supporterId: string;
  users: UserOption[];
  defaultDate: string;
  defaultAssigneeId: string | null;
}) {
  const t = useTranslations("crm");
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          {t("supporters.detail.addReminder")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("supporters.detail.addReminder")}</DialogTitle>
        </DialogHeader>
        <ReminderForm
          supporterId={supporterId}
          users={users}
          defaultDate={defaultDate}
          defaultAssigneeId={defaultAssigneeId}
          onSuccess={close}
        />
      </DialogContent>
    </Dialog>
  );
}

"use client";
import { useActionState } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import {
  createSupporterAction,
  updateSupporterAction,
} from "@/modules/crm/actions-supporters";
import type { ActionState } from "@/modules/crm/types";

export interface CategoryOption {
  id: string;
  name: string;
}

export interface UserOption {
  id: string;
  name: string;
}

export interface SupporterFormValues {
  id: string;
  type: "individual" | "company" | "foundation" | "partner";
  displayName: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  locale: string;
  categoryId: string | null;
  ownerId: string | null;
  notes: string | null;
}

type Mode = "create" | "edit";

function SupporterForm({
  mode,
  categories,
  users,
  values,
  defaultOwnerId,
}: {
  mode: Mode;
  categories: CategoryOption[];
  users: UserOption[];
  values?: SupporterFormValues;
  defaultOwnerId?: string;
}) {
  const t = useTranslations("crm");
  const tc = useTranslations("common");
  const [state, action, pending] = useActionState<ActionState, FormData>(
    mode === "create" ? createSupporterAction : updateSupporterAction,
    {},
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      {mode === "edit" && values && <input type="hidden" name="id" value={values.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${mode}-displayName`}>{t("supporters.form.displayName")}</Label>
          <Input
            id={`${mode}-displayName`}
            name="displayName"
            defaultValue={values?.displayName ?? ""}
            required
            maxLength={300}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${mode}-type`}>{t("supporters.form.type")}</Label>
          <select
            id={`${mode}-type`}
            name="type"
            defaultValue={values?.type ?? "individual"}
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
          >
            <option value="individual">{t("supporters.types.individual")}</option>
            <option value="company">{t("supporters.types.company")}</option>
            <option value="foundation">{t("supporters.types.foundation")}</option>
            <option value="partner">{t("supporters.types.partner")}</option>
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${mode}-firstName`}>{t("supporters.form.firstName")}</Label>
          <Input
            id={`${mode}-firstName`}
            name="firstName"
            defaultValue={values?.firstName ?? ""}
            maxLength={200}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${mode}-lastName`}>{t("supporters.form.lastName")}</Label>
          <Input
            id={`${mode}-lastName`}
            name="lastName"
            defaultValue={values?.lastName ?? ""}
            maxLength={200}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${mode}-email`}>{t("supporters.form.email")}</Label>
          <Input
            id={`${mode}-email`}
            name="email"
            type="email"
            defaultValue={values?.email ?? ""}
            maxLength={320}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${mode}-phone`}>{t("supporters.form.phone")}</Label>
          <Input
            id={`${mode}-phone`}
            name="phone"
            type="tel"
            defaultValue={values?.phone ?? ""}
            maxLength={80}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${mode}-city`}>{t("supporters.form.city")}</Label>
          <Input
            id={`${mode}-city`}
            name="city"
            defaultValue={values?.city ?? ""}
            maxLength={120}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${mode}-locale`}>{t("supporters.form.locale")}</Label>
          <select
            id={`${mode}-locale`}
            name="locale"
            defaultValue={values?.locale === "en" ? "en" : "ro"}
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
          >
            <option value="ro">{t("supporters.form.localeRo")}</option>
            <option value="en">{t("supporters.form.localeEn")}</option>
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${mode}-categoryId`}>{t("supporters.form.category")}</Label>
          <select
            id={`${mode}-categoryId`}
            name="categoryId"
            defaultValue={values?.categoryId ?? ""}
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
          >
            <option value="">{t("supporters.filters.anyCategory")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${mode}-ownerId`}>{t("supporters.form.owner")}</Label>
          <select
            id={`${mode}-ownerId`}
            name="ownerId"
            defaultValue={values ? (values.ownerId ?? "") : (defaultOwnerId ?? "")}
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
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${mode}-notes`}>{t("supporters.form.notes")}</Label>
        <Textarea
          id={`${mode}-notes`}
          name="notes"
          defaultValue={values?.notes ?? ""}
          maxLength={4000}
        />
      </div>
      <ActionError code={state.error} />
      <div className="flex justify-end gap-2">
        <Button type="submit" disabled={pending}>
          {pending
            ? tc("actions.save")
            : mode === "create"
              ? t("supporters.form.submitCreate")
              : t("supporters.form.submitEdit")}
        </Button>
      </div>
    </form>
  );
}

export function NewSupporterDialog({
  categories,
  users,
  defaultOwnerId,
}: {
  categories: CategoryOption[];
  users: UserOption[];
  defaultOwnerId?: string;
}) {
  const t = useTranslations("crm");
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button>{t("supporters.add")}</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("supporters.addTitle")}</DialogTitle>
        </DialogHeader>
        <SupporterForm
          mode="create"
          categories={categories}
          users={users}
          defaultOwnerId={defaultOwnerId}
        />
      </DialogContent>
    </Dialog>
  );
}

export function EditSupporterDialog({
  supporter,
  categories,
  users,
}: {
  supporter: SupporterFormValues;
  categories: CategoryOption[];
  users: UserOption[];
}) {
  const t = useTranslations("crm");
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">{t("supporters.edit")}</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("supporters.editTitle")}</DialogTitle>
        </DialogHeader>
        <SupporterForm
          mode="edit"
          categories={categories}
          users={users}
          values={supporter}
        />
      </DialogContent>
    </Dialog>
  );
}

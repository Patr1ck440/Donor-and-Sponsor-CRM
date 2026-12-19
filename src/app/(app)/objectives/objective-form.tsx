"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveObjectiveAction, type ObjectiveFormState } from "./actions";

export function ObjectiveForm({
  categoryId,
  categoryName,
  year,
  currency,
  initialTargetAmount,
  initialTargetSupporters,
  initialNotes,
  hasObjective,
}: {
  categoryId: string;
  categoryName: string;
  year: number;
  currency: string;
  initialTargetAmount: string;
  initialTargetSupporters: number;
  initialNotes: string;
  hasObjective: boolean;
}) {
  const t = useTranslations("objectives");
  const [state, formAction, pending] = useActionState<ObjectiveFormState, FormData>(
    saveObjectiveAction,
    {},
  );

  return (
    <details className="mt-4 rounded-md border bg-muted/30 p-3" open={!hasObjective}>
      <summary className="cursor-pointer text-sm font-medium">
        {t("setup.edit")} · {categoryName} {year}
      </summary>
      <form action={formAction} className="mt-3 grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="categoryId" value={categoryId} />
        <input type="hidden" name="year" value={year} />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`targetAmount-${categoryId}-${year}`}>
            {t("setup.targetAmount", { currency })}
          </Label>
          <Input
            id={`targetAmount-${categoryId}-${year}`}
            name="targetAmount"
            type="number"
            min="0"
            step="0.01"
            defaultValue={initialTargetAmount}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`targetSupporters-${categoryId}-${year}`}>
            {t("setup.targetSupporters")}
          </Label>
          <Input
            id={`targetSupporters-${categoryId}-${year}`}
            name="targetSupporters"
            type="number"
            min="0"
            step="1"
            defaultValue={initialTargetSupporters}
          />
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor={`notes-${categoryId}-${year}`}>{t("setup.notes")}</Label>
          <Input id={`notes-${categoryId}-${year}`} name="notes" defaultValue={initialNotes} />
        </div>
        <div className="flex items-center gap-3 sm:col-span-2">
          <Button type="submit" size="sm" disabled={pending}>
            {t("setup.save")}
          </Button>
          {state.ok && (
            <span className="text-xs text-primary" role="status">
              {t("setup.saved")}
            </span>
          )}
          {state.error && (
            <span className="text-xs text-destructive" role="alert">
              {state.error === "invalid" ? t("setup.invalid") : t("setup.error")}
            </span>
          )}
        </div>
      </form>
    </details>
  );
}

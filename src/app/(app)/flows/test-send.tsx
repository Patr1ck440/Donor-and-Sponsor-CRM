"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sendFlowTestAction, type FlowTestState } from "./actions";

/** „Trimite un test”: primul mesaj al fluxului, acum, către un susținător ales. */
export function TestSend({
  flowId,
  supporters,
}: {
  flowId: string;
  supporters: { id: string; name: string }[];
}) {
  const t = useTranslations("flows");
  const [state, action, pending] = useActionState<FlowTestState, FormData>(sendFlowTestAction, {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="flowId" value={flowId} />
      <select
        name="supporterId"
        aria-label={t("testRecipient")}
        className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm"
        defaultValue={supporters[0]?.id}
      >
        {supporters.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <Button
        type="submit"
        size="sm"
        variant="outline"
        disabled={pending || supporters.length === 0}
      >
        <Send className="size-3.5" aria-hidden />
        {pending ? t("testSending") : t("testSend")}
      </Button>
      {state.ok && (
        <p className="w-full text-xs text-primary" role="status">
          {t("testSent", { to: state.recipient ?? "" })}
        </p>
      )}
      {state.error && (
        <p className="w-full text-xs text-destructive" role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}

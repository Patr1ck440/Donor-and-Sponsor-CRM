"use client";
import { RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useBackgroundJob } from "@/hooks/use-background-job";
import { resetDemoAction } from "./demo-actions";

/** „Resetează datele demo”: al doilea click confirmă; rulează în fundal. */
export function DemoReset() {
  const t = useTranslations("settings.demo");
  const router = useRouter();
  const [armed, setArmed] = useState(false);
  const [starting, start] = useTransition();
  const job = useBackgroundJob<{ supporters: number; donations: number }>("demo.reset", {
    onDone: () => router.refresh(),
  });
  const busy = starting || job.running;
  return (
    <Card className="border-warm/50">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <p className="text-sm text-muted-foreground">{t("hint")}</p>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant={armed ? "destructive" : "outline"}
          disabled={busy}
          onClick={() => {
            if (!armed) return setArmed(true);
            setArmed(false);
            start(async () => job.track((await resetDemoAction()).jobId));
          }}
        >
          <RotateCcw className={busy ? "size-4 animate-spin" : "size-4"} aria-hidden />
          {busy ? t("running") : armed ? t("confirm") : t("button")}
        </Button>
        {armed && !busy && (
          <Button type="button" variant="ghost" onClick={() => setArmed(false)}>
            {t("cancel")}
          </Button>
        )}
        {job.status === "done" && job.result && (
          <p className="text-sm text-primary" role="status">
            {t("done", { supporters: job.result.supporters, donations: job.result.donations })}
          </p>
        )}
        {job.status === "failed" && (
          <p className="text-sm text-destructive" role="alert">
            {job.error}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

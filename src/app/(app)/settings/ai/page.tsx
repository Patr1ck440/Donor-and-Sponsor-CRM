import { desc } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/db";
import { aiCallLog } from "@/db/schema";
import {
  DEFAULT_MODELS,
  decryptSecret,
  getAiConfig,
  getSavedEncryptedApiKey,
  maskSecret,
} from "@/lib/ai";
import { requirePermission } from "@/lib/session";
import { AiSettingsForm, type ProviderKeyStatus } from "./ai-settings-form";

/** Setări AI (Ollama / cheie API). Proprietar: partea 3 (issue #3). */
export default async function Page() {
  await requirePermission("ai.settings");
  const t = await getTranslations("ai");
  const locale = (await getLocale()) === "en" ? "en" : "ro";

  const [config, savedAnthropic, savedOpenai, logs] = await Promise.all([
    getAiConfig(),
    getSavedEncryptedApiKey("anthropic"),
    getSavedEncryptedApiKey("openai"),
    db.select().from(aiCallLog).orderBy(desc(aiCallLog.createdAt)).limit(50),
  ]);

  const masked = (encrypted: string | null): string | null => {
    if (!encrypted) return null;
    try {
      return maskSecret(decryptSecret(encrypted));
    } catch {
      return "••••";
    }
  };
  const envKey = (v: string | undefined) => Boolean(v && v.trim());
  const keyStatus: Record<"anthropic" | "openai", ProviderKeyStatus> = {
    anthropic: {
      savedMasked: masked(savedAnthropic),
      fromEnv: envKey(process.env.ANTHROPIC_API_KEY),
    },
    openai: {
      savedMasked: masked(savedOpenai),
      fromEnv: envKey(process.env.OPENAI_API_KEY),
    },
  };

  const dateFmt = new Intl.DateTimeFormat(locale === "ro" ? "ro-RO" : "en-GB", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Europe/Bucharest",
  });

  return (
    <>
      <PageHeader title={t("settings.title")} />
      <p className="mb-6 text-sm text-muted-foreground">{t("settings.description")}</p>

      <div className="flex flex-col gap-6">
        <AiSettingsForm
          provider={config.provider}
          model={config.model}
          strictLocal={config.strictLocal}
          defaultModels={DEFAULT_MODELS}
          keyStatus={keyStatus}
        />

        <Card>
          <CardHeader>
            <CardTitle>{t("settings.logsTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            {logs.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("settings.logsEmpty")}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                      <th className="py-2 pr-3">{t("settings.columns.date")}</th>
                      <th className="py-2 pr-3">{t("settings.columns.provider")}</th>
                      <th className="py-2 pr-3">{t("settings.columns.model")}</th>
                      <th className="py-2 pr-3">{t("settings.columns.purpose")}</th>
                      <th className="py-2 pr-3">{t("settings.columns.external")}</th>
                      <th className="py-2 text-right">{t("settings.columns.tokens")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((log) => (
                      <tr key={log.id} className="border-b last:border-0">
                        <td className="whitespace-nowrap py-2 pr-3 text-muted-foreground">
                          {dateFmt.format(log.createdAt)}
                        </td>
                        <td className="py-2 pr-3">{log.provider}</td>
                        <td className="py-2 pr-3">{log.model}</td>
                        <td className="py-2 pr-3">{log.purpose}</td>
                        <td className="py-2 pr-3">
                          {log.external === 1 ? t("settings.yes") : t("settings.no")}
                        </td>
                        <td className="py-2 text-right">
                          {log.inputTokens ?? "–"} / {log.outputTokens ?? "–"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

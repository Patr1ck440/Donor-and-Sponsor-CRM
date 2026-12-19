"use client";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  removeApiKeyAction,
  saveAiSettingsAction,
  testAiAction,
  type AiSettingsState,
  type RemoveKeyState,
  type TestAiState,
} from "./actions";

export interface ProviderKeyStatus {
  /** Cheie salvată criptat în DB, mascată (ex. „••••abcd”). */
  savedMasked: string | null;
  /** Există cheie în .env. */
  fromEnv: boolean;
}

export function AiSettingsForm({
  provider: initialProvider,
  model: initialModel,
  strictLocal: initialStrictLocal,
  defaultModels,
  keyStatus,
}: {
  provider: "ollama" | "anthropic" | "openai";
  model: string;
  strictLocal: boolean;
  defaultModels: Record<"ollama" | "anthropic" | "openai", string>;
  keyStatus: Record<"anthropic" | "openai", ProviderKeyStatus>;
}) {
  const t = useTranslations("ai.settings");
  const [provider, setProvider] = useState(initialProvider);
  const [model, setModel] = useState(initialModel);

  const [saveState, saveAction, saving] = useActionState<AiSettingsState, FormData>(
    saveAiSettingsAction,
    {},
  );
  const [testState, testAction, testing] = useActionState<TestAiState, FormData>(testAiAction, {});
  const [removeState, removeDispatch, removing] = useActionState<RemoveKeyState, FormData>(
    removeApiKeyAction,
    {},
  );
  const onRemoveKey = () => {
    const fd = new FormData();
    fd.set("provider", provider);
    removeDispatch(fd);
  };

  const isExternal = provider !== "ollama";
  const status = isExternal ? keyStatus[provider] : null;

  const onProviderChange = (next: "ollama" | "anthropic" | "openai") => {
    setProvider(next);
    setModel(defaultModels[next]);
  };

  return (
    <div className="flex flex-col gap-6">
      <form action={saveAction}>
        <Card>
          <CardHeader>
            <CardTitle>{t("providerSection")}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ai-provider">{t("provider")}</Label>
              <select
                id="ai-provider"
                name="provider"
                value={provider}
                onChange={(e) =>
                  onProviderChange(e.target.value as "ollama" | "anthropic" | "openai")
                }
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              >
                <option value="ollama">{t("providerOllama")}</option>
                <option value="anthropic">{t("providerAnthropic")}</option>
                <option value="openai">{t("providerOpenai")}</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ai-model">{t("model")}</Label>
              <Input
                id="ai-model"
                name="model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={defaultModels[provider]}
                maxLength={120}
              />
              <span className="text-xs text-muted-foreground">{t("modelHint")}</span>
            </div>

            <div className="sm:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">{t("securitySection")}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      name="strictLocal"
                      defaultChecked={initialStrictLocal}
                      className="mt-0.5 size-4 accent-[var(--primary)]"
                    />
                    <span>
                      <span className="font-medium">{t("strictLocal")}</span>
                      <span className="block text-xs text-muted-foreground">
                        {t("strictLocalHint")}
                      </span>
                    </span>
                  </label>

                  {isExternal && status ? (
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="ai-api-key">{t("apiKey")}</Label>
                      <Input
                        id="ai-api-key"
                        name="apiKey"
                        type="password"
                        autoComplete="off"
                        placeholder={t("apiKeyPlaceholder")}
                        maxLength={400}
                      />
                      <span className="text-xs text-muted-foreground">
                        {status.savedMasked
                          ? t("apiKeySaved", { masked: status.savedMasked })
                          : status.fromEnv
                            ? t("apiKeyEnv")
                            : t("apiKeyMissing")}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t("apiKeyStoredEncrypted")}
                      </span>
                      {status.savedMasked && (
                        <div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={removing}
                            onClick={onRemoveKey}
                          >
                            {t("removeKey")}
                          </Button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">{t("apiKeyNotNeeded")}</p>
                  )}
                  {isExternal && <p className="text-xs text-muted-foreground">{t("externalNote")}</p>}
                  {removeState.ok && (
                    <p className="text-xs text-primary" role="status">
                      {t("saved")}
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>

            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <Button type="submit" disabled={saving}>
                {saving ? t("saving") : t("save")}
              </Button>
              <Button type="submit" variant="outline" formAction={testAction} disabled={testing}>
                {testing ? t("testing") : t("test")}
              </Button>
              {saveState.ok && (
                <span className="text-sm text-primary" role="status">
                  {t("saved")}
                </span>
              )}
              {saveState.error && (
                <span className="text-sm text-destructive" role="alert">
                  {t("saveError", { error: saveState.error })}
                </span>
              )}
            </div>
            {testState.ok && testState.reply && (
              <p className="text-sm text-primary sm:col-span-2" role="status">
                {t("testOk", { reply: testState.reply })}
              </p>
            )}
            {testState.ok === false && testState.errorCode && (
              <p className="text-sm text-destructive sm:col-span-2" role="alert">
                {t("testError", {
                  error: t(`errors.${testState.errorCode as "provider_error"}`),
                })}
              </p>
            )}
          </CardContent>
        </Card>
      </form>
    </div>
  );
}

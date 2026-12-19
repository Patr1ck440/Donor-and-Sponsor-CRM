"use client";
import { useTranslations } from "next-intl";

const KNOWN_ERRORS = new Set([
  "generic",
  "invalid_input",
  "not_found",
  "already_anonymized",
  "invalid_date",
  "rate_missing",
  "no_file",
  "file_too_large",
  "unsupported_file",
  "import_empty",
  "too_many_rows",
  "invalid_data",
  "mapping_required",
]);

export function ActionError({ code }: { code?: string }) {
  const t = useTranslations("crm");
  if (!code) return null;
  const key = (KNOWN_ERRORS.has(code) ? `errors.${code}` : "errors.generic") as "errors.generic";
  return <p className="text-sm text-destructive">{t(key)}</p>;
}

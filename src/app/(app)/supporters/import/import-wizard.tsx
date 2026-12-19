"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ActionError } from "@/components/crm-action-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  confirmImportAction,
  previewImportAction,
} from "@/modules/crm/actions-import";
import {
  IMPORT_FIELDS,
  type ImportConfirmState,
  type ImportField,
  type ImportPreview,
  type ImportPreviewState,
} from "@/modules/crm/types";

function FieldOptions({
  headers,
  value,
  onChange,
  id,
}: {
  headers: string[];
  value: number | null;
  onChange: (v: number | null) => void;
  id: string;
}) {
  const t = useTranslations("crm");
  return (
    <select
      id={id}
      value={value === null ? "" : String(value)}
      onChange={(e) => onChange(e.target.value === "" ? null : Number.parseInt(e.target.value, 10))}
      className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
    >
      <option value="">{t("import.notMapped")}</option>
      {headers.map((h, i) => (
        <option key={`${h}-${i}`} value={i}>
          {h || `#${i + 1}`}
        </option>
      ))}
    </select>
  );
}

function ImportConfirm({ preview }: { preview: ImportPreview }) {
  const t = useTranslations("crm");
  const [mapping, setMapping] = useState<Record<ImportField, number | null>>(
    preview.mapping,
  );
  const [state, action, pending] = useActionState<ImportConfirmState, FormData>(
    confirmImportAction,
    {},
  );

  const report = state.report;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("import.mappingTitle")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("import.mappingHint")}</p>
        </CardHeader>
        <CardContent>
          <form action={action} className="flex flex-col gap-5">
            <input type="hidden" name="fileName" value={preview.fileName} />
            <input type="hidden" name="headersJson" value={JSON.stringify(preview.headers)} />
            <input type="hidden" name="rowsJson" value={JSON.stringify(preview.rows)} />
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {IMPORT_FIELDS.map((field) => (
                <div key={field} className="flex flex-col gap-2">
                  <Label htmlFor={`map-${field}`}>{t(`import.fields.${field}`)}</Label>
                  <input
                    type="hidden"
                    name={`map_${field}`}
                    value={mapping[field] === null ? "" : String(mapping[field])}
                  />
                  <FieldOptions
                    id={`map-${field}`}
                    headers={preview.headers}
                    value={mapping[field]}
                    onChange={(v) => setMapping((m) => ({ ...m, [field]: v }))}
                  />
                </div>
              ))}
            </div>
            <ActionError code={state.error} />
            <div>
              <Button type="submit" disabled={pending}>
                {t("import.confirm")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {report && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("import.reportTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">{t("import.totalRows")}</div>
                <div className="text-xl font-semibold">{report.totalRows}</div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">{t("import.imported")}</div>
                <div className="text-xl font-semibold">{report.imported}</div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">{t("import.duplicates")}</div>
                <div className="text-xl font-semibold">{report.duplicates}</div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">{t("import.skipped")}</div>
                <div className="text-xl font-semibold">{report.skipped}</div>
              </div>
            </div>

            {report.duplicateDetails.length > 0 && (
              <div>
                <h3 className="mb-2 font-medium">{t("import.duplicateDetails")}</h3>
                <div className="max-h-64 overflow-y-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("import.row")}</TableHead>
                        <TableHead>{t("supporters.columns.name")}</TableHead>
                        <TableHead>{t("import.duplicateDetails")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.duplicateDetails.map((d, i) => (
                        <TableRow key={`${d.row}-${i}`}>
                          <TableCell>{d.row}</TableCell>
                          <TableCell>{d.name}</TableCell>
                          <TableCell>
                            {t(`import.duplicateReason.${d.reason}` as "import.duplicateReason.email")}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            {report.errorDetails.length > 0 && (
              <div>
                <h3 className="mb-2 font-medium">{t("import.errorDetails")}</h3>
                <div className="max-h-64 overflow-y-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("import.row")}</TableHead>
                        <TableHead>{t("import.errorDetails")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.errorDetails.map((e, i) => {
                        const reasonKey = (
                          ["missing_name", "duplicate_email", "duplicate_phone", "duplicate_name"].includes(
                            e.reason,
                          )
                            ? `import.rowReason.${e.reason}`
                            : null
                        ) as "import.rowReason.missing_name" | null;
                        return (
                          <TableRow key={`${e.row}-${i}`}>
                            <TableCell>{e.row}</TableCell>
                            <TableCell>{reasonKey ? t(reasonKey) : e.reason}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Link
                href="/supporters"
                className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                {t("import.viewImported")}
              </Link>
              <Link
                href="/supporters/import"
                className="inline-flex h-9 items-center rounded-md border border-input px-4 text-sm font-medium hover:bg-accent"
              >
                {t("import.importAnother")}
              </Link>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export function ImportWizard() {
  const t = useTranslations("crm");
  const [state, action, pending] = useActionState<ImportPreviewState, FormData>(
    previewImportAction,
    {},
  );
  const preview = state.preview;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="pt-5">
          <form action={action} className="flex flex-wrap items-end gap-3">
            <div className="flex min-w-64 flex-1 flex-col gap-2">
              <Label htmlFor="import-file">{t("import.chooseFile")}</Label>
              <Input
                id="import-file"
                name="file"
                type="file"
                accept=".csv,.tsv,.txt,.xlsx,.xls"
                required
                className="h-auto py-1.5"
              />
            </div>
            <Button type="submit" disabled={pending}>
              {t("import.preview")}
            </Button>
          </form>
          <div className="mt-2">
            <ActionError code={state.error} />
          </div>
        </CardContent>
      </Card>

      {preview && (
        <>
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">
                {t("import.previewTitle", { count: preview.rows.length })}
              </CardTitle>
              <Badge
                className={
                  preview.previewDuplicates.length > 0
                    ? "border-destructive/40 bg-destructive/10 text-destructive"
                    : "text-muted-foreground"
                }
              >
                {t("import.previewDuplicates", { count: preview.previewDuplicates.length })}
              </Badge>
            </CardHeader>
            <CardContent>
              {(() => {
                const dupByRow = new Map(preview.previewDuplicates.map((d) => [d.row, d]));
                return (
                  <div className="max-h-72 overflow-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t("import.status")}</TableHead>
                          {preview.headers.map((h, i) => (
                            <TableHead key={`${h}-${i}`}>{h || `#${i + 1}`}</TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {preview.rows.slice(0, 10).map((row, i) => {
                          const dup = dupByRow.get(i + 1);
                          return (
                            <TableRow key={i} className={dup ? "bg-destructive/5" : ""}>
                              <TableCell>
                                {dup ? (
                                  <Badge className="border-destructive/40 bg-destructive/10 text-destructive whitespace-nowrap">
                                    {t("import.duplicateBadge", {
                                      reason: t(
                                        `import.duplicateReason.${dup.reason}` as "import.duplicateReason.email",
                                      ),
                                    })}
                                  </Badge>
                                ) : (
                                  <Badge className="whitespace-nowrap font-normal text-muted-foreground">
                                    {t("import.readyBadge")}
                                  </Badge>
                                )}
                              </TableCell>
                              {preview.headers.map((_, j) => (
                                <TableCell key={j}>{row[j] ?? ""}</TableCell>
                              ))}
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                );
              })()}
            </CardContent>
          </Card>
          <ImportConfirm
            key={`${preview.fileName}-${preview.headers.join("|")}-${preview.rows.length}`}
            preview={preview}
          />
        </>
      )}
    </div>
  );
}

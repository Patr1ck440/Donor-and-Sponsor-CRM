import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { ImportWizard } from "./import-wizard";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { requirePermission } from "@/lib/session";
import { getRecentImportBatches } from "@/modules/crm/queries";
import { formatCrmDate } from "@/modules/crm/format";

export default async function ImportPage() {
  await requirePermission("data.import");
  const t = await getTranslations("crm");
  const locale = (await getLocale()) === "en" ? "en" : "ro";
  const batches = await getRecentImportBatches(8);

  return (
    <>
      <PageHeader title={t("import.title")}>
        <Link
          href="/supporters"
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          {t("import.back")}
        </Link>
      </PageHeader>
      <p className="-mt-4 mb-6 text-sm text-muted-foreground">{t("import.subtitle")}</p>

      <div className="mb-6">
        <ImportWizard />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("import.recent")}</CardTitle>
        </CardHeader>
        <CardContent>
          {batches.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("import.recentEmpty")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("import.recentCols.file")}</TableHead>
                  <TableHead>{t("import.recentCols.date")}</TableHead>
                  <TableHead>{t("import.recentCols.imported")}</TableHead>
                  <TableHead>{t("import.recentCols.duplicates")}</TableHead>
                  <TableHead>{t("import.recentCols.skipped")}</TableHead>
                  <TableHead>{t("import.recentCols.by")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {batches.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell>{b.fileName ?? "—"}</TableCell>
                    <TableCell>{formatCrmDate(b.createdAt, locale, true)}</TableCell>
                    <TableCell>{b.imported}</TableCell>
                    <TableCell>{b.duplicates}</TableCell>
                    <TableCell>{b.skipped}</TableCell>
                    <TableCell>{b.createdByName ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}

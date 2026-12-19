import { NextRequest } from "next/server";
import { getTranslations } from "next-intl/server";
import * as XLSX from "xlsx";
import { db } from "@/db";
import { category } from "@/db/schema";
import { audit } from "@/lib/audit";
import { getBaseCurrency } from "@/lib/exchange-rates";
import { can } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";
import { parseSupportersQuery } from "@/modules/crm/filters";
import { formatCrmDate } from "@/modules/crm/format";
import { listSupportersForExport } from "@/modules/crm/queries";

function csvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (!can(user, "data.export")) return new Response("Forbidden", { status: 403 });

  const raw: Record<string, string> = {};
  for (const [k, v] of req.nextUrl.searchParams.entries()) raw[k] = v;
  const query = parseSupportersQuery(raw);
  const format = (req.nextUrl.searchParams.get("format") ?? "csv").toLowerCase();

  const [rows, cats, baseCurrency, t] = await Promise.all([
    listSupportersForExport(query),
    db.select({ id: category.id, nameRo: category.nameRo, nameEn: category.nameEn }).from(category),
    getBaseCurrency(),
    getTranslations({ locale: user.locale, namespace: "crm" }),
  ]);
  const catById = new Map(cats.map((c) => [c.id, user.locale === "en" ? c.nameEn : c.nameRo]));

  const headers = [
    t("export.columns.name"),
    t("export.columns.type"),
    t("export.columns.category"),
    t("export.columns.tags"),
    t("export.columns.email"),
    t("export.columns.phone"),
    t("export.columns.city"),
    t("export.columns.locale"),
    t("export.columns.totalBase", { currency: baseCurrency }),
    t("export.columns.lastDonation"),
    t("export.columns.lastInteraction"),
    t("export.columns.nextReminder"),
    t("export.columns.anonymized"),
  ];

  const matrix = rows.map((r) => [
    r.displayName,
    t(`supporters.types.${r.type}`),
    r.categoryId ? (catById.get(r.categoryId) ?? "") : "",
    r.tags.map((tg) => tg.name).join(", "),
    r.email ?? "",
    r.phone ?? "",
    r.city ?? "",
    r.locale ?? "",
    Number(r.totalBase).toFixed(2),
    r.lastDonationOn ?? "",
    formatCrmDate(r.lastInteractionAt, user.locale),
    r.nextReminderDate ?? "",
    r.anonymizedAt ? "yes" : "no",
  ]);

  const stamp = new Date().toISOString().slice(0, 10);
  const exportFormat = format === "xlsx" || format === "excel" ? "xlsx" : "csv";

  await audit({
    userId: user.id,
    action: "supporters.export",
    entity: "supporter",
    changes: { format: exportFormat, count: rows.length },
  });

  if (exportFormat === "xlsx") {
    const ws = XLSX.utils.aoa_to_sheet([headers, ...matrix]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Supporters");
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="supporters-${stamp}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const csv = [headers, ...matrix]
    .map((r) => r.map((c) => csvCell(String(c ?? ""))).join(","))
    .join("\r\n");
  return new Response(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="supporters-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

import { NextRequest } from "next/server";
import { audit } from "@/lib/audit";
import { can } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";
import { getSupporterGdprExport } from "@/modules/crm/queries";

type CsvRow = [string, string, string];

function csvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

function flatten(value: unknown, section: string, prefix: string, out: CsvRow[]): void {
  if (value === null || value === undefined) {
    out.push([section, prefix, ""]);
  } else if (value instanceof Date) {
    out.push([section, prefix, value.toISOString()]);
  } else if (Array.isArray(value)) {
    if (value.length === 0) out.push([section, prefix, ""]);
    value.forEach((v, i) => flatten(v, section, `${prefix}[${i + 1}]`, out));
  } else if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) out.push([section, prefix, "{}"]);
    for (const [k, v] of entries) flatten(v, section, prefix ? `${prefix}.${k}` : k, out);
  } else {
    out.push([section, prefix, String(value)]);
  }
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (!can(user, "data.export")) return new Response("Forbidden", { status: 403 });

  const { id } = await params;
  const data = await getSupporterGdprExport(id);
  if (!data) return new Response("Not found", { status: 404 });

  const format = (req.nextUrl.searchParams.get("format") ?? "json").toLowerCase();
  const exportFormat = format === "csv" ? "csv" : "json";
  const stamp = new Date().toISOString().slice(0, 10);

  await audit({
    userId: user.id,
    action: "supporter.gdpr_export",
    entity: "supporter",
    entityId: id,
    changes: { format: exportFormat },
  });

  if (exportFormat === "csv") {
    const out: CsvRow[] = [];
    for (const [k, v] of Object.entries(data)) {
      if (Array.isArray(v)) {
        if (v.length === 0) {
          out.push([k, "", ""]);
        } else {
          v.forEach((item, i) => {
            const label = `#${i + 1}`;
            if (item && typeof item === "object" && !(item instanceof Date)) {
              flatten(item, k, label, out);
            } else {
              out.push([k, label, String(item ?? "")]);
            }
          });
        }
      } else {
        flatten(v, k, "", out);
      }
    }
    const csv = [["section", "field", "value"] as CsvRow, ...out]
      .map((r) => r.map((c) => csvCell(String(c ?? ""))).join(","))
      .join("\r\n");
    return new Response(`\uFEFF${csv}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="supporter-${id}-gdpr-${stamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="supporter-${id}-gdpr-${stamp}.json"`,
      "Cache-Control": "no-store",
    },
  });
}

"use client";
import { useMemo } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  createColumnHelper,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatMoney } from "@/lib/currency";
import { cn } from "@/lib/utils";
import { formatCrmDate } from "@/modules/crm/format";
import {
  supportersHref,
  type SupporterSort,
  type SupportersQuery,
} from "@/modules/crm/filters";

export interface SupporterTableRow {
  id: string;
  displayName: string;
  type: "individual" | "company" | "foundation" | "partner";
  categoryName: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  totalBase: string;
  lastDonationOn: string | null;
  lastInteractionAt: string | null;
  nextReminderDate: string | null;
  anonymizedAt: boolean;
  tags: Array<{ id: string; name: string; group: "industry" | "city" | "interest" }>;
}

const features = tableFeatures({});
const helper = createColumnHelper<typeof features, SupporterTableRow>();

export function SupportersTable({
  rows,
  total,
  totalPages,
  query,
  baseCurrency,
  locale,
}: {
  rows: SupporterTableRow[];
  total: number;
  totalPages: number;
  query: SupportersQuery;
  baseCurrency: string;
  locale: "ro" | "en";
}) {
  const t = useTranslations("crm");

  const columns = useMemo(() => {
    const sortHeader = (label: string, key: SupporterSort) => {
      const SortHeader = () => {
        const active = query.sort === key;
        const nextDir = active && query.dir === "asc" ? "desc" : "asc";
        return (
          <Link
            href={supportersHref(query, { sort: key, dir: nextDir, page: 1 })}
            className="inline-flex items-center gap-1 font-medium hover:underline"
          >
            {label}
            {active && <span aria-hidden>{query.dir === "asc" ? "▲" : "▼"}</span>}
          </Link>
        );
      };
      SortHeader.displayName = `SortHeader(${key})`;
      return SortHeader;
    };

    return helper.columns([
      helper.accessor("displayName", {
        id: "name",
        header: sortHeader(t("supporters.columns.name"), "name"),
        cell: (info) => {
          const r = info.row.original;
          return (
            <div className="flex flex-col">
              <Link
                href={`/supporters/${r.id}`}
                data-tour="supporter-link"
                className="font-medium text-primary hover:underline"
              >
                {r.displayName}
              </Link>
              <span className="text-xs text-muted-foreground">
                {[r.email, r.city].filter(Boolean).join(" · ") || "—"}
              </span>
              {r.anonymizedAt && (
                <Badge className="mt-1 w-fit text-muted-foreground">
                  {t("supporters.anonymized")}
                </Badge>
              )}
            </div>
          );
        },
      }),
      helper.accessor("type", {
        header: sortHeader(t("supporters.columns.type"), "type"),
        cell: (info) => t(`supporters.types.${info.getValue()}`),
      }),
      helper.accessor("categoryName", {
        header: sortHeader(t("supporters.columns.category"), "category"),
        cell: (info) => info.getValue() ?? t("supporters.none"),
      }),
      helper.display({
        id: "tags",
        header: () => t("supporters.columns.tags"),
        cell: (info) =>
          info.row.original.tags.length ? (
            <div className="flex flex-wrap gap-1">
              {info.row.original.tags.map((tg) => (
                <Badge
                  key={tg.id}
                  title={t(`supporters.tagGroups.${tg.group}`)}
                  className="font-normal"
                >
                  {tg.name}
                </Badge>
              ))}
            </div>
          ) : (
            t("supporters.none")
          ),
      }),
      helper.accessor("totalBase", {
        header: sortHeader(
          t("supporters.columns.totalBase", { currency: baseCurrency }),
          "totalBase",
        ),
        cell: (info) => (
          <span className="font-medium tabular-nums">
            {formatMoney(info.getValue(), baseCurrency, locale)}
          </span>
        ),
      }),
      helper.accessor("lastInteractionAt", {
        header: sortHeader(t("supporters.columns.lastInteraction"), "lastContact"),
        cell: (info) => formatCrmDate(info.getValue(), locale),
      }),
      helper.accessor("nextReminderDate", {
        header: sortHeader(t("supporters.columns.nextReminder"), "nextReminder"),
        cell: (info) => formatCrmDate(info.getValue(), locale),
      }),
    ]);
  }, [query, t, baseCurrency, locale]);

  const table = useTable({ features, columns, data: rows });
  const from = total === 0 ? 0 : (query.page - 1) * query.pageSize + 1;
  const to = Math.min(total, query.page * query.pageSize);

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id}>
                {hg.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="py-10 text-center text-muted-foreground"
                >
                  {t("supporters.empty")}
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getAllCells().map((cell) => (
                    <TableCell key={cell.id} className="align-top">
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <span className="text-muted-foreground">
          {t("supporters.count", { from, to, total })}
        </span>
        <div className="flex items-center gap-2">
          {query.page > 1 ? (
            <Link
              href={supportersHref(query, { page: query.page - 1 })}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              ←
            </Link>
          ) : (
            <span
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "pointer-events-none opacity-50",
              )}
            >
              ←
            </span>
          )}
          <span className="tabular-nums">
            {query.page} / {totalPages}
          </span>
          {query.page < totalPages ? (
            <Link
              href={supportersHref(query, { page: query.page + 1 })}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              →
            </Link>
          ) : (
            <span
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "pointer-events-none opacity-50",
              )}
            >
              →
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

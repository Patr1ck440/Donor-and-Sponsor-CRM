import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { SaveFilterForm } from "./save-filter-form";
import { NewSupporterDialog } from "./supporter-form-dialog";
import { SupportersTable, type SupporterTableRow } from "./supporters-table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { can } from "@/lib/permissions";
import { requirePermission } from "@/lib/session";
import { getBaseCurrency } from "@/lib/exchange-rates";
import { deleteFilterAction } from "@/modules/crm/actions-filters";
import {
  parseSupportersQuery,
  savedFilterHref,
  supportersExportHref,
  type SupporterSort,
  type SupportersQuery,
} from "@/modules/crm/filters";
import { getActiveUsers, getSavedFilters, getSupportersFilterOptions, listSupporters } from "@/modules/crm/queries";

const NO_CONTACT_OPTIONS = [3, 6, 12, 24] as const;

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await requirePermission("supporters.view");
  const sp = await searchParams;
  const query: SupportersQuery = parseSupportersQuery(sp);
  const t = await getTranslations("crm");
  const locale = (await getLocale()) === "en" ? "en" : "ro";

  const [list, options, saved, baseCurrency, users] = await Promise.all([
    listSupporters(query),
    getSupportersFilterOptions(),
    getSavedFilters(me.id),
    getBaseCurrency(),
    getActiveUsers(),
  ]);

  const rows: SupporterTableRow[] = list.rows.map((r) => ({
    ...r,
    categoryName: locale === "en" ? r.categoryNameEn : r.categoryNameRo,
    lastInteractionAt: r.lastInteractionAt
      ? new Date(r.lastInteractionAt).toISOString()
      : null,
    anonymizedAt: Boolean(r.anonymizedAt),
  }));

  const categories = options.categories.map((c) => ({
    id: c.id,
    name: locale === "en" ? c.nameEn : c.nameRo,
  }));
  const canEdit = can(me, "supporters.edit");
  const canImport = can(me, "data.import");
  const canExport = can(me, "data.export");

  return (
    <>
      <PageHeader title={t("supporters.title")}>
        <div className="flex flex-wrap items-center gap-2">
          {canImport && (
            <Link
              href="/supporters/import"
              className={cn(buttonVariants({ variant: "outline" }))}
            >
              {t("supporters.importExport.import")}
            </Link>
          )}
          {canExport && (
            <>
              <a
                href={supportersExportHref(query, "csv")}
                className={cn(buttonVariants({ variant: "outline" }))}
              >
                {t("supporters.importExport.exportCsv")}
              </a>
              <a
                href={supportersExportHref(query, "xlsx")}
                className={cn(buttonVariants({ variant: "outline" }))}
              >
                {t("supporters.importExport.exportXlsx")}
              </a>
            </>
          )}
          {canEdit && (
            <NewSupporterDialog
              categories={categories}
              users={users.map((u) => ({ id: u.id, name: u.name }))}
              defaultOwnerId={me.id}
            />
          )}
        </div>
      </PageHeader>

      <p className="-mt-4 mb-5 text-sm text-muted-foreground">{t("supporters.subtitle")}</p>

      <Card className="mb-4">
        <CardContent className="pt-5">
          <form action="/supporters" method="get" className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div className="flex flex-col gap-2 md:col-span-2 xl:col-span-1">
              <Label htmlFor="q" className="text-xs text-muted-foreground">
                {t("supporters.columns.name")}
              </Label>
              <Input
                id="q"
                name="q"
                type="search"
                data-tour="search"
                defaultValue={query.q}
                placeholder={t("supporters.searchPlaceholder")}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="filter-type" className="text-xs text-muted-foreground">
                {t("supporters.filters.type")}
              </Label>
              <select
                id="filter-type"
                name="type"
                defaultValue={query.type}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              >
                <option value="">{t("supporters.filters.anyType")}</option>
                <option value="individual">{t("supporters.types.individual")}</option>
                <option value="company">{t("supporters.types.company")}</option>
                <option value="foundation">{t("supporters.types.foundation")}</option>
                <option value="partner">{t("supporters.types.partner")}</option>
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="filter-category" className="text-xs text-muted-foreground">
                {t("supporters.filters.category")}
              </Label>
              <select
                id="filter-category"
                name="categoryId"
                defaultValue={query.categoryId}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              >
                <option value="">{t("supporters.filters.anyCategory")}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="filter-tag" className="text-xs text-muted-foreground">
                {t("supporters.filters.tag")}
              </Label>
              <select
                id="filter-tag"
                name="tagId"
                defaultValue={query.tagId}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              >
                <option value="">{t("supporters.filters.anyTag")}</option>
                {options.tags.map((tg) => (
                  <option key={tg.id} value={tg.id}>
                    {tg.name} ({t(`supporters.tagGroups.${tg.group}`)})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="filter-city" className="text-xs text-muted-foreground">
                {t("supporters.filters.city")}
              </Label>
              <select
                id="filter-city"
                name="city"
                defaultValue={query.city}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              >
                <option value="">{t("supporters.filters.anyCity")}</option>
                {query.city && !options.cities.includes(query.city) && (
                  <option value={query.city}>{query.city}</option>
                )}
                {options.cities.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="filter-months" className="text-xs text-muted-foreground">
                {t("supporters.filters.noContactMonths")}
              </Label>
              <select
                id="filter-months"
                name="noContactMonths"
                defaultValue={query.noContactMonths ? String(query.noContactMonths) : ""}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              >
                <option value="">{t("supporters.filters.anyMonths")}</option>
                {NO_CONTACT_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {t("supporters.filters.months", { count: m })}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="filter-page-size" className="text-xs text-muted-foreground">
                {t("supporters.filters.pageSize")}
              </Label>
              <select
                id="filter-page-size"
                name="pageSize"
                defaultValue={String(query.pageSize)}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              >
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            {query.sort !== "name" && <input type="hidden" name="sort" value={query.sort} />}
            {query.dir !== "asc" && <input type="hidden" name="dir" value={query.dir} />}
            <div className="flex items-end gap-2 md:col-span-2 xl:col-span-4">
              <button type="submit" className={cn(buttonVariants())}>
                {t("supporters.filters.apply")}
              </button>
              <Link
                href="/supporters"
                className={cn(buttonVariants({ variant: "ghost" }))}
              >
                {t("supporters.filters.reset")}
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="mb-5">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t("supporters.filters.saved")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {saved.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("supporters.filters.noSaved")}</p>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {saved.map((f) => (
                <div key={f.id} className="flex items-center gap-1 rounded-md border pr-1">
                  <Link
                    href={savedFilterHref(f.filters)}
                    className="px-2 py-1 text-sm hover:underline"
                  >
                    {f.name}
                  </Link>
                  <form action={deleteFilterAction}>
                    <input type="hidden" name="filterId" value={f.id} />
                    <button
                      type="submit"
                      aria-label={t("supporters.filters.delete")}
                      title={t("supporters.filters.delete")}
                      className="rounded px-1 text-xs text-muted-foreground hover:text-destructive"
                    >
                      ✕
                    </button>
                  </form>
                </div>
              ))}
            </div>
          )}
          <SaveFilterForm
            q={query.q}
            type={query.type}
            categoryId={query.categoryId}
            tagId={query.tagId}
            city={query.city}
            noContactMonths={query.noContactMonths ? String(query.noContactMonths) : ""}
            sort={query.sort as SupporterSort}
            dir={query.dir}
            pageSize={String(query.pageSize)}
          />
        </CardContent>
      </Card>

      <SupportersTable
        rows={rows}
        total={list.total}
        totalPages={list.totalPages}
        query={query}
        baseCurrency={baseCurrency}
        locale={locale}
      />
    </>
  );
}

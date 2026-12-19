/** Parsare / serializare filtre pentru lista de susținători. Pur, testabil. */

export const SUPPORTER_TYPES = ["individual", "company", "foundation", "partner"] as const;
export type SupporterTypeValue = (typeof SUPPORTER_TYPES)[number];

export const SUPPORTER_SORTS = [
  "name",
  "type",
  "category",
  "totalBase",
  "lastContact",
  "nextReminder",
  "createdAt",
] as const;
export type SupporterSort = (typeof SUPPORTER_SORTS)[number];

export const PAGE_SIZES = [10, 25, 50, 100] as const;

export interface SupportersQuery {
  q: string;
  type: "" | SupporterTypeValue;
  categoryId: string;
  tagId: string;
  city: string;
  noContactMonths: number | null;
  sort: SupporterSort;
  dir: "asc" | "desc";
  page: number;
  pageSize: number;
}

type SearchParamsInput = Record<string, string | string[] | undefined>;

function first(v: string | string[] | undefined): string {
  if (Array.isArray(v)) return v[0] ?? "";
  return v ?? "";
}

function isUuid(v: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

function clampInt(raw: string, fallback: number, min: number, max: number): number {
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function parseSupportersQuery(sp: SearchParamsInput): SupportersQuery {
  const rawType = first(sp.type);
  const type = (SUPPORTER_TYPES as readonly string[]).includes(rawType)
    ? (rawType as SupporterTypeValue)
    : "";
  const rawSort = first(sp.sort);
  const sort = (SUPPORTER_SORTS as readonly string[]).includes(rawSort)
    ? (rawSort as SupporterSort)
    : "name";
  const rawMonths = first(sp.noContactMonths);
  const monthsNum = rawMonths ? Number.parseInt(rawMonths, 10) : NaN;
  const noContactMonths =
    Number.isFinite(monthsNum) && monthsNum >= 1 && monthsNum <= 120 ? monthsNum : null;
  const rawPageSize = Number.parseInt(first(sp.pageSize), 10);
  const pageSize = (PAGE_SIZES as readonly number[]).includes(rawPageSize) ? rawPageSize : 25;
  const rawCategory = first(sp.categoryId);
  const rawTag = first(sp.tagId);
  const rawDir = first(sp.dir);

  return {
    q: first(sp.q).trim().slice(0, 200),
    type,
    categoryId: isUuid(rawCategory) ? rawCategory : "",
    tagId: isUuid(rawTag) ? rawTag : "",
    city: first(sp.city).trim().slice(0, 120),
    noContactMonths,
    sort,
    dir: rawDir === "desc" ? "desc" : "asc",
    page: clampInt(first(sp.page), 1, 1, 100_000),
    pageSize,
  };
}

/** Construiește URL-ul listei, păstrând filtrele și aplicând modificările. */
export function supportersHref(
  query: Partial<SupportersQuery>,
  patch: Partial<SupportersQuery> = {},
): string {
  const merged = { ...query, ...patch };
  const sp = new URLSearchParams();
  if (merged.q) sp.set("q", merged.q);
  if (merged.type) sp.set("type", merged.type);
  if (merged.categoryId) sp.set("categoryId", merged.categoryId);
  if (merged.tagId) sp.set("tagId", merged.tagId);
  if (merged.city) sp.set("city", merged.city);
  if (merged.noContactMonths) sp.set("noContactMonths", String(merged.noContactMonths));
  if (merged.sort && merged.sort !== "name") sp.set("sort", merged.sort);
  if (merged.dir && merged.dir !== "asc") sp.set("dir", merged.dir);
  if (merged.page && merged.page > 1) sp.set("page", String(merged.page));
  if (merged.pageSize && merged.pageSize !== 25) sp.set("pageSize", String(merged.pageSize));
  const s = sp.toString();
  return s ? `/supporters?${s}` : "/supporters";
}

export function supportersExportHref(q: SupportersQuery, format: "csv" | "xlsx"): string {
  const href = supportersHref(q);
  const query = href.slice("/supporters".length);
  const sep = query.includes("?") ? "&" : "?";
  return `/supporters/export${query}${sep}format=${format}`;
}

/** Serializează filtrele pentru `saved_filter.filters` (doar câmpurile relevante). */
export function filtersForSave(q: SupportersQuery): Record<string, unknown> {
  return {
    q: q.q,
    type: q.type,
    categoryId: q.categoryId,
    tagId: q.tagId,
    city: q.city,
    noContactMonths: q.noContactMonths,
    sort: q.sort,
    dir: q.dir,
    pageSize: q.pageSize,
  };
}

/** Din JSON-ul salvat în DB înapoi în URL-ul listei. */
export function savedFilterHref(filters: unknown): string {
  if (typeof filters !== "object" || filters === null) return "/supporters";
  const q = parseSupportersQuery(filters as SearchParamsInput);
  return supportersHref(q, { page: 1 });
}

export function normalizeLabel(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

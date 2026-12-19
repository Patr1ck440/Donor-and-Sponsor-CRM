import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { category, donation, objective, supporter } from "@/db/schema";
import { computeObjectiveProgress, type ObjectiveProgress } from "./calc";

export interface CategoryRow {
  id: string;
  key: string;
  nameRo: string;
  nameEn: string;
}

export interface ObjectiveRow {
  id: string;
  categoryId: string;
  year: number;
  targetAmount: string;
  targetSupporters: number;
  notes: string | null;
  halfReachedAt: Date | null;
  reachedAt: Date | null;
}

export interface CategoryProgressRow {
  category: CategoryRow;
  objective: ObjectiveRow | null;
  raisedAmount: number;
  supporterCount: number;
  progress: ObjectiveProgress | null;
}

function yearBounds(year: number) {
  return { start: `${year}-01-01`, end: `${year}-12-31` };
}

export async function getCategories(): Promise<CategoryRow[]> {
  return db
    .select({
      id: category.id,
      key: category.key,
      nameRo: category.nameRo,
      nameEn: category.nameEn,
    })
    .from(category)
    .orderBy(asc(category.nameRo));
}

/** Totaluri pe categorie într-un an, direct din donation.amount_base. */
export async function getCategoryTotals(year: number) {
  const { start, end } = yearBounds(year);
  const rows = await db
    .select({
      categoryId: supporter.categoryId,
      total: sql<string>`coalesce(sum(${donation.amountBase}), 0)`,
      supporters: sql<number>`count(distinct ${donation.supporterId})::int`,
      donations: sql<number>`count(*)::int`,
    })
    .from(donation)
    .innerJoin(supporter, eq(donation.supporterId, supporter.id))
    .where(and(gte(donation.receivedOn, start), lte(donation.receivedOn, end)))
    .groupBy(supporter.categoryId);
  return rows;
}

export async function getObjectiveRows(year: number): Promise<ObjectiveRow[]> {
  const rows = await db.select().from(objective).where(eq(objective.year, year));
  return rows.map((r) => ({
    id: r.id,
    categoryId: r.categoryId,
    year: r.year,
    targetAmount: r.targetAmount,
    targetSupporters: r.targetSupporters,
    notes: r.notes,
    halfReachedAt: r.halfReachedAt,
    reachedAt: r.reachedAt,
  }));
}

/** Dashboard: fiecare categorie cu obiectivul anului și progresul calculat live. */
export async function getObjectivesDashboard(year: number): Promise<CategoryProgressRow[]> {
  const [categories, objectives, totals] = await Promise.all([
    getCategories(),
    getObjectiveRows(year),
    getCategoryTotals(year),
  ]);
  const objectiveByCategory = new Map(objectives.map((o) => [o.categoryId, o]));
  const totalByCategory = new Map(totals.map((t) => [t.categoryId, t]));

  return categories.map((cat) => {
    const obj = objectiveByCategory.get(cat.id) ?? null;
    const total = totalByCategory.get(cat.id);
    const raisedAmount = Number(total?.total ?? 0);
    const supporterCount = Number(total?.supporters ?? 0);
    const progress = obj
      ? computeObjectiveProgress({
          year,
          targetAmount: Number(obj.targetAmount),
          targetSupporters: obj.targetSupporters,
          raisedAmount,
          supporterCount,
        })
      : null;
    return { category: cat, objective: obj, raisedAmount, supporterCount, progress };
  });
}

export async function getCategoryById(categoryId: string): Promise<CategoryRow | null> {
  const [row] = await db
    .select({
      id: category.id,
      key: category.key,
      nameRo: category.nameRo,
      nameEn: category.nameEn,
    })
    .from(category)
    .where(eq(category.id, categoryId))
    .limit(1);
  return row ?? null;
}

export async function getObjectiveFor(categoryId: string, year: number) {
  const [row] = await db
    .select()
    .from(objective)
    .where(and(eq(objective.categoryId, categoryId), eq(objective.year, year)))
    .limit(1);
  return row ?? null;
}

export interface ContributorRow {
  supporterId: string;
  displayName: string;
  type: string;
  total: string;
  donations: number;
  lastDonation: string;
}

export async function getCategoryContributors(categoryId: string, year: number) {
  const { start, end } = yearBounds(year);
  return db
    .select({
      supporterId: supporter.id,
      displayName: supporter.displayName,
      type: supporter.type,
      total: sql<string>`sum(${donation.amountBase})`,
      donations: sql<number>`count(*)::int`,
      lastDonation: sql<string>`max(${donation.receivedOn})::text`,
    })
    .from(donation)
    .innerJoin(supporter, eq(donation.supporterId, supporter.id))
    .where(
      and(
        eq(supporter.categoryId, categoryId),
        gte(donation.receivedOn, start),
        lte(donation.receivedOn, end),
      ),
    )
    .groupBy(supporter.id, supporter.displayName, supporter.type)
    .orderBy(desc(sql`sum(${donation.amountBase})`));
}

export interface LapsedRow {
  supporterId: string;
  displayName: string;
  type: string;
  previousTotal: string;
  previousDonations: number;
  lastDonation: string;
}

/** Cine a dat anul trecut în categorie, dar nu și anul acesta. */
export async function getCategoryLapsed(categoryId: string, year: number): Promise<LapsedRow[]> {
  const prevStart = `${year - 1}-01-01`;
  const prevEnd = `${year - 1}-12-31`;
  const { start, end } = yearBounds(year);

  const prev = await db
    .select({
      supporterId: supporter.id,
      displayName: supporter.displayName,
      type: supporter.type,
      previousTotal: sql<string>`sum(${donation.amountBase})`,
      previousDonations: sql<number>`count(*)::int`,
      lastDonation: sql<string>`max(${donation.receivedOn})::text`,
    })
    .from(donation)
    .innerJoin(supporter, eq(donation.supporterId, supporter.id))
    .where(
      and(
        eq(supporter.categoryId, categoryId),
        gte(donation.receivedOn, prevStart),
        lte(donation.receivedOn, prevEnd),
      ),
    )
    .groupBy(supporter.id, supporter.displayName, supporter.type)
    .orderBy(desc(sql`sum(${donation.amountBase})`));

  const current = await db
    .selectDistinct({ supporterId: donation.supporterId })
    .from(donation)
    .where(and(gte(donation.receivedOn, start), lte(donation.receivedOn, end)));
  const currentIds = new Set(current.map((r) => r.supporterId));
  return prev.filter((r) => !currentIds.has(r.supporterId));
}

export interface MonthlyPoint {
  month: number;
  total: number;
  donations: number;
}

/** Suma lunară (amount_base) pentru o categorie într-un an. */
export async function getCategoryMonthly(categoryId: string, year: number): Promise<MonthlyPoint[]> {
  const { start, end } = yearBounds(year);
  const rows = await db
    .select({
      month: sql<number>`extract(month from ${donation.receivedOn})::int`,
      total: sql<string>`sum(${donation.amountBase})`,
      donations: sql<number>`count(*)::int`,
    })
    .from(donation)
    .innerJoin(supporter, eq(donation.supporterId, supporter.id))
    .where(
      and(
        eq(supporter.categoryId, categoryId),
        gte(donation.receivedOn, start),
        lte(donation.receivedOn, end),
      ),
    )
    .groupBy(sql`extract(month from ${donation.receivedOn})`)
    .orderBy(sql`extract(month from ${donation.receivedOn})`);

  const byMonth = new Map(rows.map((r) => [Number(r.month), r]));
  return Array.from({ length: 12 }, (_, i) => {
    const month = i + 1;
    const row = byMonth.get(month);
    return {
      month,
      total: Number(row?.total ?? 0),
      donations: Number(row?.donations ?? 0),
    };
  });
}

/** Există obiective sau donații în anul dat? (pentru alegerea anului implicit) */
export async function hasYearData(year: number): Promise<boolean> {
  const { start, end } = yearBounds(year);
  const [obj, don] = await Promise.all([
    db
      .select({ id: objective.id })
      .from(objective)
      .where(eq(objective.year, year))
      .limit(1),
    db
      .select({ id: donation.id })
      .from(donation)
      .where(and(gte(donation.receivedOn, start), lte(donation.receivedOn, end)))
      .limit(1),
  ]);
  return obj.length > 0 || don.length > 0;
}

/** Anii disponibili în selector: ani din obiective, ani cu donații, anul curent și următorul. */
export async function getAvailableYears(): Promise<number[]> {
  const current = new Date().getFullYear();
  const [objectiveYears, donationYears] = await Promise.all([
    db.selectDistinct({ year: objective.year }).from(objective),
    db
      .selectDistinct({ year: sql<number>`extract(year from ${donation.receivedOn})::int` })
      .from(donation),
  ]);
  const years = new Set<number>([current, current + 1]);
  for (const r of objectiveYears) years.add(Number(r.year));
  for (const r of donationYears) years.add(Number(r.year));
  return [...years].sort((a, b) => a - b);
}

/** Totalul donațiilor pe categorii într-un interval (folosit de rapoarte). */
export async function getCategoryTotalsBetween(start: string, end: string) {
  return db
    .select({
      categoryId: category.id,
      key: category.key,
      nameRo: category.nameRo,
      nameEn: category.nameEn,
      total: sql<string>`coalesce(sum(${donation.amountBase}), 0)`,
      donations: sql<number>`count(${donation.id})::int`,
      supporters: sql<number>`count(distinct ${donation.supporterId})::int`,
    })
    .from(category)
    .leftJoin(supporter, eq(supporter.categoryId, category.id))
    .leftJoin(
      donation,
      and(
        eq(donation.supporterId, supporter.id),
        gte(donation.receivedOn, start),
        lte(donation.receivedOn, end),
      ),
    )
    .groupBy(category.id, category.key, category.nameRo, category.nameEn)
    .orderBy(desc(sql`coalesce(sum(${donation.amountBase}), 0)`));
}

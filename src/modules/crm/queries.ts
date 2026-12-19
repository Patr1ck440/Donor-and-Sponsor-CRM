import "server-only";
import { and, asc, desc, eq, ilike, inArray, lte, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  activity,
  category,
  contact,
  donation,
  importBatch,
  reminder,
  savedFilter,
  supporter,
  supporterTag,
  tag,
  user,
} from "@/db/schema";
import { getBaseCurrency } from "@/lib/exchange-rates";
import type { SupportersQuery } from "./filters";

function escapeLike(v: string): string {
  return v.replace(/[\\%_]/g, "\\$&");
}

const totalBaseSql = sql<string>`coalesce((select sum(${donation.amountBase}) from ${donation} where ${donation.supporterId} = ${supporter.id}), 0)`;
const lastActivitySql = sql<Date | null>`(select max(${activity.occurredAt}) from ${activity} where ${activity.supporterId} = ${supporter.id})`;
const lastDonationSql = sql<string | null>`(select to_char(max(${donation.receivedOn}), 'YYYY-MM-DD') from ${donation} where ${donation.supporterId} = ${supporter.id})`;
const nextReminderSql = sql<string | null>`(select to_char(min(${reminder.dueDate}), 'YYYY-MM-DD') from ${reminder} where ${reminder.supporterId} = ${supporter.id} and ${reminder.status} <> 'done')`;
/** Ultima interacțiune: cea mai recentă activitate sau `last_contact_at` (actualizat la activitate/donație). */
const lastContactSql = sql<Date | null>`coalesce(${lastActivitySql}, ${supporter.lastContactAt})`;

function listWhere(q: SupportersQuery) {
  const conds = [];
  if (q.q) {
    const pattern = `%${escapeLike(q.q)}%`;
    conds.push(
      or(
        ilike(supporter.displayName, pattern),
        ilike(supporter.firstName, pattern),
        ilike(supporter.lastName, pattern),
        ilike(supporter.email, pattern),
        ilike(supporter.phone, pattern),
        ilike(supporter.city, pattern),
      ),
    );
  }
  if (q.type) conds.push(eq(supporter.type, q.type));
  if (q.categoryId) conds.push(eq(supporter.categoryId, q.categoryId));
  if (q.city) conds.push(ilike(supporter.city, `%${escapeLike(q.city)}%`));
  if (q.tagId) {
    conds.push(
      sql`exists (select 1 from "supporter_tag" st where st.supporter_id = ${supporter.id} and st.tag_id = ${q.tagId}::uuid)`,
    );
  }
  if (q.noContactMonths) {
    conds.push(
      sql`(${lastContactSql} is null or ${lastContactSql} < now() - (${q.noContactMonths}::int * interval '1 month'))`,
    );
  }
  return conds.length ? and(...conds) : undefined;
}

export type SupporterListRow = {
  id: string;
  displayName: string;
  type: "individual" | "company" | "foundation" | "partner";
  categoryId: string | null;
  categoryNameRo: string | null;
  categoryNameEn: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  locale: string | null;
  totalBase: string;
  lastDonationOn: string | null;
  lastInteractionAt: Date | string | null;
  nextReminderDate: string | null;
  anonymizedAt: Date | null;
  tags: Array<{ id: string; name: string; group: "industry" | "city" | "interest" }>;
};

export async function listSupporters(q: SupportersQuery): Promise<{
  rows: SupporterListRow[];
  total: number;
  totalPages: number;
}> {
  const where = listWhere(q);
  const dir = q.dir;
  const orderBy = (() => {
    switch (q.sort) {
      case "type":
        return [sql`${supporter.type} ${sql.raw(dir)}`, asc(supporter.displayName)];
      case "category":
        return [sql`${category.nameRo} ${sql.raw(dir)} nulls last`, asc(supporter.displayName)];
      case "totalBase":
        return [sql`${totalBaseSql} ${sql.raw(dir)}`, asc(supporter.displayName)];
      case "lastContact":
        return [sql`${lastContactSql} ${sql.raw(dir)} nulls last`, asc(supporter.displayName)];
      case "nextReminder":
        return [sql`${nextReminderSql} ${sql.raw(dir)} nulls last`, asc(supporter.displayName)];
      case "createdAt":
        return [sql`${supporter.createdAt} ${sql.raw(dir)}`, asc(supporter.displayName)];
      case "name":
      default:
        return [dir === "desc" ? desc(supporter.displayName) : asc(supporter.displayName)];
    }
  })();

  const offset = (q.page - 1) * q.pageSize;
  const [countRow] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(supporter)
    .leftJoin(category, eq(category.id, supporter.categoryId))
    .where(where);

  const rows = await db
    .select({
      id: supporter.id,
      displayName: supporter.displayName,
      type: supporter.type,
      categoryId: supporter.categoryId,
      categoryNameRo: category.nameRo,
      categoryNameEn: category.nameEn,
      email: supporter.email,
      phone: supporter.phone,
      city: supporter.city,
      locale: supporter.locale,
      totalBase: totalBaseSql,
      lastDonationOn: lastDonationSql,
      lastInteractionAt: lastContactSql,
      nextReminderDate: nextReminderSql,
      anonymizedAt: supporter.anonymizedAt,
    })
    .from(supporter)
    .leftJoin(category, eq(category.id, supporter.categoryId))
    .where(where)
    .orderBy(...orderBy)
    .limit(q.pageSize)
    .offset(offset);

  const ids = rows.map((r) => r.id);
  const tagRows = ids.length
    ? await db
        .select({
          supporterId: supporterTag.supporterId,
          id: tag.id,
          name: tag.name,
          group: tag.group,
        })
        .from(supporterTag)
        .innerJoin(tag, eq(tag.id, supporterTag.tagId))
        .where(inArray(supporterTag.supporterId, ids))
        .orderBy(asc(tag.name))
    : [];

  const tagsBySupporter = new Map<string, SupporterListRow["tags"]>();
  for (const t of tagRows) {
    const arr = tagsBySupporter.get(t.supporterId) ?? [];
    arr.push({ id: t.id, name: t.name, group: t.group });
    tagsBySupporter.set(t.supporterId, arr);
  }

  const total = countRow?.n ?? 0;
  return {
    rows: rows.map((r) => ({ ...r, tags: tagsBySupporter.get(r.id) ?? [] })),
    total,
    totalPages: Math.max(1, Math.ceil(total / q.pageSize)),
  };
}

export async function listSupportersForExport(
  q: SupportersQuery,
): Promise<SupporterListRow[]> {
  const all: SupporterListRow[] = [];
  let page = 1;
  // 100 pe pagină; plafon de siguranță 20.000 de rânduri.
  while (page <= 200) {
    const res = await listSupporters({ ...q, page, pageSize: 100 });
    all.push(...res.rows);
    if (page >= res.totalPages) break;
    page++;
  }
  return all;
}

export async function getSupportersFilterOptions() {
  const [categories, tags, cities] = await Promise.all([
    db
      .select({ id: category.id, key: category.key, nameRo: category.nameRo, nameEn: category.nameEn })
      .from(category)
      .orderBy(asc(category.nameRo)),
    db.select({ id: tag.id, name: tag.name, group: tag.group }).from(tag).orderBy(asc(tag.group), asc(tag.name)),
    db
      .selectDistinct({ city: supporter.city })
      .from(supporter)
      .where(sql`${supporter.city} is not null and ${supporter.city} <> ''`)
      .orderBy(asc(supporter.city)),
  ]);
  return {
    categories,
    tags,
    cities: cities.map((c) => c.city).filter((c): c is string => Boolean(c)),
  };
}

export type SupporterSummary = NonNullable<Awaited<ReturnType<typeof getSupporterSummary>>>;

/**
 * Fișa completă folosită de paginile părții 2 și de părțile 3/4 (AI, fluxuri):
 * date, contacte, taguri, totaluri, ultimele donații, activitate și remindere active.
 */
export async function getSupporterSummary(id: string) {
  const [row] = await db
    .select({
      s: supporter,
      cat: {
        id: category.id,
        key: category.key,
        nameRo: category.nameRo,
        nameEn: category.nameEn,
      },
      ownerName: user.name,
    })
    .from(supporter)
    .leftJoin(category, eq(category.id, supporter.categoryId))
    .leftJoin(user, eq(user.id, supporter.ownerId))
    .where(eq(supporter.id, id))
    .limit(1);
  if (!row) return null;

  const [contacts, tagRows, totalRow, donations, activities, reminders, baseCurrency] = await Promise.all([
    db.select().from(contact).where(eq(contact.supporterId, id)).orderBy(asc(contact.createdAt)),
    db
      .select({ id: tag.id, name: tag.name, group: tag.group })
      .from(supporterTag)
      .innerJoin(tag, eq(tag.id, supporterTag.tagId))
      .where(eq(supporterTag.supporterId, id))
      .orderBy(asc(tag.name)),
    db
      .select({
        count: sql<number>`count(*)::int`,
        totalBase: sql<string>`coalesce(sum(${donation.amountBase}), 0)`,
        firstDonationOn: sql<string | null>`to_char(min(${donation.receivedOn}), 'YYYY-MM-DD')`,
        lastDonationOn: sql<string | null>`to_char(max(${donation.receivedOn}), 'YYYY-MM-DD')`,
      })
      .from(donation)
      .where(eq(donation.supporterId, id)),
    db
      .select()
      .from(donation)
      .where(eq(donation.supporterId, id))
      .orderBy(desc(donation.receivedOn), desc(donation.createdAt))
      .limit(200),
    db
      .select()
      .from(activity)
      .where(eq(activity.supporterId, id))
      .orderBy(desc(activity.occurredAt), desc(activity.createdAt))
      .limit(200),
    db
      .select()
      .from(reminder)
      .where(and(eq(reminder.supporterId, id), ne(reminder.status, "done")))
      .orderBy(asc(reminder.dueDate)),
    getBaseCurrency(),
  ]);

  const totals = totalRow[0] ?? { count: 0, totalBase: "0", firstDonationOn: null, lastDonationOn: null };
  return {
    supporter: row.s,
    category: row.cat?.id ? row.cat : null,
    ownerName: row.ownerName ?? null,
    contacts,
    tags: tagRows,
    totals: { ...totals, baseCurrency },
    donations,
    activities,
    reminders,
  };
}

/** Toate datele unui susținător pentru cererea GDPR (fără limite de istoric). */
export async function getSupporterGdprExport(id: string) {
  const summary = await getSupporterSummary(id);
  if (!summary) return null;
  const [allDonations, allActivities, allReminders] = await Promise.all([
    db.select().from(donation).where(eq(donation.supporterId, id)).orderBy(desc(donation.receivedOn)),
    db.select().from(activity).where(eq(activity.supporterId, id)).orderBy(desc(activity.occurredAt)),
    db.select().from(reminder).where(eq(reminder.supporterId, id)).orderBy(desc(reminder.dueDate)),
  ]);
  return { ...summary, donations: allDonations, activities: allActivities, reminders: allReminders };
}

export type TodayReminder = {
  id: string;
  supporterId: string;
  supporterName: string;
  dueDate: string;
  reason: string;
  status: "open" | "done" | "snoozed";
  rule: string | null;
  assigneeName: string | null;
  createdAt: Date;
};

export async function listTodayReminders(today: string): Promise<TodayReminder[]> {
  const rows = await db
    .select({
      id: reminder.id,
      supporterId: reminder.supporterId,
      supporterName: supporter.displayName,
      dueDate: reminder.dueDate,
      reason: reminder.reason,
      status: reminder.status,
      rule: reminder.rule,
      assigneeName: user.name,
      createdAt: reminder.createdAt,
    })
    .from(reminder)
    .innerJoin(supporter, eq(supporter.id, reminder.supporterId))
    .leftJoin(user, eq(user.id, reminder.assigneeId))
    .where(and(ne(reminder.status, "done"), lte(reminder.dueDate, today)))
    .orderBy(asc(reminder.dueDate), asc(reminder.createdAt));
  return rows;
}

export async function getActiveUsers() {
  return db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(eq(user.active, true))
    .orderBy(asc(user.name));
}

export async function getSavedFilters(ownerId: string) {
  return db
    .select()
    .from(savedFilter)
    .where(eq(savedFilter.ownerId, ownerId))
    .orderBy(desc(savedFilter.createdAt));
}

export async function getRecentImportBatches(limit = 5) {
  return db
    .select({
      id: importBatch.id,
      fileName: importBatch.fileName,
      totalRows: importBatch.totalRows,
      imported: importBatch.imported,
      duplicates: importBatch.duplicates,
      skipped: importBatch.skipped,
      createdAt: importBatch.createdAt,
      createdByName: user.name,
    })
    .from(importBatch)
    .leftJoin(user, eq(user.id, importBatch.createdBy))
    .orderBy(desc(importBatch.createdAt))
    .limit(limit);
}

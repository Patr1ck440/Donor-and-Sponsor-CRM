/**
 * Date demo pentru dezvoltare: ~50 susținători fictivi și donații în RON/EUR pe 2025–2026.
 * Rulare: `npm run db:seed:demo` (idempotent; se poate rula și de mai multe ori).
 *
 * Folosește doar coloanele din contractul `src/db/schema/crm.ts` (partea 2).
 */
import "dotenv/config";
import { createHash } from "node:crypto";
import { and, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { activity, category, donation, exchangeRate, objective, setting, supporter, user } from "@/db/schema";
import { convert, crossRate, round2 } from "@/lib/currency";
import { getBaseCurrency, getRonRate } from "@/lib/exchange-rates";

const DEMO_SEED = 20261219;
const EUR_SHARE: Record<string, number> = {
  individual: 0.22,
  company: 0.45,
  foundation: 0.6,
  partner: 0.28,
};

const CATEGORIES = [
  { key: "individual_donors", nameRo: "Donatori persoane fizice", nameEn: "Individual donors" },
  { key: "corporate_sponsors", nameRo: "Sponsori companii", nameEn: "Corporate sponsors" },
  { key: "foundations", nameRo: "Fundații și granturi", nameEn: "Foundations and grants" },
  { key: "partners", nameRo: "Parteneri", nameEn: "Partners" },
] as const;

const FIRST_NAMES = [
  "Ana", "Ion", "Maria", "Andrei", "Elena", "Mihai", "Ioana", "Alexandru", "Cristina", "Sorin",
  "Diana", "Radu", "Gabriela", "Daniel", "Roxana", "Bogdan", "Simona", "Florin", "Alina", "Vlad",
  "Laura", "Cătălin", "Mihaela", "Ștefan", "Raluca",
];

const LAST_NAMES = [
  "Popescu", "Ionescu", "Dumitrescu", "Stan", "Radu", "Munteanu", "Constantin", "Marin", "Stoica",
  "Gheorghe", "Nistor", "Iliescu", "Dobre", "Lungu", "Matei", "Toma", "Cristea", "Barbu", "Neagu",
  "Enache", "Mihalache", "Șerban", "Mocanu", "Sandu", "Bălan",
];

const COMPANIES = [
  "Tehnica Verde SRL", "Atelierul de Lumină SRL", "Nord Consulting SRL", "Casa Bunicilor SRL",
  "SoftParc SRL", "Grădina cu Flori SRL", "Medica Plus SRL", "Cărți și Idei SRL",
  "Delta Logistic SRL", "Podul de Piatră SRL", "Alba Impex SRL", "Nova Energie SRL",
];

const FOUNDATIONS = [
  "Fundația Speranță", "Fundația pentru Comunitate", "Fundația Zâmbetului",
  "Fundația Căminul Cald", "Fundația Rădăcini", "Fundația Viitor Împreună",
  "Fundația Lumina de la Capăt", "Fundația Sfântul Nicolae",
];

const PARTNERS = [
  "Asociația Prietenii Spitalului", "Liceul Teoretic Exemplu", "Parohia Sfânta Maria",
  "Clubul Rotary Local", "Biblioteca Județeană",
];

const CITIES = [
  "Cluj-Napoca", "București", "Iași", "Timișoara", "Brașov", "Sibiu", "Oradea", "Constanța",
  "Craiova", "Arad", "Pitești", "Bacău",
];

const PROJECTS = [
  "Îngrijire paliativă",
  "Sprijin pentru familii",
  "Echipamente medicale",
  "Renovare centru",
  "Voluntariat",
  "Consiliere și acompaniere",
];

const KINDS = ["one_time", "one_time", "one_time", "recurring", "in_memoriam"] as const;

const APPROX_RON: Record<string, number> = {
  RON: 1,
  EUR: 4.98,
  USD: 4.55,
  GBP: 5.8,
  CHF: 5.15,
  HUF: 0.0125,
  MDL: 0.255,
};

function mulberry32(seed: number) {
  return function next() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(DEMO_SEED);
const randInt = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)];

/** UUID determinist, ca seed-ul demo să fie idempotent. */
function demoId(kind: string, index: number): string {
  const hash = createHash("sha1").update(`donorcrm-demo:${kind}:${index}`).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-5${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function randomDay(startIso: string, endIso: string): string {
  const start = Date.parse(`${startIso}T00:00:00Z`);
  const end = Date.parse(`${endIso}T00:00:00Z`);
  const days = Math.max(0, Math.floor((end - start) / DAY_MS));
  return isoDay(new Date(start + Math.floor(rand() * (days + 1)) * DAY_MS));
}

function syntheticRate(currency: string, day: string): number {
  if (currency === "RON") return 1;
  const base = APPROX_RON[currency] ?? 4.5;
  const [year, month] = day.split("-").map(Number);
  const drift = ((year - 2025) * 12 + month) * 0.004;
  return Number((base + drift).toFixed(4));
}

interface DemoSupporter {
  index: number;
  id: string;
  type: "individual" | "company" | "foundation" | "partner";
  categoryKey: (typeof CATEGORIES)[number]["key"];
  firstName: string | null;
  lastName: string | null;
  displayName: string;
  email: string;
  city: string;
  locale: "ro" | "en";
  notes: string;
  lapsed: boolean;
}

function buildSupporters(): DemoSupporter[] {
  const result: DemoSupporter[] = [];
  let index = 0;

  for (let i = 0; i < 25; i++, index++) {
    const firstName = FIRST_NAMES[i % FIRST_NAMES.length];
    const lastName = LAST_NAMES[(i * 7 + 3) % LAST_NAMES.length];
    result.push({
      index,
      id: demoId("supporter", index),
      type: "individual",
      categoryKey: "individual_donors",
      firstName,
      lastName,
      displayName: `${firstName} ${lastName}`,
      email: `donator${index + 1}@example.com`,
      city: pick(CITIES),
      locale: rand() < 0.15 ? "en" : "ro",
      notes: "Susținător fictiv (date demo).",
      lapsed: index % 7 === 1,
    });
  }

  for (let i = 0; i < COMPANIES.length; i++, index++) {
    result.push({
      index,
      id: demoId("supporter", index),
      type: "company",
      categoryKey: "corporate_sponsors",
      firstName: null,
      lastName: null,
      displayName: COMPANIES[i],
      email: `contact${index + 1}@example.com`,
      city: pick(CITIES),
      locale: rand() < 0.25 ? "en" : "ro",
      notes: "Companie fictivă (date demo).",
      lapsed: index % 7 === 1,
    });
  }

  for (let i = 0; i < FOUNDATIONS.length; i++, index++) {
    result.push({
      index,
      id: demoId("supporter", index),
      type: "foundation",
      categoryKey: "foundations",
      firstName: null,
      lastName: null,
      displayName: FOUNDATIONS[i],
      email: `fond${index + 1}@example.com`,
      city: pick(CITIES),
      locale: rand() < 0.2 ? "en" : "ro",
      notes: "Fundație fictivă (date demo).",
      lapsed: index % 7 === 1,
    });
  }

  for (let i = 0; i < PARTNERS.length; i++, index++) {
    result.push({
      index,
      id: demoId("supporter", index),
      type: "partner",
      categoryKey: "partners",
      firstName: null,
      lastName: null,
      displayName: PARTNERS[i],
      email: `partener${index + 1}@example.com`,
      city: pick(CITIES),
      locale: rand() < 0.2 ? "en" : "ro",
      notes: "Partener fictiv (date demo).",
      lapsed: index % 7 === 1,
    });
  }

  return result;
}

interface DemoDonation {
  index: number;
  id: string;
  supporter: DemoSupporter;
  amount: number;
  currency: "RON" | "EUR";
  day: string;
  project: string;
  kind: string;
}

function donationRange(s: DemoSupporter): { min: number; max: number } {
  switch (s.type) {
    case "company":
      return { min: 1000, max: 20000 };
    case "foundation":
      return { min: 5000, max: 40000 };
    case "partner":
      return { min: 500, max: 8000 };
    case "individual":
    default:
      return { min: 50, max: 1500 };
  }
}

async function main() {
  // Referințe de bază (dacă seed-ul normal nu a rulat încă).
  await db.insert(category).values([...CATEGORIES]).onConflictDoNothing();
  await db
    .insert(setting)
    .values([
      { key: "currency.base", value: "RON" },
      { key: "currency.enabled", value: ["RON", "EUR", "USD"] },
      { key: "locale.default", value: "ro" },
    ])
    .onConflictDoNothing();

  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? "admin@hospice.local").toLowerCase();
  const admin = await db.query.user.findFirst({ where: eq(user.email, adminEmail) });
  const ownerId = admin?.id ?? null;

  const categories = await db.select().from(category);
  const categoryByKey = new Map(categories.map((c) => [c.key, c.id]));

  const supporters = buildSupporters();

  // Susținătorii (idempotent prin UUID determinist).
  for (const s of supporters) {
    const createdDay = randomDay("2024-01-15", "2024-12-15");
    await db
      .insert(supporter)
      .values({
        id: s.id,
        type: s.type,
        categoryId: categoryByKey.get(s.categoryKey) ?? null,
        firstName: s.firstName,
        lastName: s.lastName,
        displayName: s.displayName,
        email: s.email,
        phone: `+40 7${randInt(10, 99)} ${randInt(100, 999)} ${randInt(100, 999)}`,
        city: s.city,
        locale: s.locale,
        notes: s.notes,
        ownerId,
        createdAt: new Date(`${createdDay}T09:00:00Z`),
        updatedAt: new Date(`${createdDay}T09:00:00Z`),
      })
      .onConflictDoNothing();
  }

  // Donații: 2025–2026, RON și EUR; câțiva susținători sunt inactivi de peste 6 luni.
  const donations: DemoDonation[] = [];
  let donationIndex = 0;
  for (const s of supporters) {
    const isRecent = !s.lapsed && s.index % 5 === 0;
    const count =
      s.type === "company"
        ? randInt(3, 6)
        : s.type === "foundation"
          ? randInt(2, 5)
          : s.type === "partner"
            ? randInt(1, 3)
            : randInt(1, 4);

    for (let j = 0; j < count; j++) {
      let day: string;
      if (s.lapsed) {
        day = randomDay("2025-02-01", "2025-08-31");
      } else if (isRecent && j === 0) {
        day = randomDay("2026-12-01", "2026-12-15");
      } else {
        day = randomDay("2025-01-10", "2026-12-15");
      }
      const currency: "RON" | "EUR" = rand() < EUR_SHARE[s.type] ? "EUR" : "RON";
      const { min, max } = donationRange(s);
      let amount = randInt(min, max);
      const step = currency === "EUR" ? 10 : 50;
      amount = Math.max(step, Math.round(amount / step) * step);
      if (currency === "EUR" && s.type === "individual") amount = Math.max(10, amount);
      const index = donationIndex++;
      donations.push({
        index,
        id: demoId("donation", index),
        supporter: s,
        amount,
        currency,
        day,
        project: pick(PROJECTS),
        kind: pick(KINDS),
      });
    }
  }

  // Cursuri sintetice pentru zilele din demo (BNR publică doar cursul zilei curente).
  const baseCurrency = await getBaseCurrency();
  const ratePairs = new Map<string, { day: string; currency: string; rate: number }>();
  for (const d of donations) {
    for (const currency of new Set([d.currency, baseCurrency])) {
      if (currency === "RON") continue;
      const key = `${d.day}:${currency}`;
      if (!ratePairs.has(key)) {
        ratePairs.set(key, { day: d.day, currency, rate: syntheticRate(currency, d.day) });
      }
    }
  }
  if (ratePairs.size > 0) {
    await db
      .insert(exchangeRate)
      .values(
        Array.from(ratePairs.values()).map((r) => ({
          day: r.day,
          currency: r.currency,
          rate: String(r.rate),
          source: "demo",
        })),
      )
      .onConflictDoNothing();
  }

  const rateCache = new Map<string, number>();
  async function ronRate(currency: string, day: string): Promise<number> {
    if (currency === "RON") return 1;
    const key = `${currency}:${day}`;
    let rate = rateCache.get(key);
    if (rate === undefined) {
      rate = await getRonRate(currency, day);
      rateCache.set(key, rate);
    }
    return rate;
  }

  const latestContact = new Map<string, Date>();
  const touch = (supporterId: string, date: Date) => {
    const current = latestContact.get(supporterId);
    if (!current || date > current) latestContact.set(supporterId, date);
  };

  let activityIndex = 0;
  for (const d of donations) {
    const currencyRate = await ronRate(d.currency, d.day);
    const baseRate = await ronRate(baseCurrency, d.day);
    const rates = { [d.currency]: currencyRate, [baseCurrency]: baseRate };
    const amountBase = round2(convert(d.amount, d.currency, baseCurrency, rates));
    const rate = crossRate(d.currency, baseCurrency, rates);
    const occurredAt = new Date(`${d.day}T10:00:00Z`);
    await db
      .insert(donation)
      .values({
        id: d.id,
        supporterId: d.supporter.id,
        amount: String(d.amount),
        currency: d.currency,
        amountBase: String(amountBase),
        baseCurrency,
        exchangeRate: String(rate),
        receivedOn: d.day,
        project: d.project,
        kind: d.kind,
        createdBy: ownerId,
        createdAt: occurredAt,
      })
      .onConflictDoNothing();
    touch(d.supporter.id, occurredAt);

    await db
      .insert(activity)
      .values({
        id: demoId("activity-donation", activityIndex++),
        supporterId: d.supporter.id,
        type: "donation",
        summary: `Donație ${d.amount} ${d.currency} — ${d.project}`,
        occurredAt,
        userId: ownerId,
        source: "demo",
      })
      .onConflictDoNothing();
  }

  // Câteva activități suplimentare (apeluri, emailuri) pentru timeline.
  for (const s of supporters) {
    const extraCount = s.lapsed ? 1 : s.index % 3;
    for (let j = 0; j < extraCount; j++) {
      const type = pick(["call", "email", "note"] as const);
      const day = s.lapsed
        ? randomDay("2025-03-01", "2025-07-31")
        : randomDay("2025-06-01", "2026-12-10");
      const occurredAt = new Date(`${day}T12:00:00Z`);
      const summary =
        type === "call"
          ? "Apel de mulțumire și informare"
          : type === "email"
            ? "Email cu noutăți despre proiecte"
            : "Notă internă despre discuție";
      await db
        .insert(activity)
        .values({
          id: demoId("activity-extra", activityIndex++),
          supporterId: s.id,
          type,
          summary,
          occurredAt,
          userId: ownerId,
          source: "demo",
        })
        .onConflictDoNothing();
      touch(s.id, occurredAt);
    }
  }

  // last_contact_at = cea mai recentă interacțiune.
  for (const s of supporters) {
    const last = latestContact.get(s.id);
    if (last) {
      await db
        .update(supporter)
        .set({ lastContactAt: last })
        .where(eq(supporter.id, s.id));
    }
  }

  // Obiective pe categorii (partea 3): anul curent și următorul, calculate din donațiile demo.
  const currentYear = new Date().getFullYear();
  const nextYear = currentYear + 1;
  const raisedRows = await db
    .select({
      categoryId: supporter.categoryId,
      raised: sql<string>`coalesce(sum(${donation.amountBase}), 0)::text`,
      supporters: sql<number>`count(distinct ${donation.supporterId})::int`,
    })
    .from(donation)
    .innerJoin(supporter, eq(donation.supporterId, supporter.id))
    .where(
      and(
        gte(donation.receivedOn, `${currentYear}-01-01`),
        lte(donation.receivedOn, `${currentYear}-12-31`),
      ),
    )
    .groupBy(supporter.categoryId);
  const raisedByCategory = new Map(
    raisedRows
      .filter((r): r is typeof r & { categoryId: string } => Boolean(r.categoryId))
      .map((r) => [r.categoryId, { raised: Number(r.raised), supporters: Number(r.supporters) }]),
  );
  const roundTarget = (value: number) => Math.max(1_000, Math.round(value / 500) * 500);
  for (const c of CATEGORIES) {
    const categoryId = categoryByKey.get(c.key);
    if (!categoryId) continue;
    const current = raisedByCategory.get(categoryId) ?? { raised: 0, supporters: 0 };
    const targetNow = roundTarget(current.raised > 0 ? current.raised * 1.25 : 5_000);
    const targetNext = roundTarget(Math.max(targetNow, current.raised) * 1.2 + 5_000);
    await db
      .insert(objective)
      .values([
        {
          categoryId,
          year: currentYear,
          targetAmount: targetNow.toFixed(2),
          targetSupporters: Math.max(2, Math.ceil(current.supporters * 1.3)),
          notes: `Obiectiv demo ${currentYear}`,
        },
        {
          categoryId,
          year: nextYear,
          targetAmount: targetNext.toFixed(2),
          targetSupporters: Math.max(4, Math.ceil(current.supporters * 1.3) + 2),
          notes: `Obiectiv demo ${nextYear}`,
        },
      ])
      .onConflictDoNothing();
  }

  console.log(
    `Demo: ${supporters.length} susținători, ${donations.length} donații (RON/EUR, 2025–2026), ${activityIndex} activități, obiective ${currentYear}/${nextYear}.`,
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

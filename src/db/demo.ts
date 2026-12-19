/**
 * Date demo pentru prezentare: ~140 de susținători fictivi pe toate categoriile, donații în
 * RON/EUR pe 2025–2026, taguri, activitate, remindere pentru azi, obiective cu progres între
 * 30% și 90%, fluxul de mulțumire activ în mod test (emailuri în Mailpit).
 *
 * Rulare: `npm run db:seed:demo` (idempotent) sau `npm run demo:reset` / butonul din Setări.
 */
import { createHash } from "node:crypto";
import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  activity,
  category,
  consent,
  donation,
  exchangeRate,
  flow,
  flowStep,
  objective,
  reminder,
  setting,
  supporter,
  supporterTag,
  tag,
  template,
  user,
} from "@/db/schema";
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
  "Ana",
  "Ion",
  "Maria",
  "Andrei",
  "Elena",
  "Mihai",
  "Ioana",
  "Alexandru",
  "Cristina",
  "Sorin",
  "Diana",
  "Radu",
  "Gabriela",
  "Daniel",
  "Roxana",
  "Bogdan",
  "Simona",
  "Florin",
  "Alina",
  "Vlad",
  "Laura",
  "Cătălin",
  "Mihaela",
  "Ștefan",
  "Raluca",
];

const LAST_NAMES = [
  "Popescu",
  "Ionescu",
  "Dumitrescu",
  "Stan",
  "Radu",
  "Munteanu",
  "Constantin",
  "Marin",
  "Stoica",
  "Gheorghe",
  "Nistor",
  "Iliescu",
  "Dobre",
  "Lungu",
  "Matei",
  "Toma",
  "Cristea",
  "Barbu",
  "Neagu",
  "Enache",
  "Mihalache",
  "Șerban",
  "Mocanu",
  "Sandu",
  "Bălan",
];

const COMPANIES = [
  "Tehnica Verde SRL",
  "Atelierul de Lumină SRL",
  "Nord Consulting SRL",
  "Casa Bunicilor SRL",
  "SoftParc SRL",
  "Grădina cu Flori SRL",
  "Medica Plus SRL",
  "Cărți și Idei SRL",
  "Delta Logistic SRL",
  "Podul de Piatră SRL",
  "Alba Impex SRL",
  "Nova Energie SRL",
  "Banca Comunității SA",
  "Farmacia Sănătatea SRL",
  "Construct Est SRL",
  "Agro Câmpia SRL",
  "Transilvania Tech SRL",
  "Brutăria Bunului Gust SRL",
  "Optica Clară SRL",
  "Auto Service Rapid SRL",
];

const FOUNDATIONS = [
  "Fundația Speranță",
  "Fundația pentru Comunitate",
  "Fundația Zâmbetului",
  "Fundația Căminul Cald",
  "Fundația Rădăcini",
  "Fundația Viitor Împreună",
  "Fundația Lumina de la Capăt",
  "Fundația Sfântul Nicolae",
  "Fundația Inimă Deschisă",
  "Fundația Pentru Bătrâni",
  "Fundația Bucuria Dăruirii",
  "Fundația Mâini Întinse",
];

const PARTNERS = [
  "Asociația Prietenii Spitalului",
  "Liceul Teoretic Exemplu",
  "Parohia Sfânta Maria",
  "Clubul Rotary Local",
  "Biblioteca Județeană",
  "Universitatea de Medicină",
  "Asociația Voluntarilor Cluj",
  "Primăria Municipiului",
  "Corul Armonia",
  "Clubul Sportiv Olimpia",
];

const CITIES = [
  "Cluj-Napoca",
  "București",
  "Iași",
  "Timișoara",
  "Brașov",
  "Sibiu",
  "Oradea",
  "Constanța",
  "Craiova",
  "Arad",
  "Pitești",
  "Bacău",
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

  for (let i = 0; i < 100; i++, index++) {
    const firstName = FIRST_NAMES[i % FIRST_NAMES.length];
    const lastName =
      LAST_NAMES[(i * 7 + 3 + Math.floor(i / FIRST_NAMES.length)) % LAST_NAMES.length];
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

export async function seedDemoData() {
  // Referințe de bază (dacă seed-ul normal nu a rulat încă).
  await db
    .insert(category)
    .values([...CATEGORIES])
    .onConflictDoNothing();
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
      await db.update(supporter).set({ lastContactAt: last }).where(eq(supporter.id, s.id));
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
  // Progres diferit pe categorii, ca dashboard-ul să arate și ce e aproape, și ce e în urmă.
  const PROGRESS: Record<string, number> = {
    individual_donors: 0.86,
    corporate_sponsors: 0.64,
    foundations: 0.47,
    partners: 0.31,
  };
  for (const c of CATEGORIES) {
    const categoryId = categoryByKey.get(c.key);
    if (!categoryId) continue;
    const current = raisedByCategory.get(categoryId) ?? { raised: 0, supporters: 0 };
    const ratio = PROGRESS[c.key] ?? 0.5;
    const targetNow = roundTarget(current.raised > 0 ? current.raised / ratio : 5_000);
    const supportersNow = Math.max(2, Math.ceil(current.supporters / Math.min(0.95, ratio + 0.1)));
    const targetNext = roundTarget(targetNow * 1.2);
    for (const o of [
      { year: currentYear, targetAmount: targetNow, targetSupporters: supportersNow },
      {
        year: nextYear,
        targetAmount: targetNext,
        targetSupporters: Math.ceil(supportersNow * 1.2),
      },
    ]) {
      await db
        .insert(objective)
        .values({
          categoryId,
          year: o.year,
          targetAmount: o.targetAmount.toFixed(2),
          targetSupporters: o.targetSupporters,
          notes: `Obiectiv demo ${o.year}`,
        })
        .onConflictDoUpdate({
          target: [objective.categoryId, objective.year],
          set: { targetAmount: o.targetAmount.toFixed(2), targetSupporters: o.targetSupporters },
        });
    }
  }

  // Taguri: oraș, industrie (firme) și interes.
  const INTERESTS = ["Îngrijire paliativă", "Familii", "Echipamente", "Voluntariat", "Evenimente"];
  const INDUSTRIES = ["IT", "Sănătate", "Retail", "Construcții", "Financiar", "Agricultură"];
  const tagIds = new Map<string, string>();
  const tagFor = async (name: string, group: "city" | "industry" | "interest") => {
    const key = `${group}:${name}`;
    const known = tagIds.get(key);
    if (known) return known;
    await db.insert(tag).values({ name, group }).onConflictDoNothing();
    const [row] = await db
      .select({ id: tag.id })
      .from(tag)
      .where(and(eq(tag.name, name), eq(tag.group, group)))
      .limit(1);
    tagIds.set(key, row.id);
    return row.id;
  };
  for (const s of supporters) {
    const ids = [await tagFor(s.city, "city"), await tagFor(pick(INTERESTS), "interest")];
    if (s.type === "company") ids.push(await tagFor(pick(INDUSTRIES), "industry"));
    await db
      .insert(supporterTag)
      .values(ids.map((tagId) => ({ supporterId: s.id, tagId })))
      .onConflictDoNothing();
  }

  // Remindere pentru ecranul „Azi”: câteva scadente azi, câteva restante.
  const today = isoDay(new Date());
  const reminderTexts = [
    "Sună pentru a mulțumi pentru sprijinul din decembrie",
    "Trimite invitația la evenimentul de Crăciun",
    "Discută reînnoirea sponsorizării pe 2027",
    "Întreabă dacă vrea să devină donator lunar",
    "Trimite raportul de impact pe 2026",
    "Programează o vizită la centru",
  ];
  for (let i = 0; i < 8; i++) {
    const s = supporters[(i * 13 + 5) % supporters.length];
    await db
      .insert(reminder)
      .values({
        id: demoId("reminder", i),
        supporterId: s.id,
        dueDate: i < 5 ? today : isoDay(new Date(Date.now() - (i - 3) * DAY_MS)),
        reason: reminderTexts[i % reminderTexts.length],
        assigneeId: ownerId,
        status: "open",
      })
      .onConflictDoNothing();
  }

  await enableDemoFlows(supporters.map((s) => s.id));

  console.log(
    `Demo: ${supporters.length} susținători, ${donations.length} donații (RON/EUR, 2025–2026), ${activityIndex} activități, obiective ${currentYear}/${nextYear}.`,
  );
  return { supporters: supporters.length, donations: donations.length };
}

/**
 * Fluxul de mulțumire activ, în mod test: o donație nouă trimite imediat emailul în Mailpit.
 * Fără aprobare și fără ore de liniște, ca să meargă live în prezentare.
 */
async function enableDemoFlows(supporterIds: string[]) {
  for (const [key, value] of [
    ["flows.test_mode", true],
    ["flows.require_approval", false],
    ["flows.use_ai", false],
    ["flows.quiet_hours", { start: 0, end: 0 }],
  ] as const) {
    await db
      .insert(setting)
      .values({ key, value })
      .onConflictDoUpdate({ target: setting.key, set: { value, updatedAt: new Date() } });
  }

  const subject = "Mulțumim pentru donația ta, {{prenume}}!";
  const body =
    "Bună, {{prenume}}!\n\nÎți mulțumim din suflet pentru donația de {{suma}} {{moneda}} din {{data_donatiei}} pentru {{proiect}}.\n\nDatorită ție, pacienții noștri și familiile lor primesc îngrijire și alinare când au cea mai mare nevoie.\n\nCu recunoștință,\nEchipa Hospice";
  let thankYou = await db.query.flow.findFirst({ where: eq(flow.name, "Mulțumire donație nouă") });
  if (!thankYou) {
    const [created] = await db
      .insert(flow)
      .values({
        name: "Mulțumire donație nouă",
        description: "Mulțumire imediat după donație",
        status: "active",
        triggerType: "donation.created",
        triggerConfig: { waitDays: 0 },
        maxMessagesPerMonth: 100,
      })
      .returning();
    thankYou = created;
  }
  await db.update(flow).set({ status: "active" }).where(eq(flow.id, thankYou.id));
  const steps = await db.select().from(flowStep).where(eq(flowStep.flowId, thankYou.id));
  if (steps.length === 0) {
    await db.insert(flowStep).values({
      flowId: thankYou.id,
      position: 0,
      type: "email",
      subject,
      body,
      delayDays: 0,
    });
  } else {
    // textul demo direct pe pas, fără șablon (șablonul seed are mai puțină personalizare)
    await db
      .update(flowStep)
      .set({ templateId: null, subject, body })
      .where(and(eq(flowStep.flowId, thankYou.id), eq(flowStep.type, "email")));
  }
  void template;

  // Consimțământ email pentru toți susținătorii demo (date fictive).
  for (let i = 0; i < supporterIds.length; i += 50) {
    const chunk = supporterIds.slice(i, i + 50);
    const existing = await db
      .select({ supporterId: consent.supporterId })
      .from(consent)
      .where(and(inArray(consent.supporterId, chunk), eq(consent.channel, "email")));
    const have = new Set(existing.map((e) => e.supporterId));
    await db
      .update(consent)
      .set({ status: "opted_in" })
      .where(and(inArray(consent.supporterId, chunk), eq(consent.channel, "email")));
    const missing = chunk.filter((id) => !have.has(id));
    if (missing.length) {
      await db.insert(consent).values(
        missing.map((supporterId) => ({
          supporterId,
          channel: "email" as const,
          status: "opted_in" as const,
          source: "demo",
        })),
      );
    }
  }
}

/**
 * Șterge toate datele CRM, fluxurile și analizele AI, apoi pune la loc datele demo.
 * Utilizatorii, setările și jurnalul de audit rămân. Folosit de butonul din Setări.
 */
export async function resetDemoData() {
  await db.execute(sql`
    TRUNCATE supporter, objective, flow, template, tag, board_report, ai_daily_insight,
      ai_tag_suggestion, domain_event
    RESTART IDENTITY CASCADE
  `);
  const result = await seedDemoData();
  // Analizele zilnice (risc de pierdere, pe cine sun azi) au fost șterse: le refacem acum.
  // Dacă AI-ul nu răspunde, rămân explicațiile deterministe.
  const { generateDailyInsights } = await import("@/modules/ai/daily-insights");
  await generateDailyInsights().catch((err) => console.warn("[demo] insights:", err));
  return result;
}

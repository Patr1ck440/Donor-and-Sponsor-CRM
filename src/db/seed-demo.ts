/**
 * Date demo pentru verificarea părții 3 (obiective, rapoarte, AI): susținători în toate
 * cele 4 categorii, donații în 2025 și 2026, obiective pentru anul curent și următor.
 * Rulare: `npm run db:seed:demo`. Nu face nimic dacă există deja susținători.
 */
import "dotenv/config";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { category, donation, objective, supporter, user } from "@/db/schema";

const CURRENT_YEAR = new Date().getFullYear();
const PREV_YEAR = CURRENT_YEAR - 1;
const NEXT_YEAR = CURRENT_YEAR + 1;

type CatKey = "individual_donors" | "corporate_sponsors" | "foundations" | "partners";
type SType = "individual" | "company" | "foundation" | "partner";

interface DemoSupporter {
  key: string;
  type: SType;
  categoryKey: CatKey;
  displayName: string;
  firstName?: string;
  lastName?: string;
  city: string;
  notes?: string;
  /** [an, luna (1-12), suma în RON, tip] */
  donations: [year: number, month: number, amount: number, kind?: "one_time" | "recurring" | "in_memoriam"][];
}

const DEMO: DemoSupporter[] = [
  // ----- Persoane fizice -----
  {
    key: "maria",
    type: "individual",
    categoryKey: "individual_donors",
    displayName: "Maria Popescu",
    firstName: "Maria",
    lastName: "Popescu",
    city: "Cluj-Napoca",
    notes: "Susține programul de îngrijire paliativă la domiciliu; donează lunar.",
    donations: [
      [PREV_YEAR, 1, 250, "recurring"],
      [PREV_YEAR, 4, 250, "recurring"],
      [PREV_YEAR, 9, 250, "recurring"],
      [CURRENT_YEAR, 1, 300, "recurring"],
      [CURRENT_YEAR, 3, 300, "recurring"],
      [CURRENT_YEAR, 6, 300, "recurring"],
      [CURRENT_YEAR, 10, 400, "recurring"],
    ],
  },
  {
    key: "andrei",
    type: "individual",
    categoryKey: "individual_donors",
    displayName: "Andrei Ionescu",
    firstName: "Andrei",
    lastName: "Ionescu",
    city: "București",
    notes: "Interesat de programele pentru copii și de voluntariat.",
    donations: [
      [PREV_YEAR, 3, 500],
      [PREV_YEAR, 11, 500],
      [CURRENT_YEAR, 2, 750],
      [CURRENT_YEAR, 5, 1000],
      [CURRENT_YEAR, 9, 800],
    ],
  },
  {
    key: "elena",
    type: "individual",
    categoryKey: "individual_donors",
    displayName: "Elena Dumitrescu",
    firstName: "Elena",
    lastName: "Dumitrescu",
    city: "Timișoara",
    notes: "Donează în memoria mamei sale; preferă comunicarea pe email.",
    donations: [
      [CURRENT_YEAR, 1, 400, "in_memoriam"],
      [CURRENT_YEAR, 4, 400, "in_memoriam"],
      [CURRENT_YEAR, 8, 600, "in_memoriam"],
    ],
  },
  {
    key: "ioan",
    type: "individual",
    categoryKey: "individual_donors",
    displayName: "Ioan Munteanu",
    firstName: "Ioan",
    lastName: "Munteanu",
    city: "Iași",
    notes: "A donat constant în 2025; nu a mai donat anul acesta.",
    donations: [
      [PREV_YEAR, 2, 600, "recurring"],
      [PREV_YEAR, 6, 600, "recurring"],
      [PREV_YEAR, 10, 600, "recurring"],
    ],
  },
  {
    key: "ana",
    type: "individual",
    categoryKey: "individual_donors",
    displayName: "Ana Stoica",
    firstName: "Ana",
    lastName: "Stoica",
    city: "Brașov",
    notes: "Voluntară la evenimente; donează ocazional.",
    donations: [
      [PREV_YEAR, 5, 200],
      [CURRENT_YEAR, 3, 200],
      [CURRENT_YEAR, 7, 250],
      [CURRENT_YEAR, 11, 350],
    ],
  },
  {
    key: "vlad",
    type: "individual",
    categoryKey: "individual_donors",
    displayName: "Vlad Georgescu",
    firstName: "Vlad",
    lastName: "Georgescu",
    city: "Sibiu",
    notes: "Donator nou în 2026.",
    donations: [
      [CURRENT_YEAR, 5, 1_200],
      [CURRENT_YEAR, 10, 1_500],
    ],
  },

  // ----- Companii -----
  {
    key: "technova",
    type: "company",
    categoryKey: "corporate_sponsors",
    displayName: "TechNova Software SRL",
    city: "Cluj-Napoca",
    notes: "Companie de software; susține proiectul Copiii Acasă și programe de educație.",
    donations: [
      [PREV_YEAR, 2, 8_000],
      [PREV_YEAR, 9, 6_000],
      [CURRENT_YEAR, 2, 10_000],
      [CURRENT_YEAR, 6, 12_000],
    ],
  },
  {
    key: "nordconstruct",
    type: "company",
    categoryKey: "corporate_sponsors",
    displayName: "NordConstruct Imobiliare SA",
    city: "București",
    notes: "Companie de construcții și imobiliare; interesează evenimentele caritabile.",
    donations: [
      [PREV_YEAR, 4, 5_000],
      [PREV_YEAR, 10, 5_000],
      [CURRENT_YEAR, 3, 7_500],
      [CURRENT_YEAR, 9, 7_500],
    ],
  },
  {
    key: "farmalex",
    type: "company",
    categoryKey: "corporate_sponsors",
    displayName: "Farmalex SRL",
    city: "Târgu Mureș",
    notes: "Producător de produse farmaceutice și medicale; campanie de sănătate în 2026.",
    donations: [
      [PREV_YEAR, 3, 4_000],
      [CURRENT_YEAR, 4, 5_500],
      [CURRENT_YEAR, 8, 4_500],
    ],
  },
  {
    key: "bancapis",
    type: "company",
    categoryKey: "corporate_sponsors",
    displayName: "Banca Pisău SA",
    city: "Cluj-Napoca",
    notes: "Bancă; sponsoriza evenimentul anual în 2025, fără donații în 2026.",
    donations: [
      [PREV_YEAR, 1, 15_000],
      [PREV_YEAR, 7, 10_000],
    ],
  },

  // ----- Fundații -----
  {
    key: "fundatiacopii",
    type: "foundation",
    categoryKey: "foundations",
    displayName: "Fundația Copiii Acasă",
    city: "Cluj-Napoca",
    notes: "Fundație parteneră pe programul de pediatrie paliativă și sprijin pentru copii.",
    donations: [
      [PREV_YEAR, 6, 9_000],
      [CURRENT_YEAR, 1, 12_000],
      [CURRENT_YEAR, 7, 8_000],
    ],
  },
  {
    key: "fundatiainnova",
    type: "foundation",
    categoryKey: "foundations",
    displayName: "Fundația Innova",
    city: "București",
    notes: "Grant pentru digitalizare și educație medicală.",
    donations: [
      [PREV_YEAR, 2, 7_000],
      [CURRENT_YEAR, 5, 6_000],
    ],
  },
  {
    key: "fundatiaverde",
    type: "foundation",
    categoryKey: "foundations",
    displayName: "Fundația Verde",
    city: "Oradea",
    notes: "Granturi de mediu; a susținut un proiect în 2025.",
    donations: [
      [PREV_YEAR, 4, 10_000],
      [PREV_YEAR, 11, 4_000],
    ],
  },

  // ----- Parteneri -----
  {
    key: "rotary",
    type: "partner",
    categoryKey: "partners",
    displayName: "Rotary Club Cluj",
    city: "Cluj-Napoca",
    notes: "Partener pentru evenimente și voluntariat.",
    donations: [
      [PREV_YEAR, 5, 2_000],
      [CURRENT_YEAR, 4, 3_000],
      [CURRENT_YEAR, 10, 2_000],
    ],
  },
  {
    key: "colegiu",
    type: "partner",
    categoryKey: "partners",
    displayName: "Asociația Medicilor din Iași",
    city: "Iași",
    notes: "Partener medical; sprijină îngrijirea paliativă și vârstnicii.",
    donations: [
      [CURRENT_YEAR, 2, 1_500],
      [CURRENT_YEAR, 6, 1_500],
      [CURRENT_YEAR, 9, 1_000],
    ],
  },
  {
    key: "liceu",
    type: "partner",
    categoryKey: "partners",
    displayName: "Liceul Teoretic Avram Iancu",
    city: "Cluj-Napoca",
    notes: "Partener educațional; elevii organizează colecte în fiecare an.",
    donations: [
      [PREV_YEAR, 12, 1_200],
      [CURRENT_YEAR, 3, 900],
      [CURRENT_YEAR, 12, 1_100],
    ],
  },
];

function isoDay(year: number, month: number, day = 12) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

async function main() {
  const [existing] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(supporter);
  if (Number(existing?.count ?? 0) > 0) {
    console.log("Există deja susținători în baza de date; seed-ul demo nu a fost aplicat.");
    process.exit(0);
  }

  const cats = await db.select().from(category);
  const catByKey = new Map(cats.map((c) => [c.key, c]));
  for (const needed of ["individual_donors", "corporate_sponsors", "foundations", "partners"] as const) {
    if (!catByKey.has(needed)) {
      throw new Error(`Lipsește categoria „${needed}”. Rulează mai întâi npm run db:seed.`);
    }
  }

  const admin = await db.query.user.findFirst({ where: eq(user.email, "admin@hospice.local") });
  const createdIds = new Map<string, string>();
  const raisedByCategory = new Map<string, { amount: number; supporters: Set<string> }>();

  for (const person of DEMO) {
    const cat = catByKey.get(person.categoryKey)!;
    const [row] = await db
      .insert(supporter)
      .values({
        type: person.type,
        categoryId: cat.id,
        firstName: person.firstName ?? null,
        lastName: person.lastName ?? null,
        displayName: person.displayName,
        email: `${person.key}@exemplu.local`,
        city: person.city,
        locale: "ro",
        notes: person.notes ?? null,
        ownerId: admin?.id ?? null,
      })
      .returning({ id: supporter.id });
    createdIds.set(person.key, row.id);

    for (const [year, month, amount, kind] of person.donations) {
      await db.insert(donation).values({
        supporterId: row.id,
        amount: amount.toFixed(2),
        currency: "RON",
        amountBase: amount.toFixed(2),
        baseCurrency: "RON",
        exchangeRate: "1",
        receivedOn: isoDay(year, month, 10 + (month % 15)),
        kind: kind ?? "one_time",
        project: person.categoryKey === "individual_donors" ? "Îngrijire paliativă" : "Programe hospice",
        createdBy: admin?.id ?? null,
      });
      if (year === CURRENT_YEAR) {
        const entry = raisedByCategory.get(cat.id) ?? { amount: 0, supporters: new Set<string>() };
        entry.amount += amount;
        entry.supporters.add(row.id);
        raisedByCategory.set(cat.id, entry);
      }
    }
  }

  // Obiective pentru anul curent: unele atinse, altele peste 50%, altele în progres.
  const currentFactors: Record<CatKey, number> = {
    individual_donors: 0.85, // atins
    corporate_sponsors: 1.55, // peste 50%
    foundations: 2.1, // peste 50%
    partners: 4.5, // în progres
  };
  const currentSupporterFactors: Record<CatKey, number> = {
    individual_donors: 1,
    corporate_sponsors: 1,
    foundations: 1,
    partners: 1,
  };

  for (const key of ["individual_donors", "corporate_sponsors", "foundations", "partners"] as const) {
    const cat = catByKey.get(key)!;
    const raised = raisedByCategory.get(cat.id) ?? { amount: 0, supporters: new Set<string>() };
    const factor = currentFactors[key];
    const targetAmount = Math.max(1_000, Math.round((raised.amount * factor) / 500) * 500);
    const supporterCount = Math.max(1, raised.supporters.size);
    const targetSupporters = Math.max(
      1,
      Math.round(supporterCount * currentSupporterFactors[key]),
    );

    await db
      .insert(objective)
      .values({
        categoryId: cat.id,
        year: CURRENT_YEAR,
        targetAmount: targetAmount.toFixed(2),
        targetSupporters,
        notes: `Obiectiv demo ${CURRENT_YEAR}`,
      })
      .onConflictDoNothing();

    await db
      .insert(objective)
      .values({
        categoryId: cat.id,
        year: NEXT_YEAR,
        targetAmount: (Math.max(1_000, Math.round((raised.amount * factor * 1.2) / 500) * 500) + 5_000).toFixed(2),
        targetSupporters: targetSupporters + 2,
        notes: `Obiectiv demo ${NEXT_YEAR}`,
      })
      .onConflictDoNothing();
  }

  console.log(
    `Demo creat: ${DEMO.length} susținători, ${DEMO.reduce((s, p) => s + p.donations.length, 0)} donații, obiective pentru ${CURRENT_YEAR} și ${NEXT_YEAR}.`,
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

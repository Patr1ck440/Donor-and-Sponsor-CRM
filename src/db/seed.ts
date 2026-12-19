/**
 * Date inițiale: primul administrator, categorii, monedă de bază, curs BNR.
 * Rulare: `npm run db:seed` (se poate rula de mai multe ori).
 */
import "dotenv/config";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  category,
  consent,
  flow,
  flowStep,
  setting,
  supporter,
  template,
  user,
} from "@/db/schema";
import { DEFAULT_ENABLED_CURRENCIES } from "@/lib/currency";
import { syncBnrRates } from "@/lib/exchange-rates";
import { SETTING_KEYS } from "@/lib/settings";
import { createUserWithPassword } from "@/lib/users";

async function main() {
  const email = (process.env.SEED_ADMIN_EMAIL ?? "admin@hospice.local").toLowerCase();
  const existing = await db.query.user.findFirst({ where: eq(user.email, email) });
  if (!existing) {
    await createUserWithPassword({
      name: process.env.SEED_ADMIN_NAME ?? "Administrator",
      email,
      password: process.env.SEED_ADMIN_PASSWORD ?? "schimba-ma-acum",
      role: "admin",
    });
    console.log(`Administrator creat: ${email}`);
  }

  await db
    .insert(category)
    .values([
      { key: "individual_donors", nameRo: "Donatori persoane fizice", nameEn: "Individual donors" },
      { key: "corporate_sponsors", nameRo: "Sponsori companii", nameEn: "Corporate sponsors" },
      { key: "foundations", nameRo: "Fundații și granturi", nameEn: "Foundations and grants" },
      { key: "partners", nameRo: "Parteneri", nameEn: "Partners" },
    ])
    .onConflictDoNothing();

  await db
    .insert(setting)
    .values([
      { key: SETTING_KEYS.baseCurrency, value: "RON" },
      { key: SETTING_KEYS.enabledCurrencies, value: [...DEFAULT_ENABLED_CURRENCIES] },
      { key: SETTING_KEYS.defaultLocale, value: "ro" },
    ])
    .onConflictDoNothing();

  const individualCategory = await db.query.category.findFirst({
    where: eq(category.key, "individual_donors"),
  });
  const corporateCategory = await db.query.category.findFirst({
    where: eq(category.key, "corporate_sponsors"),
  });

  const demoSupporters = [
    {
      type: "individual" as const,
      categoryId: individualCategory?.id,
      firstName: "Ana",
      lastName: "Popescu",
      displayName: "Ana Popescu",
      email: "ana.popescu@example.test",
      phone: "+40 700 000 101",
      city: "Cluj-Napoca",
      locale: "ro",
    },
    {
      type: "company" as const,
      categoryId: corporateCategory?.id,
      displayName: "Exemplu Medical SRL",
      email: "relatii@exemplu-medical.test",
      phone: "+40 700 000 102",
      city: "București",
      locale: "ro",
    },
    {
      type: "foundation" as const,
      categoryId: individualCategory?.id,
      displayName: "Fundația Fictivă Speranța",
      email: "contact@speranta-fictiva.test",
      phone: "+40 700 000 103",
      city: "Iași",
      locale: "en",
    },
  ];

  for (const demo of demoSupporters) {
    const exists = await db.query.supporter.findFirst({
      where: eq(supporter.email, demo.email),
    });
    if (!exists) await db.insert(supporter).values(demo);
  }

  const demoTemplate = await db.query.template.findFirst({
    where: eq(template.name, "Mulțumire după donație"),
  });
  let templateId = demoTemplate?.id;
  if (!demoTemplate) {
    const [createdTemplate] = await db
      .insert(template)
      .values({
        name: "Mulțumire după donație",
        channel: "email",
        locale: "ro",
        subject: "Mulțumim pentru donația ta",
        body:
          "Bună, {{prenume}}! Îți mulțumim pentru donația de {{suma}} {{moneda}}, primită pentru {{proiect}} la {{data_donatiei}}.",
      })
      .returning({ id: template.id });
    templateId = createdTemplate.id;
  }

  const demoFlow = await db.query.flow.findFirst({
    where: eq(flow.name, "Mulțumire donație nouă"),
  });
  if (!demoFlow) {
    const [createdFlow] = await db
      .insert(flow)
      .values({
        name: "Mulțumire donație nouă",
        description: "Flux demo pentru donații noi",
        status: "draft",
        triggerType: "donation.created",
        triggerConfig: { waitDays: 0, categoryKey: null, condition: null },
        maxMessagesPerMonth: 100,
      })
      .returning({ id: flow.id });
    await db.insert(flowStep).values({
      flowId: createdFlow.id,
      position: 0,
      type: "email",
      templateId: templateId ?? null,
      subject: "Mulțumim pentru donația ta",
      body:
        "Bună, {{prenume}}! Îți mulțumim pentru donația de {{suma}} {{moneda}}, primită pentru {{proiect}}.",
      delayDays: 0,
    });
  }

  const impactTemplate = await db.query.template.findFirst({
    where: eq(template.name, "Update de impact la 30 de zile"),
  });
  let impactTemplateId = impactTemplate?.id;
  if (!impactTemplate) {
    const [created] = await db
      .insert(template)
      .values({
        name: "Update de impact la 30 de zile",
        channel: "email",
        locale: "ro",
        subject: "Ce am realizat împreună",
        body:
          "Bună, {{prenume}}! Donația ta de {{suma}} {{moneda}} pentru {{proiect}} a contribuit la îngrijirea pacienților în ultimele 30 de zile.",
      })
      .returning({ id: template.id });
    impactTemplateId = created.id;
  }
  const impactFlow = await db.query.flow.findFirst({
    where: eq(flow.name, "Update de impact la 30 de zile"),
  });
  if (!impactFlow) {
    const [created] = await db
      .insert(flow)
      .values({
        name: "Update de impact la 30 de zile",
        description: "Flux demo la 30 de zile după donație",
        status: "draft",
        triggerType: "manual",
        triggerConfig: { waitDays: 30, kind: "impact" },
        maxMessagesPerMonth: 100,
      })
      .returning({ id: flow.id });
    await db.insert(flowStep).values({
      flowId: created.id,
      position: 0,
      type: "email",
      templateId: impactTemplateId ?? null,
      delayDays: 30,
    });
  }

  const reactivationTemplate = await db.query.template.findFirst({
    where: eq(template.name, "Reactivare după 6 luni"),
  });
  let reactivationTemplateId = reactivationTemplate?.id;
  if (!reactivationTemplate) {
    const [created] = await db
      .insert(template)
      .values({
        name: "Reactivare după 6 luni",
        channel: "email",
        locale: "ro",
        subject: "Ne-am gândit la tine",
        body:
          "Bună, {{prenume}}! Ultima donație a fost de {{suma}} {{moneda}}. Ne-ar face plăcere să împărtășim o poveste recentă despre impactul hospiciului.",
      })
      .returning({ id: template.id });
    reactivationTemplateId = created.id;
  }
  const reactivationFlow = await db.query.flow.findFirst({
    where: eq(flow.name, "Reactivare după 6 luni"),
  });
  if (!reactivationFlow) {
    const [created] = await db
      .insert(flow)
      .values({
        name: "Reactivare după 6 luni",
        description: "Flux demo după 180 de zile fără recontactare",
        status: "draft",
        triggerType: "supporter.inactive",
        triggerConfig: { waitDays: 180, kind: "reactivation" },
        maxMessagesPerMonth: 100,
      })
      .returning({ id: flow.id });
    await db.insert(flowStep).values({
      flowId: created.id,
      position: 0,
      type: "email",
      templateId: reactivationTemplateId ?? null,
      delayDays: 180,
    });
  }

  for (const demo of demoSupporters) {
    const saved = await db.query.supporter.findFirst({
      where: eq(supporter.email, demo.email),
    });
    if (!saved) continue;
    for (const channel of ["email", "whatsapp"] as const) {
      const existingConsent = await db.query.consent.findFirst({
        where: and(eq(consent.supporterId, saved.id), eq(consent.channel, channel)),
      });
      if (!existingConsent) {
        await db.insert(consent).values({
          supporterId: saved.id,
          channel,
          status: "pending",
          source: "demo",
        });
      }
    }
  }

  try {
    const r = await syncBnrRates();
    console.log(`Curs BNR ${r.day}: ${r.count} valute`);
  } catch (e) {
    console.warn("Nu am putut descărca cursul BNR (fără internet?):", (e as Error).message);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

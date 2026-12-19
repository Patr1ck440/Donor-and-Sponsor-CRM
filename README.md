# Donor & Sponsor CRM

CRM pentru donatorii și sponsorii unui hospice: listă de susținători, activitate, remindere, obiective pe categorie cu progres live, fluxuri automate de comunicare (email + WhatsApp) și AI care rulează local (Ollama) sau cu cheie API.

Planul complet: https://claude.ai/artifact/MhM9Ekkj2qg1vQgYrL1qKS · Împărțirea pe echipă: issues [#1](../../issues/1) [#2](../../issues/2) [#3](../../issues/3) [#4](../../issues/4)

## Stack

Next.js 16 (App Router) + TypeScript · Tailwind 4 + componente shadcn/ui · PostgreSQL 17 local + Drizzle ORM · Better Auth (email + parolă, fără servicii externe) · next-intl (ro / en) · pg-boss (evenimente și joburi în Postgres) · Vercel AI SDK (Ollama / Anthropic / OpenAI) · Docker Compose · Vitest

## Pornire rapidă (dezvoltare)

Cerințe: Node 22, Docker Desktop.

```bash
git clone https://github.com/Patr1ck440/Donor-and-Sponsor-CRM.git
cd Donor-and-Sponsor-CRM
cp .env.example .env          # pune un BETTER_AUTH_SECRET: openssl rand -base64 32
npm install
npm run setup                 # pornește Postgres, Ollama, Mailpit + migrări + primul admin
npm run dev                   # aplicația pe http://localhost:3000
npm run worker                # (alt terminal) evenimente și joburi în fundal
```

Login: `admin@hospice.local` / `schimba-ma-acum` (din `.env`, schimbă parola).

Modelul AI local, o singură dată: `docker compose exec ollama ollama pull llama3.1:8b`

Emailurile de test se văd în Mailpit: http://localhost:8025

## Pornire completă (pe PC-ul hospice-ului)

```bash
cp .env.example .env   # completează
docker compose up -d --build
docker compose exec app npx tsx src/db/seed.ts   # prima dată
```

Datele Postgres stau pe discul PC-ului în `./data/postgres`. Backup: `./scripts/backup.sh` (zilnic din cron / Task Scheduler), restaurare: `./scripts/restore.sh <fișier>`.

## Comenzi

| Comandă                                           | Ce face                                    |
| ------------------------------------------------- | ------------------------------------------ |
| `npm run dev`                                     | aplicația în mod dezvoltare                |
| `npm run worker`                                  | worker-ul de evenimente / joburi           |
| `npm run lint` · `npm run typecheck` · `npm test` | verificări (rulează și în CI)              |
| `npm run db:generate`                             | generează migrarea după ce schimbi schema  |
| `npm run db:migrate`                              | aplică migrările                           |
| `npm run db:seed`                                 | admin, categorii, monedă de bază, curs BNR |
| `npm run db:studio`                               | interfață web pentru baza de date          |

## Structură

```
src/
  app/
    login/                    autentificare
    (app)/                    tot ce e după login (meniu lateral)
      page.tsx                Azi                        → partea 2
      supporters/             Susținători                → partea 2
      objectives/ reports/    Obiective, Rapoarte        → partea 3
      flows/                  Fluxuri                    → partea 4
      settings/users/         Utilizatori și permisiuni  → partea 1 (gata)
      settings/general/       Monedă, limbă              → partea 1
      settings/ai/            AI                         → partea 3
      settings/integrations/  Gmail, WhatsApp            → partea 4
    api/auth/                 Better Auth
  db/schema/                  un fișier per parte: auth, core (1) · crm (2) · objectives, ai (3) · flows (4)
  lib/
    auth.ts session.ts        login, requireUser / requirePermission
    permissions.ts            lista de drepturi + can(user, "...")
    events/                   emit("donation.created", ...) + catalogul de evenimente
    currency.ts exchange-rates.ts bnr.ts   monede, conversie, curs BNR
    ai/                       alegerea modelului + askAi()
    audit.ts                  jurnal de audit
  modules/<crm|objectives|ai|flows>/   logica fiecărei părți + abonații la evenimente
  worker/                     procesul de fundal (pg-boss)
messages/<ro|en>/<modul>.json traduceri, un fișier per modul
drizzle/                      migrări SQL generate
```

Cum lucrăm împreună: [CONTRIBUTING.md](CONTRIBUTING.md).

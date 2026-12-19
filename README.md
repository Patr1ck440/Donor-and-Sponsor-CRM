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
npm run setup                 # pornește Postgres, Ollama (+ descarcă modelul), Mailpit + migrări + primul admin
npm run dev                   # aplicația pe http://localhost:3000
npm run worker                # (alt terminal) evenimente și joburi în fundal
```

Login: `admin@hospice.local` / `schimba-ma-acum` (din `.env`, schimbă parola din „Contul meu”).

Modelul AI local se descarcă automat în fundal de serviciul `ollama-pull` (`docker compose logs -f ollama-pull`). Manual, dacă e nevoie: `docker compose exec ollama ollama pull llama3.1:8b`.

Date demo pentru dezvoltare (~50 susținători fictivi, donații RON/EUR pe 2025–2026): `npm run db:seed:demo`.

Emailurile de test se văd în Mailpit: http://localhost:8025

## Pornire completă (pe PC-ul hospice-ului)

```bash
cp .env.example .env   # completează (mai ales BETTER_AUTH_SECRET)
docker compose up -d --build
```

La pornire, containerul `app` aplică automat migrările și rulează seed-ul inițial (idempotent: primul administrator, categorii, monedă de bază RON, curs BNR). Modelul Ollama se descarcă automat la prima pornire prin serviciul `ollama-pull`; poți urmări progresul cu `docker compose logs -f ollama-pull`. Login: `admin@hospice.local` / `schimba-ma-acum` (din `.env`).

Datele Postgres stau pe discul PC-ului în `./data/postgres`. Opțional, date demo și în Docker: `docker compose exec app node dist/seed-demo.mjs`.

Monedă: totalurile se văd în moneda de bază (implicit RON) la cursul BNR din ziua donației. Moneda de bază se schimbă din **Setări → General** doar cât timp nu există donații înregistrate; după prima donație schimbarea este blocată (ca să nu rămână `amount_base` în moneda veche).

## Backup și restaurare

Scripturi: `scripts/backup.sh` / `scripts/restore.sh` (Linux, macOS, Git Bash) și `scripts/backup.ps1` / `scripts/restore.ps1` (Windows). Backup-urile ajung în `./backups` și se păstrează ultimele 30.

**Linux / macOS (cron)** — zilnic la 02:00:

```cron
0 2 * * * cd /cale/proiect && ./scripts/backup.sh >> backups/backup.log 2>&1
```

**Windows (Task Scheduler)**:

1. Deschide **Task Scheduler → Create Basic Task**, nume „Donor CRM Backup”, trigger **Daily** la 02:00.
2. Action **Start a program**:
   - Program: `powershell.exe`
   - Arguments: `-NoProfile -ExecutionPolicy Bypass -File "D:\CRM DONOR\scripts\backup.ps1"`
   - Start in: `D:\CRM DONOR` (calea proiectului)
3. În Properties → General alege **Run whether user is logged on or not**.
4. Testează o dată cu click dreapta → **Run** și verifică fișierul nou din `backups\`.

**Restaurare** (înlocuiește datele curente; oprește întâi `app` și `worker` dacă rulează):

```bash
./scripts/restore.sh backups/donorcrm-2026-12-19_0200.sql.gz
```

```powershell
powershell -ExecutionPolicy Bypass -File scripts\restore.ps1 -File backups\donorcrm-2026-12-19_0200.sql.gz
```

Testul de restaurare a fost făcut pe 2026-12-19 (backup → restore → verificare autentificare și date).

## Comenzi

| Comandă                                           | Ce face                                    |
| ------------------------------------------------- | ------------------------------------------ |
| `npm run dev`                                     | aplicația în mod dezvoltare                |
| `npm run worker`                                  | worker-ul de evenimente / joburi           |
| `npm run lint` · `npm run typecheck` · `npm test` | verificări (rulează și în CI)              |
| `npm run db:generate`                             | generează migrarea după ce schimbi schema  |
| `npm run db:migrate`                              | aplică migrările                           |
| `npm run db:seed`                                 | admin, categorii, monedă de bază, curs BNR |
| `npm run db:seed:demo`                            | date demo pentru dezvoltare                |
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
      account/                Contul meu (parola proprie) → partea 1
      settings/users/         Utilizatori și permisiuni  → partea 1 (gata)
      settings/general/       Monedă, limbă, curs BNR    → partea 1
      settings/audit/         Jurnal de audit            → partea 1
      settings/ai/            AI                         → partea 3
      settings/integrations/  Gmail, WhatsApp            → partea 4
    api/auth/                 Better Auth
  db/schema/                  un fișier per parte: auth, core (1) · crm (2) · objectives, ai (3) · flows (4)
  lib/
    auth.ts session.ts        login, requireUser / requirePermission
    permissions.ts            lista de drepturi + can(user, "...")
    settings.ts               getSetting / setSetting (cu audit)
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

# Cum lucrăm (4 oameni, 4 părți)

| Parte            | Issue | Ce ține                                                                 | Fișierele tale                                                                                                                                                       |
| ---------------- | ----- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Platformă      | #1    | auth, roluri, permisiuni, setări, monede, evenimente, audit, backup, CI | `src/lib/*`, `src/db/schema/{auth,core}.ts`, `src/app/(app)/settings/{users,general}`, `messages/*/settings.json`                                                    |
| 2 CRM            | #2    | susținători, donații, activitate, remindere, import/export, GDPR        | `src/db/schema/crm.ts`, `src/modules/crm`, `src/app/(app)/{page.tsx,supporters}`, `messages/*/crm.json`                                                              |
| 3 Obiective + AI | #3    | obiective, dashboard, rapoarte, strat AI                                | `src/db/schema/{objectives,ai}.ts`, `src/modules/{objectives,ai}`, `src/lib/ai`, `src/app/(app)/{objectives,reports,settings/ai}`, `messages/*/{objectives,ai}.json` |
| 4 Fluxuri        | #4    | fluxuri, șabloane, Gmail, WhatsApp                                      | `src/db/schema/flows.ts`, `src/modules/flows`, `src/app/(app)/{flows,settings/integrations}`, `src/app/api/webhooks`, `messages/*/flows.json`                        |

Lucrați în fișierele voastre și conflictele de merge aproape dispar. Fișierele comune (`src/lib/permissions.ts`, `src/lib/events/catalog.ts`, `src/db/schema/crm.ts`) se schimbă doar prin adăugare, iar schimbările care rup ceva se anunță în grup.

## Flux de lucru

1. Branch din `main`: `parte2/lista-sustinatori`, `parte4/flux-multumire` etc.
2. PR-uri mici, des. Fiecare PR trece CI (lint, typecheck, teste, migrări, build).
3. Cel puțin un coleg aprobă PR-ul înainte de merge. Squash merge.

## Reguli de cod

- **Drepturi:** orice pagină și server action începe cu `await requirePermission("...")` (sau `requireUser()`). Drept nou → adaugă-l în `src/lib/permissions.ts` + traducere în `messages/*/settings.json`.
- **Audit:** după orice scriere: `await audit({ userId, action, entity, entityId, changes })`.
- **Traduceri:** niciun text hardcodat în UI. Cheia o pui în `messages/ro/<modul>.json` **și** `messages/en/<modul>.json` (testul pică dacă lipsește una). Server: `getTranslations("crm")`, client: `useTranslations("crm")`.
- **Bani:** sumele se salvează cu moneda lor + `amount_base` convertit la cursul din ziua donației (`toBaseCurrency()` din `src/lib/exchange-rates.ts`). Afișare: `formatMoney()`.
- **Evenimente:** modulele nu se apelează direct unele pe altele pentru reacții. Emiți `await emit("donation.created", {...})`, iar cine e interesat se abonează în `src/modules/<modul>/subscribers.ts`. Eveniment nou → îl adaugi în `src/lib/events/catalog.ts`.
- **AI:** doar prin `askAi()` / `src/modules/ai` (se loghează fiecare apel, respectă alegerea Ollama vs. cheie API).
- **Componente UI:** `npx shadcn@latest add table dialog ...` le pune în `src/components/ui`.

## Schimbări de schemă (migrări)

1. Modifici fișierul tău din `src/db/schema/`.
2. `npm run db:generate` → apare un fișier nou în `drizzle/`.
3. `npm run db:migrate` local, apoi pui schema + migrarea în același PR.

Dacă doi colegi generează migrări în paralel, cel care face merge al doilea: rebase pe `main`, șterge migrarea lui din `drizzle/` (și intrarea din `drizzle/meta/_journal.json`), rulează din nou `npm run db:generate`. Nu editați migrări care sunt deja pe `main`.

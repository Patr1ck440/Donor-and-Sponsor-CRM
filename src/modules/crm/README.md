# Modul CRM — partea 2 (issue #2)

Aici stă logica de domeniu pentru susținători, donații, activitate, remindere, import/export.

- Tabele: `src/db/schema/crm.ts`
- Pagini: `src/app/(app)/supporters/**`, `src/app/(app)/page.tsx` (ecranul Azi)
- Traduceri: `messages/{ro,en}/crm.json`
- Abonați la evenimente: `subscribers.ts`

Reguli:
- Orice donație nouă trece prin `toBaseCurrency()` (din `src/lib/exchange-rates.ts`) și emite `donation.created`.
- Orice scriere apelează `audit(...)` și e protejată cu `requirePermission(...)`.

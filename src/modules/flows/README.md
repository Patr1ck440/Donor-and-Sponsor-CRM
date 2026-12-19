# Modul Fluxuri de comunicare — partea 4 (issue #4)

- Tabele: `src/db/schema/flows.ts`
- Pagini: `src/app/(app)/flows/**`, `src/app/(app)/settings/integrations/`
- Webhook-uri (WhatsApp, Gmail push): `src/app/api/webhooks/**` (excluse din login în `src/proxy.ts`)
- Traduceri: `messages/{ro,en}/flows.json`
- Abonați: `subscribers.ts` (pornesc fluxurile la `donation.created`, `objective.reached` etc.)
- Așteptări de 30 / 180 de zile: `boss.send(queue, data, { startAfter })` din pg-boss (`src/lib/queue.ts`)
- Personalizare AI: `src/modules/ai/index.ts`
- Fiecare mesaj trimis: scrieți o `activity` de tip `automated_message` / `whatsapp` și emiteți `message.sent`

# Demo de 5 minute

## Înainte de prezentare (cu 15 minute înainte)

1. `git pull` și `npm install`
2. Servicii: `docker compose up -d postgres ollama mailpit`
3. `npm run db:migrate`
4. `npm run demo:reset` (142 susținători, 411 donații, obiective 31–86%, fluxul de mulțumire activ în mod test)
5. Pornește aplicația și worker-ul, în două terminale:
   - `npm run dev -- -p 3001` (sau `npm run build && npm start -- -p 3001`)
   - `npm run worker` (FĂRĂ worker nu pleacă emailul de mulțumire)
6. `npm run demo:warmup` (încarcă modelul AI și pregătește răspunsurile la cele 4 întrebări sugerate)
7. Deschide 2 taburi: http://localhost:3001 (aplicația) și http://localhost:8025 (Mailpit)
8. Login: `admin@hospice.local` / `schimba-ma-acum` (sau ce ai pus la `SEED_ADMIN_PASSWORD` în `.env`)
9. În `.env`: `DEMO_MODE=true` (butonul de resetare din Setări). Pune `DEMO_MODE=false` pe datele reale.

Dacă ceva se strică în timpul demo-ului: Setări → „Resetează datele demo”, apoi reîncarcă pagina.

## Scenariul (5 minute)

| Timp | Ce arăți | Ce spui |
|------|----------|---------|
| 0:00 | **Azi** | „Dimineața, aplicația îmi spune pe cine să sun și de ce.” Arată riscul de pierdere cu motivul. |
| 0:45 | **Susținători** → caută un nume → fișa | Taguri, istoric donații, activitate, banda roșie „Risc de pierdere” cu ce faci azi. |
| 1:30 | Pe fișă: **Adaugă donație**, 250 EUR | „Am primit o donație nouă.” |
| 2:00 | Tabul **Mailpit** | Emailul „Mulțumim pentru donația ta, {prenume}!” cu suma 250 EUR a apărut singur. „În mod test nimic nu pleacă la donatori reali.” |
| 2:30 | **Obiective** | Bara categoriei a crescut. Progres live pe categorii. |
| 3:00 | **Rapoarte** → întrebare sugerată „Câți donatori recurenți am pierdut în 2026?” | AI-ul local răspunde cu grafic. „Rulează pe calculatorul hospice-ului, datele nu pleacă nicăieri.” |
| 4:00 | **Rapoarte** → „Generează PDF pentru board” | PDF-ul se descarcă singur. |
| 4:30 | **Fluxuri** | Cele 3 fluxuri (mulțumire, impact la 30 de zile, reactivare la 6 luni), butonul „Trimite un test”. |
| 4:50 | Comută **dark mode** și **EN** din bara laterală | „Română și engleză, temă luminoasă și întunecată.” |

## Repetiție (bifează)

- [ ] Worker pornit (în log apare `[worker] pornit`)
- [ ] O donație de test ajunge în Mailpit în câteva secunde
- [ ] `npm run demo:warmup` a afișat ✓ la model și la cele 4 întrebări
- [ ] Portul 3001 e liber și aplicația se deschide
- [ ] Ai făcut `npm run demo:reset` după repetiție, ca datele să fie curate

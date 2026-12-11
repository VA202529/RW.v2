# Cloud 1 overdracht

| Repository | Reviewbasis | Werkbranch | Functionele commits |
| --- | --- | --- | --- |
| VA202529/RW.v2 | `79bd109bea2255c759a76128dd91eb21f17ff268` | `codex/rw2-cloud1-availability` | `50403bc`, `6d24a16`, `37f6af6` |
| VA202529/rwreplit | `e339dbd1686437fb6576b1cbde65144ec3445ea9` | `codex/rw2-cloud1-availability` | `d988068`, `149dc4a` |

De RW.v2-branch is gebaseerd op draft-PR #1. De RWReplit-kandidaat hergebruikt de beschikbare planningbranch. De opgegeven lokale integratiecommit `8483a155…` en planningcommit `a88e8ad` waren niet beschikbaar op de opgehaalde refs. De enige overdrachtsaanvraag is een schone Git-branch of bundle per repo waarin die twee commits zijn opgenomen, zonder omgevingsbestanden. Vergelijk met de Cloud-commits vóór integratie, vooral bij de datumeditor en periodeplanning.

## Scope en uitrolvolgorde

1. Controleer het verschil met Lokale planning en haal de ene nieuwe migratie `20261211010000_confirmed_tactical_planning.sql` op. Zij corrigeert het datumtype van `rwcutzz_preview_availability_range` en voegt een tactische preview en bevestigde write toe. Geen hold- of boekingsmutatie.
2. Pas de migratie toe in de geïsoleerde stagingdatabase. Deploy de gewijzigde `ai-gateway` en `admin-manage-availability` samen. Gebruik de bestaande admin-auth, quota, audit, planningpreview-tabel en boekingslock.
3. Integreer RWReplit `backend-bridge/src/api/ai.ts`, `client/functions.ts`, `App.tsx`, `admin-ai-workspace.tsx` en `planning-workspace.tsx`. De kaart bevat diff, tijdblokken, geraakte afspraken, annuleren, aanpassen en bevestigen. De manual editor kan meerdere intervallen beheren en bestaande notities en afspraaklimieten behouden.
4. Test in staging met een synthetische admin, twee afspraken en een actieve hold. Open een gesloten dag, voeg een overlappend blok toe, toon de geraakte afspraak vóór bevestiging, controleer dat die afspraak blijft bestaan en bewijs dat de storefront de overige slotwijzigingen ziet. Verwijder vervolgens het testblok. Herhaal met verlopen token, dubbel bevestigen, een tweede admin en gewone klant. Controleer ook een afwijkende datum binnen de lokale M14-periode.
5. Bij rollback eerst de RWReplit-chat terugzetten en vervolgens de oude Edge-contracten herstellen. Laat toegepaste roosterwijzigingen, audithistorie en previewrecords staan voor gecontroleerde beoordeling. Geen domeinwijziging, merge of deployment is vanuit deze sessie uitgevoerd.

## Herhaalbare controles

- RW.v2, Node: `node --experimental-test-module-mocks --test`.
- Wegwerp-Postgres: `python scripts/test-m00.py /tmp/cloud1-sql.json --current --concurrency --image docker.io/supabase/postgres:17.12.0.006`. De runner gebruikt een netwerkloze container met cron uit.
- Deno: `deno check --no-lock --node-modules-dir=none --config supabase/functions/deno.json supabase/functions/ai-gateway/index.ts supabase/functions/admin-manage-availability/index.ts`.
- RWReplit, vanuit `new-rwadmin-ui/Admin-Audit-Hub-1-mooi`: `corepack pnpm@10.25.0 install --frozen-lockfile`, `corepack pnpm@10.25.0 --filter @workspace/rw-cuttz-admin build` en `node --test artifacts/rw-cuttz-admin/tests/planning-workspace.test.mjs`.
- Browserbewijs is als containeronafhankelijk archief aan de overdracht toegevoegd. Het voert de werkelijke RWReplit-UI uit met een synthetische browsersessie en API-responses. De SQL-suite voert de echte resolver en databasewrites uit in Postgres. Er is geen betaalde OpenRouter-aanroep uitgevoerd.

Zie [de audit](AVAILABILITY_AUDIT.md) voor de 44 onderdelen en [het AI-contract](AI_AVAILABILITY_TOOLS.md) voor voorbeelden en beveiliging. Open punten zijn natuurlijke opdrachten voor blijvende weekroosters, deelbewerkingen van perioden, veilige undo en contextuele verwijzingen zoals ‘die lunchpauze’. Handmatige acties gebruiken in de beschikbare kandidaat nog niet overal de atomische conflictpreview. Staging en publieke deployments zijn niet als bewezen gemarkeerd.

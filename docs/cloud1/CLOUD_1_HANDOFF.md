# Cloud 1 overdracht

| Repository | Eerdere Cloud-commit | Bestaande branch | Draft |
| --- | --- | --- | --- |
| RW.v2 | `55d1a800fd89214b8e7af42b3fa15de900fdd298` | `codex/rw2-cloud1-availability` | [RW.v2 #2](https://github.com/VA202529/RW.v2/pull/2) |
| RWReplit | `149dc4ac16dee05859b1885e4a0677cd6c320fb6` | `codex/rw2-cloud1-availability` | [rwreplit #1](https://github.com/VA202529/rwreplit/pull/1) |

De Local-commits `8483a1555dfb2c6f4da809d0b33d97636d98b6bf` en `a88e8ad` waren niet beschikbaar op de opgehaalde refs. Vergelijk bij integratie vooral de aangepaste datumeditor, het periodecontract, de prioriteitsresolver, de agenda en de bestaande adminfuncties. Gebruik de head-commits van de twee bestaande drafts voor de kandidaat.

## Integratievolgorde

1. Vergelijk met de Local-versies. Pas in een geïsoleerde stagingdatabase eerst de eerdere migratie `20261211010000_confirmed_tactical_planning.sql` toe als die nog ontbreekt, gevolgd door `20261211020000_shared_planning_changes.sql`.
2. Neem de nieuwe `planning-advanced.ts`, `ai-gateway` en `admin-manage-availability` gezamenlijk over. De legacy beschikbaarheidscontracten blijven bruikbaar voor bestaande callers.
3. Integreer de RWReplit-bridge, de handmatige editor, de gedeelde voorstelkaart en de agenda na beschikbaarheid van de nieuwe Edge-contracten. De editor schrijft vanuit een geauthenticeerde backendmodus. De demo kan blijven lezen en navigeren.
4. Herhaal stagingacceptatie met twee synthetische admins, twee afspraken en een actieve hold. Doorloop weekkopie, concurrerende periodeprioriteit, vakantie, een tijdelijke datumuitzondering en een samengestelde AI-opdracht. Vergelijk de publieke slots met de getoonde kaart en de agenda, en controleer bevestiging, wijziging na preview, verlopen token en veilig herstel.
5. Bij rollback eerst de RWReplit-client terugzetten, gevolgd door de eerdere Edge-contracten. Behoud bevestigde roosterwijzigingen en audithistorie voor beoordeling. Staging en productie zijn vanuit deze sessie niet gewijzigd.

## Herhaalbare controles

- RW.v2 Node met `node --experimental-test-module-mocks --test`.
- Wegwerp-Postgres met `python scripts/test-m00.py /tmp/cloud1-sql.json --current --concurrency --image docker.io/supabase/postgres:17.12.0.006`. De runner schakelt cron uit en gebruikt een netwerkloze container.
- Edge-functies met `deno check --no-lock --node-modules-dir=none --config supabase/functions/deno.json supabase/functions/ai-gateway/index.ts supabase/functions/admin-manage-availability/index.ts`.
- RWReplit vanuit `new-rwadmin-ui/Admin-Audit-Hub-1-mooi` met `corepack pnpm@10.25.0 --filter @workspace/rw-cuttz-admin build`, dezelfde filter met `typecheck` en `node --test artifacts/rw-cuttz-admin/tests/planning-workspace.test.mjs`.
- De Chromium-fixture staat in RWReplit onder `artifacts/rw-cuttz-admin/tests/shared-planning-browser.mjs`. Start de Vite-app op `127.0.0.1:4176` met `VITE_RWADMIN_BACKEND=true`, `VITE_SUPABASE_URL=http://127.0.0.1:5310` en een fictieve `VITE_SUPABASE_ANON_KEY`. Voer de fixture met Node uit. Gebruik eventueel `PLAYWRIGHT_MODULE` en `CHROMIUM_PATH` voor de lokale installatie. De fixture onderschept alle API-verzoeken. De Postgres-suite test de echte resolver en databasewrites afzonderlijk.

Zie [de audit](AVAILABILITY_AUDIT.md) voor de wijzigingen en bronbeperkingen en [het AI-contract](AI_AVAILABILITY_TOOLS.md) voor de ondersteunde formuleringen en herstelgrenzen.

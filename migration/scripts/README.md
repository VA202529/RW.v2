# Migration Scripts

Scripts in this folder are migration-only tooling. They must not be used by the
runtime app.

Available commands from the repository root:

```bash
npm run migration:dry-run
npm run migration:import -- --confirm-production-import
npm run migration:verify
```

Safety rules:

- Dry-run must be the default.
- Production import must require `--confirm-production-import`.
- Scripts must read real data only from `migration/input/`.
- Scripts must read fixtures only from `migration/fixtures/`.
- Scripts must write reports only to `migration/reports/`.
- Scripts must never hard-delete bookings.
- Scripts must respect `bookings_prevent_delete`.

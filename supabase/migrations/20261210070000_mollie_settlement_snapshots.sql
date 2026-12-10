create table public.mollie_settlement_snapshots (
  id text primary key check (id ~ '^stl_[a-zA-Z0-9]+$'),
  status text not null,
  settled_at timestamptz,
  collected_at timestamptz not null default now(),
  data jsonb not null
);
create index mollie_settlement_snapshot_payoutdate on public.mollie_settlement_snapshots(settled_at,id);
alter table public.mollie_settlement_snapshots enable row level security;
revoke all on public.mollie_settlement_snapshots from public, anon, authenticated;
grant select,insert,update on public.mollie_settlement_snapshots to service_role;
notify pgrst, 'reload schema';

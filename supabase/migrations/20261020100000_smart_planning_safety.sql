-- RW CUTZZ Smart Planning safety layer.  Prepared only; deploy after review.
-- This migration is additive and deliberately does not alter existing availability rows.

create table if not exists public.admin_action_audit (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_role text not null default 'admin',
  action_type text not null,
  origin text not null check (origin in ('manual','ai')),
  correlation_id uuid not null default gen_random_uuid(),
  idempotency_key text,
  target jsonb not null default '{}'::jsonb,
  before_state jsonb,
  after_state jsonb,
  preview jsonb,
  status text not null check (status in ('previewed','confirmed','succeeded','failed','rejected')),
  error_code text,
  created_at timestamptz not null default now(),
  unique (actor_user_id, idempotency_key)
);
create index if not exists admin_action_audit_created_idx on public.admin_action_audit(created_at desc);
create index if not exists admin_action_audit_action_idx on public.admin_action_audit(action_type, created_at desc);
alter table public.admin_action_audit enable row level security;
drop policy if exists "Service role full access admin_action_audit" on public.admin_action_audit;
create policy "Service role full access admin_action_audit" on public.admin_action_audit for all to service_role using (true) with check (true);
drop policy if exists "Admins can read admin_action_audit" on public.admin_action_audit;
create policy "Admins can read admin_action_audit" on public.admin_action_audit for select to authenticated using (public.wp3_is_admin_user(auth.uid()));
grant select, insert on public.admin_action_audit to service_role;

create table if not exists public.admin_action_confirmations (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references auth.users(id) on delete cascade,
  action_type text not null,
  payload jsonb not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  correlation_id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now()
);
create index if not exists admin_action_confirmations_actor_idx on public.admin_action_confirmations(actor_user_id, expires_at);
alter table public.admin_action_confirmations enable row level security;
drop policy if exists "Service role full access admin_action_confirmations" on public.admin_action_confirmations;
create policy "Service role full access admin_action_confirmations" on public.admin_action_confirmations for all to service_role using (true) with check (true);
grant select, insert, update on public.admin_action_confirmations to service_role;

-- Weekday-specific intervals are additive. Legacy period rules keep using their
-- shared intervals until converted by an explicit planner apply action.
create table if not exists public.availability_period_rule_weekday_intervals (
  id uuid primary key default gen_random_uuid(),
  period_rule_id uuid not null references public.availability_period_rules(id) on delete cascade,
  weekday int not null check (weekday between 0 and 6),
  opens_at time not null,
  closes_at time not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  constraint availability_period_rule_weekday_intervals_time_check check (opens_at < closes_at)
);
create index if not exists availability_period_weekday_intervals_lookup_idx
  on public.availability_period_rule_weekday_intervals(period_rule_id, weekday, sort_order, opens_at);
alter table public.availability_period_rule_weekday_intervals enable row level security;
drop policy if exists "Service role full access availability_period_rule_weekday_intervals" on public.availability_period_rule_weekday_intervals;
create policy "Service role full access availability_period_rule_weekday_intervals" on public.availability_period_rule_weekday_intervals for all to service_role using (true) with check (true);
grant select, insert, update, delete on public.availability_period_rule_weekday_intervals to service_role;

create or replace function public.rwcutzz_booking_horizon_days()
returns int language sql stable set search_path = public as $$
  select greatest(0, least(365, coalesce((select (value #>> '{}')::int from public.system_settings where key='booking_horizon_days'), 31)));
$$;

-- The resolver remains the only authority. A weekday-specific set overrides the
-- legacy shared period intervals for that weekday, without changing old rules.
create or replace function public.rwcutzz_resolve_working_intervals(p_date date)
returns table (starts_at timestamptz, ends_at timestamptz, opens_at time, closes_at time, max_bookings int, source text)
language plpgsql stable set search_path = public as $$
declare v_tz text := public.rwcutzz_business_timezone(); v_override public.day_overrides%rowtype; v_period_rule public.availability_period_rules%rowtype; v_weekday int; v_has_override_intervals boolean; v_has_weekday_intervals boolean;
begin
  select * into v_override from public.day_overrides where override_date=p_date;
  if found then
    if v_override.is_closed then return; end if;
    select exists(select 1 from public.day_override_intervals where day_override_id=v_override.id) into v_has_override_intervals;
    if v_has_override_intervals then
      return query select (p_date::text||' '||i.opens_at::text)::timestamp at time zone v_tz,(p_date::text||' '||i.closes_at::text)::timestamp at time zone v_tz,i.opens_at,i.closes_at,v_override.max_bookings,'day_override'::text from public.day_override_intervals i where i.day_override_id=v_override.id order by i.sort_order,i.opens_at; return;
    end if;
    if v_override.opens_at is not null and v_override.closes_at is not null then
      starts_at := (p_date::text||' '||v_override.opens_at::text)::timestamp at time zone v_tz; ends_at := (p_date::text||' '||v_override.closes_at::text)::timestamp at time zone v_tz; opens_at:=v_override.opens_at; closes_at:=v_override.closes_at; max_bookings:=v_override.max_bookings; source:='day_override'; return next; return;
    end if;
  end if;
  v_weekday:=extract(dow from p_date)::int;
  select pr.* into v_period_rule from public.availability_period_rules pr where pr.is_active and p_date between pr.start_date and pr.end_date and exists(select 1 from public.availability_period_rule_weekdays w where w.period_rule_id=pr.id and w.weekday=v_weekday) and (exists(select 1 from public.availability_period_rule_weekday_intervals wi where wi.period_rule_id=pr.id and wi.weekday=v_weekday) or exists(select 1 from public.availability_period_rule_intervals i where i.period_rule_id=pr.id)) order by pr.priority desc,pr.created_at desc,pr.id desc limit 1;
  if found then
    select exists(select 1 from public.availability_period_rule_weekday_intervals where period_rule_id=v_period_rule.id and weekday=v_weekday) into v_has_weekday_intervals;
    if v_has_weekday_intervals then
      return query select (p_date::text||' '||i.opens_at::text)::timestamp at time zone v_tz,(p_date::text||' '||i.closes_at::text)::timestamp at time zone v_tz,i.opens_at,i.closes_at,null::int,'period_rule'::text from public.availability_period_rule_weekday_intervals i where i.period_rule_id=v_period_rule.id and i.weekday=v_weekday order by i.sort_order,i.opens_at; return;
    end if;
    return query select (p_date::text||' '||i.opens_at::text)::timestamp at time zone v_tz,(p_date::text||' '||i.closes_at::text)::timestamp at time zone v_tz,i.opens_at,i.closes_at,null::int,'period_rule'::text from public.availability_period_rule_intervals i where i.period_rule_id=v_period_rule.id order by i.sort_order,i.opens_at; return;
  end if;
  return query select (p_date::text||' '||r.opens_at::text)::timestamp at time zone v_tz,(p_date::text||' '||r.closes_at::text)::timestamp at time zone v_tz,r.opens_at,r.closes_at,r.max_bookings_per_day,'weekly'::text from public.availability_rules r where r.is_active and r.weekday=v_weekday order by r.opens_at,r.closes_at;
end; $$;

-- Public slot callers are bounded here, rather than in an admin UI. Existing
-- administrative previews remain able to inspect dates outside the horizon.
create or replace function public.rwcutzz_public_date_in_horizon(p_date date)
returns boolean language sql stable set search_path = public as $$
  select p_date between (now() at time zone public.rwcutzz_business_timezone())::date and ((now() at time zone public.rwcutzz_business_timezone())::date + public.rwcutzz_booking_horizon_days());
$$;

-- Defence in depth: a manipulated public hold/create request cannot insert an
-- online booking outside the same horizon used by get-slots. Admin/manual
-- bookings deliberately remain possible for operational recovery.
create or replace function public.rwcutzz_enforce_online_booking_horizon()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.source = 'online' and not public.rwcutzz_public_date_in_horizon((new.starts_at at time zone public.rwcutzz_business_timezone())::date) then
    raise exception using errcode='P0001', message='OUTSIDE_BOOKING_HORIZON';
  end if;
  return new;
end; $$;
drop trigger if exists rwcutzz_online_booking_horizon on public.bookings;
create trigger rwcutzz_online_booking_horizon before insert or update of starts_at, source on public.bookings for each row execute function public.rwcutzz_enforce_online_booking_horizon();

-- Preview has no writes. It gives a deterministic diff source for UI and AI.
create or replace function public.rwcutzz_preview_availability_range(p_auth_user_id uuid, p_from date, p_to date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_days jsonb;
begin
  if not public.wp3_is_admin_user(p_auth_user_id) then return jsonb_build_object('status',403,'code','FORBIDDEN'); end if;
  if p_from is null or p_to is null or p_to<p_from or p_to>p_from+366 then return jsonb_build_object('status',400,'code','INVALID_RANGE'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('date',d::text,'intervals',coalesce((select jsonb_agg(jsonb_build_object('opens_at',w.opens_at,'closes_at',w.closes_at,'source',w.source)) from public.rwcutzz_resolve_working_intervals(d) w),'[]'::jsonb),'appointments',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'starts_at',b.starts_at,'ends_at',b.ends_at,'status',b.status)) from public.bookings b where (b.starts_at at time zone public.rwcutzz_business_timezone())::date=d and public.rwcutzz_booking_blocks_capacity(b.status,b.expires_at)),'[]'::jsonb)) order by d),'[]'::jsonb) into v_days from generate_series(p_from,p_to,interval '1 day') d;
  return jsonb_build_object('status',200,'timezone',public.rwcutzz_business_timezone(),'days',v_days);
end; $$;

revoke all on function public.rwcutzz_preview_availability_range(uuid,date,date) from public,anon,authenticated;
grant execute on function public.rwcutzz_preview_availability_range(uuid,date,date) to service_role;

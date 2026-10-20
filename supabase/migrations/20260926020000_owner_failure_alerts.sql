create table if not exists public.owner_failure_alerts (
  id uuid primary key default gen_random_uuid(),
  alert_key text not null unique,
  title text not null,
  severity text not null check (severity in ('P1', 'P2')),
  details jsonb not null default '{}'::jsonb,
  last_sent_at timestamptz not null default now(),
  send_count int not null default 1,
  created_at timestamptz not null default now()
);

alter table public.owner_failure_alerts enable row level security;

grant select, insert, update on public.owner_failure_alerts to service_role;

create or replace function public.wp_owner_failure_alert_claim(
  p_alert_key text,
  p_title text,
  p_severity text,
  p_details jsonb default '{}'::jsonb,
  p_dedupe interval default interval '60 minutes'
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.owner_failure_alerts%rowtype;
begin
  if nullif(trim(p_alert_key), '') is null then
    return false;
  end if;

  select * into v_existing
  from public.owner_failure_alerts
  where alert_key = p_alert_key
  for update;

  if not found then
    insert into public.owner_failure_alerts(alert_key, title, severity, details)
    values (p_alert_key, p_title, p_severity, coalesce(p_details, '{}'::jsonb));
    return true;
  end if;

  if v_existing.last_sent_at > now() - p_dedupe then
    update public.owner_failure_alerts
    set details = coalesce(p_details, '{}'::jsonb)
    where id = v_existing.id;
    return false;
  end if;

  update public.owner_failure_alerts
  set title = p_title,
      severity = p_severity,
      details = coalesce(p_details, '{}'::jsonb),
      last_sent_at = now(),
      send_count = send_count + 1
  where id = v_existing.id;

  return true;
end;
$$;

revoke all on function public.wp_owner_failure_alert_claim(text, text, text, jsonb, interval) from public, anon, authenticated;
grant execute on function public.wp_owner_failure_alert_claim(text, text, text, jsonb, interval) to service_role;

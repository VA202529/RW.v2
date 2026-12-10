insert into public.system_settings(key,value)
values ('booking_reminders','{"enabled":false,"offset_minutes":[1440]}'::jsonb)
on conflict (key) do nothing;

create table public.booking_reminder_outbox (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  starts_at timestamptz not null,
  offset_minutes integer not null check (offset_minutes between 1 and 10080),
  attempts integer not null default 0,
  lease_until timestamptz,
  sent_at timestamptz,
  unique (booking_id, starts_at, offset_minutes)
);
alter table public.booking_reminder_outbox enable row level security;
revoke all on public.booking_reminder_outbox from public, anon, authenticated;
grant select, update on public.booking_reminder_outbox to service_role;

create function public.rwcutzz_claim_booking_reminders()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  config jsonb;
  result jsonb;
begin
  select value into config from public.system_settings where key='booking_reminders';
  if config->'enabled' is distinct from 'true'::jsonb then return '[]'::jsonb; end if;

  insert into public.booking_reminder_outbox(booking_id, starts_at, offset_minutes)
  select b.id, b.starts_at, offset_value::integer
  from public.bookings b
  join public.customers c on c.id=b.customer_id
  left join public.notification_prefs p on p.customer_id=c.id
  cross join jsonb_array_elements_text(config->'offset_minutes') as o(offset_value)
  where b.status='confirmed' and b.starts_at > now() and c.anonymized_at is null and c.email is not null
    and b.starts_at - make_interval(mins=>offset_value::integer) between now()-interval '30 minutes' and now()
    and (offset_value::integer <> 180 or p.reminder_3h_enabled is distinct from false)
    and (offset_value::integer <> 180 or b.reminder_3h_sent_at is null)
    and (offset_value::integer <> 2880 or b.reminder_48h_sent_at is null)
  on conflict (booking_id,starts_at,offset_minutes) do nothing;

  with available as (
    select o.id from public.booking_reminder_outbox o
    join public.bookings b on b.id=o.booking_id
    where o.sent_at is null and o.attempts<10 and (o.lease_until is null or o.lease_until <= now())
      and b.status='confirmed' and b.starts_at=o.starts_at and b.starts_at > now()
      and o.starts_at - make_interval(mins=>o.offset_minutes) > now()-interval '20 hours'
      and (config->'offset_minutes') @> jsonb_build_array(o.offset_minutes)
    order by b.starts_at, o.id
    limit 25 for update of o skip locked
  ), claimed as (
    update public.booking_reminder_outbox o
    set attempts=o.attempts+1, lease_until=now()+interval '3 minutes'
    from available a where o.id=a.id returning o.id,o.attempts
  )
  select coalesce(jsonb_agg(to_jsonb(claimed)), '[]'::jsonb) into result from claimed;
  return result;
end;
$$;

create function public.rwcutzz_get_claimed_reminder(p_id uuid, p_attempt integer)
returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object('booking_id',b.id,'customer_id',c.id,'to',c.email,
    'service_name',s.name,'starts_at',b.starts_at)
  from public.booking_reminder_outbox o
  join public.bookings b on b.id=o.booking_id
  join public.services s on s.id=b.service_id
  join public.customers c on c.id=b.customer_id
  left join public.notification_prefs p on p.customer_id=c.id
  join public.system_settings st on st.key='booking_reminders'
  where o.id=p_id and o.attempts=p_attempt and o.sent_at is null and o.lease_until>now()
    and b.status='confirmed' and b.starts_at=o.starts_at and b.starts_at>now()
    and c.anonymized_at is null and c.email is not null
    and (o.offset_minutes <> 180 or p.reminder_3h_enabled is distinct from false)
    and st.value->'enabled'='true'::jsonb
    and (st.value->'offset_minutes') @> jsonb_build_array(o.offset_minutes)
$$;

revoke all on function public.rwcutzz_claim_booking_reminders() from public, anon, authenticated;
revoke all on function public.rwcutzz_get_claimed_reminder(uuid,integer) from public, anon, authenticated;
grant execute on function public.rwcutzz_claim_booking_reminders() to service_role;
grant execute on function public.rwcutzz_get_claimed_reminder(uuid,integer) to service_role;

select cron.unschedule(jobid) from cron.job
where jobname in ('wp2-booking-reminder-48h','wp2-booking-reminder-3h');

select cron.schedule('rwcutzz-booking-reminders','*/2 * * * *', $$
  select net.http_post(
    url := current_setting('app.settings.supabase_functions_url',true) || '/send-due-emails',
    headers := jsonb_build_object('content-type','application/json','x-internal-secret',current_setting('app.settings.internal_function_secret',true)),
    body := '{"kind":"booking_reminders"}'::jsonb
  ) where exists (
    select 1 from public.system_settings where key='booking_reminders' and value->'enabled'='true'::jsonb
  );
$$);

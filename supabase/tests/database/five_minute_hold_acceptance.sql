begin;
do $$
declare
  service uuid := gen_random_uuid();
  target date := (now() at time zone 'Europe/Amsterdam')::date + 3;
  slot timestamptz := (target + time '10:00') at time zone 'Europe/Amsterdam';
  start_clock timestamptz := clock_timestamp();
  result jsonb;
  hold_id uuid;
begin
  insert into public.services(id,name,price_cents,duration_minutes,buffer_minutes,deposit_type,deposit_value,is_active)
  values(service,'Hold fixture',3000,30,10,'fixed',500,true);
  insert into public.day_overrides(override_date,is_closed,opens_at,closes_at) values(target,false,'09:00','17:00');

  result := public.wp1_create_booking_hold(service,slot,'First','fixture-first@example.invalid',null,false,false,true,null);
  if result->>'status' is distinct from '201' then raise exception 'Hold failed: %',result; end if;
  hold_id := (result->>'booking_id')::uuid;
  if (result->>'expires_at')::timestamptz not between start_clock + interval '5 minutes'
    and clock_timestamp() + interval '5 minutes' then raise exception 'Hold deadline is not five minutes'; end if;
  if not exists(select 1 from public.bookings where id=hold_id and ends_at-starts_at=interval '30 minutes') then
    raise exception 'Service duration changed';
  end if;

  result := public.wp1_create_booking_hold(service,slot,'Second','fixture-second@example.invalid',null,false,false,true,null);
  if result->>'status' is distinct from '409' then raise exception 'Live hold did not reserve capacity'; end if;
  update public.bookings set expires_at=now()-interval '1 second' where id=hold_id;
  result := public.wp1_create_booking_hold(service,slot,'Second','fixture-second@example.invalid',null,false,false,true,null);
  if result->>'status' is distinct from '201' then raise exception 'Expired hold did not release capacity: %',result; end if;
end $$;
rollback;

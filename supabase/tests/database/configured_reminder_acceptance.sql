begin;
do $$
declare
  service uuid := gen_random_uuid();
  customer uuid := gen_random_uuid();
  booking uuid := gen_random_uuid();
  claims jsonb;
  claim_id uuid;
begin
  insert into public.services(id,name,price_cents,duration_minutes,deposit_type,deposit_value)
  values(service,'Reminder fixture',2500,30,'fixed',500);
  insert into public.customers(id,email) values(customer,'reminder@example.invalid');
  insert into public.bookings(id,customer_id,service_id,starts_at,ends_at,status,source,deposit_cents)
  values(booking,customer,service,now()+interval '23 hours 59 minutes',now()+interval '24 hours 29 minutes',
    'confirmed','manual',500);
  if public.rwcutzz_claim_booking_reminders() <> '[]' then raise exception 'Disabled configuration claimed a reminder'; end if;

  update public.system_settings set value='{"enabled":true,"offset_minutes":[1440,180]}' where key='booking_reminders';
  claims := public.rwcutzz_claim_booking_reminders();
  if jsonb_array_length(claims) <> 1 then raise exception 'Expected one claim, got %',claims; end if;
  claim_id := (claims->0->>'id')::uuid;
  if public.rwcutzz_get_claimed_reminder(claim_id,1)->>'to' is distinct from 'reminder@example.invalid' then
    raise exception 'Wrong recipient';
  end if;
  if public.rwcutzz_claim_booking_reminders() <> '[]' then raise exception 'Active lease was claimed twice'; end if;
  update public.booking_reminder_outbox set lease_until=now()-interval '1 second' where id=claim_id;
  claims := public.rwcutzz_claim_booking_reminders();
  if claims->0->>'id' is distinct from claim_id::text or claims->0->>'attempts' is distinct from '2' then
    raise exception 'Retry lost the stable message id';
  end if;
  update public.bookings set starts_at=starts_at+interval '1 hour', ends_at=ends_at+interval '1 hour' where id=booking;
  if public.rwcutzz_get_claimed_reminder(claim_id,2) is not null then raise exception 'Stale reminder survives reschedule'; end if;
  update public.bookings set starts_at=starts_at-interval '1 hour', ends_at=ends_at-interval '1 hour', status='cancelled' where id=booking;
  if public.rwcutzz_get_claimed_reminder(claim_id,2) is not null then raise exception 'Cancelled booking can be mailed'; end if;
end $$;
rollback;

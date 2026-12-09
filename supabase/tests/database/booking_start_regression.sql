begin;
do $$
declare
  service_id uuid := gen_random_uuid();
  customer_id uuid := gen_random_uuid();
  booking_start timestamptz := now();
begin
  insert into public.services (id, name, price_cents, duration_minutes, deposit_type, deposit_value, is_active)
  values (service_id, 'Synthetic horizon service', 1500, 30, 'fixed', 500, true);
  insert into public.customers (id, email, full_name)
  values (customer_id, 'horizon@example.invalid', 'Synthetic horizon customer');

  begin
    insert into public.bookings (customer_id, service_id, starts_at, ends_at, status, source, deposit_cents, expires_at)
    values (customer_id, service_id, booking_start, booking_start + interval '30 minutes',
      'pending_payment', 'online', 500, now() + interval '15 minutes');
    raise exception 'Same-day online start at the transaction clock was accepted';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'START_NOT_IN_FUTURE' then raise; end if;
  end;

  insert into public.bookings (customer_id, service_id, starts_at, ends_at, status, source, deposit_cents)
  values (customer_id, service_id, booking_start, booking_start + interval '30 minutes',
    'confirmed', 'manual', 0);
end;
$$;
rollback;

begin;
do $$
declare
  service uuid := gen_random_uuid();
  customer uuid := gen_random_uuid();
  booking uuid := gen_random_uuid();
  payment text := 'synthetic-' || gen_random_uuid();
  result jsonb;
begin
  insert into public.services(id,name,price_cents,duration_minutes,deposit_type,deposit_value)
  values(service,'Fixture',2500,30,'fixed',500);
  insert into public.customers(id,email) values(customer,'late-payment@example.invalid');
  insert into public.bookings(id,customer_id,service_id,starts_at,ends_at,status,source,deposit_cents,expires_at)
  values(booking,customer,service,now()-interval '10 minutes',now()+interval '20 minutes',
    'superseded','manual',500,now()-interval '15 minutes');
  insert into public.payments(booking_id,amount_cents,status,payment_provider,payment_mode,mollie_payment_id)
  values(booking,500,'pending','mollie','test',payment);

  begin
    result := public.wp_mollie_process_payment(payment,'paid',now());
    if result->>'action' is distinct from 'refund_required' then raise exception 'Past slot confirmed: %',result; end if;
    raise exception using errcode='Z0001',message='Simulated transaction failure';
  exception when sqlstate 'Z0001' then null;
  end;
  if not exists(select 1 from public.payments where mollie_payment_id=payment and status='pending') then
    raise exception 'Payment state survived rolled back finalization';
  end if;

  result := public.wp_mollie_process_payment(payment,'paid',now());
  if result->>'action' is distinct from 'refund_required' then raise exception 'Retry failed: %',result; end if;
  result := public.wp_mollie_process_payment(payment,'canceled',null);
  if result->>'action' is distinct from 'refund_required' then raise exception 'Out-of-order status lost recovery: %',result; end if;
  result := public.wp_mollie_process_payment(payment,'paid',now());
  if result->>'action' is distinct from 'refund_required' then raise exception 'Paid replay lost recovery: %',result; end if;
  if not exists(select 1 from public.payments where mollie_payment_id=payment and status='paid' and provider_status='refund_pending')
     or not exists(select 1 from public.bookings where id=booking and status='refunded_conflict') then
    raise exception 'Recovery state missing';
  end if;
end $$;
rollback;

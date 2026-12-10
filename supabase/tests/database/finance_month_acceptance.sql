begin;
do $$
declare
  service uuid := gen_random_uuid();
  customer uuid := gen_random_uuid();
  booking uuid := gen_random_uuid();
  result jsonb;
begin
  insert into public.services(id,name,price_cents,duration_minutes,deposit_type,deposit_value)
  values(service,'Finance fixture',2500,30,'fixed',500);
  insert into public.customers(id,email) values(customer,'finance@example.invalid');
  insert into public.bookings(id,customer_id,service_id,starts_at,ends_at,status,source,deposit_cents)
  values(booking,customer,service,'2032-01-03T10:00:00Z','2032-01-03T10:30:00Z','confirmed','manual',500);
  insert into public.payments(id,booking_id,amount_cents,status,payment_provider,payment_mode,mollie_payment_id,paid_at,service_price_snapshot)
  select gen_random_uuid(),booking,100,'paid','mollie','live','tr_finance_fixture'||i,
    case when i<=125 then '2031-12-31T23:00:00Z'::timestamptz else '2032-01-31T23:00:00Z'::timestamptz end,2500
  from generate_series(1,126) i;
  insert into public.mollie_settlement_snapshots(id,status,settled_at,data) values
    ('stl_janone','paidout','2032-01-04T10:00:00Z',
      '{"payout_units":45000,"refund_units":5000,"mollie_cost_units":100,"unexplained_units":-200,"payments":[{"id":"tr_finance_fixture1","application_fee_units":2000}]}'),
    ('stl_jantwo','paidout','2032-01-18T10:00:00Z',
      '{"payout_units":90000,"refund_units":3000,"mollie_cost_units":200,"unexplained_units":0,"payments":[{"id":"tr_finance_fixture1","application_fee_units":2000},{"id":"tr_finance_fixture2","application_fee_units":null}]}');

  result := public.rwcutzz_monthly_financial_overview('2032-01-01','2032-02-01',0);
  if result#>>'{cash_activity,received_cents}' is distinct from '12500'
     or jsonb_array_length(result->'payments') <> 100 or result->>'next_offset' is distinct from '100'
     or result#>>'{booking,known_booking_value_cents}' is distinct from '2500'
     or result#>>'{payout_activity,payout_units}' is distinct from '135000'
     or result#>>'{payout_activity,refund_units}' is distinct from '8000'
     or result#>>'{fee_activity,known_fee_units}' is distinct from '2000'
     or result#>>'{fee_activity,unknown_fee_count}' is distinct from '1' then
    raise exception 'Incorrect January reconciliation or pagination';
  end if;
  result := public.rwcutzz_monthly_financial_overview('2032-01-01','2032-02-01',100);
  if jsonb_array_length(result->'payments') <> 25 or result->>'next_offset' is not null then
    raise exception 'Last page has incorrect size';
  end if;
end $$;
rollback;

create function public.rwcutzz_monthly_financial_overview(p_from date, p_to date, p_offset integer)
returns jsonb language sql stable security definer set search_path=public as $$
  with bounds as (
    select p_from::timestamp at time zone 'Europe/Amsterdam' as starts,
           p_to::timestamp at time zone 'Europe/Amsterdam' as ends
  ), scope_bookings as (
    select b.id,b.status,b.deposit_cents,snap.service_price_snapshot
    from public.bookings b cross join bounds t
    left join lateral (
      select p.service_price_snapshot from public.payments p
      where p.booking_id=b.id and p.payment_mode='live' and p.service_price_snapshot is not null
      order by (p.status in ('paid','refunded','partially_refunded')) desc,p.created_at desc,p.id desc limit 1
    ) snap on true
    where b.starts_at>=t.starts and b.starts_at<t.ends and b.status in ('confirmed','completed','no_show')
  ), received as (
    select p.id,p.booking_id,p.paid_at,p.amount_cents,p.status,p.payment_provider
    from public.payments p cross join bounds t
    where p.payment_mode='live' and p.payment_provider in ('mollie','stripe')
      and p.status in ('paid','refunded','partially_refunded')
      and p.paid_at>=t.starts and p.paid_at<t.ends
  ), windowed as (
    select * from received order by paid_at desc,id offset p_offset limit 101
  ), settlements as (
    select s.data
    from public.mollie_settlement_snapshots s cross join bounds t
    where s.status='paidout' and s.settled_at>=t.starts and s.settled_at<t.ends
  ), invoices as (
    select id,status,total_inc_vat,period_start,period_end
    from public.platform_invoices where payment_mode='live' and period_start>=p_from and period_start<p_to
  )
  select jsonb_build_object(
    'booking', (
      select jsonb_build_object(
        'count',count(*),
        'known_booking_value_cents',sum(service_price_snapshot),
        'missing_snapshot_count',count(*) filter (where service_price_snapshot is null),
        'scheduled_deposits_cents',coalesce(sum(deposit_cents),0),
        'scheduled_balance_after_deposit_cents',sum(greatest(service_price_snapshot-deposit_cents,0))
          filter (where service_price_snapshot is not null)
      ) from scope_bookings
    ),
    'cash_activity', (
      select jsonb_build_object('received_cents',coalesce(sum(amount_cents),0),'payment_count',count(*)) from received
    ),
    'payout_activity', (
      select jsonb_build_object(
        'settlement_count',count(*),
        'payout_units',sum((data->>'payout_units')::bigint),
        'refund_units',sum((data->>'refund_units')::bigint),
        'chargeback_units',sum((data->>'chargeback_units')::bigint),
        'mollie_cost_units',sum((data->>'mollie_cost_units')::bigint),
        'unexplained_units',sum((data->>'unexplained_units')::bigint)
      ) from settlements
    ),
    'fee_activity',public.rwcutzz_settled_fee_statement(p_from,p_to) - 'payment_ids',
    'invoices', (
      select jsonb_build_object('count',count(*),'total_cents',coalesce(sum(total_inc_vat),0),
        'open_cents',coalesce(sum(total_inc_vat) filter (where status='open'),0),
        'entries',coalesce(jsonb_agg(to_jsonb(invoices) order by period_start,id),'[]'))
      from invoices
    ),
    'payments',coalesce((
      select jsonb_agg(to_jsonb(w) order by paid_at desc,id)
      from (select * from windowed order by paid_at desc,id limit 100) w
    ),'[]'::jsonb),
    'next_offset',(select case when count(*)>100 then p_offset+100 end from windowed)
  )
$$;

revoke all on function public.rwcutzz_monthly_financial_overview(date,date,integer) from public, anon, authenticated;
grant execute on function public.rwcutzz_monthly_financial_overview(date,date,integer) to service_role;

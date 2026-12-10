create function public.rwcutzz_settled_fee_statement(p_from date, p_to date)
returns jsonb language sql stable security definer set search_path=public as $$
  with settled as (
    select id, settled_at, data
    from public.mollie_settlement_snapshots
    where status='paidout' and settled_at is not null
  ), payments as (
    select distinct on (p.id) p.id, p.application_fee_units, s.settled_at
    from settled s
    cross join lateral jsonb_to_recordset(s.data->'payments') p(id text, application_fee_units bigint)
    where s.settled_at < p_to::timestamp at time zone 'Europe/Amsterdam'
    order by p.id, s.settled_at, s.id
  ), period_payments as (
    select * from payments where settled_at>=p_from::timestamp at time zone 'Europe/Amsterdam'
  )
  select jsonb_build_object(
    'settlement_ids', coalesce((
      select jsonb_agg(id order by settled_at,id) from settled
      where settled_at>=p_from::timestamp at time zone 'Europe/Amsterdam'
        and settled_at<p_to::timestamp at time zone 'Europe/Amsterdam'
    ),'[]'::jsonb),
    'payment_ids',coalesce(jsonb_agg(id order by id),'[]'::jsonb),
    'known_fee_units',coalesce(sum(application_fee_units),0),
    'already_withheld_units',coalesce(sum(application_fee_units),0),
    'unknown_fee_count',count(*) filter (where application_fee_units is null),
    'snapshot_coverage_verified',false
  ) from period_payments
$$;

revoke all on function public.rwcutzz_settled_fee_statement(date,date) from public, anon, authenticated;
grant execute on function public.rwcutzz_settled_fee_statement(date,date) to service_role;

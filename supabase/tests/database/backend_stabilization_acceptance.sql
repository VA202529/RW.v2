-- NOT EXECUTED during the 2026-11-19 audit. Only for a verified disposable local DB.
-- Require a dedicated database name and an explicit operator marker; rollback all fixtures.
begin;
do $$ begin
  if current_database() <> 'rwflow_audit' or current_setting('rwflow.isolated_test',true) is distinct from 'yes' then
    raise exception 'Isolated rwflow_audit database and rwflow.isolated_test=yes required';
  end if;
end $$;

do $$
declare
  actor uuid := gen_random_uuid(); other_actor uuid := gen_random_uuid(); service uuid := gen_random_uuid();
  target date := date '2033-10-04'; proposal jsonb; result jsonb; preview uuid; booking uuid;
  token text := repeat('a',64); before_count int; after_count int; period uuid;
  customer uuid; late_booking uuid := gen_random_uuid(); checkout_booking uuid := gen_random_uuid(); payment_id uuid;
  provider_id text := 'tr_audit' || replace(gen_random_uuid()::text,'-','');
begin
  insert into auth.users(id,raw_app_meta_data) values(actor,'{"app_role":"admin"}'),(other_actor,'{"app_role":"admin"}');
  insert into public.services(id,name,price_cents,duration_minutes,buffer_minutes,deposit_type,deposit_value,is_active)
  values(service,'AUDIT rollback service',2500,30,0,'fixed',500,true);

  if has_function_privilege('anon','public.rwcutzz_apply_planning_preview(uuid,uuid,text,text)','execute')
     or has_function_privilege('authenticated','public.rwcutzz_apply_planning_preview(uuid,uuid,text,text)','execute') then
    raise exception 'Planning apply exposed to browser role';
  end if;
  if has_column_privilege('authenticated','public.customers','is_blocked','UPDATE')
     or has_column_privilege('authenticated','public.customers','notes','UPDATE') then
    raise exception 'Customer can update internal fields';
  end if;

  select jsonb_build_object('range',jsonb_build_object('startDate',target,'endDate',target),
    'weeklyPattern',jsonb_agg(jsonb_build_object('weekday',n,'closed',false,'intervals',
      jsonb_build_array(jsonb_build_object('opensAt','09:00','closesAt','12:00'),jsonb_build_object('opensAt','13:00','closesAt','17:00'))) order by n),
    'exceptions','[]'::jsonb,'preserveOverrides',false) into proposal from generate_series(0,6) n;
  select count(*) into before_count from public.availability_period_rules;
  result := public.rwcutzz_preview_planning_proposal(actor,proposal,token);
  if result->>'status' <> '200' then raise exception 'Preview failed: %', result; end if;
  preview := (result->>'preview_id')::uuid;
  select count(*) into after_count from public.availability_period_rules;
  if before_count <> after_count then raise exception 'Preview mutated roster'; end if;
  result := public.rwcutzz_apply_planning_preview(other_actor,preview,token,'audit-other-actor-key');
  if result->>'code' <> 'CONFIRMATION_INVALID' then raise exception 'Wrong actor accepted: %',result; end if;
  result := public.rwcutzz_apply_planning_preview(actor,preview,null,'audit-null-token-key');
  if result->>'code' <> 'CONFIRMATION_INVALID' then raise exception 'Null token accepted: %',result; end if;
  result := public.rwcutzz_apply_planning_preview(actor,preview,token,'audit-valid-replay-key');
  if result->>'code' <> 'APPLIED' then raise exception 'Apply failed: %',result; end if;
  period := (result->>'period_rule_id')::uuid;
  result := public.rwcutzz_apply_planning_preview(actor,preview,token,'audit-valid-replay-key');
  if result->>'code' <> 'IDEMPOTENT_REPLAY' then raise exception 'Replay failed: %',result; end if;
  result := public.rwcutzz_apply_planning_preview(actor,preview,'wrong','audit-valid-replay-key');
  if result->>'code' <> 'CONFIRMATION_INVALID' then raise exception 'Replay bypasses token'; end if;
  if (select count(*) from public.rwcutzz_resolve_working_intervals(target)) <> 2 then raise exception 'Pause lost'; end if;

  result := public.wp3_admin_manual_booking(actor,service,(target+time '10:00') at time zone 'Europe/Amsterdam','No email',null,null);
  if result->>'status' <> '201' then raise exception 'Null email manual booking failed: %',result; end if;
  booking := (result->>'booking_id')::uuid;
  if exists(select 1 from public.bookings b join public.customers c on c.id=b.customer_id where b.id=booking and c.email is not null) then raise exception 'Email was invented'; end if;
  result := public.wp3_admin_manual_booking(actor,service,(target+time '10:15') at time zone 'Europe/Amsterdam','Overlap',null,null);
  if result->>'code' <> 'SLOT_TAKEN' then raise exception 'Overlapping start accepted: %',result; end if;
  result := public.wp3_admin_manual_booking(actor,service,(target+time '11:00') at time zone 'Europe/Amsterdam','Bad email','broken',null);
  if result->>'code' <> 'INVALID_EMAIL' then raise exception 'Invalid email accepted'; end if;

  -- A child-table-only edit must stale a preview, even without a parent timestamp update.
  result := public.rwcutzz_preview_planning_proposal(actor,proposal,token);
  preview := (result->>'preview_id')::uuid;
  update public.availability_period_rule_weekday_intervals set closes_at='11:30'
    where period_rule_id=period and weekday=extract(dow from target)::int and opens_at='09:00';
  result := public.rwcutzz_apply_planning_preview(actor,preview,token,'audit-stale-child-key');
  if result->>'code' <> 'STALE_PREVIEW' then raise exception 'Child interval edit not detected: %',result; end if;
  if not exists(select 1 from public.bookings where id=booking and status='confirmed') then raise exception 'Roster edit damaged booking'; end if;

  -- A failed enclosing transaction must not consume preview or keep roster/audit changes.
  result := public.rwcutzz_preview_planning_proposal(actor,proposal,token);
  preview := (result->>'preview_id')::uuid;
  begin
    result := public.rwcutzz_apply_planning_preview(actor,preview,token,'audit-rollback-key');
    if result->>'code' <> 'APPLIED' then raise exception 'Apply before rollback failed: %',result; end if;
    raise exception using errcode='Z0001',message='intentional rollback';
  exception when sqlstate 'Z0001' then null;
  end;
  if exists(select 1 from public.planning_change_idempotency where actor_user_id=actor and idempotency_key='audit-rollback-key') then raise exception 'Idempotency survived rollback'; end if;
  if exists(select 1 from public.planning_change_previews where id=preview and consumed_at is not null) then raise exception 'Preview consumed despite rollback'; end if;

  select customer_id into customer from public.bookings where id=booking;
  insert into public.bookings(id,customer_id,service_id,starts_at,ends_at,status,source,deposit_cents)
  values(late_booking,customer,service,(target+time '10:15') at time zone 'Europe/Amsterdam',
    (target+time '10:45') at time zone 'Europe/Amsterdam','superseded','manual',500);
  insert into public.payments(booking_id,amount_cents,status,payment_provider,payment_mode,mollie_payment_id)
  values(late_booking,500,'pending','mollie','test',provider_id);
  result := public.wp_mollie_process_payment(provider_id,'paid',now());
  if result->>'action' <> 'refund_required' then raise exception 'Late overlapping payment confirmed: %',result; end if;
  perform public.wp_mollie_mark_refunded_conflict(provider_id);
  result := public.wp_mollie_process_payment(provider_id,'paid',now());
  if result->>'action' <> 'already_refunded' then raise exception 'Refund replay regressed: %',result; end if;

  insert into public.bookings(id,customer_id,service_id,starts_at,ends_at,status,source,deposit_cents,expires_at)
  values(checkout_booking,customer,service,(target+time '14:00') at time zone 'Europe/Amsterdam',
    (target+time '14:30') at time zone 'Europe/Amsterdam','pending_payment','manual',500,now()+interval '15 minutes');
  insert into public.credits(customer_id,amount_cents,remaining_cents) values(customer,200,200);
  result := public.wp_mollie_prepare_booking_checkout(checkout_booking,service,'test');
  if result->>'amount_due_cents' <> '300' or result->>'application_fee_cents' <> '36' then raise exception 'Credit-adjusted snapshot wrong: %',result; end if;
  payment_id := (result->>'payment_id')::uuid;
  result := public.wp_mollie_prepare_booking_checkout(checkout_booking,service,'test');
  if (result->>'payment_id')::uuid <> payment_id or result->>'amount_due_cents' <> '300' then raise exception 'Checkout replay double charged credit'; end if;
  update public.bookings set expires_at=now()-interval '1 minute' where id=checkout_booking;
  result := public.wp_mollie_prepare_booking_checkout(checkout_booking,service,'test');
  if result->>'code' <> 'BOOKING_NOT_PAYABLE' then raise exception 'Expired checkout reused'; end if;
  update public.payments set status='paid',provider_status='paid',mollie_payment_id=provider_id || 'cancelled' where id=payment_id;
  update public.bookings set status='cancelled' where id=checkout_booking;
  result := public.wp_mollie_process_payment(provider_id || 'cancelled','paid',now());
  if result->>'action' <> 'already_paid' then raise exception 'Repeated paid webhook after cancellation attempts a refund: %',result; end if;
end $$;
rollback;

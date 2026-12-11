begin;
create function pg_temp.accept_planning(actor uuid, proposal jsonb, key text) returns jsonb
language plpgsql as $$
declare preview jsonb; result jsonb;
begin
  preview := public.rwcutzz_preview_tactical_planning(actor,proposal,repeat('b',64));
  if preview->>'status' is distinct from '200' then raise exception 'Preview % failed: %',key,preview; end if;
  result:=public.rwcutzz_apply_tactical_planning(actor,(preview->>'preview_id')::uuid,repeat('b',64),key);
  if result->>'code' is distinct from 'APPLIED' then raise exception 'Apply % failed: %',key,result; end if;
  return result || jsonb_build_object('prediction',preview->'prediction');
end;
$$;
do $$
declare
  actor uuid := gen_random_uuid();
  other uuid := gen_random_uuid();
  conversation uuid := gen_random_uuid();
  service uuid := gen_random_uuid();
  customer uuid := gen_random_uuid();
  hold uuid := gen_random_uuid();
  start_day date := (now() at time zone 'Europe/Amsterdam')::date + 7;
  dow int := extract(dow from start_day);
  open_interval jsonb := '[{"opens_at":"10:00","closes_at":"18:00"}]';
  split_interval jsonb := '[{"opens_at":"09:00","closes_at":"12:00"},{"opens_at":"14:00","closes_at":"17:00"}]';
  close_day jsonb := jsonb_build_object('action','set_override','date',start_day,'intervals','[]'::jsonb);
  period jsonb;
  period_id uuid;
  paused_id uuid;
  block_id uuid;
  preview jsonb;
  result jsonb;
  expected_slots jsonb;
  dst_year int := extract(year from now())::int + 1;
  march_end date := make_date(dst_year,3,31);
  october_end date := make_date(dst_year,10,31);
  shift_date date;
begin
  insert into auth.users(id,raw_app_meta_data) values(actor,'{"app_role":"admin"}'),(other,'{"app_role":"admin"}');
  insert into public.ai_conversations(id,actor_user_id,mode) values(conversation,actor,'ADMIN_AI');
  insert into public.services(id,name,price_cents,duration_minutes,buffer_minutes,deposit_type,deposit_value,is_active)
  values(service,'Shared planning fixture',3500,30,10,'fixed',500,true);
  insert into public.customers(id,email) values(customer,'shared-planning@example.invalid');

  perform pg_temp.accept_planning(actor,jsonb_build_object('action','week_replace','weekday',dow,'intervals',split_interval),'shared-week-replace');
  perform pg_temp.accept_planning(actor,jsonb_build_object('action','week_copy','source_weekday',dow,'weekday',(dow+1)%7),'shared-week-copy');
  if (select count(*) from public.rwcutzz_resolve_working_intervals(start_day+1)) <> 2 then
    raise exception 'Copy lost weekly intervals or lunch break';
  end if;
  perform pg_temp.accept_planning(actor,jsonb_build_object('action','week_rule','rule',
    jsonb_build_object('action','create_rule','weekday',dow,'opens_at','18:00','closes_at','19:00','is_active',true)),'shared-week-append');

  period:=jsonb_build_object('action','period_save','name','Temporary','start_date',start_day,'end_date',start_day+14,
    'priority',20,'service_id',service,'conversation_id',conversation,'weekdays',
    jsonb_build_array(jsonb_build_object('weekday',dow,'intervals',open_interval),
      jsonb_build_object('weekday',(dow+1)%7,'intervals',split_interval)));
  result:=pg_temp.accept_planning(actor,period,'shared-period-create');
  period_id:=(result->>'id')::uuid;
  if result#>>'{prediction,days,0,after,period,name}' is distinct from 'Temporary' then
    raise exception 'Preview did not expose effective period';
  end if;
  expected_slots:=public.rwcutzz_available_slots(service,start_day,start_day,true,null)->'slots';
  if jsonb_array_length(expected_slots)=0
    or (result#>>'{prediction,days,0,after,slot_count}')::int<>jsonb_array_length(expected_slots)
    or result#>>'{prediction,days,0,after,slots,0,starts_at}' is distinct from expected_slots#>>'{0,starts_at}'
  then raise exception 'Preview slots differ from public slots'; end if;
  if public.rwcutzz_last_ai_planning(actor,conversation)->>'period_id' is distinct from period_id::text
    or public.rwcutzz_last_ai_planning(other,conversation) is not null then raise exception 'Conversation ownership or period identity failed'; end if;
  perform pg_temp.accept_planning(actor,jsonb_build_object('action','period_save','period_id',period_id,
    'weekdays',jsonb_build_array(jsonb_build_object('weekday',dow,'intervals','[]'::jsonb))),'shared-period-update');
  if exists(select from public.rwcutzz_resolve_working_intervals(start_day))
    or (select count(*) from public.rwcutzz_resolve_working_intervals(start_day+1)) <> 2 then
    raise exception 'Partial edit changed a different weekday';
  end if;
  result:=pg_temp.accept_planning(actor,(period-'conversation_id')||'{"active":false,"name":"Paused"}','shared-period-paused');
  paused_id:=(result->>'id')::uuid;
  preview:=public.rwcutzz_preview_tactical_planning(actor,
    jsonb_build_object('action','period_enabled','period_id',paused_id,'active',true),repeat('b',64));
  if preview->>'code' is distinct from 'EQUAL_PRIORITY_OVERLAP' then raise exception 'Overlap not rejected: %',preview; end if;
  perform pg_temp.accept_planning(actor,jsonb_build_object('action','period_save','period_id',paused_id,'priority',21,'weekdays','[]'::jsonb),'shared-priority-change');
  perform pg_temp.accept_planning(actor,jsonb_build_object('action','period_enabled','period_id',paused_id,'active',true),'shared-period-priority');
  if (select min(opens_at) from public.rwcutzz_resolve_working_intervals(start_day)) is distinct from '10:00'::time then
    raise exception 'Higher priority did not win';
  end if;

  insert into public.bookings(id,customer_id,service_id,starts_at,ends_at,status,source,deposit_cents,expires_at)
  values(hold,customer,service,(start_day+time '13:00') at time zone 'Europe/Amsterdam',
    (start_day+time '13:30') at time zone 'Europe/Amsterdam','pending_payment','online',500,now()+interval '5 minutes');
  preview:=public.rwcutzz_preview_tactical_planning(actor,close_day||jsonb_build_object('service_id',service),repeat('b',64));
  if preview#>>'{prediction,days,0,conflicting_appointments,0,id}' is distinct from hold::text
    or preview#>>'{prediction,days,0,after,slot_count}' is distinct from '0' then raise exception 'Hold conflict or slots missing: %',preview; end if;

  preview:=public.rwcutzz_preview_tactical_planning(actor,jsonb_build_object('action','batch','changes',
    jsonb_build_array(close_day,jsonb_build_object('action','period_enabled','period_id',paused_id,'active','invalid'))),repeat('b',64));
  if preview->>'status' is distinct from '409' or exists(select from public.day_overrides where override_date=start_day)
  then raise exception 'Atomic batch failed to roll back: %',preview; end if;
  result:=pg_temp.accept_planning(actor,jsonb_build_object('action','batch','conversation_id',conversation,'changes',jsonb_build_array(
    jsonb_build_object('action','set_override','date',start_day+1,'intervals',open_interval),
    jsonb_build_object('action','create_blocked_slot','date',start_day+1,'start','14:00','end','15:00')
  )),'shared-atomic-success');
  if jsonb_array_length(result->'changes')<>2 or not exists(select from public.day_overrides where override_date=start_day+1)
    then raise exception 'Both batch actions must apply'; end if;

  foreach shift_date in array array[march_end-extract(dow from march_end)::int,october_end-extract(dow from october_end)::int] loop
    preview:=public.rwcutzz_preview_tactical_planning(actor,jsonb_build_object('action','create_blocked_slot',
      'date',shift_date,'start','02:15','end','03:15'),repeat('b',64));
    if preview->>'code' is distinct from 'INVALID_BLOCK_TIME' then
      raise exception 'DST skipped or doubled local time was accepted on %: %',shift_date,preview;
    end if;
  end loop;

  result:=pg_temp.accept_planning(actor,close_day||jsonb_build_object('conversation_id',conversation),'shared-day-close-test');
  result:=public.rwcutzz_last_ai_planning(actor,conversation);
  if result#>>'{restore,action}' is distinct from 'delete_override' then raise exception 'Verified restore missing: %',result; end if;
  perform pg_temp.accept_planning(actor,(result->'restore')||jsonb_build_object('conversation_id',conversation),'shared-restore-test');
  if not exists(select from public.bookings where id=hold and status='pending_payment') then raise exception 'Hold removed'; end if;

  result:=pg_temp.accept_planning(actor,jsonb_build_object('action','create_blocked_slot','date',start_day,
    'start','14:00','end','15:00','conversation_id',conversation),'shared-context-block');
  block_id:=(result->>'id')::uuid;
  if public.rwcutzz_last_ai_planning(actor,conversation)->>'block_id' is distinct from block_id::text then
    raise exception 'Verified block not found';
  end if;
  perform pg_temp.accept_planning(actor,jsonb_build_object('action','update_blocked_slot','date',start_day,'conversation_id',conversation,
    'start','14:30','end','15:30','block_id',block_id,'expected_date',start_day,'expected_start','14:00','expected_end','15:00'),'shared-context-block-shift');
  perform pg_temp.accept_planning(actor,jsonb_build_object('action','update_blocked_slot','date',start_day,
    'start','15:00','end','16:00','block_id',block_id),'shared-block-edit');
  if public.rwcutzz_last_ai_planning(actor,conversation) is not null then raise exception 'Manual edit did not invalidate block context'; end if;
end $$;
rollback;

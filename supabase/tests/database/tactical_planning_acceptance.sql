begin;
do $$
declare
  actor uuid := gen_random_uuid();
  other uuid := gen_random_uuid();
  service uuid := gen_random_uuid();
  customer uuid := gen_random_uuid();
  booking uuid := gen_random_uuid();
  day date := (now() at time zone 'Europe/Amsterdam')::date + 5;
  token text := repeat('a',64);
  reply jsonb; preview uuid; block_count integer; result jsonb;
  block jsonb := jsonb_build_object('action','create_blocked_slot','date',day,'start','13:00','end','15:00','reason','Fixture');
  open_day jsonb := jsonb_build_object('action','set_override','date',day,'intervals','[{"opens_at":"10:00","closes_at":"18:00"}]'::jsonb);
begin
  insert into auth.users(id,raw_app_meta_data) values(actor,'{"app_role":"admin"}'),(other,'{"app_role":"admin"}');
  insert into public.services(id,name,price_cents,duration_minutes,buffer_minutes,deposit_type,deposit_value,is_active)
  values(service,'Planning fixture',3000,30,10,'fixed',500,true);
  insert into public.day_overrides(override_date,is_closed) values(day,true);
  reply := public.rwcutzz_preview_tactical_planning(actor,open_day,token);
  if reply->>'status' is distinct from '200'
     or reply#>>'{prediction,days,0,after,intervals,0,opens_at}' is distinct from '10:00:00'
     or not exists(select 1 from public.day_overrides where override_date=day and is_closed)
  then raise exception 'Open preview did not simulate and roll back: %',reply; end if;
  preview := (reply->>'preview_id')::uuid;
  result:=public.rwcutzz_apply_tactical_planning(other,preview,token,'planning-open-fixture');
  if result->>'code' is distinct from 'CONFIRMATION_INVALID' then raise exception 'Another admin used actor token: %',result; end if;
  result:=public.rwcutzz_apply_tactical_planning(actor,preview,repeat('b',64),'planning-open-fixture');
  if result->>'code' is distinct from 'CONFIRMATION_INVALID' then raise exception 'Wrong token accepted: %',result; end if;
  result:=public.rwcutzz_apply_tactical_planning(actor,preview,token,'planning-open-fixture');
  if result->>'code' is distinct from 'APPLIED' then raise exception 'Confirmation failed: %',result; end if;
  result:=public.rwcutzz_apply_tactical_planning(actor,preview,token,'planning-open-fixture');
  if result->>'code' is distinct from 'IDEMPOTENT_REPLAY' then raise exception 'Retry applied twice: %',result; end if;
  result:=public.rwcutzz_apply_tactical_planning(actor,preview,token,'other-retry-fixture');
  if result->>'code' is distinct from 'CONFIRMATION_USED' then raise exception 'Token replay with new key accepted'; end if;
  result:=public.rwcutzz_available_slots(service,day,day,true,null);
  if jsonb_array_length(result->'slots')=0 then raise exception 'Public resolver still closed'; end if;

  insert into public.customers(id,email) values(customer,'planning-fixture@example.invalid');
  insert into public.bookings(id,customer_id,service_id,starts_at,ends_at,status,source,deposit_cents)
  values(booking,customer,service,(day+time '13:00') at time zone 'Europe/Amsterdam',
    (day+time '13:30') at time zone 'Europe/Amsterdam','confirmed','manual',500);
  select count(*) into block_count from public.blocked_slots;
  reply:=public.rwcutzz_preview_tactical_planning(actor,block,token);
  if reply->>'status' is distinct from '200' or jsonb_array_length(reply#>'{prediction,days,0,after,blocks}')<>1
     or reply#>>'{prediction,days,0,conflicting_appointments,0,id}' is distinct from booking::text
     or (select count(*) from public.blocked_slots)<>block_count
  then raise exception 'Block preview persisted or missing: %',reply; end if;
  preview:=(reply->>'preview_id')::uuid;
  result:=public.rwcutzz_apply_tactical_planning(actor,preview,token,'planning-block-fixture');
  if result->>'code' is distinct from 'APPLIED'
     or not exists(select 1 from public.bookings where id=booking and status='confirmed')
  then raise exception 'Block failed or changed booking: %',result; end if;
  if exists(select 1 from jsonb_array_elements(public.rwcutzz_available_slots(service,day,day,true,null)->'slots') s
    where ((s->>'starts_at')::timestamptz at time zone 'Europe/Amsterdam')::time between '13:00' and '14:59')
  then raise exception 'Public resolver still serves blocked slots'; end if;
  reply:=public.rwcutzz_preview_tactical_planning(actor,jsonb_build_object('action','delete_blocked_slot','date',day,'block_id',result->>'id'),token);
  result:=public.rwcutzz_apply_tactical_planning(actor,(reply->>'preview_id')::uuid,token,'planning-delete-fixture');
  if result->>'code' is distinct from 'APPLIED' or jsonb_array_length(reply#>'{prediction,days,0,conflicting_appointments}')<>0
     or (select count(*) from public.blocked_slots)<>block_count then raise exception 'Block removal failed: %',result; end if;
  if not exists(select 1 from jsonb_array_elements(public.rwcutzz_available_slots(service,day,day,true,null)->'slots') s
    where ((s->>'starts_at')::timestamptz at time zone 'Europe/Amsterdam')::time = '14:30')
  then raise exception 'Public resolver did not restore the unoccupied time'; end if;

  reply:=public.rwcutzz_preview_tactical_planning(actor,open_day,token);
  preview:=(reply->>'preview_id')::uuid;
  update public.day_overrides set note='Concurrent update' where override_date=day;
  result:=public.rwcutzz_apply_tactical_planning(actor,preview,token,'planning-stale-fixture');
  if result->>'code' is distinct from 'STALE_PREVIEW' then raise exception 'Stale preview accepted: %',result; end if;
  reply:=public.rwcutzz_preview_tactical_planning(actor,open_day,token);
  preview:=(reply->>'preview_id')::uuid;
  update public.planning_change_previews set created_at=now()-interval '11 minutes',expires_at=now()-interval '1 minute' where id=preview;
  result:=public.rwcutzz_apply_tactical_planning(actor,preview,token,'planning-expired-fixture');
  if result->>'code' is distinct from 'PREVIEW_EXPIRED' then raise exception 'Expired preview accepted: %',result; end if;
end $$;
rollback;

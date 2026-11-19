-- Additive audit fixes. Prepared only; no production GO.
create or replace function public.rwcutzz_normalize_planning_proposal(p_proposal jsonb)
returns jsonb language plpgsql immutable set search_path=public as $$
declare
  v_from date; v_to date; v_week jsonb; v_exception jsonb; v_intervals jsonb;
  v_weekdays int[] := '{}'; v_dates date[] := '{}'; v_out_week jsonb := '[]'; v_out_exceptions jsonb := '[]';
  v_weekday int; v_day date; v_open text; v_close text; v_previous text;
begin
  if jsonb_typeof(p_proposal) is distinct from 'object' or jsonb_typeof(p_proposal->'range') is distinct from 'object' then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
  if coalesce(p_proposal->'range'->>'startDate','') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(p_proposal->'range'->>'endDate','') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
  v_from := (p_proposal->'range'->>'startDate')::date; v_to := (p_proposal->'range'->>'endDate')::date;
  if v_to < v_from or v_to > v_from + 366 or jsonb_typeof(p_proposal->'weeklyPattern') is distinct from 'array' or jsonb_array_length(p_proposal->'weeklyPattern') <> 7 or jsonb_typeof(coalesce(p_proposal->'exceptions','[]'::jsonb)) <> 'array' then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
  for v_week in select value from jsonb_array_elements(p_proposal->'weeklyPattern') loop
    if jsonb_typeof(v_week) <> 'object' or coalesce(v_week->>'weekday','') !~ '^[0-6]$' then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
    v_weekday := (v_week->>'weekday')::int;
    if v_weekday = any(v_weekdays) or jsonb_typeof(coalesce(v_week->'intervals','[]'::jsonb)) <> 'array' then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
    v_weekdays := array_append(v_weekdays,v_weekday); v_previous := null; v_intervals := '[]';
    for v_exception in select value from jsonb_array_elements(coalesce(v_week->'intervals','[]'::jsonb)) loop
      v_open := v_exception->>'opensAt'; v_close := v_exception->>'closesAt';
      if v_open is null or v_close is null or v_open !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or v_close !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or v_open >= v_close or (v_previous is not null and v_previous > v_open) then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
      v_intervals := v_intervals || jsonb_build_array(jsonb_build_object('opensAt',v_open,'closesAt',v_close)); v_previous := v_close;
    end loop;
    if coalesce((v_week->>'closed')::boolean,false) and jsonb_array_length(v_intervals) <> 0 then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
    if not coalesce((v_week->>'closed')::boolean,false) and jsonb_array_length(v_intervals) = 0 then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
    v_out_week := v_out_week || jsonb_build_array(jsonb_build_object('weekday',v_weekday,'closed',coalesce((v_week->>'closed')::boolean,false),'intervals',v_intervals));
  end loop;
  if array_length(v_weekdays,1) <> 7 then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
  for v_exception in select value from jsonb_array_elements(coalesce(p_proposal->'exceptions','[]'::jsonb)) loop
    if jsonb_typeof(v_exception) <> 'object' or coalesce(v_exception->>'date','') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
    v_day := (v_exception->>'date')::date;
    if v_day < v_from or v_day > v_to or v_day = any(v_dates) or jsonb_typeof(coalesce(v_exception->'intervals','[]'::jsonb)) <> 'array' then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
    v_dates := array_append(v_dates,v_day); v_previous := null; v_intervals := '[]';
    for v_week in select value from jsonb_array_elements(coalesce(v_exception->'intervals','[]'::jsonb)) loop
      v_open := v_week->>'opensAt'; v_close := v_week->>'closesAt';
      if v_open is null or v_close is null or v_open !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or v_close !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or v_open >= v_close or (v_previous is not null and v_previous > v_open) then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
      v_intervals := v_intervals || jsonb_build_array(jsonb_build_object('opensAt',v_open,'closesAt',v_close)); v_previous := v_close;
    end loop;
    if coalesce((v_exception->>'closed')::boolean,false) and jsonb_array_length(v_intervals) <> 0 then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
    if not coalesce((v_exception->>'closed')::boolean,false) and jsonb_array_length(v_intervals) = 0 then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
    v_out_exceptions := v_out_exceptions || jsonb_build_array(jsonb_build_object('date',v_day::text,'closed',coalesce((v_exception->>'closed')::boolean,false),'replaceOverride',coalesce((v_exception->>'replaceOverride')::boolean,false),'intervals',v_intervals));
  end loop;
  select coalesce(jsonb_agg(value order by (value->>'weekday')::int),'[]'::jsonb) into v_out_week from jsonb_array_elements(v_out_week);
  select coalesce(jsonb_agg(value order by value->>'date'),'[]'::jsonb) into v_out_exceptions from jsonb_array_elements(v_out_exceptions);
  return jsonb_strip_nulls(jsonb_build_object('periodRuleId',p_proposal->'periodRuleId','range',jsonb_build_object('startDate',v_from::text,'endDate',v_to::text),'weeklyPattern',v_out_week,'exceptions',v_out_exceptions,'preserveOverrides',coalesce((p_proposal->>'preserveOverrides')::boolean,true)));
end; $$;

create or replace function public.rwcutzz_planning_state_hash(p_from date, p_to date)
returns text language sql stable set search_path=public as $$
 select encode(extensions.digest(coalesce((
   select jsonb_build_object(
    'weekly',(select coalesce(jsonb_agg(to_jsonb(r) order by r.id),'[]'::jsonb) from public.availability_rules r),
    'periods',(select coalesce(jsonb_agg(to_jsonb(p) order by p.id),'[]'::jsonb) from public.availability_period_rules p),
    'period_weekdays',(select coalesce(jsonb_agg(to_jsonb(x) order by x.period_rule_id,x.weekday),'[]'::jsonb) from public.availability_period_rule_weekdays x),
    'period_intervals',(select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) from public.availability_period_rule_intervals x),
    'weekday_intervals',(select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) from public.availability_period_rule_weekday_intervals x),
    'override_intervals',(select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) from public.day_override_intervals x),
    'services',(select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) from public.services x),
    'settings',(select coalesce(jsonb_agg(to_jsonb(x) order by x.key),'[]'::jsonb) from public.system_settings x),
    'overrides',(select coalesce(jsonb_agg(to_jsonb(o) order by o.override_date),'[]'::jsonb) from public.day_overrides o where o.override_date between p_from and p_to),
    'blocks',(select coalesce(jsonb_agg(to_jsonb(b) order by b.id),'[]'::jsonb) from public.blocked_slots b where b.starts_at < ((p_to+1)::timestamp at time zone public.rwcutzz_business_timezone()) and b.ends_at >= (p_from::timestamp at time zone public.rwcutzz_business_timezone())),
    'bookings',(select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'starts_at',b.starts_at,'ends_at',b.ends_at,'status',b.status) order by b.id),'[]'::jsonb) from public.bookings b where (b.starts_at at time zone public.rwcutzz_business_timezone())::date between p_from and p_to and public.rwcutzz_booking_blocks_capacity(b.status,b.expires_at))
   )::text),'{}'),'sha256'),'hex');
$$;

create or replace function public.rwcutzz_preview_planning_proposal(p_actor uuid, p_proposal jsonb, p_token_hash text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_from date;
  v_to date;
  v_prediction jsonb; v_day_result jsonb; v_days jsonb := '[]'::jsonb; v_conflicts jsonb;
begin
  if not public.wp3_is_admin_user(p_actor) then return jsonb_build_object('status',403,'code','FORBIDDEN'); end if;
 perform public.rwcutzz_lock_booking_domain();
 -- Include legacy/direct writers which do not take the advisory lock.
 lock table public.availability_rules, public.availability_period_rules,
   public.availability_period_rule_weekdays, public.availability_period_rule_intervals,
   public.availability_period_rule_weekday_intervals, public.day_overrides,
   public.day_override_intervals, public.blocked_slots, public.bookings,
   public.services, public.system_settings in share row exclusive mode;
  p_proposal := public.rwcutzz_normalize_planning_proposal(p_proposal);
  v_from := (p_proposal->'range'->>'startDate')::date; v_to := (p_proposal->'range'->>'endDate')::date;
  if v_from is null or v_to is null or v_to < v_from or v_to > v_from + 366 then return jsonb_build_object('status',400,'code','VALIDATION_FAILED'); end if;
  if jsonb_typeof(coalesce(p_proposal->'weeklyPattern','[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(p_proposal->'exceptions','[]'::jsonb)) <> 'array' then return jsonb_build_object('status',400,'code','VALIDATION_FAILED'); end if;

  select jsonb_build_object(
    'status', 200,
    'timezone', public.rwcutzz_business_timezone(),
    'days', coalesce(jsonb_agg(jsonb_build_object(
      'date', d::date::text,
      'before', jsonb_build_object('intervals', coalesce((select jsonb_agg(jsonb_build_object('opens_at', w.opens_at, 'closes_at', w.closes_at, 'source', w.source) order by w.opens_at) from public.rwcutzz_resolve_working_intervals(d::date) w), '[]'::jsonb)),
      'after', jsonb_build_object(
        'source', case when exists(select 1 from public.day_overrides o where o.override_date=d::date) and coalesce((p_proposal->>'preserveOverrides')::boolean,true) and not exists(select 1 from jsonb_array_elements(p_proposal->'exceptions') e where e->>'date'=d::date::text and coalesce((e->>'replaceOverride')::boolean,false)) then 'day_override' when exists(select 1 from jsonb_array_elements(p_proposal->'exceptions') e where e->>'date'=d::date::text) then 'proposal_exception' else 'proposal_weekly' end,
        'intervals', case
          when exists(select 1 from public.day_overrides o where o.override_date=d::date) and coalesce((p_proposal->>'preserveOverrides')::boolean,true) and not exists(select 1 from jsonb_array_elements(p_proposal->'exceptions') e where e->>'date'=d::date::text and coalesce((e->>'replaceOverride')::boolean,false))
            then coalesce((select jsonb_agg(jsonb_build_object('opensAt',to_char(w.opens_at,'HH24:MI'),'closesAt',to_char(w.closes_at,'HH24:MI')) order by w.opens_at) from public.rwcutzz_resolve_working_intervals(d::date) w),'[]'::jsonb)
          else coalesce((select e->'intervals' from jsonb_array_elements(p_proposal->'exceptions') e where e->>'date'=d::date::text limit 1), (select r->'intervals' from jsonb_array_elements(p_proposal->'weeklyPattern') r where (r->>'weekday')::int=extract(dow from d)::int limit 1), '[]'::jsonb)
        end
      ),
      'appointments', coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'starts_at',b.starts_at,'ends_at',b.ends_at,'status',b.status) order by b.starts_at) from public.bookings b where (b.starts_at at time zone public.rwcutzz_business_timezone())::date=d and public.rwcutzz_booking_blocks_capacity(b.status,b.expires_at)),'[]'::jsonb),
      'blocks', coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'starts_at',b.starts_at,'ends_at',b.ends_at) order by b.starts_at) from public.blocked_slots b where b.starts_at < ((d::date+1)::timestamp at time zone public.rwcutzz_business_timezone()) and b.ends_at > (d::timestamp at time zone public.rwcutzz_business_timezone())),'[]'::jsonb),
      'override_preserved', exists(select 1 from public.day_overrides o where o.override_date=d::date) and coalesce((p_proposal->>'preserveOverrides')::boolean,true) and not exists(select 1 from jsonb_array_elements(p_proposal->'exceptions') e where e->>'date'=d::date::text and coalesce((e->>'replaceOverride')::boolean,false))
    ) order by d), '[]'::jsonb)
  ) into v_prediction
  from generate_series(0,v_to-v_from) g cross join lateral (select v_from+g as d) dates;
  for v_day_result in select value from jsonb_array_elements(v_prediction->'days') loop
    select coalesce(jsonb_agg(appointment),'[]'::jsonb) into v_conflicts
    from jsonb_array_elements(v_day_result->'appointments') appointment
    where not exists (
      select 1 from jsonb_array_elements(v_day_result->'after'->'intervals') i
      where (appointment->>'starts_at')::timestamptz >=
        (((v_day_result->>'date')::date + (i->>'opensAt')::time) at time zone public.rwcutzz_business_timezone())
        and (appointment->>'ends_at')::timestamptz <=
        (((v_day_result->>'date')::date + (i->>'closesAt')::time) at time zone public.rwcutzz_business_timezone())
    );
    v_days := v_days || jsonb_build_array(v_day_result || jsonb_build_object('conflicting_appointments',v_conflicts));
  end loop;
  v_prediction := v_prediction || jsonb_build_object('days',v_days,'applied',false,'appointments_preserved',true);
  return public.rwcutzz_create_planning_preview(p_actor,p_proposal,v_prediction,p_token_hash);
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or sqlstate '22023' then
  return jsonb_build_object('status',400,'code','VALIDATION_FAILED');
end; $$;

create or replace function public.rwcutzz_apply_planning_preview(p_actor uuid, p_preview_id uuid, p_token_hash text, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
 v public.planning_change_previews%rowtype; v_from date; v_to date; v_state text; v_result jsonb; v_day date; v_rule jsonb; v_exception jsonb; v_intervals jsonb; v_override_id uuid; v_period_id uuid; v_audit_id uuid; v_expected jsonb; v_actual jsonb; v_has_override boolean; v_replace boolean; v_original_overrides date[];
begin
 if not public.wp3_is_admin_user(p_actor) then return jsonb_build_object('status',403,'code','FORBIDDEN'); end if;
 if p_idempotency_key is null or length(p_idempotency_key) < 16 or length(p_idempotency_key) > 200 then return jsonb_build_object('status',400,'code','INVALID_IDEMPOTENCY_KEY'); end if;

 perform public.rwcutzz_lock_booking_domain();
 -- Include legacy/direct writers which do not take the advisory lock.
 lock table public.availability_rules, public.availability_period_rules,
   public.availability_period_rule_weekdays, public.availability_period_rule_intervals,
   public.availability_period_rule_weekday_intervals, public.day_overrides,
   public.day_override_intervals, public.blocked_slots, public.bookings,
   public.services, public.system_settings in share row exclusive mode;
 select * into v from public.planning_change_previews where id=p_preview_id for update;
 if not found or v.actor_user_id is distinct from p_actor or p_token_hash is null or v.confirmation_token_hash is distinct from p_token_hash then return jsonb_build_object('status',403,'code','CONFIRMATION_INVALID'); end if;
 select result into v_result from public.planning_change_idempotency where actor_user_id=p_actor and idempotency_key=p_idempotency_key;
 if found then
   if (v_result->>'preview_id')::uuid=p_preview_id then return v_result || jsonb_build_object('code','IDEMPOTENT_REPLAY'); end if;
   return jsonb_build_object('status',409,'code','IDEMPOTENCY_KEY_REUSED');
 end if;
 if v.expires_at<=now() then return jsonb_build_object('status',409,'code','PREVIEW_EXPIRED'); end if;
 if v.consumed_at is not null then return jsonb_build_object('status',409,'code','CONFIRMATION_USED'); end if;
 v_from := (v.proposal->'range'->>'startDate')::date; v_to := (v.proposal->'range'->>'endDate')::date;
 v_state := public.rwcutzz_planning_state_hash(v_from,v_to);
 if v_state<>v.state_hash then return jsonb_build_object('status',409,'code','STALE_PREVIEW'); end if;

 select coalesce(array_agg(override_date),'{}'::date[]) into v_original_overrides from public.day_overrides where override_date between v_from and v_to;
 if nullif(v.proposal->>'periodRuleId','') is not null then
   update public.availability_period_rules set start_date=v_from,end_date=v_to,is_active=true,note='preview:'||p_preview_id::text,updated_at=now() where id=(v.proposal->>'periodRuleId')::uuid returning id into v_period_id;
   if not found then return jsonb_build_object('status',404,'code','PERIOD_RULE_NOT_FOUND'); end if;
   delete from public.availability_period_rule_weekdays where period_rule_id=v_period_id;
   delete from public.availability_period_rule_intervals where period_rule_id=v_period_id;
   delete from public.availability_period_rule_weekday_intervals where period_rule_id=v_period_id;
 else
   insert into public.availability_period_rules(name,start_date,end_date,priority,is_active,note)
   values('Planning 2.0 '||v_from::text||'–'||v_to::text,v_from,v_to,(select greatest(100000,coalesce(max(priority),0)+1) from public.availability_period_rules),true,'preview:'||p_preview_id::text) returning id into v_period_id;
 end if;
 for v_rule in select value from jsonb_array_elements(v.proposal->'weeklyPattern') loop
   begin
     insert into public.availability_period_rule_weekdays(period_rule_id,weekday,is_open) values(v_period_id,(v_rule->>'weekday')::int,not coalesce((v_rule->>'closed')::boolean,false));
   end;
   if not coalesce((v_rule->>'closed')::boolean,false) then
     for v_intervals in select value from jsonb_array_elements(v_rule->'intervals') loop
       insert into public.availability_period_rule_weekday_intervals(period_rule_id,weekday,opens_at,closes_at,sort_order)
       values(v_period_id,(v_rule->>'weekday')::int,(v_intervals->>'opensAt')::time,(v_intervals->>'closesAt')::time,(select count(*) from public.availability_period_rule_weekday_intervals where period_rule_id=v_period_id and weekday=(v_rule->>'weekday')::int));
     end loop;
   end if;
 end loop;

 for v_day in select d::date from generate_series(v_from,v_to,interval '1 day') d loop
   select value into v_exception from jsonb_array_elements(v.proposal->'exceptions') where value->>'date'=v_day::text limit 1;
   select exists(select 1 from public.day_overrides where override_date=v_day) into v_has_override;
   v_replace := coalesce((v_exception->>'replaceOverride')::boolean,false);
   if v_has_override and coalesce((v.proposal->>'preserveOverrides')::boolean,true) and (v_exception is null or not v_replace) then continue; end if;
   if v_exception is null then select value into v_rule from jsonb_array_elements(v.proposal->'weeklyPattern') where (value->>'weekday')::int=extract(dow from v_day)::int; else v_rule:=v_exception; end if;
   if v_has_override then delete from public.day_overrides where override_date=v_day; end if;
   if v_exception is not null then
     insert into public.day_overrides(override_date,is_closed,note) values(v_day,coalesce((v_rule->>'closed')::boolean,false),'Planning 2.0 preview:'||p_preview_id::text)
     on conflict(override_date) do update set is_closed=excluded.is_closed,note=excluded.note,opens_at=null,closes_at=null returning id into v_override_id;
     delete from public.day_override_intervals where day_override_id=v_override_id;
     if not coalesce((v_rule->>'closed')::boolean,false) then
       for v_intervals in select value from jsonb_array_elements(v_rule->'intervals') loop
         insert into public.day_override_intervals(day_override_id,opens_at,closes_at,sort_order) values(v_override_id,(v_intervals->>'opensAt')::time,(v_intervals->>'closesAt')::time,(select count(*) from public.day_override_intervals where day_override_id=v_override_id));
       end loop;
     end if;
   end if;
 end loop;

 -- Verify the persisted state through the same resolver used by booking.
 for v_day in select d::date from generate_series(v_from,v_to,interval '1 day') d loop
   select value into v_exception from jsonb_array_elements(v.proposal->'exceptions') where value->>'date'=v_day::text limit 1;
   v_has_override := v_day = any(v_original_overrides);
   if v_has_override and coalesce((v.proposal->>'preserveOverrides')::boolean,true) and (v_exception is null or not coalesce((v_exception->>'replaceOverride')::boolean,false)) then continue; end if;
   if v_exception is null then select value into v_rule from jsonb_array_elements(v.proposal->'weeklyPattern') where (value->>'weekday')::int=extract(dow from v_day)::int; else v_rule:=v_exception; end if;
   select coalesce(jsonb_agg(jsonb_build_object('opensAt',to_char(w.opens_at,'HH24:MI'),'closesAt',to_char(w.closes_at,'HH24:MI')) order by w.opens_at),'[]'::jsonb) into v_actual from public.rwcutzz_resolve_working_intervals(v_day) w;
   v_expected := case when coalesce((v_rule->>'closed')::boolean,false) then '[]'::jsonb else v_rule->'intervals' end;
   if v_actual <> v_expected then raise exception using errcode='P0001', message='POST_WRITE_VERIFICATION_FAILED'; end if;
 end loop;
 insert into public.admin_action_audit(actor_user_id,action_type,origin,idempotency_key,target,before_state,after_state,preview,status)
 values(p_actor,'planning_apply','manual',p_idempotency_key,jsonb_build_object('preview_id',p_preview_id,'period_rule_id',v_period_id),jsonb_build_object('state_hash',v.state_hash),jsonb_build_object('state_hash',public.rwcutzz_planning_state_hash(v_from,v_to)),v.predicted_result,'succeeded') returning id into v_audit_id;
 v_result:=jsonb_build_object('status',200,'code','APPLIED','preview_id',p_preview_id,'period_rule_id',v_period_id,'verified_state_hash',public.rwcutzz_planning_state_hash(v_from,v_to));
 update public.planning_change_previews set consumed_at=now(),applied_audit_id=v_audit_id where id=p_preview_id;
 insert into public.planning_change_idempotency(actor_user_id,idempotency_key,preview_id,result) values(p_actor,p_idempotency_key,p_preview_id,v_result);
 return v_result;
end; $$;

revoke all on function public.rwcutzz_apply_planning_preview(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.rwcutzz_apply_planning_preview(uuid,uuid,text,text) to service_role;
revoke all on function public.rwcutzz_normalize_planning_proposal(jsonb) from public,anon,authenticated;
grant execute on function public.rwcutzz_normalize_planning_proposal(jsonb) to service_role;
notify pgrst, 'reload schema';

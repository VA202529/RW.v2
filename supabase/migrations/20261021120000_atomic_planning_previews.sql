-- Planning 2.0: persisted, actor-bound proposal previews.  This migration is
-- intentionally additive; it is not applied by this repository.
create extension if not exists pgcrypto;

create table if not exists public.planning_change_previews (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references auth.users(id) on delete cascade,
  proposal jsonb not null,
  proposal_hash text not null,
  state_hash text not null,
  predicted_result jsonb not null,
  confirmation_token_hash text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  applied_audit_id uuid,
  check (expires_at > created_at)
);
create index if not exists planning_change_previews_actor_expiry_idx on public.planning_change_previews(actor_user_id, expires_at);
alter table public.planning_change_previews enable row level security;
drop policy if exists "Service role planning previews" on public.planning_change_previews;
create policy "Service role planning previews" on public.planning_change_previews for all to service_role using (true) with check (true);

create table if not exists public.planning_change_idempotency (
  actor_user_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key text not null,
  preview_id uuid not null references public.planning_change_previews(id),
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (actor_user_id, idempotency_key)
);
alter table public.planning_change_idempotency enable row level security;
drop policy if exists "Service role planning idempotency" on public.planning_change_idempotency;
create policy "Service role planning idempotency" on public.planning_change_idempotency for all to service_role using (true) with check (true);

-- One canonical fingerprint is used by preview and apply.  It includes the
-- resolver inputs and all capacity-blocking bookings in the requested range.
create or replace function public.rwcutzz_planning_state_hash(p_from date, p_to date)
returns text language sql stable set search_path=public as $$
 select encode(extensions.digest(coalesce((
   select jsonb_build_object(
    'weekly',(select coalesce(jsonb_agg(to_jsonb(r) order by r.id),'[]'::jsonb) from public.availability_rules r),
    'periods',(select coalesce(jsonb_agg(to_jsonb(p) order by p.id),'[]'::jsonb) from public.availability_period_rules p),
    'overrides',(select coalesce(jsonb_agg(to_jsonb(o) order by o.override_date),'[]'::jsonb) from public.day_overrides o where o.override_date between p_from and p_to),
    'blocks',(select coalesce(jsonb_agg(to_jsonb(b) order by b.id),'[]'::jsonb) from public.blocked_slots b where b.starts_at < (p_to+1)::timestamp and b.ends_at >= p_from::timestamp),
    'bookings',(select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'starts_at',b.starts_at,'ends_at',b.ends_at,'status',b.status) order by b.id),'[]'::jsonb) from public.bookings b where (b.starts_at at time zone public.rwcutzz_business_timezone())::date between p_from and p_to and public.rwcutzz_booking_blocks_capacity(b.status,b.expires_at))
   )::text),'{}'),'sha256'),'hex');
$$;

-- The HTTP edge function has already authenticated the actor.  The proposal
-- is retained verbatim only after its hash/state are computed server-side.
create or replace function public.rwcutzz_create_planning_preview(p_actor uuid, p_proposal jsonb, p_prediction jsonb, p_token_hash text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_from date := (p_proposal->'range'->>'startDate')::date; v_to date := (p_proposal->'range'->>'endDate')::date; v_id uuid; v_exp timestamptz := now()+interval '10 minutes';
begin
 if not public.wp3_is_admin_user(p_actor) then return jsonb_build_object('status',403,'code','FORBIDDEN'); end if;
 if v_from is null or v_to is null or v_to<v_from or v_to>v_from+366 then return jsonb_build_object('status',400,'code','VALIDATION_FAILED'); end if;
 insert into public.planning_change_previews(actor_user_id,proposal,proposal_hash,state_hash,predicted_result,confirmation_token_hash,expires_at)
 values(p_actor,p_proposal,encode(extensions.digest(p_proposal::text,'sha256'),'hex'),public.rwcutzz_planning_state_hash(v_from,v_to),p_prediction,p_token_hash,v_exp) returning id into v_id;
 return jsonb_build_object('status',200,'preview_id',v_id,'expires_at',v_exp,'prediction',p_prediction);
end; $$;

-- Materialise the approved bounded pattern in the canonical resolver tables.
-- A high-priority period rule supplies open weekdays; closures and explicit
-- exceptions are day overrides, preserving an earlier override unless it was
-- explicitly named for replacement in the reviewed proposal.
create or replace function public.rwcutzz_apply_planning_preview(p_actor uuid, p_preview_id uuid, p_token_hash text, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
 v public.planning_change_previews%rowtype; v_from date; v_to date; v_state text; v_result jsonb; v_day date; v_rule jsonb; v_exception jsonb; v_intervals jsonb; v_override_id uuid; v_period_id uuid; v_audit_id uuid; v_expected jsonb; v_actual jsonb; v_has_override boolean; v_replace boolean;
begin
 if not public.wp3_is_admin_user(p_actor) then return jsonb_build_object('status',403,'code','FORBIDDEN'); end if;
 if length(p_idempotency_key) < 16 or length(p_idempotency_key) > 200 then return jsonb_build_object('status',400,'code','INVALID_IDEMPOTENCY_KEY'); end if;
 select result into v_result from public.planning_change_idempotency where actor_user_id=p_actor and idempotency_key=p_idempotency_key for update;
 if found then
   if (v_result->>'preview_id')::uuid=p_preview_id then return v_result || jsonb_build_object('code','IDEMPOTENT_REPLAY'); end if;
   return jsonb_build_object('status',409,'code','IDEMPOTENCY_KEY_REUSED');
 end if;
 perform public.rwcutzz_lock_booking_domain();
 select * into v from public.planning_change_previews where id=p_preview_id for update;
 if not found or v.actor_user_id<>p_actor or v.confirmation_token_hash<>p_token_hash then return jsonb_build_object('status',403,'code','CONFIRMATION_INVALID'); end if;
 if v.expires_at<=now() then return jsonb_build_object('status',409,'code','PREVIEW_EXPIRED'); end if;
 if v.consumed_at is not null then return jsonb_build_object('status',409,'code','CONFIRMATION_USED'); end if;
 v_from := (v.proposal->'range'->>'startDate')::date; v_to := (v.proposal->'range'->>'endDate')::date;
 v_state := public.rwcutzz_planning_state_hash(v_from,v_to);
 if v_state<>v.state_hash then return jsonb_build_object('status',409,'code','STALE_PREVIEW'); end if;

 if nullif(v.proposal->>'periodRuleId','') is not null then
   update public.availability_period_rules set start_date=v_from,end_date=v_to,is_active=true,note='preview:'||p_preview_id::text,updated_at=now() where id=(v.proposal->>'periodRuleId')::uuid returning id into v_period_id;
   if not found then return jsonb_build_object('status',404,'code','PERIOD_RULE_NOT_FOUND'); end if;
   delete from public.availability_period_rule_weekdays where period_rule_id=v_period_id;
   delete from public.availability_period_rule_intervals where period_rule_id=v_period_id;
   delete from public.availability_period_rule_weekday_intervals where period_rule_id=v_period_id;
 else
   insert into public.availability_period_rules(name,start_date,end_date,priority,is_active,note)
   values('Planning 2.0 '||v_from::text||'–'||v_to::text,v_from,v_to,100000,true,'preview:'||p_preview_id::text) returning id into v_period_id;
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
   if coalesce((v_rule->>'closed')::boolean,false) or v_exception is not null then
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
   select exists(select 1 from public.day_overrides where override_date=v_day) into v_has_override;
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

revoke all on function public.rwcutzz_create_planning_preview(uuid,jsonb,jsonb,text) from public,anon,authenticated;
grant execute on function public.rwcutzz_create_planning_preview(uuid,jsonb,jsonb,text) to service_role;

-- A weekday row is also an explicit closed-state marker.  Without this flag a
-- closed period day would silently fall through to the ordinary week roster.
alter table public.availability_period_rule_weekdays add column if not exists is_open boolean not null default true;

create or replace function public.rwcutzz_resolve_working_intervals(p_date date)
returns table (starts_at timestamptz, ends_at timestamptz, opens_at time, closes_at time, max_bookings int, source text)
language plpgsql stable set search_path=public as $$
declare v_tz text := public.rwcutzz_business_timezone(); v_override public.day_overrides%rowtype; v_period public.availability_period_rules%rowtype; v_weekday int; v_open boolean;
begin
 select * into v_override from public.day_overrides where override_date=p_date;
 if found then
   if v_override.is_closed then return; end if;
   if exists(select 1 from public.day_override_intervals where day_override_id=v_override.id) then
     return query select (p_date::text||' '||i.opens_at::text)::timestamp at time zone v_tz,(p_date::text||' '||i.closes_at::text)::timestamp at time zone v_tz,i.opens_at,i.closes_at,v_override.max_bookings,'day_override'::text from public.day_override_intervals i where i.day_override_id=v_override.id order by i.sort_order,i.opens_at; return;
   end if;
   if v_override.opens_at is not null and v_override.closes_at is not null then starts_at:=(p_date::text||' '||v_override.opens_at::text)::timestamp at time zone v_tz; ends_at:=(p_date::text||' '||v_override.closes_at::text)::timestamp at time zone v_tz; opens_at:=v_override.opens_at; closes_at:=v_override.closes_at; max_bookings:=v_override.max_bookings; source:='day_override'; return next; return; end if;
 end if;
 v_weekday:=extract(dow from p_date)::int;
 select pr.* into v_period from public.availability_period_rules pr where pr.is_active and p_date between pr.start_date and pr.end_date and exists(select 1 from public.availability_period_rule_weekdays w where w.period_rule_id=pr.id and w.weekday=v_weekday) order by pr.priority desc,pr.created_at desc,pr.id desc limit 1;
 if found then
   select w.is_open into v_open from public.availability_period_rule_weekdays w where w.period_rule_id=v_period.id and w.weekday=v_weekday;
   if not v_open then return; end if;
   if exists(select 1 from public.availability_period_rule_weekday_intervals i where i.period_rule_id=v_period.id and i.weekday=v_weekday) then
     return query select (p_date::text||' '||i.opens_at::text)::timestamp at time zone v_tz,(p_date::text||' '||i.closes_at::text)::timestamp at time zone v_tz,i.opens_at,i.closes_at,null::int,'period_rule'::text from public.availability_period_rule_weekday_intervals i where i.period_rule_id=v_period.id and i.weekday=v_weekday order by i.sort_order,i.opens_at; return;
   end if;
   return query select (p_date::text||' '||i.opens_at::text)::timestamp at time zone v_tz,(p_date::text||' '||i.closes_at::text)::timestamp at time zone v_tz,i.opens_at,i.closes_at,null::int,'period_rule'::text from public.availability_period_rule_intervals i where i.period_rule_id=v_period.id order by i.sort_order,i.opens_at; return;
 end if;
 return query select (p_date::text||' '||r.opens_at::text)::timestamp at time zone v_tz,(p_date::text||' '||r.closes_at::text)::timestamp at time zone v_tz,r.opens_at,r.closes_at,r.max_bookings_per_day,'weekly'::text from public.availability_rules r where r.is_active and r.weekday=v_weekday order by r.opens_at,r.closes_at;
end; $$;
revoke all on function public.rwcutzz_planning_state_hash(date,date) from public,anon,authenticated;
grant execute on function public.rwcutzz_planning_state_hash(date,date) to service_role;

-- The proposed state is calculated on the server.  The client never supplies
-- a prediction: existing day overrides remain authoritative unless the
-- proposal explicitly opts in to replacing that date.
create or replace function public.rwcutzz_preview_planning_proposal(p_actor uuid, p_proposal jsonb, p_token_hash text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_from date := (p_proposal->'range'->>'startDate')::date;
  v_to date := (p_proposal->'range'->>'endDate')::date;
  v_prediction jsonb;
begin
  if not public.wp3_is_admin_user(p_actor) then return jsonb_build_object('status',403,'code','FORBIDDEN'); end if;
  if v_from is null or v_to is null or v_to < v_from or v_to > v_from + 366 then return jsonb_build_object('status',400,'code','VALIDATION_FAILED'); end if;
  if jsonb_typeof(coalesce(p_proposal->'weeklyPattern','[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(p_proposal->'exceptions','[]'::jsonb)) <> 'array' then return jsonb_build_object('status',400,'code','VALIDATION_FAILED'); end if;

  select jsonb_build_object(
    'status', 200,
    'timezone', public.rwcutzz_business_timezone(),
    'days', coalesce(jsonb_agg(jsonb_build_object(
      'date', d::text,
      'before', jsonb_build_object('intervals', coalesce((select jsonb_agg(jsonb_build_object('opens_at', w.opens_at, 'closes_at', w.closes_at, 'source', w.source) order by w.opens_at) from public.rwcutzz_resolve_working_intervals(d::date) w), '[]'::jsonb)),
      'after', jsonb_build_object(
        'source', case when exists(select 1 from public.day_overrides o where o.override_date=d::date) and coalesce((p_proposal->>'preserveOverrides')::boolean,true) then 'day_override' when exists(select 1 from jsonb_array_elements(p_proposal->'exceptions') e where e->>'date'=d::date::text) then 'proposal_exception' else 'proposal_weekly' end,
        'intervals', case
          when exists(select 1 from public.day_overrides o where o.override_date=d::date) and coalesce((p_proposal->>'preserveOverrides')::boolean,true)
            then coalesce((select jsonb_agg(jsonb_build_object('opens_at',w.opens_at,'closes_at',w.closes_at) order by w.opens_at) from public.rwcutzz_resolve_working_intervals(d::date) w),'[]'::jsonb)
          else coalesce((select e->'intervals' from jsonb_array_elements(p_proposal->'exceptions') e where e->>'date'=d::date::text limit 1), (select r->'intervals' from jsonb_array_elements(p_proposal->'weeklyPattern') r where (r->>'weekday')::int=extract(dow from d)::int limit 1), '[]'::jsonb)
        end
      ),
      'appointments', coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'starts_at',b.starts_at,'ends_at',b.ends_at,'status',b.status) order by b.starts_at) from public.bookings b where (b.starts_at at time zone public.rwcutzz_business_timezone())::date=d and public.rwcutzz_booking_blocks_capacity(b.status,b.expires_at)),'[]'::jsonb),
      'blocks', coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'starts_at',b.starts_at,'ends_at',b.ends_at) order by b.starts_at) from public.blocked_slots b where b.starts_at < ((d+1)::timestamp at time zone public.rwcutzz_business_timezone()) and b.ends_at > (d::timestamp at time zone public.rwcutzz_business_timezone())),'[]'::jsonb),
      'override_preserved', exists(select 1 from public.day_overrides o where o.override_date=d::date) and coalesce((p_proposal->>'preserveOverrides')::boolean,true)
    ) order by d), '[]'::jsonb)
  ) into v_prediction
  from generate_series(v_from,v_to,interval '1 day') d;
  return public.rwcutzz_create_planning_preview(p_actor,p_proposal,v_prediction,p_token_hash);
end; $$;
revoke all on function public.rwcutzz_preview_planning_proposal(uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.rwcutzz_preview_planning_proposal(uuid,jsonb,text) to service_role;

-- A proposal is deliberately narrow and deterministic.  It describes one
-- bounded roster period: all seven weekdays must be present, pauses are gaps
-- between sorted intervals, and date exceptions win only when explicitly
-- marked as replacements for an existing override.
create or replace function public.rwcutzz_normalize_planning_proposal(p_proposal jsonb)
returns jsonb language plpgsql immutable set search_path=public as $$
declare
  v_from date; v_to date; v_week jsonb; v_exception jsonb; v_intervals jsonb;
  v_weekdays int[] := '{}'; v_dates date[] := '{}'; v_out_week jsonb := '[]'; v_out_exceptions jsonb := '[]';
  v_weekday int; v_day date; v_open text; v_close text; v_previous text;
begin
  if jsonb_typeof(p_proposal) <> 'object' or jsonb_typeof(p_proposal->'range') <> 'object' then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
  if coalesce(p_proposal->'range'->>'startDate','') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(p_proposal->'range'->>'endDate','') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
  v_from := (p_proposal->'range'->>'startDate')::date; v_to := (p_proposal->'range'->>'endDate')::date;
  if v_to < v_from or v_to > v_from + 366 or jsonb_typeof(p_proposal->'weeklyPattern') <> 'array' or jsonb_array_length(p_proposal->'weeklyPattern') <> 7 or jsonb_typeof(coalesce(p_proposal->'exceptions','[]'::jsonb)) <> 'array' then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
  for v_week in select value from jsonb_array_elements(p_proposal->'weeklyPattern') loop
    if jsonb_typeof(v_week) <> 'object' or coalesce(v_week->>'weekday','') !~ '^[0-6]$' then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
    v_weekday := (v_week->>'weekday')::int;
    if v_weekday = any(v_weekdays) or jsonb_typeof(coalesce(v_week->'intervals','[]'::jsonb)) <> 'array' then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
    v_weekdays := array_append(v_weekdays,v_weekday); v_previous := null; v_intervals := '[]';
    for v_exception in select value from jsonb_array_elements(coalesce(v_week->'intervals','[]'::jsonb)) loop
      v_open := v_exception->>'opensAt'; v_close := v_exception->>'closesAt';
      if v_open !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or v_close !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or v_open >= v_close or (v_previous is not null and v_previous > v_open) then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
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
      if v_open !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or v_close !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or v_open >= v_close or (v_previous is not null and v_previous > v_open) then raise exception using errcode='22023', message='VALIDATION_FAILED'; end if;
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

create or replace function public.rwcutzz_create_planning_preview(p_actor uuid, p_proposal jsonb, p_prediction jsonb, p_token_hash text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_normalized jsonb := public.rwcutzz_normalize_planning_proposal(p_proposal); v_from date := (v_normalized->'range'->>'startDate')::date; v_to date := (v_normalized->'range'->>'endDate')::date; v_id uuid; v_exp timestamptz := now()+interval '10 minutes';
begin
 if not public.wp3_is_admin_user(p_actor) then return jsonb_build_object('status',403,'code','FORBIDDEN'); end if;
 insert into public.planning_change_previews(actor_user_id,proposal,proposal_hash,state_hash,predicted_result,confirmation_token_hash,expires_at)
 values(p_actor,v_normalized,encode(extensions.digest(v_normalized::text,'sha256'),'hex'),public.rwcutzz_planning_state_hash(v_from,v_to),p_prediction,p_token_hash,v_exp) returning id into v_id;
 return jsonb_build_object('status',200,'preview_id',v_id,'expires_at',v_exp,'prediction',p_prediction);
exception when sqlstate '22023' then return jsonb_build_object('status',400,'code','VALIDATION_FAILED');
end; $$;

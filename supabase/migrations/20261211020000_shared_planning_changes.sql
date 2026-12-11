-- Extend the locked preview/apply transaction. All edits still use the same
-- tables and slot resolver as the storefront.
alter function public.rwcutzz_tactical_planning_edit(uuid,jsonb) rename to rwcutzz_tactical_day_edit;

create function public.rwcutzz_planning_intervals_valid(p_intervals jsonb)
returns boolean language sql immutable set search_path=public as $$
  select case when jsonb_typeof(p_intervals) is distinct from 'array' then false
    else jsonb_array_length(p_intervals) <= 8 and not exists (
      select 1 from jsonb_array_elements(p_intervals) i
      where coalesce(i->>'opens_at','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
         or coalesce(i->>'closes_at','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
         or i->>'opens_at'>=i->>'closes_at'
    ) and not exists (
      select 1 from jsonb_array_elements(p_intervals) with ordinality a(i,n)
      join jsonb_array_elements(p_intervals) with ordinality b(i,n) on a.n<b.n
      where a.i->>'closes_at'>b.i->>'opens_at'
    ) end
$$;

-- Reused by the canonical working-intervals resolver and preview readback.
create function public.rwcutzz_effective_period(p_day date)
returns uuid language sql stable set search_path=public as $$
  select pr.id from public.availability_period_rules pr
  join public.availability_period_rule_weekdays w on w.period_rule_id=pr.id
  where pr.is_active and p_day between pr.start_date and pr.end_date
    and w.weekday=extract(dow from p_day)::int
  order by pr.priority desc,pr.created_at desc,pr.id desc limit 1
$$;

create function public.rwcutzz_planning_bounds(p jsonb)
returns table (first_day date,last_day date) language plpgsql stable set search_path=public as $$
declare
  today date := (now() at time zone 'Europe/Amsterdam')::date;
  prior public.availability_period_rules%rowtype;
  old_block public.blocked_slots%rowtype;
begin
  if p->>'action' in ('week_replace','week_copy','week_rule') then
    return query select today,least(today+366,greatest(today+greatest(27,public.rwcutzz_booking_horizon_days()),
      (select max((b.starts_at at time zone 'Europe/Amsterdam')::date) from public.bookings b
        where public.rwcutzz_booking_blocks_capacity(b.status,b.expires_at))));
  elsif p->>'action'='batch' then
    return query select min(b.first_day),max(b.last_day) from jsonb_array_elements(p->'changes') a
      cross join lateral public.rwcutzz_planning_bounds(a) b;
  elsif p->>'action' in ('period_save','period_enabled','period_delete') then
    select * into prior from public.availability_period_rules where id=(p->>'period_id')::uuid;
    return query select greatest(today,least(prior.start_date,(p->>'start_date')::date)),
      greatest(today,prior.end_date,(p->>'end_date')::date);
  elsif p->>'action' in ('update_blocked_slot','delete_blocked_slot') then
    select * into old_block from public.blocked_slots where id=(p->>'block_id')::uuid;
    return query select greatest(today,least((p->>'date')::date,(old_block.starts_at at time zone 'Europe/Amsterdam')::date)),
      greatest(today,(p->>'date')::date,(old_block.ends_at at time zone 'Europe/Amsterdam')::date);
  else return query select (p->>'date')::date,coalesce((p->>'end_date')::date,(p->>'date')::date);
  end if;
end;
$$;

create function public.rwcutzz_period_conflicts(p_id uuid)
returns boolean language sql stable set search_path=public as $$
  select exists (
    select 1 from public.availability_period_rules a
    join public.availability_period_rules b on b.id<>a.id and b.is_active and b.priority=a.priority
      and daterange(a.start_date,a.end_date,'[]') && daterange(b.start_date,b.end_date,'[]')
    join public.availability_period_rule_weekdays x on x.period_rule_id=a.id
    join public.availability_period_rule_weekdays y on y.period_rule_id=b.id and y.weekday=x.weekday
    where a.id=p_id and a.is_active
      and greatest(a.start_date,b.start_date) +
        ((x.weekday-extract(dow from greatest(a.start_date,b.start_date))::int+7)%7)
        <= least(a.end_date,b.end_date)
  )
$$;

create function public.rwcutzz_tactical_planning_edit(p_actor uuid,p jsonb)
returns jsonb language plpgsql set search_path=public as $$
declare
  op text := p->>'action';
  intervals jsonb := p->'intervals';
  draft jsonb;
  item jsonb;
  applied jsonb;
  outputs jsonb := '[]'::jsonb;
  target_id uuid;
  period public.availability_period_rules%rowtype;
  original_block public.blocked_slots%rowtype;
  target_weekday int := (p->>'weekday')::int;
  source_day int := (p->>'source_weekday')::int;
  booking_limit int;
  starts date;
  ends date;
  wall_start timestamp;
  wall_end timestamp;
  start_at timestamptz;
  end_at timestamptz;
  today date := (now() at time zone 'Europe/Amsterdam')::date;
begin
  if not public.wp3_is_admin_user(p_actor) then return jsonb_build_object('status',403,'code','FORBIDDEN'); end if;
  if p?'expected_start' and not exists (
    select 1 from public.blocked_slots b where b.id=(p->>'block_id')::uuid
      and b.starts_at=((p->>'expected_date')::date+(p->>'expected_start')::time) at time zone 'Europe/Amsterdam'
      and b.ends_at=((p->>'expected_date')::date+(p->>'expected_end')::time) at time zone 'Europe/Amsterdam'
  ) then return jsonb_build_object('status',409,'code','CONTEXT_CHANGED'); end if;
  if p?'expected_override' and public.rwcutzz_override_state((p->>'date')::date)
      is distinct from p->'expected_override' then
    return jsonb_build_object('status',409,'code','CONTEXT_CHANGED');
  end if;
  if op='batch' then
    if jsonb_typeof(p->'changes') is distinct from 'array' or jsonb_array_length(p->'changes') not between 2 and 12
      or exists(select 1 from jsonb_array_elements(p->'changes') j where j->>'action' is null or j->>'action'='batch') then
      return jsonb_build_object('status',400,'code','INVALID_PLANNING_BATCH');
    end if;
    for item in select value from jsonb_array_elements(p->'changes') loop
      applied := public.rwcutzz_tactical_planning_edit(p_actor,item);
      if coalesce((applied->>'status')::int,500) not between 200 and 299 then
        raise exception using errcode='P5302',message=coalesce(applied->>'code','INVALID_PLANNING_BATCH');
      end if;
      outputs := outputs || jsonb_build_array(applied);
    end loop;
    return jsonb_build_object('status',200,'changes',outputs);
  elsif op in ('week_replace','week_copy') then
    if target_weekday is null or target_weekday not between 0 and 6 then return jsonb_build_object('status',400,'code','INVALID_WEEKDAY'); end if;
    if op='week_copy' then
      if source_day is null or source_day not between 0 and 6 or source_day=target_weekday then
        return jsonb_build_object('status',400,'code','INVALID_WEEKDAY');
      end if;
      delete from public.availability_rules r where r.weekday=target_weekday;
      insert into public.availability_rules(weekday,opens_at,closes_at,is_active,max_bookings_per_day)
        select target_weekday,r.opens_at,r.closes_at,r.is_active,r.max_bookings_per_day
        from public.availability_rules r where r.weekday=source_day;
    else
      if not public.rwcutzz_planning_intervals_valid(intervals) then return jsonb_build_object('status',400,'code','INVALID_PLANNING_INTERVALS'); end if;
      select min(r.max_bookings_per_day) into booking_limit from public.availability_rules r
        where r.weekday=target_weekday;
      delete from public.availability_rules r where r.weekday=target_weekday;
      for item in select value from jsonb_array_elements(intervals) loop
        applied := public.wp3_admin_manage_availability(p_actor,'create_rule',
          item||jsonb_build_object('weekday',target_weekday,'max_bookings_per_day',booking_limit));
        if applied->>'status' is distinct from '200' then raise exception using errcode='P5302',message='INVALID_WEEK_RULE'; end if;
      end loop;
    end if;
    return jsonb_build_object('status',200);
  elsif op='week_rule' then
    draft:=p->'rule';
    if coalesce(draft->>'action','') not in ('create_rule','update_rule','delete_rule')
      or ((draft->>'action')<>'create_rule' and not exists(select 1 from public.availability_rules where id=(draft->>'id')::uuid)) then
      return jsonb_build_object('status',400,'code','INVALID_WEEK_RULE');
    end if;
    if draft->>'action'<>'delete_rule' and (
      not public.rwcutzz_planning_intervals_valid(jsonb_build_array(draft)) or
      ((draft->>'weekday')::int not between 0 and 6) or
      (coalesce((draft->>'is_active')::boolean,true) and exists (
        select 1 from public.availability_rules r where r.is_active and r.weekday=(draft->>'weekday')::int
          and r.id is distinct from (draft->>'id')::uuid
          and r.opens_at<(draft->>'closes_at')::time and r.closes_at>(draft->>'opens_at')::time
      ))
    ) then return jsonb_build_object('status',409,'code','OVERLAPPING_WEEK_INTERVAL'); end if;
    return public.wp3_admin_manage_availability(p_actor,draft->>'action',draft-'action');
  elsif op in ('period_save','period_enabled','period_delete') then
    target_id:=(p->>'period_id')::uuid;
    select r.* into period from public.availability_period_rules r where r.id=target_id;
    if target_id is not null and not found then return jsonb_build_object('status',404,'code','PERIOD_NOT_FOUND'); end if;
    if p?'period_version' and period.updated_at is distinct from (p->>'period_version')::timestamptz then
      return jsonb_build_object('status',409,'code','CONTEXT_CHANGED');
    end if;
    if op='period_delete' then
      if target_id is null then return jsonb_build_object('status',400,'code','PERIOD_REQUIRED'); end if;
      return public.wp3_admin_manage_availability(p_actor,'delete_period_rule',jsonb_build_object('id',target_id));
    elsif op='period_enabled' then
      if target_id is null or jsonb_typeof(p->'active') is distinct from 'boolean' then
        return jsonb_build_object('status',400,'code','INVALID_PERIOD_STATE');
      end if;
      applied:=public.wp3_admin_manage_availability(p_actor,'set_period_rule_enabled',jsonb_build_object('id',target_id,'is_active',p->'active'));
    else
      starts:=coalesce((p->>'start_date')::date,period.start_date);
      ends:=coalesce((p->>'end_date')::date,period.end_date);
      if starts is null or ends is null or ends<greatest(starts,today) or ends>starts+365
        or (target_id is null and starts<today) or length(coalesce(p->>'name',''))>140
        or length(coalesce(p->>'note',''))>140 or jsonb_typeof(p->'weekdays') is distinct from 'array'
        or jsonb_array_length(p->'weekdays')>7 or (target_id is null and jsonb_array_length(p->'weekdays')=0)
        or exists(select 1 from jsonb_array_elements(p->'weekdays') i
          where coalesce(i->>'weekday','') !~ '^[0-6]$' or not public.rwcutzz_planning_intervals_valid(i->'intervals'))
        or exists(select 1 from jsonb_array_elements(p->'weekdays') i group by i->>'weekday' having count(*)>1)
      then return jsonb_build_object('status',400,'code','INVALID_PERIOD'); end if;
      if target_id is null then
        insert into public.availability_period_rules(name,start_date,end_date,priority,is_active,note)
        values(coalesce(nullif(p->>'name',''),'Aangepast rooster'),starts,ends,coalesce((p->>'priority')::int,0),
          coalesce((p->>'active')::boolean,true),p->>'note') returning availability_period_rules.id into target_id;
      else
        update public.availability_period_rules r set name=coalesce(p->>'name',r.name),start_date=starts,end_date=ends,
          priority=coalesce((p->>'priority')::int,r.priority),is_active=coalesce((p->>'active')::boolean,r.is_active),
          note=case when p?'note' then p->>'note' else r.note end,updated_at=now()
          where r.id=target_id;
      end if;
      for item in select value from jsonb_array_elements(p->'weekdays') loop
        target_weekday := (item->>'weekday')::int;
        delete from public.availability_period_rule_weekday_intervals i where i.period_rule_id=target_id and i.weekday=target_weekday;
        if item->>'inherit'='true' then
          delete from public.availability_period_rule_weekdays w where w.period_rule_id=target_id and w.weekday=target_weekday;
        else
          intervals:=item->'intervals';
          insert into public.availability_period_rule_weekdays(period_rule_id,weekday,is_open)
            values(target_id,target_weekday,jsonb_array_length(intervals)>0)
            on conflict on constraint availability_period_rule_weekdays_pkey do update set is_open=excluded.is_open;
          insert into public.availability_period_rule_weekday_intervals(period_rule_id,weekday,opens_at,closes_at,sort_order)
            select target_id,target_weekday,(i->>'opens_at')::time,(i->>'closes_at')::time,position::int
            from jsonb_array_elements(intervals) with ordinality j(i,position);
        end if;
      end loop;
      applied := jsonb_build_object('status',200,'id',target_id);
    end if;
    if public.rwcutzz_period_conflicts(target_id) then raise exception using errcode='P5302',message='EQUAL_PRIORITY_OVERLAP'; end if;
    return applied;
  elsif op in ('update_blocked_slot','create_blocked_slot') then
    target_id:=(p->>'block_id')::uuid;
    select b.* into original_block from public.blocked_slots b where b.id=target_id;
    if op='update_blocked_slot' and not found then return jsonb_build_object('status',404,'code','BLOCK_NOT_FOUND'); end if;
    if p->>'date' is null or not public.rwcutzz_planning_intervals_valid(
      jsonb_build_array(jsonb_build_object('opens_at',p->>'start','closes_at',p->>'end')))
      or length(coalesce(p->>'reason',''))>140 then return jsonb_build_object('status',400,'code','INVALID_BLOCK_TIME'); end if;
    wall_start:=(p->>'date')::date+(p->>'start')::time;
    wall_end:=(p->>'date')::date+(p->>'end')::time;
    start_at:=wall_start at time zone 'Europe/Amsterdam'; end_at:=wall_end at time zone 'Europe/Amsterdam';
    if start_at<now() or start_at>=end_at or start_at at time zone 'Europe/Amsterdam'<>wall_start
      or end_at at time zone 'Europe/Amsterdam'<>wall_end
      or (start_at-interval '1 hour') at time zone 'Europe/Amsterdam'=wall_start
      or (end_at-interval '1 hour') at time zone 'Europe/Amsterdam'=wall_end then
      return jsonb_build_object('status',400,'code','INVALID_BLOCK_TIME');
    end if;
    if op='update_blocked_slot' then
      update public.blocked_slots b set starts_at=start_at,ends_at=end_at,reason=coalesce(p->>'reason',original_block.reason)
      where b.id=target_id;
      return jsonb_build_object('status',200,'id',target_id);
    end if;
  elsif op='set_override' and p?'note' then
    if length(coalesce(p->>'note',''))>140 then return jsonb_build_object('status',400,'code','INVALID_OVERRIDE_NOTE'); end if;
    applied:=public.rwcutzz_tactical_day_edit(p_actor,p);
    if applied->>'status'='200' then
      update public.day_overrides set note=nullif(p->>'note',''),
        max_bookings=case when p?'max_bookings' then (p->>'max_bookings')::int else max_bookings end
      where override_date between (p->>'date')::date and coalesce((p->>'end_date')::date,(p->>'date')::date);
    end if;
    return applied;
  end if;
  return public.rwcutzz_tactical_day_edit(p_actor,p);
exception when sqlstate 'P5302' then
  return jsonb_build_object('status',409,'code',sqlerrm);
end;
$$;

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
 select pr.* into v_period from public.availability_period_rules pr where pr.id=public.rwcutzz_effective_period(p_date);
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

create function public.rwcutzz_override_state(p_date date)
returns jsonb language sql stable set search_path=public as $$
  select coalesce((select jsonb_build_object('note',o.note,'max_bookings',o.max_bookings,'closed',o.is_closed,'intervals',
    coalesce((select jsonb_agg(jsonb_build_object('opens_at',i.opens_at,'closes_at',i.closes_at) order by i.sort_order,i.opens_at)
      from public.day_override_intervals i where i.day_override_id=o.id),
      case when not o.is_closed and o.opens_at is not null then
        jsonb_build_array(jsonb_build_object('opens_at',o.opens_at,'closes_at',o.closes_at)) else '[]'::jsonb end))
    from public.day_overrides o where o.override_date=p_date),'null'::jsonb)
$$;

create function public.rwcutzz_planning_snapshot(p_actor uuid,p_from date,p_to date,p_service uuid)
returns jsonb language sql stable set search_path=public as $$
  select coalesce(jsonb_agg(d||jsonb_build_object(
    'effective_source',case when exists(select 1 from public.day_overrides o where o.override_date=(d->>'date')::date)
      then 'day_override' when winner.id is not null then 'period_rule' else 'weekly' end,
    'period',case when winner.id is not null then jsonb_build_object('id',winner.id,'name',winner.name,'priority',winner.priority) end,
    'override',public.rwcutzz_override_state((d->>'date')::date),
    'slots',s.slots,'slot_count',s.total
  ) order by d->>'date'),'[]'::jsonb)
  from jsonb_array_elements(public.rwcutzz_preview_availability_range(p_actor,p_from,p_to)->'days') d
  left join public.availability_period_rules winner on winner.id=public.rwcutzz_effective_period((d->>'date')::date)
    and not exists(select 1 from public.day_overrides o where o.override_date=(d->>'date')::date)
  left join lateral (
    select coalesce(jsonb_agg(x.item order by x.n),'[]'::jsonb) as slots,count(*) as total
    from jsonb_array_elements(case when p_service is not null and public.rwcutzz_public_date_in_horizon((d->>'date')::date)
      then public.rwcutzz_available_slots(p_service,(d->>'date')::date,(d->>'date')::date,true,null)->'slots'
      else '[]'::jsonb end) with ordinality x(item,n)
  ) s on p_service is not null
$$;

-- Resolve only operations genuinely applied in this actor's conversation.
create function public.rwcutzz_last_ai_planning(p_actor uuid,p_conversation uuid)
returns jsonb language sql stable security definer set search_path=public as $$
  select case
  when p.proposal->>'action' in ('create_blocked_slot','update_blocked_slot') then
    case when b.id is null or b.starts_at is distinct from (((p.proposal->>'date')::date+(p.proposal->>'start')::time) at time zone 'Europe/Amsterdam')
      or b.ends_at is distinct from (((p.proposal->>'date')::date+(p.proposal->>'end')::time) at time zone 'Europe/Amsterdam')
      then null else p.proposal || jsonb_build_object('block_id',b.id,'reason',b.reason) end
  when p.proposal->>'action' in ('period_save','period_enabled') and period.id is not null then
    jsonb_build_object('action',p.proposal->>'action','period_id',period.id,'period_version',period.updated_at,
      'name',period.name,'priority',period.priority,'start_date',period.start_date,'end_date',period.end_date,'weekdays',
      (select jsonb_agg(jsonb_build_object('weekday',d.weekday,'intervals',coalesce(
        (select jsonb_agg(jsonb_build_object('opens_at',i.opens_at,'closes_at',i.closes_at) order by i.sort_order)
          from public.availability_period_rule_weekday_intervals i where i.period_rule_id=d.period_rule_id and i.weekday=d.weekday),
        '[]'::jsonb)) order by d.weekday) from public.availability_period_rule_weekdays d where d.period_rule_id=period.id))
  when p.proposal->>'action' in ('set_override','delete_override') and not p.proposal?'end_date'
    and public.rwcutzz_override_state((p.proposal->>'date')::date) = day->'after'->'override' then
    p.proposal || jsonb_build_object('before',day->'before'->'intervals','after',day->'after'->'intervals','restore',
      jsonb_build_object('date',p.proposal->>'date','expected_override',day->'after'->'override') ||
      case when day->'before'->'override'='null'::jsonb then '{"action":"delete_override"}'::jsonb
      else jsonb_build_object('action','set_override','intervals',day->'before'->'override'->'intervals',
        'note',day->'before'->'override'->'note','max_bookings',day->'before'->'override'->'max_bookings') end)
  else null end
  from public.planning_change_previews p
  join public.ai_conversations c on c.id=p_conversation and c.actor_user_id=p_actor and c.mode='ADMIN_AI'
  join public.planning_change_idempotency r on r.preview_id=p.id and r.actor_user_id=p_actor
  left join public.blocked_slots b on b.id=(r.result->>'id')::uuid
  left join public.availability_period_rules period on period.id=coalesce((r.result->>'id')::uuid,(p.proposal->>'period_id')::uuid)
  left join lateral (select d as day from jsonb_array_elements(p.predicted_result->'days') d
    where d->>'date'=p.proposal->>'date' limit 1) detail on true
  where p.actor_user_id=p_actor and p.proposal->>'conversation_id'=p_conversation::text
    and p.consumed_at is not null and public.wp3_is_admin_user(p_actor)
  order by p.consumed_at desc,p.id desc limit 1
$$;

revoke all on function public.rwcutzz_tactical_planning_edit(uuid,jsonb),
  public.rwcutzz_planning_intervals_valid(jsonb),public.rwcutzz_effective_period(date),
  public.rwcutzz_planning_bounds(jsonb),public.rwcutzz_period_conflicts(uuid),
  public.rwcutzz_override_state(date),public.rwcutzz_planning_snapshot(uuid,date,date,uuid),public.rwcutzz_last_ai_planning(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.rwcutzz_effective_period(date) to service_role;
grant execute on function public.rwcutzz_last_ai_planning(uuid,uuid) to service_role;

create or replace function public.rwcutzz_preview_tactical_planning(p_actor uuid,p_proposal jsonb,p_token_hash text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_date date; v_end date; v_service uuid;
  v_before jsonb; v_after jsonb; v_prediction jsonb; v_result jsonb; v_id uuid;
  v_expiry timestamptz := now()+interval '10 minutes';
begin
  if not public.wp3_is_admin_user(p_actor) then return jsonb_build_object('status',403,'code','FORBIDDEN'); end if;
  perform public.rwcutzz_lock_planning_preview();
  select first_day,last_day into v_date,v_end from public.rwcutzz_planning_bounds(p_proposal);
  if coalesce(p_token_hash,'') !~ '^[a-f0-9]{64}$' or v_date is null or v_end<v_date or v_end>v_date+366 then
    return jsonb_build_object('status',400,'code','INVALID_PLANNING_DATE');
  end if;
  select id into v_service from public.services where is_active
    and (not (p_proposal?'service_id') or id=(p_proposal->>'service_id')::uuid) order by name,id limit 1;
  v_before := public.rwcutzz_planning_snapshot(p_actor,v_date,v_end,v_service);
  begin
    v_result := public.rwcutzz_tactical_planning_edit(p_actor,p_proposal);
    if coalesce((v_result->>'status')::int,500) between 200 and 299 then
      v_after := public.rwcutzz_planning_snapshot(p_actor,v_date,v_end,v_service);
    end if;
    raise exception using errcode='P5301',message='Rollback simulated planning edit';
  exception when sqlstate 'P5301' then null;
  end;
  if v_after is null then return v_result; end if;
  select jsonb_build_object('days',coalesce(jsonb_agg(jsonb_build_object(
    'date',a->>'date','before',b,'after',a,
    'conflicting_appointments',coalesce((select jsonb_agg(appt) from jsonb_array_elements(b->'appointments') appt
      where not exists(select 1 from jsonb_array_elements(a->'intervals') i
        where (appt->>'starts_at')::timestamptz>=((a->>'date')::date+(i->>'opens_at')::time) at time zone 'Europe/Amsterdam'
          and (appt->>'ends_at')::timestamptz<=((a->>'date')::date+(i->>'closes_at')::time) at time zone 'Europe/Amsterdam')
      or exists(select 1 from jsonb_array_elements(a->'blocks') block
        where (appt->>'starts_at')::timestamptz<(block->>'ends_at')::timestamptz
          and (appt->>'ends_at')::timestamptz>(block->>'starts_at')::timestamptz)
    ),'[]'::jsonb)) order by a->>'date'),'[]'::jsonb),'appointments_preserved',true,'service_id',v_service,'service_name',(select name from public.services where id=v_service))
  into v_prediction from jsonb_array_elements(v_after) a
  join jsonb_array_elements(v_before) b on a->>'date'=b->>'date';
  p_proposal := p_proposal || jsonb_build_object('kind','tactical','preview_from',v_date,'preview_to',v_end);
  insert into public.planning_change_previews(actor_user_id,proposal,proposal_hash,state_hash,predicted_result,confirmation_token_hash,expires_at)
  values(p_actor,p_proposal,encode(extensions.digest(p_proposal::text,'sha256'),'hex'),
    public.rwcutzz_tactical_planning_state(p_actor,v_date,v_end),v_prediction,p_token_hash,v_expiry) returning id into v_id;
  return jsonb_build_object('status',200,'preview_id',v_id,'expires_at',v_expiry,'prediction',v_prediction);
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or sqlstate '22023'
  then return jsonb_build_object('status',400,'code','INVALID_TACTICAL_PROPOSAL');
end;
$$;

create or replace function public.rwcutzz_apply_tactical_planning(p_actor uuid,p_preview_id uuid,p_token_hash text,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v public.planning_change_previews%rowtype;
  v_date date; v_end date; v_result jsonb; v_audit uuid;
begin
  if not public.wp3_is_admin_user(p_actor) then return jsonb_build_object('status',403,'code','FORBIDDEN'); end if;
  if coalesce(length(p_idempotency_key),0) not between 16 and 200 then
    return jsonb_build_object('status',400,'code','INVALID_IDEMPOTENCY_KEY');
  end if;
  perform public.rwcutzz_lock_planning_preview();
  select * into v from public.planning_change_previews where id=p_preview_id for update;
  if not found or v.actor_user_id is distinct from p_actor or v.proposal->>'kind' is distinct from 'tactical'
    or v.confirmation_token_hash is distinct from p_token_hash then
    return jsonb_build_object('status',403,'code','CONFIRMATION_INVALID');
  end if;
  select result into v_result from public.planning_change_idempotency where actor_user_id=p_actor and idempotency_key=p_idempotency_key;
  if found then
    if v_result->>'preview_id'=p_preview_id::text then return v_result || '{"code":"IDEMPOTENT_REPLAY"}'; end if;
    return jsonb_build_object('status',409,'code','IDEMPOTENCY_KEY_REUSED');
  end if;
  if v.expires_at<=now() then return jsonb_build_object('status',409,'code','PREVIEW_EXPIRED'); end if;
  if v.consumed_at is not null then return jsonb_build_object('status',409,'code','CONFIRMATION_USED'); end if;
  v_date := coalesce((v.proposal->>'preview_from')::date,(v.proposal->>'date')::date);
  v_end := coalesce((v.proposal->>'preview_to')::date,(v.proposal->>'end_date')::date,v_date);
  if v.proposal_hash is distinct from encode(extensions.digest(v.proposal::text,'sha256'),'hex')
    or v.state_hash is distinct from public.rwcutzz_tactical_planning_state(p_actor,v_date,v_end) then
    return jsonb_build_object('status',409,'code','STALE_PREVIEW');
  end if;
  v_result := public.rwcutzz_tactical_planning_edit(p_actor,v.proposal);
  if coalesce((v_result->>'status')::int,500) not between 200 and 299 then return v_result; end if;
  insert into public.admin_action_audit(actor_user_id,action_type,origin,idempotency_key,target,before_state,after_state,preview,status)
  values(p_actor,'planning_apply',case when v.proposal?'conversation_id' then 'ai' else 'manual' end,p_idempotency_key,jsonb_build_object('preview_id',p_preview_id),
    jsonb_build_object('state_hash',v.state_hash),jsonb_build_object('state_hash',public.rwcutzz_tactical_planning_state(p_actor,v_date,v_end)),
    v.predicted_result,'succeeded') returning id into v_audit;
  v_result := v_result || jsonb_build_object('status',200,'code','APPLIED','preview_id',p_preview_id);
  update public.planning_change_previews set consumed_at=clock_timestamp(),applied_audit_id=v_audit where id=p_preview_id;
  insert into public.planning_change_idempotency(actor_user_id,idempotency_key,preview_id,result)
    values(p_actor,p_idempotency_key,p_preview_id,v_result);
  return v_result;
end;
$$;

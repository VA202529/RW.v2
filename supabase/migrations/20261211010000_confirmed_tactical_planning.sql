-- Tactical edits use the same booking lock, canonical admin writer and preview store
-- as period planning. Preview execution rolls back before the token is persisted.
create function public.rwcutzz_tactical_planning_edit(p_actor uuid, p_proposal jsonb)
returns jsonb language plpgsql set search_path=public as $$
declare
  v_date date := (p_proposal->>'date')::date;
  v_end date := coalesce((p_proposal->>'end_date')::date,v_date);
  v_action text := p_proposal->>'action';
  v_payload jsonb;
  v_result jsonb;
  v_existing public.day_overrides%rowtype;
begin
  if v_date is null or v_date < (now() at time zone 'Europe/Amsterdam')::date
    or v_end < v_date or v_end > v_date+30 or v_action is null then
    return jsonb_build_object('status',400,'code','INVALID_PLANNING_DATE');
  end if;
  if v_action='set_override' then
    if jsonb_typeof(p_proposal->'intervals') is distinct from 'array' or jsonb_array_length(p_proposal->'intervals') not between 0 and 4
       or (v_end<>v_date and jsonb_array_length(p_proposal->'intervals')<>0) then
      return jsonb_build_object('status',400,'code','INVALID_PLANNING_INTERVALS');
    end if;
    if exists (
      select 1 from jsonb_array_elements(p_proposal->'intervals') i
      where coalesce(i->>'opens_at','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
         or coalesce(i->>'closes_at','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
         or i->>'opens_at'>=i->>'closes_at'
    ) or exists (
      select 1 from jsonb_array_elements(p_proposal->'intervals') with ordinality a(i,n)
      join jsonb_array_elements(p_proposal->'intervals') with ordinality b(i,n) on a.n<b.n
      where a.i->>'closes_at'>b.i->>'opens_at'
    ) then return jsonb_build_object('status',400,'code','INVALID_PLANNING_INTERVALS'); end if;
    for d in 0..(v_end-v_date) loop
      select * into v_existing from public.day_overrides where override_date=v_date+d;
      v_payload := jsonb_build_object('date',v_date+d,'is_closed',jsonb_array_length(p_proposal->'intervals')=0,
        'intervals',p_proposal->'intervals','max_bookings',v_existing.max_bookings,'note',v_existing.note);
      v_result := public.wp3_admin_manage_availability(p_actor,v_action,v_payload);
      if v_result->>'status' is distinct from '200' then
        raise exception using errcode='22023', message='OVERRIDE_WRITE_REJECTED';
      end if;
    end loop;
    return jsonb_build_object('status',200);
  end if;
  if v_end<>v_date then return jsonb_build_object('status',400,'code','INVALID_PLANNING_RANGE'); end if;
  if v_action='delete_override' then
    if not exists(select 1 from public.day_overrides where override_date=v_date) then
      return jsonb_build_object('status',404,'code','OVERRIDE_NOT_FOUND');
    end if;
    v_payload := jsonb_build_object('date',v_date);
  elsif v_action='create_blocked_slot' then
    if coalesce(p_proposal->>'start','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or coalesce(p_proposal->>'end','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or p_proposal->>'start'>=p_proposal->>'end'
       or length(coalesce(p_proposal->>'reason',''))>140 then
      return jsonb_build_object('status',400,'code','INVALID_PLANNING_INTERVALS');
    end if;
    v_payload := jsonb_build_object(
      'starts_at',(v_date+(p_proposal->>'start')::time) at time zone 'Europe/Amsterdam',
      'ends_at',(v_date+(p_proposal->>'end')::time) at time zone 'Europe/Amsterdam','reason',p_proposal->>'reason');
    if (v_payload->>'starts_at')::timestamptz < now() then
      return jsonb_build_object('status',400,'code','BLOCK_START_IN_PAST');
    end if;
  elsif v_action='delete_blocked_slot' then
    -- A time range or pronoun cannot designate a stored block unambiguously.
    if not exists (select 1 from public.blocked_slots where id=(p_proposal->>'block_id')::uuid
      and (starts_at at time zone 'Europe/Amsterdam')::date=v_date) then
      return jsonb_build_object('status',404,'code','BLOCK_NOT_FOUND');
    end if;
    v_payload := jsonb_build_object('id',p_proposal->>'block_id');
  else return jsonb_build_object('status',400,'code','INVALID_PLANNING_ACTION');
  end if;
  return public.wp3_admin_manage_availability(p_actor,v_action,v_payload);
end;
$$;

create function public.rwcutzz_lock_planning_preview()
returns void language plpgsql set search_path=public as $$
begin
  perform public.rwcutzz_lock_booking_domain();
  lock table public.availability_rules,public.availability_period_rules,public.availability_period_rule_weekdays,
    public.availability_period_rule_intervals,public.availability_period_rule_weekday_intervals,public.day_overrides,
    public.day_override_intervals,public.blocked_slots,public.bookings,public.services,public.system_settings
    in share row exclusive mode;
end;
$$;

-- Iterate real date keys so server time zones and PostgreSQL overloads cannot change the active day.
create or replace function public.rwcutzz_preview_availability_range(p_auth_user_id uuid,p_from date,p_to date)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_days jsonb;
begin
  if not public.wp3_is_admin_user(p_auth_user_id) then return jsonb_build_object('status',403,'code','FORBIDDEN'); end if;
  if p_from is null or p_to is null or p_to<p_from or p_to>p_from+366 then
    return jsonb_build_object('status',400,'code','INVALID_RANGE');
  end if;
  select jsonb_agg(jsonb_build_object('date',d::text,
    'intervals',coalesce((select jsonb_agg(to_jsonb(w) order by w.opens_at)
      from public.rwcutzz_resolve_working_intervals(d) w),'[]'::jsonb),
    'appointments',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'starts_at',b.starts_at,'ends_at',b.ends_at,'status',b.status)
      order by b.starts_at,b.id) from public.bookings b where b.starts_at < next_midnight and b.ends_at > midnight
      and public.rwcutzz_booking_blocks_capacity(b.status,b.expires_at)),'[]'::jsonb),
    'blocks',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'starts_at',s.starts_at,'ends_at',s.ends_at)
      order by s.starts_at,s.id) from public.blocked_slots s where s.starts_at < next_midnight and s.ends_at > midnight),'[]'::jsonb)
  ) order by d) into v_days
  from generate_series(0,p_to-p_from) g
  cross join lateral (select p_from+g as d) dates
  cross join lateral (select d::timestamp at time zone 'Europe/Amsterdam' as midnight,
    (d+1)::timestamp at time zone 'Europe/Amsterdam' as next_midnight) times;
  return jsonb_build_object('status',200,'timezone','Europe/Amsterdam','days',v_days);
end;
$$;

-- Include cross-midnight appointments in the actor-bound snapshot as well.
create function public.rwcutzz_tactical_planning_state(p_actor uuid,p_from date,p_to date)
returns text language sql stable set search_path=public as $$
  select encode(extensions.digest(jsonb_build_array(public.rwcutzz_planning_state_hash(p_from,p_to),
    public.rwcutzz_preview_availability_range(p_actor,p_from,p_to)->'days')::text,'sha256'),'hex')
$$;

create function public.rwcutzz_preview_tactical_planning(p_actor uuid,p_proposal jsonb,p_token_hash text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_date date := (p_proposal->>'date')::date;
  v_end date := coalesce((p_proposal->>'end_date')::date,v_date);
  v_before jsonb; v_after jsonb; v_prediction jsonb; v_result jsonb; v_id uuid;
  v_expiry timestamptz := now()+interval '10 minutes';
begin
  if not public.wp3_is_admin_user(p_actor) then return jsonb_build_object('status',403,'code','FORBIDDEN'); end if;
  if coalesce(p_token_hash,'') !~ '^[a-f0-9]{64}$' or v_date is null or v_end<v_date or v_end>v_date+30 then
    return jsonb_build_object('status',400,'code','INVALID_PLANNING_DATE');
  end if;
  perform public.rwcutzz_lock_planning_preview();
  v_before := public.rwcutzz_preview_availability_range(p_actor,v_date,v_end)->'days';
  begin
    v_result := public.rwcutzz_tactical_planning_edit(p_actor,p_proposal);
    if coalesce((v_result->>'status')::int,500) between 200 and 299 then
      v_after := public.rwcutzz_preview_availability_range(p_actor,v_date,v_end)->'days';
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
    ),'[]'::jsonb)) order by a->>'date'),'[]'::jsonb),'appointments_preserved',true)
  into v_prediction from jsonb_array_elements(v_after) a
  join jsonb_array_elements(v_before) b on a->>'date'=b->>'date';
  p_proposal := p_proposal || '{"kind":"tactical"}'::jsonb;
  insert into public.planning_change_previews(actor_user_id,proposal,proposal_hash,state_hash,predicted_result,confirmation_token_hash,expires_at)
  values(p_actor,p_proposal,encode(extensions.digest(p_proposal::text,'sha256'),'hex'),
    public.rwcutzz_tactical_planning_state(p_actor,v_date,v_end),v_prediction,p_token_hash,v_expiry) returning id into v_id;
  return jsonb_build_object('status',200,'preview_id',v_id,'expires_at',v_expiry,'prediction',v_prediction);
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or sqlstate '22023'
  then return jsonb_build_object('status',400,'code','INVALID_TACTICAL_PROPOSAL');
end;
$$;

create function public.rwcutzz_apply_tactical_planning(p_actor uuid,p_preview_id uuid,p_token_hash text,p_idempotency_key text)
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
  v_date := (v.proposal->>'date')::date; v_end := coalesce((v.proposal->>'end_date')::date,v_date);
  if v.proposal_hash is distinct from encode(extensions.digest(v.proposal::text,'sha256'),'hex')
    or v.state_hash is distinct from public.rwcutzz_tactical_planning_state(p_actor,v_date,v_end) then
    return jsonb_build_object('status',409,'code','STALE_PREVIEW');
  end if;
  v_result := public.rwcutzz_tactical_planning_edit(p_actor,v.proposal);
  if coalesce((v_result->>'status')::int,500) not between 200 and 299 then return v_result; end if;
  insert into public.admin_action_audit(actor_user_id,action_type,origin,idempotency_key,target,before_state,after_state,preview,status)
  values(p_actor,'planning_apply','manual',p_idempotency_key,jsonb_build_object('preview_id',p_preview_id),
    jsonb_build_object('state_hash',v.state_hash),jsonb_build_object('state_hash',public.rwcutzz_tactical_planning_state(p_actor,v_date,v_end)),
    v.predicted_result,'succeeded') returning id into v_audit;
  v_result := v_result || jsonb_build_object('status',200,'code','APPLIED','preview_id',p_preview_id);
  update public.planning_change_previews set consumed_at=now(),applied_audit_id=v_audit where id=p_preview_id;
  insert into public.planning_change_idempotency(actor_user_id,idempotency_key,preview_id,result)
    values(p_actor,p_idempotency_key,p_preview_id,v_result);
  return v_result;
end;
$$;

revoke all on function public.rwcutzz_tactical_planning_edit(uuid,jsonb),public.rwcutzz_lock_planning_preview(),
  public.rwcutzz_tactical_planning_state(uuid,date,date),public.rwcutzz_preview_tactical_planning(uuid,jsonb,text),public.rwcutzz_apply_tactical_planning(uuid,uuid,text,text)
  from public,anon,authenticated;
grant execute on function public.rwcutzz_preview_tactical_planning(uuid,jsonb,text),
  public.rwcutzz_apply_tactical_planning(uuid,uuid,text,text) to service_role;

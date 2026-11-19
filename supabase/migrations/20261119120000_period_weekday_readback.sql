-- Canonical weekday readback for the existing frontend bridge.
create or replace function public.wp3_admin_manage_availability(p_auth_user_id uuid, p_action text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_conflicts jsonb;
  v_date_from date;
  v_date_to date;
  v_intervals jsonb;
  v_weekdays jsonb;
  v_override_id uuid;
  v_booking_open boolean;
begin
  if not public.wp3_is_admin_user(p_auth_user_id) then return jsonb_build_object('status',403,'code','FORBIDDEN'); end if;

  perform public.rwcutzz_lock_booking_domain();
  if p_action in ('create_period_rule','update_period_rule','upsert_period_rule') then
    return jsonb_build_object('status',409,'code','PLANNING_PREVIEW_REQUIRED');
  end if;
  if p_action = 'get_booking_open' then
    return jsonb_build_object('status', 200, 'booking_open', public.get_booking_open());
  elsif p_action = 'set_booking_open' then
    if jsonb_typeof(p_payload->'booking_open') <> 'boolean' then
      return jsonb_build_object('status',400,'code','INVALID_BOOKING_OPEN');
    end if;
    v_booking_open := (p_payload->>'booking_open')::boolean;
    insert into public.system_settings(key, value, updated_by, updated_at)
    values ('booking_open', to_jsonb(v_booking_open), p_auth_user_id, now())
    on conflict (key) do update
    set value=excluded.value, updated_by=excluded.updated_by, updated_at=excluded.updated_at;
    return jsonb_build_object('status',200,'booking_open',v_booking_open);
  elsif p_action = 'get_slots' then
    return public.rwcutzz_available_slots(
      (p_payload->>'service_id')::uuid,
      coalesce(nullif(p_payload->>'from','')::date, nullif(p_payload->>'date','')::date),
      coalesce(nullif(p_payload->>'to','')::date, nullif(p_payload->>'date','')::date),
      false,
      null
    );
  elsif p_action = 'list' then
    v_date_from := coalesce(nullif(p_payload->>'date_from','')::date, current_date);
    v_date_to := coalesce(nullif(p_payload->>'date_to','')::date, v_date_from + 60);

    return jsonb_build_object('status',200,
      'booking_open', public.get_booking_open(),
      'rules', coalesce((select jsonb_agg(to_jsonb(r) order by weekday, opens_at, closes_at) from public.availability_rules r),'[]'::jsonb),
      'blocked_slots', coalesce((select jsonb_agg(to_jsonb(b) order by starts_at) from public.blocked_slots b where ends_at >= now()),'[]'::jsonb),
      'day_overrides', coalesce((
        select jsonb_agg(to_jsonb(d) || jsonb_build_object(
          'intervals', coalesce((
            select jsonb_agg(to_jsonb(i) order by i.sort_order, i.opens_at)
            from public.day_override_intervals i
            where i.day_override_id = d.id
          ), '[]'::jsonb)
        ) order by d.override_date)
        from public.day_overrides d
        where d.override_date between v_date_from and v_date_to
      ),'[]'::jsonb),
      'period_rules', coalesce((
        select jsonb_agg(to_jsonb(pr) || jsonb_build_object(
          'weekday_intervals', coalesce((select jsonb_agg(jsonb_build_object(
            'weekday',w.weekday,'is_open',w.is_open,
            'intervals',case when not w.is_open then '[]'::jsonb else coalesce(
              (select jsonb_agg(jsonb_build_object('opens_at',i.opens_at,'closes_at',i.closes_at) order by i.sort_order,i.opens_at) from public.availability_period_rule_weekday_intervals i where i.period_rule_id=pr.id and i.weekday=w.weekday),
              (select jsonb_agg(jsonb_build_object('opens_at',i.opens_at,'closes_at',i.closes_at) order by i.sort_order,i.opens_at) from public.availability_period_rule_intervals i where i.period_rule_id=pr.id), '[]'::jsonb) end
          ) order by w.weekday) from public.availability_period_rule_weekdays w where w.period_rule_id=pr.id),'[]'::jsonb),
          'weekdays', coalesce((select jsonb_agg(w.weekday order by w.weekday) from public.availability_period_rule_weekdays w where w.period_rule_id=pr.id), '[]'::jsonb),
          'intervals', coalesce((select jsonb_agg(to_jsonb(i) order by i.sort_order, i.opens_at) from public.availability_period_rule_intervals i where i.period_rule_id=pr.id), '[]'::jsonb),
          'date_override_count', (select count(*) from public.day_overrides d where d.override_date between pr.start_date and pr.end_date)
        ) order by pr.priority desc, pr.start_date, pr.created_at desc)
        from public.availability_period_rules pr
      ), '[]'::jsonb)
    );
  elsif p_action = 'list_day_overrides' then
    v_date_from := coalesce(nullif(p_payload->>'date_from','')::date, current_date);
    v_date_to := coalesce(nullif(p_payload->>'date_to','')::date, v_date_from + 60);

    return jsonb_build_object('status',200,'day_overrides', coalesce((
      select jsonb_agg(to_jsonb(d) || jsonb_build_object(
        'intervals', coalesce((
          select jsonb_agg(to_jsonb(i) order by i.sort_order, i.opens_at)
          from public.day_override_intervals i
          where i.day_override_id = d.id
        ), '[]'::jsonb)
      ) order by override_date)
      from public.day_overrides d
      where d.override_date between v_date_from and v_date_to
    ),'[]'::jsonb));
  elsif p_action in ('create_rule','update_rule') then
    if (p_payload->>'opens_at')::time >= (p_payload->>'closes_at')::time then
      return jsonb_build_object('status',400,'code','INVALID_TIME_RANGE');
    end if;
    if p_action='create_rule' then
      insert into public.availability_rules(weekday, opens_at, closes_at, is_active, max_bookings_per_day)
      values((p_payload->>'weekday')::int,(p_payload->>'opens_at')::time,(p_payload->>'closes_at')::time,coalesce((p_payload->>'is_active')::boolean,true),nullif(p_payload->>'max_bookings_per_day','')::int)
      returning id into v_id;
    else
      v_id := (p_payload->>'id')::uuid;
      update public.availability_rules
      set weekday=(p_payload->>'weekday')::int, opens_at=(p_payload->>'opens_at')::time, closes_at=(p_payload->>'closes_at')::time, is_active=(p_payload->>'is_active')::boolean, max_bookings_per_day=nullif(p_payload->>'max_bookings_per_day','')::int
      where id=v_id;
    end if;
    return jsonb_build_object('status',200,'id',v_id);
  elsif p_action = 'set_weekday_active' then
    update public.availability_rules set is_active = coalesce((p_payload->>'is_active')::boolean, true) where weekday = (p_payload->>'weekday')::int;
    return jsonb_build_object('status',200);
  elsif p_action = 'set_max_bookings' then
    update public.availability_rules set max_bookings_per_day = nullif(p_payload->>'max_bookings_per_day','')::int where weekday = (p_payload->>'weekday')::int;
    return jsonb_build_object('status',200);
  elsif p_action = 'delete_rule' then
    delete from public.availability_rules where id=(p_payload->>'id')::uuid;
    return jsonb_build_object('status',200);
  elsif p_action = 'create_blocked_slot' then
    select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'starts_at', b.starts_at, 'customer_name', c.full_name, 'service_name', s.name)), '[]'::jsonb)
    into v_conflicts
    from public.bookings b join public.customers c on c.id=b.customer_id join public.services s on s.id=b.service_id
    where public.rwcutzz_booking_blocks_capacity(b.status, b.expires_at)
      and b.starts_at < (p_payload->>'ends_at')::timestamptz
      and b.ends_at > (p_payload->>'starts_at')::timestamptz;
    insert into public.blocked_slots(starts_at, ends_at, reason)
    values((p_payload->>'starts_at')::timestamptz,(p_payload->>'ends_at')::timestamptz,p_payload->>'reason')
    returning id into v_id;
    return jsonb_build_object('status',201,'id',v_id,'conflicts',v_conflicts);
  elsif p_action = 'delete_blocked_slot' then
    delete from public.blocked_slots where id=(p_payload->>'id')::uuid;
    return jsonb_build_object('status',200);
  elsif p_action = 'set_override' then
    v_intervals := coalesce(p_payload->'intervals', '[]'::jsonb);
    if jsonb_array_length(v_intervals) = 0
      and coalesce((p_payload->>'is_closed')::boolean,false) = false
      and nullif(p_payload->>'opens_at','') is not null
      and nullif(p_payload->>'closes_at','') is not null
      and (p_payload->>'opens_at')::time >= (p_payload->>'closes_at')::time then
      return jsonb_build_object('status',400,'code','INVALID_TIME_RANGE');
    end if;

    if exists (
      select 1 from jsonb_array_elements(v_intervals) item
      where (item->>'opens_at')::time >= (item->>'closes_at')::time
    ) then
      return jsonb_build_object('status',400,'code','INVALID_TIME_RANGE');
    end if;

    insert into public.day_overrides(override_date, is_closed, opens_at, closes_at, max_bookings, note)
    values((p_payload->>'date')::date, coalesce((p_payload->>'is_closed')::boolean,false), nullif(p_payload->>'opens_at','')::time, nullif(p_payload->>'closes_at','')::time, nullif(p_payload->>'max_bookings','')::int, nullif(p_payload->>'note',''))
    on conflict (override_date) do update
    set is_closed=excluded.is_closed, opens_at=excluded.opens_at, closes_at=excluded.closes_at, max_bookings=excluded.max_bookings, note=excluded.note
    returning id into v_override_id;

    if p_payload ? 'intervals' then
      delete from public.day_override_intervals where day_override_id = v_override_id;
      insert into public.day_override_intervals(day_override_id, opens_at, closes_at, sort_order)
      select v_override_id, (item->>'opens_at')::time, (item->>'closes_at')::time, ord::int - 1
      from jsonb_array_elements(v_intervals) with ordinality as t(item, ord);
    end if;

    return jsonb_build_object('status',200,'id',v_override_id);
  elsif p_action = 'delete_override' then
    delete from public.day_overrides where override_date=(p_payload->>'date')::date;
    return jsonb_build_object('status',200);
  elsif p_action = 'list_period_rules' then
    return jsonb_build_object('status',200,'period_rules', coalesce((
      select jsonb_agg(to_jsonb(pr) || jsonb_build_object(
        'weekday_intervals', coalesce((select jsonb_agg(jsonb_build_object(
            'weekday',w.weekday,'is_open',w.is_open,
            'intervals',case when not w.is_open then '[]'::jsonb else coalesce(
              (select jsonb_agg(jsonb_build_object('opens_at',i.opens_at,'closes_at',i.closes_at) order by i.sort_order,i.opens_at) from public.availability_period_rule_weekday_intervals i where i.period_rule_id=pr.id and i.weekday=w.weekday),
              (select jsonb_agg(jsonb_build_object('opens_at',i.opens_at,'closes_at',i.closes_at) order by i.sort_order,i.opens_at) from public.availability_period_rule_intervals i where i.period_rule_id=pr.id), '[]'::jsonb) end
          ) order by w.weekday) from public.availability_period_rule_weekdays w where w.period_rule_id=pr.id),'[]'::jsonb),
          'weekdays', coalesce((select jsonb_agg(w.weekday order by w.weekday) from public.availability_period_rule_weekdays w where w.period_rule_id=pr.id), '[]'::jsonb),
        'intervals', coalesce((select jsonb_agg(to_jsonb(i) order by i.sort_order, i.opens_at) from public.availability_period_rule_intervals i where i.period_rule_id=pr.id), '[]'::jsonb),
        'date_override_count', (select count(*) from public.day_overrides d where d.override_date between pr.start_date and pr.end_date)
      ) order by pr.priority desc, pr.start_date, pr.created_at desc)
      from public.availability_period_rules pr
    ), '[]'::jsonb));
  elsif p_action in ('create_period_rule','update_period_rule','upsert_period_rule') then
    v_intervals := coalesce(p_payload->'intervals', '[]'::jsonb);
    v_weekdays := coalesce(p_payload->'weekdays', '[]'::jsonb);
    if jsonb_array_length(v_intervals) = 0 or jsonb_array_length(v_weekdays) = 0 then
      return jsonb_build_object('status',400,'code','MISSING_PERIOD_RULE_PARTS');
    end if;
    if (p_payload->>'start_date')::date > (p_payload->>'end_date')::date then
      return jsonb_build_object('status',400,'code','INVALID_DATE_RANGE');
    end if;
    if exists (select 1 from jsonb_array_elements(v_intervals) item where (item->>'opens_at')::time >= (item->>'closes_at')::time) then
      return jsonb_build_object('status',400,'code','INVALID_TIME_RANGE');
    end if;
    if exists (select 1 from jsonb_array_elements(v_weekdays) item where (item #>> '{}')::int not between 0 and 6) then
      return jsonb_build_object('status',400,'code','INVALID_WEEKDAY');
    end if;

    v_id := nullif(p_payload->>'id','')::uuid;
    if v_id is null then
      insert into public.availability_period_rules(name, start_date, end_date, priority, is_active, note)
      values(nullif(p_payload->>'name',''), (p_payload->>'start_date')::date, (p_payload->>'end_date')::date, coalesce(nullif(p_payload->>'priority','')::int, 0), coalesce((p_payload->>'is_active')::boolean, true), nullif(p_payload->>'note',''))
      returning id into v_id;
    else
      update public.availability_period_rules
      set name=nullif(p_payload->>'name',''), start_date=(p_payload->>'start_date')::date, end_date=(p_payload->>'end_date')::date, priority=coalesce(nullif(p_payload->>'priority','')::int, 0), is_active=coalesce((p_payload->>'is_active')::boolean, true), note=nullif(p_payload->>'note',''), updated_at=now()
      where id=v_id;
    end if;

    delete from public.availability_period_rule_weekdays where period_rule_id=v_id;
    insert into public.availability_period_rule_weekdays(period_rule_id, weekday)
    select distinct v_id, (item #>> '{}')::int from jsonb_array_elements(v_weekdays) item;

    delete from public.availability_period_rule_intervals where period_rule_id=v_id;
    insert into public.availability_period_rule_intervals(period_rule_id, opens_at, closes_at, sort_order)
    select v_id, (item->>'opens_at')::time, (item->>'closes_at')::time, ord::int - 1
    from jsonb_array_elements(v_intervals) with ordinality as t(item, ord);

    return jsonb_build_object('status',200,'id',v_id,'date_override_count', (
      select count(*) from public.day_overrides d
      where d.override_date between (p_payload->>'start_date')::date and (p_payload->>'end_date')::date
    ));
  elsif p_action = 'set_period_rule_enabled' then
    update public.availability_period_rules set is_active=(p_payload->>'is_active')::boolean, updated_at=now() where id=(p_payload->>'id')::uuid;
    return jsonb_build_object('status',200,'id',(p_payload->>'id')::uuid);
  elsif p_action = 'delete_period_rule' then
    delete from public.availability_period_rules where id=(p_payload->>'id')::uuid;
    return jsonb_build_object('status',200);
  end if;
  return jsonb_build_object('status',400,'code','INVALID_ACTION');
end;
$$;
notify pgrst, 'reload schema';

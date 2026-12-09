-- Keep same-day online reservations strictly in the future.
create or replace function public.rwcutzz_enforce_online_booking_horizon()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.source = 'online' then
    if not public.rwcutzz_public_date_in_horizon(
      (new.starts_at at time zone public.rwcutzz_business_timezone())::date
    ) then
      raise exception using errcode = 'P0001', message = 'OUTSIDE_BOOKING_HORIZON';
    end if;
    if new.status in ('pending_payment', 'confirmed') and new.starts_at <= now() then
      raise exception using errcode = 'P0001', message = 'START_NOT_IN_FUTURE';
    end if;
  end if;
  return new;
end;
$$;

-- Reviewed admin-only variant; public hold validation is unchanged.
alter table public.customers alter column email drop not null;

-- Allow admins to create manual bookings for customers without an email address.
create or replace function public.wp3_admin_manual_booking(
  p_auth_user_id uuid,
  p_service_id uuid,
  p_starts_at timestamptz,
  p_full_name text,
  p_email text,
  p_phone_e164 text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_service public.services%rowtype;
  v_customer public.customers%rowtype;
  v_booking public.bookings%rowtype;
  v_availability jsonb;
begin
  perform public.rwcutzz_lock_booking_domain();

  if not public.wp3_is_admin_user(p_auth_user_id) then
    return jsonb_build_object('status', 403, 'code', 'FORBIDDEN');
  end if;

  p_email := nullif(lower(trim(p_email)), '');
  if p_email is not null and (length(p_email) > 254 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') then
    return jsonb_build_object('status', 400, 'code', 'INVALID_EMAIL');
  end if;
  if nullif(trim(p_full_name), '') is null or length(trim(p_full_name)) > 200 then
    return jsonb_build_object('status', 400, 'code', 'INVALID_NAME');
  end if;
  if p_phone_e164 is not null and p_phone_e164 !~ '^\+[1-9]\d{6,14}$' then
    return jsonb_build_object('status', 400, 'code', 'INVALID_PHONE');
  end if;

  -- Expired holds must not retain the unique active-start index entry.
  update public.bookings set status = 'superseded'
  where status = 'pending_payment' and expires_at <= now();

  select * into v_service
  from public.services
  where id = p_service_id and is_active = true;
  if not found then
    return jsonb_build_object('status', 404, 'code', 'SERVICE_NOT_FOUND');
  end if;

  v_availability := public.rwcutzz_interval_is_available(p_service_id, p_starts_at, null);
  if (v_availability->>'available')::boolean is not true then
    return jsonb_build_object('status', 409, 'code', coalesce(v_availability->>'code', 'SLOT_UNAVAILABLE'));
  end if;

  insert into public.customers(email, full_name, phone_e164)
  values (nullif(trim(p_email), '')::extensions.citext, nullif(trim(p_full_name), ''), p_phone_e164)
  on conflict(email) do update
    set full_name = coalesce(public.customers.full_name, excluded.full_name),
        phone_e164 = coalesce(public.customers.phone_e164, excluded.phone_e164)
  returning * into v_customer;

  insert into public.bookings(customer_id, service_id, starts_at, ends_at, status, source, deposit_cents, terms_accepted_at)
  values (v_customer.id, v_service.id, p_starts_at, p_starts_at + make_interval(mins => v_service.duration_minutes),
          'confirmed', 'manual', 0, now())
  returning * into v_booking;

  return jsonb_build_object('status', 201, 'booking_id', v_booking.id);
exception
  when unique_violation then
    return jsonb_build_object('status', 409, 'code', 'SLOT_TAKEN', 'message', 'Tijdstip is al bezet');
end;
$$;

revoke all on function public.wp3_admin_manual_booking(uuid, uuid, timestamptz, text, text, text) from public, anon, authenticated;
grant execute on function public.wp3_admin_manual_booking(uuid, uuid, timestamptz, text, text, text) to service_role;

notify pgrst, 'reload schema';

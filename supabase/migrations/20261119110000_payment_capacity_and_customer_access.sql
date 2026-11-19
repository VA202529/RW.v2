-- Serialize payment confirmation with bookings; protect overlapping starts as well as equal starts.
create or replace function public.rwcutzz_booking_has_conflict(p_booking_id uuid)
returns boolean language sql stable set search_path=public as $$
 select exists (
   select 1 from public.bookings candidate
   join public.services cs on cs.id=candidate.service_id
   join public.bookings other on other.id<>candidate.id
   join public.services os on os.id=other.service_id
   where candidate.id=p_booking_id
     and public.rwcutzz_booking_blocks_capacity(other.status,other.expires_at)
     and candidate.starts_at < other.ends_at + make_interval(mins=>os.buffer_minutes)
     and candidate.ends_at + make_interval(mins=>cs.buffer_minutes) > other.starts_at
 );
$$;
revoke all on function public.rwcutzz_booking_has_conflict(uuid) from public,anon,authenticated;
grant execute on function public.rwcutzz_booking_has_conflict(uuid) to service_role;

create or replace function public.wp_mollie_process_payment(
  p_mollie_payment_id text,
  p_provider_status text,
  p_paid_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
  v_booking public.bookings%rowtype;
begin
  perform public.rwcutzz_lock_booking_domain();
  select * into v_payment
  from public.payments
  where mollie_payment_id = p_mollie_payment_id
    and payment_provider = 'mollie'
  for update;

  if not found then
    return jsonb_build_object('action', 'unknown_payment');
  end if;

  select * into v_booking
  from public.bookings
  where id = v_payment.booking_id
  for update;

  if v_payment.status in ('refunded','partially_refunded') then
    return jsonb_build_object('action','already_refunded','booking_id',v_booking.id);
  end if;

  if p_provider_status in ('open', 'pending', 'authorized') then
    update public.payments
    set provider_status = p_provider_status
    where id = v_payment.id and status = 'pending';
    return jsonb_build_object('action', 'pending', 'booking_id', v_booking.id);
  end if;

  if p_provider_status in ('failed', 'canceled', 'expired') then
    if v_payment.status = 'paid' then
      return jsonb_build_object('action', 'already_paid', 'booking_id', v_booking.id);
    end if;
    update public.payments
    set status = 'failed', provider_status = p_provider_status
    where id = v_payment.id;
    update public.bookings
    set status = 'superseded'
    where id = v_booking.id and status = 'pending_payment';
    return jsonb_build_object('action', 'failed', 'booking_id', v_booking.id);
  end if;

  if p_provider_status <> 'paid' then
    update public.payments set provider_status = p_provider_status where id = v_payment.id;
    return jsonb_build_object('action', 'ignored', 'booking_id', v_booking.id);
  end if;

  if v_payment.status = 'paid' then
    if v_payment.provider_status = 'refund_pending' then
      return jsonb_build_object('action','refund_required','booking_id',v_booking.id,'payment_id',v_payment.id);
    end if;
    -- A duplicate paid webhook after a credit cancellation must not also refund.
    return jsonb_build_object('action',case when v_booking.status='confirmed' then 'already_confirmed' else 'already_paid' end,'booking_id',v_booking.id);
  end if;

  update public.payments
  set status = 'paid', provider_status = 'paid', paid_at = coalesce(p_paid_at, now())
  where id = v_payment.id;

  if v_booking.status in ('cancelled', 'completed', 'no_show', 'refunded_conflict') then
    update public.payments set provider_status='refund_pending' where id=v_payment.id;
    return jsonb_build_object('action', 'refund_required', 'booking_id', v_booking.id, 'payment_id', v_payment.id);
  end if;

  if public.rwcutzz_booking_has_conflict(v_booking.id) then
    update public.bookings set status='refunded_conflict' where id=v_booking.id;
    update public.payments set provider_status='refund_pending' where id=v_payment.id;
    return jsonb_build_object('action','refund_required','booking_id',v_booking.id,'payment_id',v_payment.id);
  end if;

  begin
    update public.bookings
    set status = 'confirmed'
    where id = v_booking.id
      and status in ('pending_payment', 'superseded');
  exception
    when unique_violation then
      update public.bookings
      set status = 'refunded_conflict'
      where id = v_booking.id;
      update public.payments set provider_status='refund_pending' where id=v_payment.id;
    return jsonb_build_object('action', 'refund_required', 'booking_id', v_booking.id, 'payment_id', v_payment.id);
  end;

  if not found and v_booking.status <> 'confirmed' then
    update public.payments set provider_status='refund_pending' where id=v_payment.id;
    return jsonb_build_object('action', 'refund_required', 'booking_id', v_booking.id, 'payment_id', v_payment.id);
  end if;

  return jsonb_build_object(
    'action', case when v_booking.status = 'confirmed' then 'already_confirmed' else 'confirmed' end,
    'booking_id', v_booking.id,
    'customer_id', v_booking.customer_id
  );
end;
$$;
create or replace function public.wp3_admin_update_booking_status(
  p_auth_user_id uuid,
  p_booking_id uuid,
  p_new_status text,
  p_refund_policy text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking public.bookings%rowtype;
  v_customer public.customers%rowtype;
begin
  if not public.wp3_is_admin_user(p_auth_user_id) then return jsonb_build_object('status',403,'code','FORBIDDEN'); end if;
  if p_new_status not in ('completed','no_show','cancelled') then return jsonb_build_object('status',400,'code','INVALID_STATUS'); end if;

  select * into v_booking from public.bookings where id=p_booking_id for update;
  if not found then return jsonb_build_object('status',404,'code','BOOKING_NOT_FOUND'); end if;
  if v_booking.status = p_new_status then
    return jsonb_build_object('status',200,'booking_id',p_booking_id,'already_applied',true);
  end if;
  if v_booking.status <> 'confirmed' then
    return jsonb_build_object('status',409,'code','INVALID_STATUS_TRANSITION');
  end if;
  if p_new_status in ('completed','no_show') and v_booking.starts_at > now() then
    return jsonb_build_object('status',409,'code','BOOKING_NOT_STARTED');
  end if;
  select * into v_customer from public.customers where id=v_booking.customer_id;

  if p_new_status = 'completed' then
    update public.bookings set status='completed' where id=p_booking_id;
    if not exists (select 1 from public.message_log where booking_id=p_booking_id and template='review_request') then
      insert into public.message_log(customer_id, booking_id, channel, template, status, status_updated_at)
      values(v_booking.customer_id, p_booking_id, 'email', 'review_request', 'queued', now());
    end if;
  elsif p_new_status = 'no_show' then
    update public.bookings set status='no_show' where id=p_booking_id;
  elsif p_new_status = 'cancelled' and p_refund_policy = 'none' then
    update public.bookings
    set status='cancelled',
        cancelled_at=coalesce(cancelled_at, now()),
        cancel_token=null
    where id=p_booking_id;
  else
    return jsonb_build_object('status',202,'code','REFUND_REQUIRED');
  end if;

  return jsonb_build_object(
    'status',200,
    'booking_id',p_booking_id,
    'customer_id',v_customer.id,
    'customer_email',v_customer.email,
    'deposit_cents',v_booking.deposit_cents
  );
end;
$$;
-- Ownership of a customer row must not grant permission to unblock oneself or edit internal notes.
revoke update on public.customers from authenticated;
grant update(full_name,phone_e164) on public.customers to authenticated;
notify pgrst, 'reload schema';

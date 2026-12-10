-- Preserve the recovered payment even when the booking can no longer be honoured.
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

  if v_payment.status = 'paid' and v_payment.provider_status = 'refund_pending' then
    return jsonb_build_object('action','refund_required','booking_id',v_booking.id,'payment_id',v_payment.id);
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

  if (v_booking.status in ('pending_payment','superseded') and v_booking.starts_at <= clock_timestamp())
     or public.rwcutzz_booking_has_conflict(v_booking.id) then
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

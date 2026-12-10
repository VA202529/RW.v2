-- Account creation does not claim bookings based on an email match.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if new.email is null then
    return new;
  end if;

  insert into public.customers (auth_user_id, email, full_name)
  values (
    new.id,
    new.email,
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')), '')
  )
  on conflict (email) do nothing;

  return new;
end;
$$;

create or replace function public.wp2_get_account(p_auth_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_customer public.customers%rowtype;
begin
  select * into v_customer from public.customers where auth_user_id = p_auth_user_id;
  if not found or v_customer.anonymized_at is not null then
    return jsonb_build_object('status', 404, 'code', 'CUSTOMER_NOT_FOUND');
  end if;

  return jsonb_build_object(
    'status', 200,
    'customer', jsonb_build_object(
      'id', v_customer.id,
      'email', v_customer.email,
      'full_name', v_customer.full_name,
      'phone_e164', v_customer.phone_e164
    ),
    'upcoming', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.starts_at)
      from (
        select b.id, b.starts_at, b.ends_at, b.status, b.deposit_cents,
               payment.service_price_snapshot as total_cents,
               case when payment.status = 'paid' and payment.service_price_snapshot is not null
                    then greatest(payment.service_price_snapshot - b.deposit_cents, 0) end as remaining_cents,
               payment.amount_cents as payment_amount_cents,
               payment.status as payment_status,
               payment.paid_at,
               s.id as service_id, s.name as service_name
        from public.bookings b
        join public.services s on s.id = b.service_id
        left join lateral (
          select p.service_price_snapshot, p.amount_cents,
            case when p.provider_status = 'refund_pending' then 'refund_pending' else p.status end as status,
            p.paid_at
          from public.payments p where p.booking_id=b.id
          order by (p.status in ('paid','partially_refunded','refunded')) desc, p.created_at desc, p.id desc
          limit 1
        ) payment on true
        where b.customer_id = v_customer.id
          and b.status = 'confirmed'
          and b.starts_at >= now()
      ) x
    ), '[]'::jsonb),
    'past', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.starts_at desc)
      from (
        select b.id, b.starts_at, b.ends_at, b.status, b.deposit_cents,
               payment.service_price_snapshot as total_cents,
               case when payment.status = 'paid' and payment.service_price_snapshot is not null
                    then greatest(payment.service_price_snapshot - b.deposit_cents, 0) end as remaining_cents,
               payment.amount_cents as payment_amount_cents,
               payment.status as payment_status,
               payment.paid_at,
               s.id as service_id, s.name as service_name,
               exists (select 1 from public.reviews r where r.booking_id = b.id) as has_review
        from public.bookings b
        join public.services s on s.id = b.service_id
        left join lateral (
          select p.service_price_snapshot, p.amount_cents,
            case when p.provider_status = 'refund_pending' then 'refund_pending' else p.status end as status,
            p.paid_at
          from public.payments p where p.booking_id=b.id
          order by (p.status in ('paid','partially_refunded','refunded')) desc, p.created_at desc, p.id desc
          limit 1
        ) payment on true
        where b.customer_id = v_customer.id
          and (b.starts_at < now() or b.status in ('completed','cancelled','no_show'))
      ) x
    ), '[]'::jsonb),
    'visit_count', (select count(*) from public.bookings where customer_id = v_customer.id and status = 'completed'),
    'credit_cents', coalesce((select sum(remaining_cents) from public.credits where customer_id = v_customer.id), 0),
    'prefs', coalesce((
      select to_jsonb(p) - 'customer_id' from public.notification_prefs p where p.customer_id = v_customer.id
    ), '{"whatsapp_opt_in":false,"marketing_email_opt_in":false,"reminder_3h_enabled":true}'::jsonb)
  );
end;
$$;

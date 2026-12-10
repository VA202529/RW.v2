create or replace function public.wp2_update_notification_prefs(
  p_auth_user_id uuid,
  p_whatsapp_opt_in boolean,
  p_marketing_email_opt_in boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_customer_id uuid;
begin
  select id into v_customer_id from public.customers where auth_user_id = p_auth_user_id;
  if v_customer_id is null then
    return jsonb_build_object('status', 404, 'code', 'CUSTOMER_NOT_FOUND');
  end if;

  insert into public.notification_prefs (customer_id, whatsapp_opt_in, marketing_email_opt_in)
  values (v_customer_id, coalesce(p_whatsapp_opt_in, false), coalesce(p_marketing_email_opt_in, false))
  on conflict (customer_id) do update
    set whatsapp_opt_in = coalesce(p_whatsapp_opt_in, public.notification_prefs.whatsapp_opt_in),
        marketing_email_opt_in = excluded.marketing_email_opt_in;

  return jsonb_build_object('status', 200);
end;
$$;

begin;
do $$
declare
  actor uuid := gen_random_uuid();
  customer uuid;
  page jsonb;
  next_page jsonb;
begin
  insert into auth.users(id,email) values(actor,'historical-pref@example.invalid');
  select id into customer from public.customers where auth_user_id=actor;
  insert into public.notification_prefs(customer_id,whatsapp_opt_in,marketing_email_opt_in)
  values(customer,true,false)
  on conflict(customer_id) do update set whatsapp_opt_in=true;
  perform public.wp2_update_notification_prefs(actor,null,true);
  if not exists(select 1 from public.notification_prefs where customer_id=customer and whatsapp_opt_in and marketing_email_opt_in)
    then raise exception 'Marketing change overwrote historical WhatsApp preference'; end if;

  insert into public.reviews(rating,body,is_visible,historical_author_name,source,created_at)
  select 5,'Fixture review '||i,true,'Review Fixture','historical_import',now()+i*interval '1 second'
    from generate_series(1,12) i;
  insert into public.reviews(rating,body,is_visible,historical_author_name,source,created_at)
  values(5,'Hidden fixture',false,'Review Fixture','historical_import',now()+interval '1 minute');
  page := public.wp5_public_review_page(0);
  next_page := public.wp5_public_review_page(9);
  if jsonb_array_length(page) <> 10
     or page->0->>'body' is distinct from 'Fixture review 12'
     or page->9->>'id' is distinct from next_page->0->>'id'
     or page::text like '%Hidden fixture%' then
    raise exception 'Invalid public review ordering, visibility or pagination';
  end if;
end $$;
rollback;

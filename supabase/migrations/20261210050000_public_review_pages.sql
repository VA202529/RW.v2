create or replace function public.wp5_public_review_page(p_offset integer)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc, x.id desc), '[]'::jsonb)
  from (
    select r.id, r.rating, r.body, r.created_at,
      s.name as service_name,
      trim(coalesce(split_part(coalesce(c.full_name, r.historical_author_name), ' ', 1), 'Klant')) as first_name,
      case
        when coalesce(c.full_name, r.historical_author_name) is null
          or position(' ' in coalesce(c.full_name, r.historical_author_name)) = 0 then ''
        else upper(left(reverse(split_part(reverse(coalesce(c.full_name, r.historical_author_name)), ' ', 1)), 1)) || '.'
      end as last_initial,
      r.source,
      r.historical_period
    from public.reviews r
    left join public.customers c on c.id = r.customer_id
    left join public.bookings b on b.id = r.booking_id
    left join public.services s on s.id = b.service_id
    where r.is_visible = true and r.rating is not null
    order by r.created_at desc, r.id desc
    offset greatest(p_offset, 0)
    limit 10
  ) x
$$;
revoke all on function public.wp5_public_review_page(integer) from public, anon, authenticated;
grant execute on function public.wp5_public_review_page(integer) to service_role;

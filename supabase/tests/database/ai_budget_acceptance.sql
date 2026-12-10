begin;
do $$
declare
  actor uuid := gen_random_uuid();
begin
  if public.rwcutzz_reserve_ai_request('CUSTOMER_AUTHENTICATED_AI',null) then
    raise exception 'Anonymous caller received an authenticated quota';
  end if;
  for i in 1..12 loop
    if not public.rwcutzz_reserve_ai_request('CUSTOMER_AUTHENTICATED_AI',actor) then
      raise exception 'Quota rejected request %',i;
    end if;
  end loop;
  if public.rwcutzz_reserve_ai_request('CUSTOMER_AUTHENTICATED_AI',actor) then
    raise exception 'Customer request exceeded daily quota';
  end if;
  if not public.rwcutzz_reserve_ai_request('CUSTOMER_AUTHENTICATED_AI',gen_random_uuid()) then
    raise exception 'Another identity inherited the exhausted bucket';
  end if;
  if public.rwcutzz_reserve_ai_request('CUSTOMER_PUBLIC_AI',actor) then
    raise exception 'Public request could choose an identity bucket';
  end if;
end $$;
rollback;

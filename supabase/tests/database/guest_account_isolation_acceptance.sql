begin;
do $$
declare
  guest uuid := gen_random_uuid();
  first uuid := gen_random_uuid();
  second uuid := gen_random_uuid();
begin
  insert into public.customers(id,email) values(guest,'guest-case@example.invalid');
  insert into auth.users(id,email) values(first,'guest-case@example.invalid'),(second,'account-case@example.invalid');
  if (select auth_user_id from public.customers where id=guest) is not null then
    raise exception 'Matching email attached guest history';
  end if;
  if public.wp2_get_account(first)->>'status' is distinct from '404' then
    raise exception 'An unclaimed guest record was accessible from account data';
  end if;
  if public.wp2_get_account(second)#>>'{customer,email}' is distinct from 'account-case@example.invalid' then
    raise exception 'Unrelated account did not receive its own record';
  end if;
end $$;
rollback;

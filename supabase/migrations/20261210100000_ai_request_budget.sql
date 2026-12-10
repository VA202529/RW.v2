create table public.ai_daily_request_budget (
  scope text not null,
  subject text not null,
  day date not null,
  used integer not null check (used > 0),
  primary key(scope,subject,day)
);
alter table public.ai_daily_request_budget enable row level security;
revoke all on public.ai_daily_request_budget from public, anon, authenticated;

create function public.rwcutzz_reserve_ai_request(p_scope text, p_actor uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare
  quota integer;
  bucket_day date := (now() at time zone 'UTC')::date;
  accepted integer;
begin
  quota := case p_scope when 'ADMIN_AI' then 40 when 'CUSTOMER_AUTHENTICATED_AI' then 12 when 'CUSTOMER_PUBLIC_AI' then 250 end;
  if quota is null or (p_scope <> 'CUSTOMER_PUBLIC_AI' and p_actor is null)
      or (p_scope = 'CUSTOMER_PUBLIC_AI' and p_actor is not null) then return false; end if;
  insert into public.ai_daily_request_budget(scope,subject,day,used)
  values(p_scope,coalesce(p_actor::text,'public'),bucket_day,1)
  on conflict (scope,subject,day) do update set used=ai_daily_request_budget.used+1
    where ai_daily_request_budget.used<quota
  returning used into accepted;
  return accepted is not null;
end;
$$;

revoke all on function public.rwcutzz_reserve_ai_request(text,uuid) from public, anon, authenticated;
grant execute on function public.rwcutzz_reserve_ai_request(text,uuid) to service_role;

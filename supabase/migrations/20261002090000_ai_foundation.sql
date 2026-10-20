-- RWFlow AI Phase 1 foundation.
-- Additive audit tables only. No business-domain behavior changes.

create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  mode text not null check (mode in ('ADMIN_AI','CUSTOMER_PUBLIC_AI','CUSTOMER_AUTHENTICATED_AI')),
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  role text not null check (role in ('user','assistant','system','tool')),
  content_redacted text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.ai_tool_calls (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.ai_conversations(id) on delete set null,
  actor_user_id uuid references auth.users(id) on delete set null,
  mode text not null check (mode in ('ADMIN_AI','CUSTOMER_PUBLIC_AI','CUSTOMER_AUTHENTICATED_AI')),
  tool_name text not null,
  status text not null check (status in ('success','failed','rejected')),
  arguments_redacted jsonb not null default '{}'::jsonb,
  result_metadata jsonb not null default '{}'::jsonb,
  latency_ms int,
  model text,
  usage_metadata jsonb not null default '{}'::jsonb,
  error_code text,
  created_at timestamptz not null default now()
);

create index if not exists ai_conversations_actor_created_idx on public.ai_conversations(actor_user_id, created_at desc);
create index if not exists ai_messages_conversation_created_idx on public.ai_messages(conversation_id, created_at);
create index if not exists ai_tool_calls_conversation_created_idx on public.ai_tool_calls(conversation_id, created_at);
create index if not exists ai_tool_calls_actor_created_idx on public.ai_tool_calls(actor_user_id, created_at desc);

alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_tool_calls enable row level security;

drop policy if exists "Service role full access ai_conversations" on public.ai_conversations;
create policy "Service role full access ai_conversations"
  on public.ai_conversations for all to service_role using (true) with check (true);

drop policy if exists "Service role full access ai_messages" on public.ai_messages;
create policy "Service role full access ai_messages"
  on public.ai_messages for all to service_role using (true) with check (true);

drop policy if exists "Service role full access ai_tool_calls" on public.ai_tool_calls;
create policy "Service role full access ai_tool_calls"
  on public.ai_tool_calls for all to service_role using (true) with check (true);

drop policy if exists "Users can read own ai_conversations" on public.ai_conversations;
create policy "Users can read own ai_conversations"
  on public.ai_conversations for select to authenticated
  using (actor_user_id = auth.uid());

drop policy if exists "Users can read own ai_messages" on public.ai_messages;
create policy "Users can read own ai_messages"
  on public.ai_messages for select to authenticated
  using (
    exists (
      select 1 from public.ai_conversations c
      where c.id = ai_messages.conversation_id
        and c.actor_user_id = auth.uid()
    )
  );

drop policy if exists "Users can read own ai_tool_calls" on public.ai_tool_calls;
create policy "Users can read own ai_tool_calls"
  on public.ai_tool_calls for select to authenticated
  using (actor_user_id = auth.uid());

grant select, insert, update on public.ai_conversations to service_role;
grant select, insert on public.ai_messages to service_role;
grant select, insert on public.ai_tool_calls to service_role;

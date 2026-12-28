begin;
create table if not exists public.tutor_chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  messages jsonb not null check (jsonb_typeof(messages) = 'array' and jsonb_array_length(messages) <= 100),
  updated_at timestamptz not null default now()
);
create index if not exists tutor_chats_owner_updated_idx
  on public.tutor_chats (user_id, updated_at desc);
alter table public.tutor_chats enable row level security;
revoke all on public.tutor_chats from anon;
grant select, insert, update, delete on public.tutor_chats to authenticated;
drop policy if exists tutor_read_own on public.tutor_chats;
drop policy if exists tutor_insert_own on public.tutor_chats;
drop policy if exists tutor_update_own on public.tutor_chats;
drop policy if exists tutor_delete_own on public.tutor_chats;
create policy tutor_read_own on public.tutor_chats for select to authenticated
  using ((select auth.uid()) = user_id);
create policy tutor_insert_own on public.tutor_chats for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy tutor_update_own on public.tutor_chats for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy tutor_delete_own on public.tutor_chats for delete to authenticated
  using ((select auth.uid()) = user_id);
commit;

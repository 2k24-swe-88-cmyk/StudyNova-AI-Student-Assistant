-- Run in the Supabase SQL Editor for your own project.
create table if not exists public.student_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('task','note','card','focus')),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default now()
);
create index if not exists student_records_user_idx on public.student_records(user_id, kind);
alter table public.student_records enable row level security;

drop policy if exists "Read own records" on public.student_records;
create policy "Read own records" on public.student_records for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Create own records" on public.student_records;
create policy "Create own records" on public.student_records for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Update own records" on public.student_records;
create policy "Update own records" on public.student_records for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Delete own records" on public.student_records;
create policy "Delete own records" on public.student_records for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.student_records to authenticated;
revoke all on public.student_records from anon;

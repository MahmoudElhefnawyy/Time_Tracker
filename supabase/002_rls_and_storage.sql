-- Time Tracker Row Level Security & Storage Policies
-- Run this after 001_schema.sql in the Supabase SQL Editor.

-- ---------------------------------------------------------------------------
-- Role Helper Functions
-- ---------------------------------------------------------------------------

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    nullif(auth.jwt() -> 'app_metadata' ->> 'role', ''),
    (select role from public.profiles where id = auth.uid()),
    'employee'
  );
$$;

create or replace function public.is_admin_or_manager()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_user_role() in ('admin', 'manager');
$$;

-- ---------------------------------------------------------------------------
-- Enable RLS
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.shifts enable row level security;
alter table public.time_entries enable row level security;
alter table public.breaks enable row level security;
alter table public.break_rules enable row level security;

-- ---------------------------------------------------------------------------
-- Profiles Policies
-- ---------------------------------------------------------------------------

drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  using (id = auth.uid() or public.is_admin_or_manager());

drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin"
  on public.profiles for update
  using (id = auth.uid() or public.is_admin_or_manager())
  with check (
    public.is_admin_or_manager()
    or (
      id = auth.uid()
      and role = (select p.role from public.profiles p where p.id = auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- Shifts Policies
-- ---------------------------------------------------------------------------

drop policy if exists "shifts_select_own_or_admin" on public.shifts;
create policy "shifts_select_own_or_admin"
  on public.shifts for select
  using (user_id = auth.uid() or public.is_admin_or_manager());

drop policy if exists "shifts_insert_admin" on public.shifts;
create policy "shifts_insert_admin"
  on public.shifts for insert
  with check (public.is_admin_or_manager());

drop policy if exists "shifts_update_admin" on public.shifts;
create policy "shifts_update_admin"
  on public.shifts for update
  using (public.is_admin_or_manager())
  with check (public.is_admin_or_manager());

drop policy if exists "shifts_delete_admin" on public.shifts;
create policy "shifts_delete_admin"
  on public.shifts for delete
  using (public.is_admin_or_manager());

-- ---------------------------------------------------------------------------
-- Time Entries Policies
-- ---------------------------------------------------------------------------

drop policy if exists "time_entries_select_own_or_admin" on public.time_entries;
create policy "time_entries_select_own_or_admin"
  on public.time_entries for select
  using (user_id = auth.uid() or public.is_admin_or_manager());

drop policy if exists "time_entries_insert_own_or_admin" on public.time_entries;
create policy "time_entries_insert_own_or_admin"
  on public.time_entries for insert
  with check (user_id = auth.uid() or public.is_admin_or_manager());

drop policy if exists "time_entries_update_own_or_admin" on public.time_entries;
create policy "time_entries_update_own_or_admin"
  on public.time_entries for update
  using (user_id = auth.uid() or public.is_admin_or_manager())
  with check (
    public.is_admin_or_manager()
    or (
      user_id = auth.uid()
      and status = 'pending'
      and corrected_by is null
    )
  );

drop policy if exists "time_entries_delete_admin" on public.time_entries;
create policy "time_entries_delete_admin"
  on public.time_entries for delete
  using (public.is_admin_or_manager());

-- ---------------------------------------------------------------------------
-- Breaks Policies
-- ---------------------------------------------------------------------------

drop policy if exists "breaks_select_own_or_admin" on public.breaks;
create policy "breaks_select_own_or_admin"
  on public.breaks for select
  using (
    public.is_admin_or_manager()
    or exists (
      select 1 from public.time_entries te
      where te.id = breaks.time_entry_id and te.user_id = auth.uid()
    )
  );

drop policy if exists "breaks_insert_own_or_admin" on public.breaks;
create policy "breaks_insert_own_or_admin"
  on public.breaks for insert
  with check (
    public.is_admin_or_manager()
    or exists (
      select 1 from public.time_entries te
      where te.id = breaks.time_entry_id and te.user_id = auth.uid() and te.clock_out is null
    )
  );

drop policy if exists "breaks_update_own_or_admin" on public.breaks;
create policy "breaks_update_own_or_admin"
  on public.breaks for update
  using (
    public.is_admin_or_manager()
    or exists (
      select 1 from public.time_entries te
      where te.id = breaks.time_entry_id and te.user_id = auth.uid()
    )
  )
  with check (
    public.is_admin_or_manager()
    or exists (
      select 1 from public.time_entries te
      where te.id = breaks.time_entry_id and te.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- Break Rules Policies
-- ---------------------------------------------------------------------------

drop policy if exists "break_rules_select_authenticated" on public.break_rules;
create policy "break_rules_select_authenticated"
  on public.break_rules for select
  using (auth.uid() is not null);

drop policy if exists "break_rules_manage_admin" on public.break_rules;
create policy "break_rules_manage_admin"
  on public.break_rules for all
  using (public.is_admin_or_manager())
  with check (public.is_admin_or_manager());

-- ---------------------------------------------------------------------------
-- Storage Buckets & Policies
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('exports', 'exports', false)
on conflict (id) do nothing;

drop policy if exists "avatars_public_read" on storage.objects;
drop policy if exists "avatars_owner_or_admin_select" on storage.objects;
create policy "avatars_owner_or_admin_select"
  on storage.objects for select
  using (
    bucket_id = 'avatars'
    and (
      public.is_admin_or_manager()
      or (auth.uid() is not null and (storage.foldername(name))[1] = auth.uid()::text)
    )
  );

drop policy if exists "avatars_user_upload" on storage.objects;
create policy "avatars_user_upload"
  on storage.objects for insert
  with check (
    bucket_id = 'avatars'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_user_update" on storage.objects;
create policy "avatars_user_update"
  on storage.objects for update
  using (
    bucket_id = 'avatars'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_user_delete" on storage.objects;
create policy "avatars_user_delete"
  on storage.objects for delete
  using (
    bucket_id = 'avatars'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "exports_admin_only" on storage.objects;
create policy "exports_admin_only"
  on storage.objects for all
  using (bucket_id = 'exports' and public.is_admin_or_manager())
  with check (bucket_id = 'exports' and public.is_admin_or_manager());

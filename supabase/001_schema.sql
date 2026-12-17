-- Time Tracker Schema (Supabase / PostgreSQL)
-- Run this in the Supabase SQL Editor first.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null,
  role text not null default 'employee' check (role in ('employee', 'admin', 'manager')),
  weekly_target_hours numeric(5,2) not null default 40.00 check (weekly_target_hours > 0 and weekly_target_hours <= 168),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.shifts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  planned_start timestamptz not null,
  planned_end timestamptz not null,
  location text not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'cancelled')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shifts_time_order check (planned_end > planned_start)
);

create index if not exists idx_shifts_user_start on public.shifts (user_id, planned_start);
create index if not exists idx_shifts_start on public.shifts (planned_start);

create table if not exists public.time_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  shift_id uuid references public.shifts(id) on delete set null,
  clock_in timestamptz not null,
  clock_out timestamptz,
  status text not null default 'pending' check (status in ('pending', 'approved', 'corrected')),
  corrected_by uuid references public.profiles(id) on delete set null,
  correction_note text,
  break_rule_met boolean not null default true,
  break_warning text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint time_entries_clock_order check (clock_out is null or clock_out >= clock_in)
);

create index if not exists idx_time_entries_user_clock_in on public.time_entries (user_id, clock_in desc);
create index if not exists idx_time_entries_status on public.time_entries (status);
create unique index if not exists idx_time_entries_one_open_per_user
  on public.time_entries (user_id)
  where (clock_out is null);

create table if not exists public.breaks (
  id uuid primary key default gen_random_uuid(),
  time_entry_id uuid not null references public.time_entries(id) on delete cascade,
  start_at timestamptz not null,
  end_at timestamptz,
  created_at timestamptz not null default now(),
  constraint breaks_time_order check (end_at is null or end_at >= start_at)
);

create index if not exists idx_breaks_time_entry_id on public.breaks (time_entry_id);
create unique index if not exists idx_breaks_one_open_per_entry
  on public.breaks (time_entry_id)
  where (end_at is null);

create table if not exists public.break_rules (
  id uuid primary key default gen_random_uuid(),
  min_work_minutes integer not null check (min_work_minutes > 0),
  required_break_minutes integer not null check (required_break_minutes >= 0),
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Default break rule: 30 minutes required after 6 hours (360 minutes)
insert into public.break_rules (min_work_minutes, required_break_minutes, description, is_active)
select 360, 30, '30 min break required after 6 hours of work', true
where not exists (
  select 1 from public.break_rules where min_work_minutes = 360 and required_break_minutes = 30
);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_shifts_updated_at on public.shifts;
create trigger trg_shifts_updated_at
  before update on public.shifts
  for each row execute function public.set_updated_at();

drop trigger if exists trg_time_entries_updated_at on public.time_entries;
create trigger trg_time_entries_updated_at
  before update on public.time_entries
  for each row execute function public.set_updated_at();

-- Auto-create profile when a user signs up via Supabase Auth.
-- Role always defaults to 'employee' to prevent privilege escalation on public signups.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, email, role)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1)),
    coalesce(new.email, ''),
    'employee'
  )
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep JWT app_metadata.role synchronized with profiles.role
create or replace function public.sync_profile_role_to_auth()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', new.role)
  where id = new.id;
  return new;
end;
$$;

drop trigger if exists trg_sync_profile_role on public.profiles;
create trigger trg_sync_profile_role
  after insert or update of role on public.profiles
  for each row execute function public.sync_profile_role_to_auth();

-- ---------------------------------------------------------------------------
-- Supabase Realtime publication
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.time_entries;
    exception when duplicate_object then
      null;
    end;
    begin
      alter publication supabase_realtime add table public.breaks;
    exception when duplicate_object then
      null;
    end;
  end if;
end $$;

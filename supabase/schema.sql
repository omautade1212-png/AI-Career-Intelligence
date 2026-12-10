-- AI Career Intelligence Platform — Supabase Database Schema
-- Run this script once in your Supabase Dashboard -> SQL Editor
-- Project ID: asavoeghcqveqmaxzgqv

create extension if not exists pgcrypto;

-- 1. User Profiles Table (one row per registered user, updated on every sign-in / entry)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  email text not null,
  sign_in_count integer not null default 1,
  last_sign_in_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users can view their own profile" on public.profiles;
create policy "Users can view their own profile"
  on public.profiles
  for select
  using (auth.uid() = id);

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
  on public.profiles
  for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles
  for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 2. Sign-In & Website Entry Log Table (records every sign-up, sign-in, and active website entry)
create table if not exists public.user_sign_ins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  full_name text not null,
  email text not null,
  event_type text not null default 'sign_in' check (event_type in ('sign_up', 'sign_in', 'website_entry')),
  user_agent text,
  entered_at timestamptz not null default now()
);

create index if not exists idx_user_sign_ins_user_entered_at
  on public.user_sign_ins (user_id, entered_at desc);

alter table public.user_sign_ins enable row level security;

drop policy if exists "Users can view their own sign-in history" on public.user_sign_ins;
create policy "Users can view their own sign-in history"
  on public.user_sign_ins
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can record their own sign-in events" on public.user_sign_ins;
create policy "Users can record their own sign-in events"
  on public.user_sign_ins
  for insert
  with check (auth.uid() = user_id);

-- 3. Resume Analysis Reports Table (persists user analysis history in Supabase)
create table if not exists public.resume_analyses (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  resume_file_name text not null,
  resume_source text not null check (resume_source in ('upload', 'pasted')),
  target_job_title text not null,
  company_name text not null default '',
  resume_readiness_score integer not null,
  job_match_score integer not null,
  report_data jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_resume_analyses_user_created_at
  on public.resume_analyses (user_id, created_at desc);

alter table public.resume_analyses enable row level security;

drop policy if exists "Users can view their own resume analyses" on public.resume_analyses;
create policy "Users can view their own resume analyses"
  on public.resume_analyses
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can save their own resume analyses" on public.resume_analyses;
create policy "Users can save their own resume analyses"
  on public.resume_analyses
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own resume analyses" on public.resume_analyses;
create policy "Users can update their own resume analyses"
  on public.resume_analyses
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own resume analyses" on public.resume_analyses;
create policy "Users can delete their own resume analyses"
  on public.resume_analyses
  for delete
  using (auth.uid() = user_id);

-- 4. Automatic Profile Creation Trigger on Auth Sign-Up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_full_name text;
begin
  v_email := coalesce(new.email, '');
  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(v_email, '@', 1), ''),
    'User'
  );

  insert into public.profiles (id, full_name, email, sign_in_count, last_sign_in_at, created_at, updated_at)
  values (new.id, v_full_name, v_email, 1, now(), now(), now())
  on conflict (id) do update
    set full_name = excluded.full_name,
        email = excluded.email,
        updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

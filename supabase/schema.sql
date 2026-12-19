-- Year-in-Review Analyst — Supabase PostgreSQL Schema
-- Run this script in your Supabase Dashboard: SQL Editor -> New query -> Run

create extension if not exists "pgcrypto";

-- 1. User profiles (synced automatically from auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = case
          when excluded.full_name <> '' then excluded.full_name
          else public.profiles.full_name
        end,
        updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Journal / calendar / expense / project entries
create table if not exists public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_code text not null,
  entry_date text not null default '',
  source text not null default 'pasted.txt',
  content text not null,
  is_private boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint entries_user_code_unique unique (user_id, entry_code)
);

create index if not exists idx_entries_user_id on public.entries (user_id);
create index if not exists idx_entries_user_date on public.entries (user_id, entry_date);

-- 3. Year-in-review AI analyses (latest row per user)
create table if not exists public.analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  summary text not null default '',
  limits text not null default '',
  items jsonb not null default '[]'::jsonb,
  months jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_analyses_user_created on public.analyses (user_id, created_at desc);

-- 4. Multi-turn Q&A chat history
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  evidence jsonb not null default '[]'::jsonb,
  evidence_strength text check (evidence_strength in ('strong', 'partial', 'thin') or evidence_strength is null),
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_user_created on public.chat_messages (user_id, created_at asc);

-- 5. Year-ahead plans
create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  goals jsonb not null default '[]'::jsonb,
  start_items jsonb not null default '[]'::jsonb,
  stop_items jsonb not null default '[]'::jsonb,
  keep_items jsonb not null default '[]'::jsonb,
  risks jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_plans_user_created on public.plans (user_id, created_at desc);

-- 6. Shareable stories (generated strictly from non-private entries)
create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  markdown text not null default '',
  used_entry_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_stories_user_created on public.stories (user_id, created_at desc);

-- 7. User UI theme preferences
create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  season_theme text not null default 'spring' check (season_theme in ('spring', 'summer', 'autumn', 'winter')),
  anime_style text not null default 'shojo' check (anime_style in ('off', 'shojo', 'shonen', 'neon')),
  dark_mode boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Updated-at helper trigger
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
create trigger trg_profiles_updated_at before update on public.profiles
  for each row execute procedure public.set_updated_at();

drop trigger if exists trg_entries_updated_at on public.entries;
create trigger trg_entries_updated_at before update on public.entries
  for each row execute procedure public.set_updated_at();

drop trigger if exists trg_analyses_updated_at on public.analyses;
create trigger trg_analyses_updated_at before update on public.analyses
  for each row execute procedure public.set_updated_at();

drop trigger if exists trg_plans_updated_at on public.plans;
create trigger trg_plans_updated_at before update on public.plans
  for each row execute procedure public.set_updated_at();

drop trigger if exists trg_stories_updated_at on public.stories;
create trigger trg_stories_updated_at before update on public.stories
  for each row execute procedure public.set_updated_at();

drop trigger if exists trg_preferences_updated_at on public.user_preferences;
create trigger trg_preferences_updated_at before update on public.user_preferences
  for each row execute procedure public.set_updated_at();

-- Row Level Security (strict per-user isolation)
alter table public.profiles enable row level security;
alter table public.entries enable row level security;
alter table public.analyses enable row level security;
alter table public.chat_messages enable row level security;
alter table public.plans enable row level security;
alter table public.stories enable row level security;
alter table public.user_preferences enable row level security;

-- Profiles policies
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select using (auth.uid() = id);
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles for insert with check (auth.uid() = id);
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- Entries policies
drop policy if exists "entries_select_own" on public.entries;
create policy "entries_select_own" on public.entries for select using (auth.uid() = user_id);
drop policy if exists "entries_insert_own" on public.entries;
create policy "entries_insert_own" on public.entries for insert with check (auth.uid() = user_id);
drop policy if exists "entries_update_own" on public.entries;
create policy "entries_update_own" on public.entries for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "entries_delete_own" on public.entries;
create policy "entries_delete_own" on public.entries for delete using (auth.uid() = user_id);

-- Analyses policies
drop policy if exists "analyses_select_own" on public.analyses;
create policy "analyses_select_own" on public.analyses for select using (auth.uid() = user_id);
drop policy if exists "analyses_insert_own" on public.analyses;
create policy "analyses_insert_own" on public.analyses for insert with check (auth.uid() = user_id);
drop policy if exists "analyses_update_own" on public.analyses;
create policy "analyses_update_own" on public.analyses for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "analyses_delete_own" on public.analyses;
create policy "analyses_delete_own" on public.analyses for delete using (auth.uid() = user_id);

-- Chat messages policies
drop policy if exists "chat_select_own" on public.chat_messages;
create policy "chat_select_own" on public.chat_messages for select using (auth.uid() = user_id);
drop policy if exists "chat_insert_own" on public.chat_messages;
create policy "chat_insert_own" on public.chat_messages for insert with check (auth.uid() = user_id);
drop policy if exists "chat_delete_own" on public.chat_messages;
create policy "chat_delete_own" on public.chat_messages for delete using (auth.uid() = user_id);

-- Plans policies
drop policy if exists "plans_select_own" on public.plans;
create policy "plans_select_own" on public.plans for select using (auth.uid() = user_id);
drop policy if exists "plans_insert_own" on public.plans;
create policy "plans_insert_own" on public.plans for insert with check (auth.uid() = user_id);
drop policy if exists "plans_update_own" on public.plans;
create policy "plans_update_own" on public.plans for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "plans_delete_own" on public.plans;
create policy "plans_delete_own" on public.plans for delete using (auth.uid() = user_id);

-- Stories policies
drop policy if exists "stories_select_own" on public.stories;
create policy "stories_select_own" on public.stories for select using (auth.uid() = user_id);
drop policy if exists "stories_insert_own" on public.stories;
create policy "stories_insert_own" on public.stories for insert with check (auth.uid() = user_id);
drop policy if exists "stories_update_own" on public.stories;
create policy "stories_update_own" on public.stories for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "stories_delete_own" on public.stories;
create policy "stories_delete_own" on public.stories for delete using (auth.uid() = user_id);

-- User preferences policies
drop policy if exists "prefs_select_own" on public.user_preferences;
create policy "prefs_select_own" on public.user_preferences for select using (auth.uid() = user_id);
drop policy if exists "prefs_insert_own" on public.user_preferences;
create policy "prefs_insert_own" on public.user_preferences for insert with check (auth.uid() = user_id);
drop policy if exists "prefs_update_own" on public.user_preferences;
create policy "prefs_update_own" on public.user_preferences for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

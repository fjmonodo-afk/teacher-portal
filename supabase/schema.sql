-- =====================================================================
-- ПОРТАЛ УЧИТЕЛЯ v21 — СХЕМА БАЗЫ ДАННЫХ SUPABASE (PostgreSQL + RLS)
-- Выполните целиком в Supabase Dashboard -> SQL Editor -> New Query
-- =====================================================================

-- 1. Профиль педагога и настройки школы / четвертей
create table if not exists public.teacher_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default 'Учитель',
  short_name text not null default 'Педагог',
  school_name text not null default 'Общеобразовательная школа',
  city text not null default '',
  academic_year text not null default '2026–2027',
  subjects jsonb not null default '["Русский язык","Русская литература","Чтение и развитие речи"]'::jsonb,
  quarters jsonb not null default '{"1":["2026-09-01","2026-10-25"],"2":["2026-11-02","2026-12-27"],"3":["2027-01-11","2027-03-20"],"4":["2027-03-29","2027-05-26"]}'::jsonb,
  onboarding_done boolean not null default false,
  updated_at timestamptz not null default now()
);

-- 2. Рабочее пространство учителя (расписание, списки классов, КТП, материалы, заметки, память ИИ)
create table if not exists public.portal_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state_json jsonb not null default '{}'::jsonb,
  revision bigint not null default 1,
  updated_at timestamptz not null default now()
);

-- 3. Точечные записи электронного журнала (по одному уроку/дате — без перезаписи всей базы!)
create table if not exists public.journal_entries (
  user_id uuid not null references auth.users(id) on delete cascade,
  journal_key text not null,
  records jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, journal_key)
);

create index if not exists idx_journal_entries_user_updated
  on public.journal_entries (user_id, updated_at desc);

-- 4. Учёт дневных лимитов ИИ-методиста (управляется Edge Function)
create table if not exists public.ai_usage_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null default current_date,
  request_count integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, usage_date)
);

-- Автообновление поля updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_teacher_profiles_updated_at on public.teacher_profiles;
create trigger trg_teacher_profiles_updated_at
  before update on public.teacher_profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_portal_workspaces_updated_at on public.portal_workspaces;
create trigger trg_portal_workspaces_updated_at
  before update on public.portal_workspaces
  for each row execute function public.set_updated_at();

drop trigger if exists trg_journal_entries_updated_at on public.journal_entries;
create trigger trg_journal_entries_updated_at
  before update on public.journal_entries
  for each row execute function public.set_updated_at();

drop trigger if exists trg_ai_usage_daily_updated_at on public.ai_usage_daily;
create trigger trg_ai_usage_daily_updated_at
  before update on public.ai_usage_daily
  for each row execute function public.set_updated_at();

-- =====================================================================
-- ROW LEVEL SECURITY (RLS): КАЖДЫЙ УЧИТЕЛЬ ВИДИТ И МЕНЯЕТ ТОЛЬКО СВОЁ
-- =====================================================================
alter table public.teacher_profiles enable row level security;
alter table public.portal_workspaces enable row level security;
alter table public.journal_entries enable row level security;
alter table public.ai_usage_daily enable row level security;

-- teacher_profiles
drop policy if exists "teacher_profiles_own_all" on public.teacher_profiles;
create policy "teacher_profiles_own_all"
  on public.teacher_profiles
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- portal_workspaces
drop policy if exists "portal_workspaces_own_all" on public.portal_workspaces;
create policy "portal_workspaces_own_all"
  on public.portal_workspaces
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- journal_entries
drop policy if exists "journal_entries_own_all" on public.journal_entries;
create policy "journal_entries_own_all"
  on public.journal_entries
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ai_usage_daily (пользователь может только смотреть свой остаток, изменяет только Edge Function через service_role)
drop policy if exists "ai_usage_daily_own_select" on public.ai_usage_daily;
create policy "ai_usage_daily_own_select"
  on public.ai_usage_daily
  for select
  to authenticated
  using (auth.uid() = user_id);

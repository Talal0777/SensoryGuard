-- SensoryGuard database, part 1 of 4: tables.
--
--   profiles          one row per parent account
--   children          child profiles and the parent's controls
--   devices           a child's linked phone (at most one per child)
--   pairing_codes     the current code for a child (at most one per child)
--   daily_reports     Shorts counts and screen time, per child and day
--   daily_app_usage   most-used apps, per child and day
--
-- Deleting a row deletes everything below it, so removing a parent's account
-- leaves nothing behind.
--
-- Every table has row level security switched on here and no access at all.
-- Part 2 opens only what the app needs.

begin;

-- Helpers and internal tables. The Data API does not expose this schema.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 100),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- children
create table public.children (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.profiles (id) on delete cascade,
  name text not null
    check (char_length(name) <= 40 and char_length(btrim(name)) >= 1),
  -- The parent's controls for this child's phone.
  demo_mode boolean not null default false,
  daily_limit integer not null default 0          -- Shorts per day, 0 = no limit
    check (daily_limit between 0 and 1000),
  screen_time_limit integer not null default 0    -- minutes per day, 0 = no limit
    check (screen_time_limit between 0 and 1440),
  created_at timestamptz not null default now()
);

create index children_parent_idx on public.children (parent_id, created_at);

-- ----------------------------------------------------------------- devices
-- The id is the phone's own anonymous sign-in, so a phone has one link at most.
create table public.devices (
  id uuid primary key references auth.users (id) on delete cascade,
  child_id uuid not null unique references public.children (id) on delete cascade,
  model text not null check (char_length(model) between 1 and 80),
  paired_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  -- Reported by the phone; null until its first report.
  protection_on boolean,
  protection_changed_at timestamptz,
  uninstall_protection_on boolean,
  usage_access_on boolean,
  -- The last batch of counts that was added, so a repeat is not added twice.
  last_batch_id uuid
);

-- ----------------------------------------------------------- pairing codes
create table public.pairing_codes (
  code text primary key check (code ~ '^[A-HJKMNP-Z2-9]{6}$'),
  -- Unique: a new code always replaces the child's old one.
  child_id uuid not null unique references public.children (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  check (expires_at > created_at)
);

-- ----------------------------------------------------------- daily reports
create table public.daily_reports (
  child_id uuid not null references public.children (id) on delete cascade,
  day date not null,                              -- the date on the child's phone
  seen integer not null default 0 check (seen >= 0),
  hidden integer not null default 0 check (hidden >= 0),
  screen_time_ms integer not null default 0
    check (screen_time_ms between 0 and 86400000),
  updated_at timestamptz not null default now(),
  primary key (child_id, day)
);

create table public.daily_app_usage (
  child_id uuid not null,
  day date not null,
  package_name text not null check (char_length(package_name) between 1 and 255),
  app_name text not null check (char_length(app_name) between 1 and 100),
  used_ms integer not null check (used_ms between 0 and 86400000),
  primary key (child_id, day, package_name),
  foreign key (child_id, day)
    references public.daily_reports (child_id, day) on delete cascade
);

-- ----------------------------------------------- wrong pairing code guesses
create table private.pairing_attempts (
  device_id uuid primary key references auth.users (id) on delete cascade,
  window_started_at timestamptz not null default now(),
  failures integer not null default 0
);

-- ------------------------------------------------- closed until part 2 runs
alter table public.profiles enable row level security;
alter table public.children enable row level security;
alter table public.devices enable row level security;
alter table public.pairing_codes enable row level security;
alter table public.daily_reports enable row level security;
alter table public.daily_app_usage enable row level security;
alter table private.pairing_attempts enable row level security;

revoke all on
  public.profiles, public.children, public.devices, public.pairing_codes,
  public.daily_reports, public.daily_app_usage, private.pairing_attempts
  from public, anon, authenticated;

commit;

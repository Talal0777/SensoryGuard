-- SensoryGuard database, part 6: child mode on the parent's own phone.
--
-- A parent can hand their own phone to a child for a while. That phone is a
-- "shared phone". It is not the child's linked phone: "devices" and its rule
-- of one phone per child stay as they are.
--
--   shared_phones         a parent's own phone that can be given to a child
--   child_mode_sessions   each time it was given: to whom, from when to when
--   child_mode_days       Shorts counts and screen time, per session and day
--   child_mode_apps       most-used apps, per session and day
--
-- For the parent's app:
--   issue_shared_phone_code()              a one-time code for its own phone
--   remove_shared_phone(phone id)          stops a phone from reporting
-- For the protection service on that phone:
--   register_shared_phone(code, model)     makes it a shared phone
--   sync_shared_phone(...)                 reports sessions, reads the controls
--
-- The service never gets the parent's sign-in. It has its own anonymous one,
-- which can do nothing but report for the children of this parent.

begin;

-- ------------------------------------------------------------------ tables

-- The id is the phone's own anonymous sign-in, as in "devices".
create table public.shared_phones (
  id uuid primary key references auth.users (id) on delete cascade,
  parent_id uuid not null references public.profiles (id) on delete cascade,
  model text not null check (char_length(model) between 1 and 80),
  registered_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  -- Reported by the phone; null until its first report.
  protection_on boolean,
  protection_changed_at timestamptz
);

create index shared_phones_parent_idx on public.shared_phones (parent_id);

-- The phone makes the id, so a session can start and end without internet.
create table public.child_mode_sessions (
  id uuid primary key,
  child_id uuid not null references public.children (id) on delete cascade,
  -- Not a foreign key on purpose: like the reports of a linked phone, the
  -- history stays when the phone is removed.
  phone_id uuid not null,
  phone_model text not null check (char_length(phone_model) between 1 and 80),
  started_at timestamptz not null,                -- by the phone's clock
  ended_at timestamptz check (ended_at >= started_at),    -- null while running
  -- How long SensoryGuard was switched off or stopped during the session.
  unprotected_ms bigint not null default 0 check (unprotected_ms >= 0),
  -- The latest batches of counts that were added, newest first, so a repeat is
  -- not added twice, even one that was held up and arrives after newer ones.
  recent_batch_ids uuid[] not null
);

-- For "sessions of this child since ...", running ones included.
create index child_mode_sessions_child_idx
  on public.child_mode_sessions (child_id, ended_at);

-- A phone is with one child at a time.
create unique index child_mode_sessions_running_idx
  on public.child_mode_sessions (phone_id) where ended_at is null;

create table public.child_mode_days (
  session_id uuid not null
    references public.child_mode_sessions (id) on delete cascade,
  day date not null,                              -- the date on the phone
  seen integer not null default 0 check (seen >= 0),
  hidden integer not null default 0 check (hidden >= 0),
  screen_time_ms integer not null default 0
    check (screen_time_ms between 0 and 86400000),
  updated_at timestamptz not null default now(),
  primary key (session_id, day)
);

create table public.child_mode_apps (
  session_id uuid not null,
  day date not null,
  package_name text not null check (char_length(package_name) between 1 and 255),
  app_name text not null check (char_length(app_name) between 1 and 100),
  used_ms integer not null check (used_ms between 0 and 86400000),
  primary key (session_id, day, package_name),
  foreign key (session_id, day)
    references public.child_mode_days (session_id, day) on delete cascade
);

-- The current code of a parent (at most one). The app hands it straight to
-- the service on the same phone and nobody types it, so it is a random UUID:
-- far too long to guess, and never mixed up with a child's pairing code.
create table private.shared_phone_codes (
  parent_id uuid primary key references public.profiles (id) on delete cascade,
  code uuid not null unique default gen_random_uuid(),
  expires_at timestamptz not null,
  used_at timestamptz
);

-- ------------------------------------------------- who may read which rows
-- Parents read their own family. Nobody writes: only the functions below do.
alter table public.shared_phones enable row level security;
alter table public.child_mode_sessions enable row level security;
alter table public.child_mode_days enable row level security;
alter table public.child_mode_apps enable row level security;
alter table private.shared_phone_codes enable row level security;

revoke all on
  public.shared_phones, public.child_mode_sessions, public.child_mode_days,
  public.child_mode_apps, private.shared_phone_codes
  from public, anon, authenticated;

grant select on public.shared_phones to authenticated;
grant select (
    id, child_id, phone_id, phone_model, started_at, ended_at, unprotected_ms
  ) on public.child_mode_sessions to authenticated;
grant select on public.child_mode_days to authenticated;
grant select on public.child_mode_apps to authenticated;

create policy "Parents read their own shared phones"
  on public.shared_phones for select to authenticated
  using (parent_id = (select auth.uid()));

create policy "Parents read their children's sessions"
  on public.child_mode_sessions for select to authenticated
  using (child_id in (
    select c.id from public.children c where c.parent_id = (select auth.uid())
  ));

create policy "Parents read their children's session reports"
  on public.child_mode_days for select to authenticated
  using (session_id in (
    select s.id
    from public.child_mode_sessions s
    join public.children c on c.id = s.child_id
    where c.parent_id = (select auth.uid())
  ));

create policy "Parents read their children's session app usage"
  on public.child_mode_apps for select to authenticated
  using (session_id in (
    select s.id
    from public.child_mode_sessions s
    join public.children c on c.id = s.child_id
    where c.parent_id = (select auth.uid())
  ));

-- --------------------------------------------- when a shared phone goes away

-- No phone, no running session: it ends when the phone was last heard from.
create function private.end_session_of_removed_phone() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.child_mode_sessions
  set ended_at = greatest(started_at, old.last_seen_at)
  where phone_id = old.id and ended_at is null;
  return null;
end;
$$;

create trigger end_session_of_removed_phone
  after delete on public.shared_phones
  for each row execute function private.end_session_of_removed_phone();

-- A phone that becomes a child's own phone is no longer a shared phone.
create function private.stop_sharing_linked_phone() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- "skip locked": an account that is being deleted removes the phone itself,
  -- and waiting for that here could block both.
  perform 1
  from public.shared_phones s
  join public.profiles p on p.id = s.parent_id
  where s.id = new.id
  for key share of p skip locked;
  if found then
    delete from public.shared_phones where id = new.id;
  end if;
  return null;
end;
$$;

create trigger stop_sharing_linked_phone
  after insert on public.devices
  for each row execute function private.stop_sharing_linked_phone();

-- ------------------------------------------------------- one limit, all phones

-- What a child used on all phones except the one that asks:
-- [{"day": "2026-12-31", "seen": 3, "hidden": 1, "screen_time_ms": 60000}]
--
-- A day is the date on the phone, and the server does not know which date that
-- is. So this returns the days around now, and the phone picks its own today.
create function private.use_on_other_phones(p_child_id uuid, p_phone_id uuid)
returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'day', total.day,
        'seen', total.seen,
        'hidden', total.hidden,
        'screen_time_ms', total.screen_time_ms
      )
      order by total.day
    ),
    '[]'::jsonb
  )
  from (
    select
      used.day,
      sum(used.seen) as seen,
      sum(used.hidden) as hidden,
      sum(used.screen_time_ms) as screen_time_ms
    from (
      -- The child's own phone, unless that is the one asking.
      select r.day, r.seen, r.hidden, r.screen_time_ms
      from public.daily_reports r
      where r.child_id = p_child_id
        and not exists (
          select 1 from public.devices d
          where d.id = p_phone_id and d.child_id = p_child_id
        )
      union all
      -- Shared phones. Sessions that ended days ago cannot matter any more.
      select d.day, d.seen, d.hidden, d.screen_time_ms
      from public.child_mode_sessions s
      join public.child_mode_days d on d.session_id = s.id
      where s.child_id = p_child_id
        and s.phone_id <> p_phone_id
        and (s.ended_at is null or s.ended_at > now() - interval '4 days')
    ) used
    where used.day between current_date - 1 and current_date + 1
    group by used.day
  ) total;
$$;

-- What a shared phone needs to know, or {"registered": false}.
create function private.shared_phone_state(p_phone_id uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(
    (
      select jsonb_build_object(
        'registered', true,
        'children', coalesce(
          (
            select jsonb_agg(
              jsonb_build_object(
                'child_id', c.id,
                'child_name', c.name,
                'demo_mode', c.demo_mode,
                'daily_limit', c.daily_limit,
                'screen_time_limit', c.screen_time_limit,
                'other_phones', private.use_on_other_phones(c.id, p.id)
              )
              order by c.created_at, c.id
            )
            from public.children c
            where c.parent_id = p.parent_id
          ),
          '[]'::jsonb
        )
      )
      from public.shared_phones p
      where p.id = p_phone_id
    ),
    jsonb_build_object('registered', false)
  );
$$;

-- ------------------------------------------------- registering a shared phone
-- Lock order everywhere: parent, children (by id), phone, sessions, days.
-- Deleting an account or a child locks in the same order, so nothing blocks
-- each other. A report locks its children against every change ("no key
-- update"): PostgreSQL can lose a weaker lock on a row that the parent is
-- changing at that moment, and then the order would be broken.

-- Makes the code that the parent's app gives to the service on its own phone.
-- A new code replaces the old one.
create function public.issue_shared_phone_code() returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  lifetime constant interval := interval '5 minutes';
  uid constant uuid := private.require_parent();
  new_code uuid;
begin
  insert into public.profiles (id) values (uid) on conflict (id) do nothing;
  perform 1 from public.profiles where id = uid for no key update;

  insert into private.shared_phone_codes as c (parent_id, expires_at)
  values (uid, now() + lifetime)
  on conflict (parent_id) do update set
    code = excluded.code,
    expires_at = excluded.expires_at,
    used_at = null
  returning c.code into new_code;

  return jsonb_build_object(
    'code', new_code,
    -- A duration, so a wrong clock on the phone does not matter.
    'expires_in_ms', (extract(epoch from lifetime) * 1000)::integer
  );
end;
$$;

-- Makes this phone a shared phone of the parent who made the code. The answer
-- has a "status":
--   registered         done (also when the same phone asks again)
--   not_found, used, expired
--   already_linked     this is a child's own phone: unlink it first
-- A phone that was registered by another parent moves to this one. The app asks
-- only while child mode is off, so a session of this phone that still looks as
-- if it were running was lost on the phone: it ends when it was last heard from.
-- After a new installation the phone has a new sign-in and cannot be recognised.
create function public.register_shared_phone(p_code uuid, p_model text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  max_phones constant integer := 20;
  uid constant uuid := private.require_device();
  code_parent uuid;
  old_parent uuid;
  code_row private.shared_phone_codes;
begin
  -- Makes requests from the same phone wait for each other, also those to
  -- redeem_pairing_code(). It does not touch the count of wrong guesses.
  insert into private.pairing_attempts as a (device_id)
  values (uid)
  on conflict (device_id) do update set failures = a.failures;

  if exists (select 1 from public.devices where id = uid) then
    return jsonb_build_object('status', 'already_linked');
  end if;

  select parent_id into code_parent
  from private.shared_phone_codes where code = p_code;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  select parent_id into old_parent from public.shared_phones where id = uid;

  -- Lock the parents, then read the code again: it may have just changed.
  perform 1 from public.profiles
  where id in (code_parent, old_parent)
  order by id
  for key share;
  select * into code_row from private.shared_phone_codes
  where code = p_code
  for update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if exists (
    select 1 from public.shared_phones
    where id = uid and parent_id = code_row.parent_id
  ) then
    update private.shared_phone_codes
    set used_at = coalesce(used_at, now()) where code = p_code;
    update public.child_mode_sessions s
    set ended_at = greatest(s.started_at, p.last_seen_at)
    from public.shared_phones p
    where p.id = uid and s.phone_id = uid and s.ended_at is null;
    return jsonb_build_object('status', 'registered')
           || private.shared_phone_state(uid);
  end if;

  if code_row.used_at is not null then
    return jsonb_build_object('status', 'used');
  end if;
  if code_row.expires_at <= now() then
    return jsonb_build_object('status', 'expired');
  end if;

  update private.shared_phone_codes set used_at = now() where code = p_code;
  delete from public.shared_phones where id = uid;
  insert into public.shared_phones (id, parent_id, model)
  values (
    uid,
    code_row.parent_id,
    coalesce(nullif(left(btrim(p_model), 80), ''), 'Android phone')
  );

  -- Installing the app again makes a new phone each time. Beyond the limit,
  -- the phones not heard from for the longest time make room.
  delete from public.shared_phones
  where id in (
    select id from public.shared_phones
    where parent_id = code_row.parent_id and id <> uid
    order by last_seen_at desc, id
    offset max_phones - 1
  );

  return jsonb_build_object('status', 'registered')
         || private.shared_phone_state(uid);
end;
$$;

-- Stops a phone from reporting. Its running session ends; the history stays.
create function public.remove_shared_phone(p_phone_id uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid constant uuid := private.require_parent();
begin
  perform 1 from public.profiles where id = uid for key share;
  delete from public.shared_phones where id = p_phone_id and parent_id = uid;
end;
$$;

-- ------------------------------------------------- the shared phone's report

-- Saves one session that a shared phone sent. The caller has locked the
-- parent, the children and the phone. Returns null, or why it was refused:
--   child_not_found     not a child of this phone's parent, or just removed
--   session_conflict    the id belongs to another phone or another child
--   invalid             no id or start, an end before the start, or a time
--                       that cannot be right
--   too_many_sessions   more in one day than anybody can start by hand
create function private.save_child_mode_session(
  p_phone public.shared_phones,
  p_batch_id uuid,
  p_session_id uuid,
  p_child_id uuid,
  p_started_at timestamptz,
  p_ended_at timestamptz,
  p_unprotected_ms bigint,
  p_days jsonb
) returns text
language plpgsql volatile set search_path = ''
as $$
declare
  max_sessions_per_day constant integer := 200;
  max_recent_batches constant integer := 20;
  max_top_apps constant integer := 10;
  max_per_day constant integer := 100000;
  day_ms constant integer := 86400000;
  -- The same tolerance for a phone with a wrong clock as in sync_device().
  earliest constant timestamptz := now() - interval '40 days';
  latest constant timestamptz := now() + interval '1 day';
  days constant jsonb := case when jsonb_typeof(p_days) = 'array'
                              then p_days else '[]'::jsonb end;
  saved public.child_mode_sessions;
  session public.child_mode_sessions;
  counts_are_new boolean := true;
  longest_ms integer;
  first_day date;
  last_day date;
begin
  if not exists (
    select 1 from public.children
    where id = p_child_id and parent_id = p_phone.parent_id
  ) then
    return 'child_not_found';
  end if;
  if p_session_id is null or p_started_at is null or p_ended_at > latest then
    return 'invalid';
  end if;

  select * into saved from public.child_mode_sessions where id = p_session_id;
  if found then
    if saved.phone_id <> p_phone.id or saved.child_id <> p_child_id then
      return 'session_conflict';
    end if;
    counts_are_new := p_batch_id <> all (saved.recent_batch_ids);
  else
    if p_started_at not between earliest and latest then
      return 'invalid';
    end if;
    if max_sessions_per_day <= (
      select count(*) from public.child_mode_sessions
      where child_id = p_child_id
        and started_at > p_started_at - interval '1 day'
        and started_at < p_started_at + interval '1 day'
    ) then
      return 'too_many_sessions';
    end if;
  end if;
  if p_ended_at < coalesce(saved.started_at, p_started_at) then
    return 'invalid';
  end if;

  -- The phone is now in this session, so an earlier one cannot be running.
  if coalesce(saved.ended_at, p_ended_at) is null then
    update public.child_mode_sessions
    set ended_at = greatest(started_at, p_started_at)
    where phone_id = p_phone.id and ended_at is null and id <> p_session_id;
  end if;

  -- The child and the start never change, and the end only moves later.
  insert into public.child_mode_sessions as s (
    id, child_id, phone_id, phone_model, started_at, ended_at,
    unprotected_ms, recent_batch_ids
  )
  values (
    p_session_id, p_child_id, p_phone.id, p_phone.model, p_started_at,
    p_ended_at, greatest(coalesce(p_unprotected_ms, 0), 0), array[p_batch_id]
  )
  on conflict (id) do update set
    ended_at = greatest(s.ended_at, excluded.ended_at),
    unprotected_ms = greatest(s.unprotected_ms, excluded.unprotected_ms),
    recent_batch_ids = case
      when counts_are_new
      then (p_batch_id || s.recent_batch_ids)[1:max_recent_batches]
      else s.recent_batch_ids end
  where s.phone_id = excluded.phone_id and s.child_id = excluded.child_id
  returning * into session;
  if not found then
    return 'session_conflict';
  end if;

  -- Nobody can use a phone for longer than the session lasted.
  longest_ms := case
    when session.ended_at is null then day_ms
    else least(
      day_ms,
      extract(epoch from session.ended_at - session.started_at) * 1000
    )
  end;
  -- The date on the phone is at most one day away from the date in UTC.
  first_day := greatest(
    current_date - 40, (session.started_at at time zone 'utc')::date - 1
  );
  last_day := least(
    current_date + 1, (session.ended_at at time zone 'utc')::date + 1
  );

  insert into public.child_mode_days as d
    (session_id, day, seen, hidden, screen_time_ms)
  select
    session.id,
    x.day,
    case when counts_are_new
         then least(sum(greatest(coalesce(x.seen, 0), 0)), max_per_day)
         else 0 end,
    case when counts_are_new
         then least(sum(greatest(coalesce(x.hidden, 0), 0)), max_per_day)
         else 0 end,
    max(least(greatest(coalesce(x.total_ms, 0), 0), longest_ms))
  from jsonb_to_recordset(days)
    as x (day date, seen integer, hidden integer, total_ms bigint)
  where x.day between first_day and last_day
  group by x.day
  on conflict (session_id, day) do update set
    seen = least(d.seen + excluded.seen, max_per_day),
    hidden = least(d.hidden + excluded.hidden, max_per_day),
    screen_time_ms = greatest(d.screen_time_ms, excluded.screen_time_ms),
    updated_at = now();

  insert into public.child_mode_apps as u
    (session_id, day, package_name, app_name, used_ms)
  select distinct on (x.day, left(a.package, 255))
    session.id,
    x.day,
    left(a.package, 255),
    left(coalesce(nullif(btrim(a.name), ''), a.package), 100),
    least(greatest(coalesce(a.ms, 0), 0), longest_ms)
  from jsonb_to_recordset(days) as x (day date, apps jsonb)
  cross join lateral jsonb_to_recordset(
    case when jsonb_typeof(x.apps) = 'array' then x.apps else '[]'::jsonb end
  ) as a (package text, name text, ms bigint)
  where x.day between first_day and last_day
    and a.package <> ''
  order by x.day, left(a.package, 255), a.ms desc nulls last
  on conflict (session_id, day, package_name) do update set
    app_name = excluded.app_name,
    used_ms = greatest(u.used_ms, excluded.used_ms);

  delete from public.child_mode_apps u
  using (
    select
      a.day,
      a.package_name,
      row_number() over (
        partition by a.day order by a.used_ms desc, a.package_name
      ) as place
    from public.child_mode_apps a
    where a.session_id = session.id
  ) ranked
  where u.session_id = session.id
    and u.day = ranked.day
    and u.package_name = ranked.package_name
    and ranked.place > max_top_apps;

  return null;
end;
$$;

-- One call does everything a shared phone needs: records that it is active,
-- saves what it reports and returns the parent's controls for every child.
--
--   p_protection_on
--       null keeps the last reported value
--   p_batch_id, p_sessions
--       the sessions that changed, each one once:
--       [{"id": "...", "child_id": "...", "started_at": "...",
--         "ended_at": null, "unprotected_ms": 0,
--         "days": [{"day": "2026-12-31", "seen": 3, "hidden": 1,
--                   "total_ms": 1000,
--                   "apps": [{"package": "a.b", "name": "B", "ms": 900}]}]}]
--       "seen" and "hidden" are Shorts to ADD. As in sync_device(), the phone
--       repeats a batch with the same id until it gets an answer, and a repeat
--       is not added again.
--       "total_ms" and "ms" are totals for this session and day, and
--       "unprotected_ms" is one for the session. They only ever go up, so
--       sending them again changes nothing.
--
-- Returns {"registered": false} if the parent has removed this phone. Else
-- "children" has the controls and each child's use on other phones, and
-- "rejected" the sessions that were not saved, with the reason (see above).
-- Sending those again does not help. Days far from today or outside the
-- session are ignored.
create function public.sync_shared_phone(
  p_protection_on boolean default null,
  p_batch_id uuid default null,
  p_sessions jsonb default null
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid constant uuid := private.require_device();
  parent uuid;
  phone public.shared_phones;
  sent record;
  problem text;
  rejected jsonb := '[]'::jsonb;
begin
  if p_sessions is not null and p_batch_id is null then
    raise exception 'batch_id_required' using errcode = '22004';
  end if;

  select parent_id into parent from public.shared_phones where id = uid;
  if not found then
    return jsonb_build_object('registered', false);
  end if;
  perform 1 from public.profiles where id = parent for key share;
  perform 1 from public.children where parent_id = parent
  order by id
  for no key update;
  select * into phone from public.shared_phones
  where id = uid and parent_id = parent
  for no key update;
  if not found then
    return jsonb_build_object('registered', false);
  end if;

  update public.shared_phones set
    last_seen_at = now(),
    protection_changed_at = case
      when p_protection_on is not null and p_protection_on is distinct from protection_on
      then now() else protection_changed_at end,
    protection_on = coalesce(p_protection_on, protection_on)
  where id = uid;

  if p_sessions is not null then
    -- Oldest first, so one that ended is closed before the next one starts.
    for sent in
      select x.*
      from jsonb_to_recordset(p_sessions) as x (
        id uuid, child_id uuid, started_at timestamptz, ended_at timestamptz,
        unprotected_ms bigint, days jsonb
      )
      order by x.started_at, x.id
    loop
      problem := private.save_child_mode_session(
        phone, p_batch_id, sent.id, sent.child_id, sent.started_at,
        sent.ended_at, sent.unprotected_ms, sent.days
      );
      if problem is not null then
        rejected := rejected
                    || jsonb_build_object('id', sent.id, 'reason', problem);
      end if;
    end loop;
  end if;

  return private.shared_phone_state(uid)
         || jsonb_build_object('rejected', rejected);
end;
$$;

-- ------------------------------------------------- the linked phone's report

-- The same as in part 3, except for a stronger lock on the child (see "Lock
-- order" above) and the answer: it now also has "other_phones",
-- what the child used on shared phones (see use_on_other_phones above), so that
-- a daily limit counts for all phones together. Older apps ignore it.
create or replace function public.sync_device(
  p_protection_on boolean default null,
  p_uninstall_protection_on boolean default null,
  p_usage_access_on boolean default null,
  p_batch_id uuid default null,
  p_counts jsonb default null,
  p_screen_time jsonb default null
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  max_top_apps constant integer := 10;
  max_per_day constant integer := 100000;
  day_ms constant integer := 86400000;
  first_day constant date := current_date - 40;
  last_day constant date := current_date + 1;
  uid constant uuid := private.require_device();
  child uuid;
  previous_batch uuid;
begin
  if p_counts is not null and p_batch_id is null then
    raise exception 'batch_id_required' using errcode = '22004';
  end if;

  -- Lock the child before the phone's row, in the same order as removing a
  -- child does, so the two can never block each other.
  select c.id into child
  from public.devices d
  join public.children c on c.id = d.child_id
  where d.id = uid
  for no key update of c;
  if not found then
    return jsonb_build_object('linked', false);
  end if;

  select last_batch_id into previous_batch
  from public.devices where id = uid and child_id = child
  for no key update;
  if not found then
    return jsonb_build_object('linked', false);
  end if;

  update public.devices set
    last_seen_at = now(),
    protection_changed_at = case
      when p_protection_on is not null and p_protection_on is distinct from protection_on
      then now() else protection_changed_at end,
    protection_on = coalesce(p_protection_on, protection_on),
    uninstall_protection_on =
      coalesce(p_uninstall_protection_on, uninstall_protection_on),
    usage_access_on = coalesce(p_usage_access_on, usage_access_on),
    last_batch_id = case when p_counts is not null
                         then p_batch_id else last_batch_id end
  where id = uid;

  if p_counts is not null and p_batch_id is distinct from previous_batch then
    insert into public.daily_reports as r (child_id, day, seen, hidden)
    select
      child,
      x.day,
      least(sum(greatest(coalesce(x.seen, 0), 0)), max_per_day),
      least(sum(greatest(coalesce(x.hidden, 0), 0)), max_per_day)
    from jsonb_to_recordset(p_counts) as x (day date, seen integer, hidden integer)
    where x.day between first_day and last_day
    group by x.day
    on conflict (child_id, day) do update set
      seen = least(r.seen + excluded.seen, max_per_day),
      hidden = least(r.hidden + excluded.hidden, max_per_day),
      updated_at = now();
  end if;

  if p_screen_time is not null then
    insert into public.daily_reports as r (child_id, day, screen_time_ms)
    select
      child,
      x.day,
      max(least(greatest(coalesce(x.total_ms, 0), 0), day_ms))
    from jsonb_to_recordset(p_screen_time) as x (day date, total_ms bigint)
    where x.day between first_day and last_day
    group by x.day
    on conflict (child_id, day) do update set
      screen_time_ms = excluded.screen_time_ms,
      updated_at = now();

    delete from public.daily_app_usage u
    using jsonb_to_recordset(p_screen_time) as x (day date)
    where u.child_id = child and u.day = x.day
      and x.day between first_day and last_day;

    insert into public.daily_app_usage (child_id, day, package_name, app_name, used_ms)
    select child, ranked.day, ranked.package, ranked.name, ranked.ms
    from (
      select
        app.*,
        row_number() over (partition by app.day order by app.ms desc, app.package)
          as place
      from (
        select distinct on (x.day, left(a.package, 255))
          x.day,
          left(a.package, 255) as package,
          left(coalesce(nullif(btrim(a.name), ''), a.package), 100) as name,
          least(greatest(coalesce(a.ms, 0), 0), day_ms)::integer as ms
        from jsonb_to_recordset(p_screen_time) as x (day date, apps jsonb)
        cross join lateral jsonb_to_recordset(
          case when jsonb_typeof(x.apps) = 'array' then x.apps else '[]'::jsonb end
        ) as a (package text, name text, ms bigint)
        where x.day between first_day and last_day
          and a.package <> ''
        order by x.day, left(a.package, 255), a.ms desc nulls last
      ) app
    ) ranked
    where ranked.place <= max_top_apps;
  end if;

  return private.device_state(uid) || jsonb_build_object(
    'other_phones', private.use_on_other_phones(child, uid)
  );
end;
$$;

-- ------------------------------------------------------------ nightly cleanup

-- The same as in part 5, but registered shared phones are kept as well. They
-- may be given to a child only now and then.
create or replace function private.remove_idle_phones() returns bigint
language sql volatile set search_path = ''
as $$
  with removed as (
    delete from auth.users u
    where u.is_anonymous
      and u.created_at < now() - interval '30 days'
      and not exists (select 1 from public.devices d where d.id = u.id)
      and not exists (select 1 from public.shared_phones s where s.id = u.id)
      -- An unlinked phone that still has the app renews its sign-in.
      and not exists (
        select 1 from auth.sessions s
        where s.user_id = u.id
          and greatest(s.created_at, s.updated_at,
                       s.refreshed_at at time zone 'utc')
              > now() - interval '30 days'
      )
    returning 1
  )
  select count(*) from removed;
$$;

-- ------------------------------------------------------------- live updates
-- As in part 4: a message for what the parent should see at once, none for
-- "last seen" and screen time.

-- For the tables that have no child_id of their own.
create function private.announce_child_mode_change() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  changed_child uuid;
  parent uuid;
begin
  if tg_table_name = 'shared_phones' then
    parent := case when tg_op = 'DELETE' then old.parent_id else new.parent_id end;
  else
    select c.id, c.parent_id into changed_child, parent
    from public.child_mode_sessions s
    join public.children c on c.id = s.child_id
    where s.id = new.session_id;
  end if;

  if parent is not null then
    perform realtime.send(
      jsonb_build_object('table', tg_table_name, 'child_id', changed_child),
      'family_changed',
      'family:' || parent::text,
      true
    );
  end if;
  return null;
end;
$$;

create trigger announce_shared_phone_added_or_removed
  after insert or delete on public.shared_phones
  for each row execute function private.announce_child_mode_change();

create trigger announce_shared_phone_status_changed
  after update on public.shared_phones
  for each row when (old.protection_on is distinct from new.protection_on)
  execute function private.announce_child_mode_change();

create trigger announce_child_mode_started
  after insert on public.child_mode_sessions
  for each row execute function private.announce_family_change();

create trigger announce_child_mode_ended
  after update on public.child_mode_sessions
  for each row when (old.ended_at is distinct from new.ended_at)
  execute function private.announce_family_change();

create trigger announce_first_child_mode_report
  after insert on public.child_mode_days
  for each row execute function private.announce_child_mode_change();

create trigger announce_child_mode_shorts_counted
  after update on public.child_mode_days
  for each row when (
    (old.seen, old.hidden) is distinct from (new.seen, new.hidden)
  )
  execute function private.announce_child_mode_change();

-- ---------------------------------------------------- who may call what
-- PostgreSQL lets everyone call a new function, so close them all first. The
-- two functions that were replaced keep the rights they had.
revoke all on function
  private.end_session_of_removed_phone(), private.stop_sharing_linked_phone(),
  private.use_on_other_phones(uuid, uuid), private.shared_phone_state(uuid),
  private.save_child_mode_session(
    public.shared_phones, uuid, uuid, uuid, timestamptz, timestamptz, bigint,
    jsonb
  ),
  private.announce_child_mode_change(),
  public.issue_shared_phone_code(), public.register_shared_phone(uuid, text),
  public.remove_shared_phone(uuid),
  public.sync_shared_phone(boolean, uuid, jsonb)
  from public, anon, authenticated;

grant execute on function
  public.issue_shared_phone_code(), public.register_shared_phone(uuid, text),
  public.remove_shared_phone(uuid),
  public.sync_shared_phone(boolean, uuid, jsonb)
  to authenticated;

commit;

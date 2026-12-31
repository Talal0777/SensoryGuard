-- SensoryGuard database, part 3 of 4: functions.
--
-- For the parent's app:
--   create_child(name, child id)       adds a child and its first pairing code
--   issue_pairing_code(child id)       replaces the child's pairing code
--   delete_my_account()                deletes the account and all its data
-- For the child's phone:
--   redeem_pairing_code(code, model)   links the phone to a child
--   sync_device(...)                   reports to the parent, reads the controls
--
-- These run with the owner's rights ("security definer"), so each one checks
-- the caller itself and names every table in full (search_path is empty).

begin;

-- --------------------------------------------------------- who is calling?

-- The signed-in parent's id. Stops anyone else.
create function private.require_parent() returns uuid
language plpgsql stable set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null
     or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, true) then
    raise exception 'parent_required' using errcode = '42501';
  end if;
  return uid;
end;
$$;

-- The id of a child's phone (an anonymous sign-in). Stops anyone else.
create function private.require_device() returns uuid
language plpgsql stable set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null
     or not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'device_required' using errcode = '42501';
  end if;
  return uid;
end;
$$;

-- ----------------------------------------------------------- new accounts

-- Gives every new parent a profile. Phones sign in anonymously and get none.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not coalesce(new.is_anonymous, false) then
    insert into public.profiles (id, display_name)
    values (
      new.id,
      nullif(left(btrim(coalesce(
        new.raw_user_meta_data ->> 'display_name',
        new.raw_user_meta_data ->> 'full_name',
        new.raw_user_meta_data ->> 'name',
        ''
      )), 100), '')
    )
    on conflict (id) do nothing;
  end if;
  return new;
end;
$$;

create trigger sensoryguard_new_user
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------- pairing codes

-- Six random characters without look-alikes (no 0/O, 1/I/L). The randomness
-- comes from a v4 UUID; the bytes with its fixed version bits are not used.
create function private.random_pairing_code() returns text
language plpgsql volatile set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes constant bytea := uuid_send(gen_random_uuid());
  positions constant integer[] := array[0, 2, 4, 10, 12, 14];
  code text := '';
  position integer;
begin
  foreach position in array positions loop
    code := code || substr(
      alphabet,
      (get_byte(bytes, position) * 256 + get_byte(bytes, position + 1))
        % length(alphabet) + 1,
      1
    );
  end loop;
  return code;
end;
$$;

-- Makes a new code for a child whose row the caller has already locked.
create function private.new_pairing_code(p_child_id uuid) returns jsonb
language plpgsql volatile set search_path = ''
as $$
declare
  lifetime constant interval := interval '10 minutes';
  new_code text;
begin
  delete from public.pairing_codes where child_id = p_child_id;

  -- A clash is about 1 in 887 million per live code, so 5 tries are plenty.
  for attempt in 1..5 loop
    new_code := private.random_pairing_code();
    insert into public.pairing_codes (code, child_id, expires_at)
    values (new_code, p_child_id, now() + lifetime)
    on conflict (code) do nothing;
    if found then
      return jsonb_build_object(
        'child_id', p_child_id,
        'code', new_code,
        -- A duration, so a wrong clock on the parent's phone does not matter.
        'expires_in_ms', (extract(epoch from lifetime) * 1000)::integer
      );
    end if;
  end loop;
  raise exception 'code_unavailable' using errcode = 'P0001';
end;
$$;

-- Adds a child and its first code. The app chooses the id, so if the reply is
-- lost and the app asks again, the child is not added twice.
create function public.create_child(p_name text, p_child_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  max_children constant integer := 20;
  uid constant uuid := private.require_parent();
  owner_id uuid;
begin
  if p_child_id is null then
    raise exception 'child_id_required' using errcode = '22004';
  end if;

  insert into public.profiles (id) values (uid) on conflict (id) do nothing;
  -- One at a time per parent, so the limit below cannot be passed.
  perform 1 from public.profiles where id = uid for no key update;

  select parent_id into owner_id from public.children where id = p_child_id;
  if found then
    if owner_id <> uid then
      raise exception 'child_not_found' using errcode = 'P0002';
    end if;
    return public.issue_pairing_code(p_child_id);
  end if;

  if (select count(*) from public.children where parent_id = uid) >= max_children then
    raise exception 'too_many_children' using errcode = 'P0001';
  end if;

  insert into public.children (id, parent_id, name)
  values (p_child_id, uid, btrim(p_name));
  return private.new_pairing_code(p_child_id);
end;
$$;

-- Replaces the code of a child that has no phone linked.
create function public.issue_pairing_code(p_child_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid constant uuid := private.require_parent();
begin
  -- Lock order everywhere is child first, then code.
  perform 1 from public.children
  where id = p_child_id and parent_id = uid
  for no key update;
  if not found then
    raise exception 'child_not_found' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.devices where child_id = p_child_id) then
    raise exception 'child_already_linked' using errcode = 'P0001';
  end if;
  return private.new_pairing_code(p_child_id);
end;
$$;

-- ---------------------------------------------------------------- pairing

-- What a linked phone needs to know, or {"linked": false}.
create function private.device_state(p_device_id uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(
    (
      select jsonb_build_object(
        'linked', true,
        'child_id', c.id,
        'child_name', c.name,
        'paired_at', d.paired_at,
        'demo_mode', c.demo_mode,
        'daily_limit', c.daily_limit,
        'screen_time_limit', c.screen_time_limit
      )
      from public.devices d
      join public.children c on c.id = d.child_id
      where d.id = p_device_id
    ),
    jsonb_build_object('linked', false)
  );
$$;

-- Links this phone to a child. The answer has a "status":
--   linked             done (also when the same phone repeats its own request)
--   not_found, used, expired, too_many_attempts, already_linked
-- Problems are answers rather than errors, because an error would also undo
-- the count of wrong guesses.
create function public.redeem_pairing_code(p_code text, p_model text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  max_failures constant integer := 10;
  failure_window constant interval := interval '15 minutes';
  uid constant uuid := private.require_device();
  attempts private.pairing_attempts;
  linked_child uuid;
  code_child uuid;
  code_row public.pairing_codes;
  problem text;
begin
  -- Also makes two requests from the same phone wait for each other.
  insert into private.pairing_attempts as a (device_id)
  values (uid)
  on conflict (device_id) do update set
    failures = case when a.window_started_at <= now() - failure_window
                    then 0 else a.failures end,
    window_started_at = case when a.window_started_at <= now() - failure_window
                             then now() else a.window_started_at end
  returning * into attempts;

  if attempts.failures >= max_failures then
    return jsonb_build_object('status', 'too_many_attempts');
  end if;

  -- Lock the child, then read its code again: it may have just changed.
  select child_id into code_child from public.pairing_codes where code = p_code;
  if found then
    perform 1 from public.children where id = code_child for no key update;
    select * into code_row from public.pairing_codes
    where code = p_code and child_id = code_child
    for update;
  end if;

  select child_id into linked_child from public.devices where id = uid;

  if linked_child is not null then
    if linked_child = code_row.child_id then
      return jsonb_build_object('status', 'linked') || private.device_state(uid);
    end if;
    return jsonb_build_object('status', 'already_linked');
  end if;

  problem := case
    when code_row.code is null then 'not_found'
    when code_row.used_at is not null then 'used'
    when code_row.expires_at <= now() then 'expired'
    when exists (select 1 from public.devices where child_id = code_row.child_id)
      then 'used'
  end;
  if problem is not null then
    update private.pairing_attempts
    set failures = failures + 1 where device_id = uid;
    return jsonb_build_object('status', problem);
  end if;

  update public.pairing_codes set used_at = now() where code = code_row.code;
  insert into public.devices (id, child_id, model)
  values (
    uid,
    code_row.child_id,
    coalesce(nullif(left(btrim(p_model), 80), ''), 'Android phone')
  );
  delete from private.pairing_attempts where device_id = uid;

  return jsonb_build_object('status', 'linked') || private.device_state(uid);
end;
$$;

-- ------------------------------------------------------- the phone's report

-- One call does everything the phone needs each minute: records that it is
-- active, saves what it reports and returns the parent's controls.
--
--   p_protection_on, p_uninstall_protection_on, p_usage_access_on
--       null keeps the last reported value
--   p_batch_id, p_counts
--       Shorts to ADD: [{"day": "2026-12-31", "seen": 3, "hidden": 1}].
--       The phone repeats a batch with the same id until it gets an answer;
--       a repeat is recognised and not added again.
--   p_screen_time
--       totals that REPLACE the day's old ones: [{"day": "2026-12-31",
--       "total_ms": 1000, "apps": [{"package": "a.b", "name": "B", "ms": 900}]}]
--
-- Days far from today (a phone with a wrong date) are ignored.
-- Returns {"linked": false} if the parent has unlinked this phone.
create function public.sync_device(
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
  for key share of c;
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

  return private.device_state(uid);
end;
$$;

-- --------------------------------------------------------- delete account

-- Deletes the parent's sign-in; every table follows by itself. The parent must
-- have signed in again within the last 10 minutes, so a phone left open is not
-- enough to delete an account.
create function public.delete_my_account() returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid constant uuid := private.require_parent();
  signed_in_at double precision;
begin
  select max((entry ->> 'timestamp')::double precision) into signed_in_at
  from jsonb_array_elements(
    case when jsonb_typeof(auth.jwt() -> 'amr') = 'array'
         then auth.jwt() -> 'amr' else '[]'::jsonb end
  ) as entry
  where entry ->> 'method' is distinct from 'token_refresh';

  if signed_in_at is null
     or signed_in_at < extract(epoch from now() - interval '10 minutes') then
    raise exception 'recent_sign_in_required' using errcode = '42501';
  end if;

  delete from auth.users where id = uid;
end;
$$;

-- ---------------------------------------------------- who may call what
-- PostgreSQL lets everyone call a new function, so close them all first.
revoke all on function
  private.require_parent(), private.require_device(), private.handle_new_user(),
  private.random_pairing_code(), private.new_pairing_code(uuid),
  private.device_state(uuid),
  public.create_child(text, uuid), public.issue_pairing_code(uuid),
  public.redeem_pairing_code(text, text),
  public.sync_device(boolean, boolean, boolean, uuid, jsonb, jsonb),
  public.delete_my_account()
  from public, anon, authenticated;

grant execute on function
  public.create_child(text, uuid), public.issue_pairing_code(uuid),
  public.redeem_pairing_code(text, text),
  public.sync_device(boolean, boolean, boolean, uuid, jsonb, jsonb),
  public.delete_my_account()
  to authenticated;

commit;

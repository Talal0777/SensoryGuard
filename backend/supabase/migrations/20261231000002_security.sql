-- SensoryGuard database, part 2 of 4: who may read and change what.
--
--   Parent         reads their own family; renames a child, changes its
--                  controls, unlinks its phone, removes the child
--   Child's phone  no access to any table: it uses the functions in part 3
--   Signed out     nothing
--
-- Two locks work together: grants say which columns can be touched at all,
-- and policies say which rows.
--
-- A child's phone is also an "authenticated" user, but it never owns a child,
-- so every policy below gives it no rows.

begin;

grant usage on schema public to authenticated;

-- ---------------------------------------------------------------- profiles
grant select on public.profiles to authenticated;

create policy "Parents read their own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

-- ---------------------------------------------------------------- children
-- Creating a child goes through create_child(), which also makes its code.
grant select, delete on public.children to authenticated;
grant update (name, demo_mode, daily_limit, screen_time_limit)
  on public.children to authenticated;

create policy "Parents read their own children"
  on public.children for select to authenticated
  using (parent_id = (select auth.uid()));

create policy "Parents change their own children"
  on public.children for update to authenticated
  using (parent_id = (select auth.uid()))
  with check (parent_id = (select auth.uid()));

create policy "Parents remove their own children"
  on public.children for delete to authenticated
  using (parent_id = (select auth.uid()));

-- ----------------------------------------------------------------- devices
-- Deleting the row unlinks the phone. Only the phone's functions write here.
grant select (
    id, child_id, model, paired_at, last_seen_at, protection_on,
    protection_changed_at, uninstall_protection_on, usage_access_on
  ) on public.devices to authenticated;
grant delete on public.devices to authenticated;

create policy "Parents read their children's phones"
  on public.devices for select to authenticated
  using (child_id in (
    select c.id from public.children c where c.parent_id = (select auth.uid())
  ));

create policy "Parents unlink their children's phones"
  on public.devices for delete to authenticated
  using (child_id in (
    select c.id from public.children c where c.parent_id = (select auth.uid())
  ));

-- ----------------------------------------------------------------- reports
grant select on public.daily_reports to authenticated;
grant select on public.daily_app_usage to authenticated;

create policy "Parents read their children's reports"
  on public.daily_reports for select to authenticated
  using (child_id in (
    select c.id from public.children c where c.parent_id = (select auth.uid())
  ));

create policy "Parents read their children's app usage"
  on public.daily_app_usage for select to authenticated
  using (child_id in (
    select c.id from public.children c where c.parent_id = (select auth.uid())
  ));

-- pairing_codes has no grants and no policies on purpose: codes are only
-- handled by the functions in part 3.

commit;

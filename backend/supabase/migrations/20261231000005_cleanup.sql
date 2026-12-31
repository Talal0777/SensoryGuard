-- SensoryGuard database, part 5: removes the sign-ins of phones no longer used.
--
-- A child's phone signs in anonymously when it is linked. If the app is then
-- removed or the parent unlinks the phone, that sign-in stays behind. Once a
-- day this deletes those that are not linked and were not used for 30 days.
-- Linked phones and parents are never touched.

begin;

create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

-- Returns how many it removed.
create function private.remove_idle_phones() returns bigint
language sql volatile set search_path = ''
as $$
  with removed as (
    delete from auth.users u
    where u.is_anonymous
      and u.created_at < now() - interval '30 days'
      and not exists (select 1 from public.devices d where d.id = u.id)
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

revoke all on function private.remove_idle_phones()
  from public, anon, authenticated;

-- Every day at 22:00 UTC, which is 3 AM in Pakistan.
select cron.schedule(
  'sensoryguard-remove-idle-phones',
  '0 22 * * *',
  'select private.remove_idle_phones()'
);

-- Runs it once now, so a missing right shows up here and not at night.
select private.remove_idle_phones() as removed_now;

commit;

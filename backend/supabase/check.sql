-- Checks that the database was set up correctly. It only reads.
-- Run it in the Supabase SQL Editor after the five files in "migrations".
-- Every row must say OK.

with expected_policies (place, amount) as (
  values
    ('public.profiles', 1), ('public.children', 3), ('public.devices', 2),
    ('public.pairing_codes', 0), ('public.daily_reports', 1),
    ('public.daily_app_usage', 1), ('private.pairing_attempts', 0)
),
checks (step, what, passed) as (
  select 1, 'Table ' || e.place || ' exists and is protected',
    coalesce((select c.relrowsecurity from pg_class c
              where c.oid = to_regclass(e.place)), false)
    and e.amount = (select count(*) from pg_policies p
                    where p.schemaname || '.' || p.tablename = e.place)
  from expected_policies e

  union all
  select 2, 'Signed-out users cannot open any table', not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind = 'r' and n.nspname in ('public', 'private')
      and has_table_privilege('anon', c.oid, 'select, insert, update, delete'))

  union all
  select 3, 'Only the 5 app functions can be called', (
    select array_agg(p.proname::text order by p.proname::text)
           = array['create_child', 'delete_my_account', 'issue_pairing_code',
                   'redeem_pairing_code', 'sync_device']
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and has_function_privilege('authenticated', p.oid, 'execute'))

  union all
  select 4, 'Signed-out users cannot call any function', not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and has_function_privilege('anon', p.oid, 'execute'))

  union all
  select 5, 'New accounts get a profile', exists (
    select 1 from pg_trigger
    where tgname = 'sensoryguard_new_user' and tgenabled <> 'D'
      and tgrelid = to_regclass('auth.users'))

  union all
  select 6, 'Live updates are on', 6 = (
    select count(*) from pg_trigger
    where tgname like 'announce\_%' and tgenabled <> 'D')

  union all
  select 7, 'Live updates are private', exists (
    select 1 from pg_policies
    where schemaname = 'realtime' and tablename = 'messages'
      and policyname = 'Parents listen to their own family')
    and coalesce((select relrowsecurity from pg_class
                  where oid = to_regclass('realtime.messages')), false)

  union all
  select 8, 'Unused phone sign-ins are removed every day', exists (
    select 1 from cron.job
    where jobname = 'sensoryguard-remove-idle-phones' and active)
)
select step, what, case when passed then 'OK' else 'PROBLEM' end as result
from checks
order by step, what;

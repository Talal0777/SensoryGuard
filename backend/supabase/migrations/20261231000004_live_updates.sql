-- SensoryGuard database, part 4 of 4: live updates for the parent's app.
--
-- While the parent's app is open it listens to one private channel,
-- "family:<parent id>". Each message only says what changed and for which
-- child; the app then reads the new data under the rules of part 2.
--
-- The phone's "last seen" time changes every minute and screen time every few
-- minutes. Those do not send a message (each message is stored for 3 days);
-- the open app picks them up with its regular refresh.

begin;

create function private.announce_family_change() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  changed_child uuid;
  parent uuid;
begin
  if tg_table_name = 'children' then
    changed_child := case when tg_op = 'DELETE' then old.id else new.id end;
    parent := case when tg_op = 'DELETE' then old.parent_id else new.parent_id end;
  else
    changed_child := case when tg_op = 'DELETE' then old.child_id else new.child_id end;
    select c.parent_id into parent from public.children c where c.id = changed_child;
  end if;

  -- No parent: the child itself was just removed, which sent its own message.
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

revoke all on function private.announce_family_change()
  from public, anon, authenticated;

create trigger announce_child_added_or_removed
  after insert or delete on public.children
  for each row execute function private.announce_family_change();

create trigger announce_child_changed
  after update on public.children
  for each row when (old.* is distinct from new.*)
  execute function private.announce_family_change();

create trigger announce_phone_linked_or_unlinked
  after insert or delete on public.devices
  for each row execute function private.announce_family_change();

create trigger announce_phone_status_changed
  after update on public.devices
  for each row when (
    (old.protection_on, old.uninstall_protection_on, old.usage_access_on)
    is distinct from
    (new.protection_on, new.uninstall_protection_on, new.usage_access_on)
  )
  execute function private.announce_family_change();

create trigger announce_first_report_of_day
  after insert on public.daily_reports
  for each row execute function private.announce_family_change();

create trigger announce_shorts_counted
  after update on public.daily_reports
  for each row when (
    (old.seen, old.hidden) is distinct from (new.seen, new.hidden)
  )
  execute function private.announce_family_change();

-- A parent may listen to their own channel only. Nobody may send from an app.
create policy "Parents listen to their own family"
  on realtime.messages for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) = 'family:' || (select auth.uid())::text
    and not coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, true)
  );

commit;

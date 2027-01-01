# Backend

The database is PostgreSQL, hosted on Supabase. The app talks to it directly;
there is no server of our own. Rules inside the database decide who may read
and change what.

## Files

| File | What it is |
|---|---|
| `supabase/migrations/…01_tables.sql` | The tables |
| `supabase/migrations/…02_security.sql` | Who may read and change which rows |
| `supabase/migrations/…03_functions.sql` | Pairing, the phone's report, deleting an account |
| `supabase/migrations/…04_live_updates.sql` | Tells the open parent app what changed |
| `supabase/migrations/…05_cleanup.sql` | Removes unused phone sign-ins every night |
| `supabase/migrations/…06_child_mode.sql` | Child mode: a parent's own phone that is given to a child for a while |
| `supabase/check.sql` | Checks that a project is set up correctly (only reads) |
| `tests/database/` | Tests that run the SQL on a real PostgreSQL server |

## Tables

```
auth.users (Supabase sign-in)
 ├─ profiles            one per parent
 │   ├─ children        name, demo mode, daily limits
 │   │   ├─ devices         the linked phone (at most one)
 │   │   ├─ pairing_codes   the current code (at most one)
 │   │   ├─ daily_reports   Shorts counts and screen time per day
 │   │   │   └─ daily_app_usage   most-used apps that day
 │   │   └─ child_mode_sessions   each time the child had the parent's phone
 │   │       └─ child_mode_days   Shorts counts and screen time per day
 │   │           └─ child_mode_apps   most-used apps that day
 │   └─ shared_phones       the parent's own phones that can be given
 ├─ devices             a phone signs in anonymously; its id is the device id
 └─ shared_phones       the same: the service on the parent's phone has its own
                        anonymous sign-in, never the parent's
```

Deleting a row deletes everything below it. Removing a shared phone ends its
running session and keeps the history, as unlinking a child's phone keeps its
reports.

## Who may do what

| Who | May |
|---|---|
| Parent | Read their own family; rename a child, change its controls, unlink its phone, remove it; `create_child`, `issue_pairing_code`, `issue_shared_phone_code`, `remove_shared_phone`, `delete_my_account` |
| Child's phone | No table at all; only `redeem_pairing_code` and `sync_device` |
| Shared phone (its service) | No table at all; only `register_shared_phone` and `sync_shared_phone`, for the children of its parent |
| Signed out | Nothing |

Pairing codes have 6 characters, work once, expire after 10 minutes and are
replaced by the next one. A phone is blocked for 15 minutes after 10 wrong
guesses. The code for a shared phone is a random UUID that the app passes on by
itself; it works once and expires after 5 minutes.

A day is always the date on the phone. `sync_device` and `sync_shared_phone`
return what the child used on other phones for the days around now
(`other_phones`), and the phone adds its own today to it, so a daily limit
counts for all phones together.

## Setting up a project

In the Supabase SQL Editor, run the six files in `supabase/migrations` in
order, once each. Then run `supabase/check.sql`: every row must say OK.

A file that fails changes nothing, so it can be corrected and run again. Never
edit a file that has already been run: add a new one.

## Testing

```bash
cd backend
npm ci
npm test
```

This starts its own PostgreSQL server for a few seconds. It never touches the
Supabase project.

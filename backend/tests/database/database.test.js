const { randomUUID } = require('crypto');
const fs = require('fs');
const path = require('path');
const db = require('./harness');

afterAll(db.close);

const DENIED = { code: '42501' };

/** "2026-12-31" for the database's today plus `offset` days. */
async function dayFromToday(offset = 0) {
  const [row] = await db.admin('select current_date + $1::int as day', [
    offset,
  ]);
  return row.day;
}

const reportsOf = childId =>
  db.admin(
    'select day, seen, hidden, screen_time_ms from public.daily_reports where child_id = $1 order by day',
    [childId],
  );

const appsOf = childId =>
  db.admin(
    'select package_name, app_name, used_ms from public.daily_app_usage where child_id = $1 order by used_ms desc, package_name',
    [childId],
  );

const redeem = (phone, code, model = 'Test Phone') =>
  phone.call('redeem_pairing_code', { p_code: code, p_model: model });

// ------------------------------------------------------------------ set-up

describe('what is open', () => {
  test('every table has row level security on', async () => {
    const rows = await db.admin(`
      select n.nspname || '.' || c.relname as name, c.relrowsecurity as on
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where c.relkind in ('r', 'p') and n.nspname in ('public', 'private')
      order by 1`);
    expect(rows).toEqual(
      [
        'private.pairing_attempts',
        'private.shared_phone_codes',
        'public.child_mode_apps',
        'public.child_mode_days',
        'public.child_mode_sessions',
        'public.children',
        'public.daily_app_usage',
        'public.daily_reports',
        'public.devices',
        'public.pairing_codes',
        'public.profiles',
        'public.shared_phones',
      ].map(name => ({ name, on: true })),
    );
  });

  test('someone signed out has no rights on any table or function', async () => {
    const tables = await db.admin(`
      select c.oid::regclass::text as name
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where c.relkind = 'r' and n.nspname in ('public', 'private')
        and (has_table_privilege('anon', c.oid,
               'select, insert, update, delete, truncate, references, trigger')
             or has_any_column_privilege('anon', c.oid,
               'select, insert, update, references'))`);
    const functions = await db.admin(`
      select p.oid::regprocedure::text as name
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private')
        and has_function_privilege('anon', p.oid, 'execute')`);
    expect(tables).toEqual([]);
    expect(functions).toEqual([]);
  });

  test('signed-in users have exactly the rights the app needs', async () => {
    const tables = await db.admin(`
      select c.relname as name, p.privilege
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE',
                              'REFERENCES','TRIGGER']) as p (privilege)
      where c.relkind = 'r' and n.nspname in ('public', 'private')
        and has_table_privilege('authenticated', c.oid, p.privilege)
      order by 1, 2`);
    expect(tables.map(row => `${row.name} ${row.privilege}`)).toEqual([
      'child_mode_apps SELECT',
      'child_mode_days SELECT',
      'children DELETE',
      'children SELECT',
      'daily_app_usage SELECT',
      'daily_reports SELECT',
      'devices DELETE',
      'profiles SELECT',
      'shared_phones SELECT',
    ]);

    const columns = await db.admin(`
      select c.relname || '.' || a.attname as name
      from pg_attribute a
      join pg_class c on c.oid = a.attrelid
      join pg_namespace n on n.oid = c.relnamespace
      where c.relkind = 'r' and n.nspname in ('public', 'private')
        and a.attnum > 0 and not a.attisdropped
        and has_column_privilege('authenticated', c.oid, a.attnum, 'UPDATE')
      order by 1`);
    expect(columns.map(row => row.name)).toEqual([
      'children.daily_limit',
      'children.demo_mode',
      'children.name',
      'children.screen_time_limit',
    ]);

    const functions = await db.admin(`
      select p.proname as name
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private')
        and has_function_privilege('authenticated', p.oid, 'execute')
      order by 1`);
    expect(functions.map(row => row.name)).toEqual([
      'create_child',
      'delete_my_account',
      'issue_pairing_code',
      'issue_shared_phone_code',
      'redeem_pairing_code',
      'register_shared_phone',
      'remove_shared_phone',
      'sync_device',
      'sync_shared_phone',
    ]);
  });

  test('check.sql finds no problem', async () => {
    const file = path.join(__dirname, '..', '..', 'supabase', 'check.sql');
    const rows = await db.admin(fs.readFileSync(file, 'utf8'));
    expect(rows).toHaveLength(20);
    expect(rows.filter(row => row.result !== 'OK')).toEqual([]);
  });

  test('every function has a fixed search path', async () => {
    const rows = await db.admin(`
      select p.proname as name
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private')
        and not coalesce(p.proconfig, '{}') @> array['search_path=""']`);
    expect(rows).toEqual([]);
  });
});

// ----------------------------------------------------------------- cleanup

describe('the nightly cleanup', () => {
  const exists = async ({ id }) =>
    (await db.admin('select 1 from auth.users where id = $1', [id])).length > 0;
  const madeDaysAgo = ({ id }, days) =>
    db.admin(
      'update auth.users set created_at = now() - make_interval(days => $2) where id = $1',
      [id, days],
    );
  const usedDaysAgo = ({ id }, days) =>
    db.admin(
      `insert into auth.sessions (user_id, created_at, updated_at, refreshed_at)
       values ($1, now() - interval '90 days', now() - interval '90 days',
               (now() - make_interval(days => $2)) at time zone 'utc')`,
      [id, days],
    );

  test('removes only unlinked phones that were not used for 30 days', async () => {
    const { phone: linked, parent } = await db.newLinkedFamily();
    const shared = await db.newSharedPhone(parent);
    const idle = await db.newPhone();
    const withoutSession = await db.newPhone();
    const stillUsed = await db.newPhone();
    const recent = await db.newPhone();
    for (const old of [
      linked,
      parent,
      shared,
      idle,
      withoutSession,
      stillUsed,
    ]) {
      await madeDaysAgo(old, 60);
    }
    await madeDaysAgo(recent, 29);
    await usedDaysAgo(linked, 60);
    await usedDaysAgo(parent, 60);
    await usedDaysAgo(shared, 60);
    await usedDaysAgo(idle, 31);
    await usedDaysAgo(stillUsed, 1);

    const [job] = await db.admin('select * from cron.job');
    expect(job.schedule).toBe('0 22 * * *');
    expect(await db.admin(job.command)).toEqual([{ remove_idle_phones: 2 }]);

    expect(await exists(idle)).toBe(false);
    expect(await exists(withoutSession)).toBe(false);
    for (const kept of [linked, parent, shared, stillUsed, recent]) {
      expect(await exists(kept)).toBe(true);
    }
  });

  test('nobody can start it from an app', async () => {
    const phone = await db.newPhone();
    await expect(
      phone.query('select private.remove_idle_phones()'),
    ).rejects.toMatchObject(DENIED);
  });
});

// ---------------------------------------------------------------- accounts

describe('accounts', () => {
  test.each([
    [{ display_name: '  Talal  ' }, 'Talal'],
    [{ full_name: 'Google Name' }, 'Google Name'],
    [{ name: 'Short Name' }, 'Short Name'],
    [{ display_name: 'x'.repeat(500) }, 'x'.repeat(100)],
    [{}, null],
    [null, null],
  ])('a new parent gets a profile (%#)', async (metadata, expected) => {
    const parent = await db.newParent(metadata);
    expect(await parent.query('select * from public.profiles')).toEqual([
      { id: parent.id, display_name: expected, created_at: expect.any(Date) },
    ]);
  });

  test("a child's phone gets no profile", async () => {
    const phone = await db.newPhone();
    expect(
      await db.admin('select 1 from public.profiles where id = $1', [phone.id]),
    ).toEqual([]);
  });

  test('deleting an account removes everything in it and nothing else', async () => {
    const mine = await db.newLinkedFamily();
    const other = await db.newLinkedFamily();
    const day = await dayFromToday();
    for (const { phone } of [mine, other]) {
      await phone.call('sync_device', {
        p_batch_id: randomUUID(),
        p_counts: [{ day, seen: 3, hidden: 1 }],
        p_screen_time: [
          {
            day,
            total_ms: 500,
            apps: [{ package: 'a.b', name: 'A', ms: 500 }],
          },
        ],
      });
    }
    await mine.parent.call('create_child', {
      p_name: 'Not linked',
      p_child_id: randomUUID(),
    });

    await mine.parent.call('delete_my_account');

    const left = async ({ parent, childId }) => {
      const [row] = await db.admin(
        `select
           (select count(*) from auth.users where id = $1) as users,
           (select count(*) from public.profiles where id = $1) as profiles,
           (select count(*) from public.children where parent_id = $1) as children,
           (select count(*) from public.devices where child_id = $2) as devices,
           (select count(*) from public.pairing_codes where child_id = $2) as codes,
           (select count(*) from public.daily_reports where child_id = $2) as reports,
           (select count(*) from public.daily_app_usage where child_id = $2) as apps`,
        [parent.id, childId],
      );
      return Object.values(row);
    };
    expect(await left(mine)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(await left(other)).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect(await mine.phone.call('sync_device')).toEqual({ linked: false });
  });

  test('deleting an account needs a recent sign-in', async () => {
    const parent = await db.newParent();
    const minutesAgo = minutes => Math.floor(Date.now() / 1000) - minutes * 60;
    for (const amr of [
      undefined,
      [],
      'password',
      [{ method: 'password', timestamp: minutesAgo(11) }],
      [
        { method: 'password', timestamp: minutesAgo(60) },
        { method: 'token_refresh', timestamp: minutesAgo(0) },
      ],
    ]) {
      await expect(
        db.session(parent.id, false, { amr }).call('delete_my_account'),
      ).rejects.toMatchObject({ message: 'recent_sign_in_required' });
    }
    await db
      .session(parent.id, false, {
        amr: [
          { method: 'password', timestamp: minutesAgo(600) },
          { method: 'oauth', timestamp: minutesAgo(9) },
        ],
      })
      .call('delete_my_account');
    expect(
      await db.admin('select 1 from auth.users where id = $1', [parent.id]),
    ).toEqual([]);
  });
});

// ------------------------------------------------------- one family's data

describe('families are kept apart', () => {
  const TABLES = [
    ['children', 'id'],
    ['devices', 'child_id'],
    ['daily_reports', 'child_id'],
    ['daily_app_usage', 'child_id'],
  ];
  const DEVICE_COLUMNS =
    'id, child_id, model, paired_at, last_seen_at, protection_on, protection_changed_at, uninstall_protection_on, usage_access_on';
  let family;
  let stranger;
  let strangersPhone;

  beforeAll(async () => {
    family = await db.newLinkedFamily();
    const other = await db.newLinkedFamily();
    stranger = other.parent;
    strangersPhone = other.phone;
    const day = await dayFromToday();
    await family.phone.call('sync_device', {
      p_batch_id: randomUUID(),
      p_counts: [{ day, seen: 1, hidden: 0 }],
      p_screen_time: [
        { day, total_ms: 9, apps: [{ package: 'a.b', name: 'A', ms: 9 }] },
      ],
    });
  });

  test.each(TABLES)(
    '%s: only the parent can read it',
    async (table, column) => {
      const columns = table === 'devices' ? DEVICE_COLUMNS : '*';
      const sql = `select ${columns} from public.${table} where ${column} = $1`;
      expect(await family.parent.query(sql, [family.childId])).toHaveLength(1);
      expect(await stranger.query(sql, [family.childId])).toEqual([]);
      expect(await strangersPhone.query(sql, [family.childId])).toEqual([]);
      expect(await family.phone.query(sql, [family.childId])).toEqual([]);
      await expect(
        db.request('anon', null, run => run(sql, [family.childId])),
      ).rejects.toMatchObject(DENIED);
    },
  );

  test("profiles: nobody reads another parent's", async () => {
    const sql = 'select id from public.profiles';
    expect(await stranger.query(sql)).toEqual([{ id: stranger.id }]);
    expect(await family.phone.query(sql)).toEqual([]);
  });

  test('pairing codes cannot be read by anyone, not even the parent', async () => {
    for (const user of [family.parent, family.phone, stranger]) {
      await expect(
        user.query('select code from public.pairing_codes'),
      ).rejects.toMatchObject(DENIED);
    }
  });

  test('others cannot change, unlink or remove a child', async () => {
    for (const user of [stranger, strangersPhone, family.phone]) {
      expect(
        await user.query(
          "update public.children set name = 'Hacked', daily_limit = 0 where id = $1 returning id",
          [family.childId],
        ),
      ).toEqual([]);
      expect(
        await user.query(
          'delete from public.children where id = $1 returning id',
          [family.childId],
        ),
      ).toEqual([]);
      expect(
        await user.query(
          'delete from public.devices where child_id = $1 returning id',
          [family.childId],
        ),
      ).toEqual([]);
    }
    await expect(
      stranger.call('issue_pairing_code', { p_child_id: family.childId }),
    ).rejects.toMatchObject({ message: 'child_not_found' });
    await expect(
      stranger.call('create_child', {
        p_name: 'Mine now',
        p_child_id: family.childId,
      }),
    ).rejects.toMatchObject({ message: 'child_not_found' });
  });

  test.each([
    'update public.children set parent_id = $1',
    'update public.children set id = $1',
    "insert into public.children (parent_id, name) values ($1, 'X')",
    'insert into public.profiles (id) values ($1)',
    "insert into public.devices (id, child_id, model) values ($1, $1, 'X')",
    'update public.devices set child_id = $1',
    'insert into public.daily_reports (child_id, day) values ($1, now())',
    'update public.daily_reports set seen = 0 where child_id = $1',
    'delete from public.daily_reports where child_id = $1',
    "insert into public.pairing_codes (code, child_id, expires_at) values ('ABCDEF', $1, now())",
    'delete from private.pairing_attempts where device_id = $1',
    'delete from auth.users where id = $1',
  ])('refused for the parent and the phone: %s', async sql => {
    for (const user of [family.parent, family.phone]) {
      await expect(user.query(sql, [user.id])).rejects.toMatchObject(DENIED);
    }
  });

  test("parents and phones cannot use each other's functions", async () => {
    const { parent, phone, childId } = family;
    for (const [user, name, args] of [
      [phone, 'create_child', { p_name: 'X', p_child_id: randomUUID() }],
      [phone, 'issue_pairing_code', { p_child_id: childId }],
      [phone, 'delete_my_account', {}],
      [parent, 'redeem_pairing_code', { p_code: 'ABCDEF', p_model: 'X' }],
      [parent, 'sync_device', {}],
      // A login without the "anonymous" mark is trusted with neither.
      [
        db.session(parent.id, undefined),
        'create_child',
        { p_name: 'X', p_child_id: randomUUID() },
      ],
      [db.session(phone.id, undefined), 'sync_device', {}],
    ]) {
      await expect(user.call(name, args)).rejects.toMatchObject(DENIED);
    }
  });
});

// ---------------------------------------------------------------- children

describe('children and controls', () => {
  test('a parent adds, renames, controls and removes a child', async () => {
    const parent = await db.newParent();
    const childId = randomUUID();
    const issued = await parent.call('create_child', {
      p_name: '  Ali  ',
      p_child_id: childId,
    });
    expect(issued).toEqual({
      child_id: childId,
      code: expect.stringMatching(/^[A-HJKMNP-Z2-9]{6}$/),
      expires_in_ms: 600000,
    });

    await parent.query(
      "update public.children set name = 'علی', demo_mode = true, daily_limit = 20, screen_time_limit = 90 where id = $1",
      [childId],
    );
    expect(await parent.query('select * from public.children')).toEqual([
      {
        id: childId,
        parent_id: parent.id,
        name: 'علی',
        demo_mode: true,
        daily_limit: 20,
        screen_time_limit: 90,
        created_at: expect.any(Date),
      },
    ]);

    await parent.query('delete from public.children where id = $1', [childId]);
    expect(await parent.query('select * from public.children')).toEqual([]);
  });

  test('asking twice adds one child, with a fresh code', async () => {
    const parent = await db.newParent();
    const args = { p_name: 'Sara', p_child_id: randomUUID() };
    const [first, second] = await Promise.all([
      parent.call('create_child', args),
      parent.call('create_child', args),
    ]);
    expect(first.code).not.toBe(second.code);
    expect(await parent.query('select id from public.children')).toEqual([
      { id: args.p_child_id },
    ]);
    expect(
      await db.admin('select 1 from public.pairing_codes where child_id = $1', [
        args.p_child_id,
      ]),
    ).toHaveLength(1);
  });

  test.each([null, '', '   ', 'x'.repeat(41)])(
    'refuses the name %j',
    async name => {
      const parent = await db.newParent();
      await expect(
        parent.call('create_child', { p_name: name, p_child_id: randomUUID() }),
      ).rejects.toMatchObject({ code: expect.stringMatching(/^23/) });
      expect(await parent.query('select * from public.children')).toEqual([]);
    },
  );

  test('refuses limits out of range', async () => {
    const { parent } = await db.newFamily();
    for (const change of [
      'daily_limit = -1',
      'daily_limit = 1001',
      'screen_time_limit = -1',
      'screen_time_limit = 1441',
      "name = ' '",
      'demo_mode = null',
    ]) {
      await expect(
        parent.query(`update public.children set ${change}`),
      ).rejects.toMatchObject({ code: expect.stringMatching(/^23/) });
    }
    await parent.query(
      'update public.children set daily_limit = 1000, screen_time_limit = 1440',
    );
  });

  test('stops at 20 children, even when added at the same moment', async () => {
    const parent = await db.newParent();
    const results = await Promise.allSettled(
      Array.from({ length: 24 }, () =>
        parent.call('create_child', {
          p_name: 'Child',
          p_child_id: randomUUID(),
        }),
      ),
    );
    const refused = results.filter(result => result.status === 'rejected');
    expect(refused).toHaveLength(4);
    refused.forEach(result =>
      expect(result.reason.message).toBe('too_many_children'),
    );
  });
});

// ----------------------------------------------------------------- pairing

describe('pairing', () => {
  test('a phone links with a code', async () => {
    const { parent, childId, code } = await db.newFamily();
    const phone = await db.newPhone();
    expect(await redeem(phone, code, '  Samsung A15  ')).toEqual({
      status: 'linked',
      linked: true,
      child_id: childId,
      child_name: 'Sara',
      paired_at: expect.any(String),
      demo_mode: false,
      daily_limit: 0,
      screen_time_limit: 0,
    });
    expect(
      await parent.query(
        'select id, child_id, model, protection_on from public.devices',
      ),
    ).toEqual([
      {
        id: phone.id,
        child_id: childId,
        model: 'Samsung A15',
        protection_on: null,
      },
    ]);
  });

  test.each([
    [null, 'Android phone'],
    ['  ', 'Android phone'],
    ['x'.repeat(300), 'x'.repeat(80)],
  ])('copes with the phone model %#', async (model, saved) => {
    const { childId, code } = await db.newFamily();
    await redeem(await db.newPhone(), code, model);
    expect(
      await db.admin('select model from public.devices where child_id = $1', [
        childId,
      ]),
    ).toEqual([{ model: saved }]);
  });

  test('a repeated request from the same phone still says linked', async () => {
    const { code } = await db.newFamily();
    const phone = await db.newPhone();
    const replies = await Promise.all([
      redeem(phone, code),
      redeem(phone, code),
      redeem(phone, code),
    ]);
    expect(replies.map(reply => reply.status)).toEqual([
      'linked',
      'linked',
      'linked',
    ]);
  });

  test('a code works for one phone only', async () => {
    const { code, childId } = await db.newFamily();
    const phones = await Promise.all(Array.from({ length: 8 }, db.newPhone));
    const replies = await Promise.all(phones.map(phone => redeem(phone, code)));
    const statuses = replies.map(reply => reply.status).sort();
    expect(statuses).toEqual(['linked', ...Array(7).fill('used')]);
    expect(
      await db.admin('select 1 from public.devices where child_id = $1', [
        childId,
      ]),
    ).toHaveLength(1);
  });

  test('wrong, expired and replaced codes are refused', async () => {
    const phone = await db.newPhone();
    expect(await redeem(phone, 'ZZZZZZ')).toEqual({ status: 'not_found' });
    expect(await redeem(phone, null)).toEqual({ status: 'not_found' });
    expect(await redeem(phone, "' or 1=1 --")).toEqual({ status: 'not_found' });

    const { parent, childId, code } = await db.newFamily();
    const next = await parent.call('issue_pairing_code', {
      p_child_id: childId,
    });
    expect(await redeem(phone, code)).toEqual({ status: 'not_found' });

    await db.admin(
      "update public.pairing_codes set created_at = now() - interval '11 minutes', expires_at = now() - interval '1 second' where code = $1",
      [next.code],
    );
    expect(await redeem(phone, next.code)).toEqual({ status: 'expired' });
  });

  test('an unlinked phone cannot come back with its old code', async () => {
    const { parent, childId, code, phone } = await db.newLinkedFamily();
    await parent.query('delete from public.devices where child_id = $1', [
      childId,
    ]);
    expect(await phone.call('sync_device')).toEqual({ linked: false });
    expect(await redeem(phone, code)).toEqual({ status: 'used' });

    const next = await parent.call('issue_pairing_code', {
      p_child_id: childId,
    });
    expect((await redeem(phone, next.code)).status).toBe('linked');
  });

  test('a linked phone cannot move itself to another family', async () => {
    const { phone, childId } = await db.newLinkedFamily();
    const other = await db.newFamily();
    expect(await redeem(phone, other.code)).toEqual({
      status: 'already_linked',
    });
    expect((await phone.call('sync_device')).child_id).toBe(childId);
    // The other family's code was not used up.
    expect((await redeem(await db.newPhone(), other.code)).status).toBe(
      'linked',
    );
  });

  test('no new code for a child that has a phone', async () => {
    const { parent, childId } = await db.newLinkedFamily();
    await expect(
      parent.call('issue_pairing_code', { p_child_id: childId }),
    ).rejects.toMatchObject({ message: 'child_already_linked' });
  });

  test('blocks a phone after 10 wrong guesses, for 15 minutes', async () => {
    const { code } = await db.newFamily();
    const phone = await db.newPhone();
    const guesses = await Promise.all(
      Array.from({ length: 14 }, () => redeem(phone, 'ZZZZZZ')),
    );
    const count = status =>
      guesses.filter(reply => reply.status === status).length;
    expect(count('not_found')).toBe(10);
    expect(count('too_many_attempts')).toBe(4);
    expect(await redeem(phone, code)).toEqual({ status: 'too_many_attempts' });

    await db.admin(
      "update private.pairing_attempts set window_started_at = now() - interval '15 minutes' where device_id = $1",
      [phone.id],
    );
    expect((await redeem(phone, code)).status).toBe('linked');
  });

  test('codes are random and use every allowed character', async () => {
    const rows = await db.admin(
      'select private.random_pairing_code() as code from generate_series(1, 5000)',
    );
    const codes = rows.map(row => row.code);
    expect(codes.every(code => /^[A-HJKMNP-Z2-9]{6}$/.test(code))).toBe(true);
    expect(new Set(codes).size).toBeGreaterThan(4990);
    for (let position = 0; position < 6; position++) {
      expect(new Set(codes.map(code => code[position])).size).toBe(31);
    }
  });
});

// ------------------------------------------------------------ phone reports

describe("the phone's report", () => {
  test('returns the controls the parent set', async () => {
    const { parent, phone } = await db.newLinkedFamily();
    await parent.query(
      'update public.children set demo_mode = true, daily_limit = 5, screen_time_limit = 60',
    );
    expect(await phone.call('sync_device')).toMatchObject({
      linked: true,
      demo_mode: true,
      daily_limit: 5,
      screen_time_limit: 60,
    });
  });

  test('a phone that is not linked is told so and saves nothing', async () => {
    const phone = await db.newPhone();
    expect(
      await phone.call('sync_device', {
        p_protection_on: true,
        p_batch_id: randomUUID(),
        p_counts: [{ day: await dayFromToday(), seen: 1, hidden: 1 }],
      }),
    ).toEqual({ linked: false });
  });

  test('records the status, and when protection last changed', async () => {
    const { parent, phone, childId } = await db.newLinkedFamily();
    const status = async () =>
      (
        await parent.query(
          'select last_seen_at, protection_on, protection_changed_at, uninstall_protection_on, usage_access_on from public.devices',
        )
      )[0];

    await phone.call('sync_device', {
      p_protection_on: true,
      p_uninstall_protection_on: false,
      p_usage_access_on: true,
    });
    const first = await status();
    expect(first).toMatchObject({
      protection_on: true,
      uninstall_protection_on: false,
      usage_access_on: true,
      protection_changed_at: expect.any(Date),
    });

    await db.admin(
      "update public.devices set last_seen_at = now() - interval '1 hour' where child_id = $1",
      [childId],
    );
    await phone.call('sync_device', { p_protection_on: true });
    const second = await status();
    expect(second.last_seen_at.getTime()).toBeGreaterThanOrEqual(
      first.last_seen_at.getTime(),
    );
    expect({ ...second, last_seen_at: null }).toEqual({
      ...first,
      last_seen_at: null,
    });

    await phone.call('sync_device', { p_protection_on: false });
    const third = await status();
    expect(third.protection_on).toBe(false);
    expect(third.protection_changed_at.getTime()).toBeGreaterThan(
      first.protection_changed_at.getTime(),
    );
  });

  test('adds each batch of counts once, however often it is sent', async () => {
    const { phone, childId } = await db.newLinkedFamily();
    const today = await dayFromToday();
    const yesterday = await dayFromToday(-1);
    const batch = {
      p_batch_id: randomUUID(),
      p_counts: [
        { day: yesterday, seen: 4, hidden: 2 },
        { day: today, seen: 1, hidden: 0 },
      ],
    };
    await Promise.all(
      Array.from({ length: 5 }, () => phone.call('sync_device', batch)),
    );
    // A report without counts in between must not make the phone "forget".
    await phone.call('sync_device');
    await phone.call('sync_device', batch);
    await phone.call('sync_device', {
      p_batch_id: randomUUID(),
      p_counts: [{ day: today, seen: 2, hidden: 1 }],
    });
    expect(await reportsOf(childId)).toEqual([
      { day: yesterday, seen: 4, hidden: 2, screen_time_ms: 0 },
      { day: today, seen: 3, hidden: 1, screen_time_ms: 0 },
    ]);
  });

  test('counts need a batch id', async () => {
    const { phone } = await db.newLinkedFamily();
    await expect(
      phone.call('sync_device', { p_counts: [] }),
    ).rejects.toMatchObject({ message: 'batch_id_required' });
  });

  test('ignores wrong dates and impossible counts', async () => {
    const { phone, childId } = await db.newLinkedFamily();
    const today = await dayFromToday();
    await phone.call('sync_device', {
      p_batch_id: randomUUID(),
      p_counts: [
        { day: '1970-01-01', seen: 5, hidden: 5 },
        { day: await dayFromToday(2), seen: 5, hidden: 5 },
        { day: null, seen: 5, hidden: 5 },
        { day: today, seen: -5, hidden: 2000000000 },
        { day: today, hidden: 2000000000 },
      ],
      p_screen_time: [{ day: '1970-01-01', total_ms: 5, apps: [] }],
    });
    expect(await reportsOf(childId)).toEqual([
      { day: today, seen: 0, hidden: 100000, screen_time_ms: 0 },
    ]);
  });

  test("screen time replaces the day's earlier numbers", async () => {
    const { phone, childId } = await db.newLinkedFamily();
    const day = await dayFromToday();
    const send = (total_ms, apps) =>
      phone.call('sync_device', { p_screen_time: [{ day, total_ms, apps }] });

    await phone.call('sync_device', {
      p_batch_id: randomUUID(),
      p_counts: [{ day, seen: 7, hidden: 3 }],
    });
    await send(1000, [
      { package: 'com.youtube', name: 'YouTube', ms: 700 },
      { package: 'com.old', name: 'Old', ms: 300 },
    ]);
    await send(5000, [
      { package: 'com.youtube', name: 'YouTube', ms: 4000 },
      { package: 'com.noname', name: '', ms: 1000 },
    ]);
    expect(await reportsOf(childId)).toEqual([
      { day, seen: 7, hidden: 3, screen_time_ms: 5000 },
    ]);
    expect(await appsOf(childId)).toEqual([
      { package_name: 'com.youtube', app_name: 'YouTube', used_ms: 4000 },
      { package_name: 'com.noname', app_name: 'com.noname', used_ms: 1000 },
    ]);
  });

  test('keeps the 10 most-used apps and copes with bad app data', async () => {
    const { phone, childId } = await db.newLinkedFamily();
    const day = await dayFromToday();
    await phone.call('sync_device', {
      p_screen_time: [
        {
          day,
          total_ms: 999999999999,
          apps: [
            ...Array.from({ length: 14 }, (_, i) => ({
              package: `app.${i}`,
              name: `App ${i}`,
              ms: i,
            })),
            { package: 'app.13', name: 'Twice', ms: 5 },
            { package: '', name: 'No package', ms: 99 },
            { name: 'Missing package', ms: 99 },
            {
              package: `long.${'x'.repeat(400)}`,
              name: 'y'.repeat(400),
              ms: -1,
            },
          ],
        },
      ],
    });
    expect((await reportsOf(childId))[0].screen_time_ms).toBe(86400000);
    const apps = await appsOf(childId);
    expect(apps.map(app => app.used_ms)).toEqual([
      13, 12, 11, 10, 9, 8, 7, 6, 5, 4,
    ]);

    await phone.call('sync_device', {
      p_screen_time: [{ day, total_ms: 1, apps: 'broken' }],
    });
    expect(await appsOf(childId)).toEqual([]);
  });
});

// ----------------------------------------------------------- at the same time

describe('things that happen at the same moment', () => {
  test('reporting while the parent changes, unlinks or removes never gets stuck', async () => {
    const day = await dayFromToday();
    const oneFamily = async index => {
      const { parent, phone, childId } = await db.newLinkedFamily();
      const work = [
        ...Array.from({ length: 6 }, () =>
          phone.call('sync_device', {
            p_protection_on: index % 2 === 0,
            p_batch_id: randomUUID(),
            p_counts: [{ day, seen: 1, hidden: 1 }],
            p_screen_time: [
              { day, total_ms: 5, apps: [{ package: 'a', name: 'A', ms: 5 }] },
            ],
          }),
        ),
        parent.query('update public.children set daily_limit = 9'),
        [
          () => parent.query('delete from public.children'),
          () => parent.query('delete from public.devices'),
          () => parent.call('delete_my_account'),
        ][index % 3](),
      ];
      await Promise.all(work); // a deadlock would reject one of these
      expect(await phone.call('sync_device')).toEqual({ linked: false });
      expect(
        await db.admin('select 1 from public.devices where child_id = $1', [
          childId,
        ]),
      ).toEqual([]);
    };
    for (let round = 0; round < 10; round++) {
      await Promise.all(
        Array.from({ length: 6 }, (_, i) => oneFamily(round + i)),
      );
    }
  }, 60000);

  test('pairing while the parent asks for a new code never gets stuck', async () => {
    for (let round = 0; round < 25; round++) {
      const { parent, childId, code } = await db.newFamily();
      const phone = await db.newPhone();
      const [reply, issued] = await Promise.allSettled([
        redeem(phone, code),
        parent.call('issue_pairing_code', { p_child_id: childId }),
      ]);
      expect(reply.status).toBe('fulfilled');
      if (reply.value.status === 'linked') {
        expect(issued.reason?.message).toBe('child_already_linked');
      } else {
        expect(reply.value.status).toBe('not_found');
        expect((await redeem(phone, issued.value.code)).status).toBe('linked');
      }
    }
  }, 60000);
});

// ------------------------------------------------------------ live updates

describe('live updates', () => {
  const messagesFor = parent =>
    db.admin(
      "select payload ->> 'table' as table, payload ->> 'child_id' as child_id, event, private from realtime.messages where topic = $1 order by inserted_at",
      ['family:' + parent.id],
    );

  test('tells the parent about changes that matter, and only those', async () => {
    const { parent, phone, childId } = await db.newLinkedFamily();
    const day = await dayFromToday();
    let known = (await messagesFor(parent)).length;
    expect(known).toBe(2); // child added, phone linked

    const newMessages = async work => {
      await work();
      const all = await messagesFor(parent);
      const fresh = all.slice(known);
      known = all.length;
      fresh.forEach(message =>
        expect(message).toMatchObject({
          child_id: childId,
          event: 'family_changed',
          private: true,
        }),
      );
      return fresh.map(message => message.table);
    };

    const sync = args => () => phone.call('sync_device', args);
    const count = () =>
      sync({ p_batch_id: randomUUID(), p_counts: [{ day, seen: 1 }] })();

    expect(await newMessages(sync({ p_protection_on: true }))).toEqual([
      'devices',
    ]);
    expect(await newMessages(sync({ p_protection_on: true }))).toEqual([]);
    expect(await newMessages(count)).toEqual(['daily_reports']);
    expect(await newMessages(count)).toEqual(['daily_reports']);
    expect(
      await newMessages(sync({ p_screen_time: [{ day, total_ms: 5 }] })),
    ).toEqual([]);
    const setLimit = () =>
      parent.query('update public.children set daily_limit = 7');
    expect(await newMessages(setLimit)).toEqual(['children']);
    expect(await newMessages(setLimit)).toEqual([]);
    expect(
      await newMessages(() => parent.query('delete from public.devices')),
    ).toEqual(['devices']);
    expect(
      await newMessages(() => parent.query('delete from public.children')),
    ).toEqual(['children']);
  });

  test('only the parent can listen to their channel, and nobody can send', async () => {
    const { parent, phone } = await db.newLinkedFamily();
    const stranger = await db.newParent();
    const topic = 'family:' + parent.id;
    const canListen = user =>
      db.request('authenticated', user.claims, async run => {
        await run("select set_config('realtime.topic', $1, true)", [topic]);
        const rows = await run(
          'select 1 from realtime.messages where topic = $1',
          [topic],
        );
        return rows.length > 0;
      });
    expect(await canListen(parent)).toBe(true);
    expect(await canListen(stranger)).toBe(false);
    expect(await canListen(phone)).toBe(false);
    for (const user of [parent, phone, stranger]) {
      await expect(
        user.query(
          "insert into realtime.messages (topic, extension, private) values ($1, 'broadcast', true)",
          [topic],
        ),
      ).rejects.toMatchObject(DENIED);
    }
  });

  test('a problem with live updates never stops the real change', async () => {
    const { parent } = await db.newFamily();
    await db.admin(
      "alter table realtime.messages add constraint broken check (topic <> 'family:" +
        parent.id +
        "') not valid",
    );
    try {
      await parent.query('update public.children set daily_limit = 3');
    } finally {
      await db.admin('alter table realtime.messages drop constraint broken');
    }
    expect(
      await parent.query('select daily_limit from public.children'),
    ).toEqual([{ daily_limit: 3 }]);
  });
});

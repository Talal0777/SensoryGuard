/** Child mode: a parent's own phone that is given to a child for a while. */
const { randomUUID } = require('crypto');
const db = require('./harness');

afterAll(db.close);

const DENIED = { code: '42501' };
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "2026-12-31" for the database's today plus `offset` days. */
async function dayFromToday(offset = 0) {
  const [row] = await db.admin('select current_date + $1::int as day', [
    offset,
  ]);
  return row.day;
}

/** The time `ms` ago, as the phone sends it. */
const ago = ms => new Date(Date.now() - ms).toISOString();

/** A session that started an hour ago and is still running. */
const newSession = (childId, changes = {}) => ({
  id: randomUUID(),
  child_id: childId,
  started_at: ago(HOUR),
  ended_at: null,
  days: [],
  ...changes,
});

const send = (phone, sessions, batchId = randomUUID()) =>
  phone.call('sync_shared_phone', {
    p_batch_id: batchId,
    p_sessions: sessions,
  });

const saved = session =>
  db
    .admin(
      'select child_id, phone_id, phone_model, started_at, ended_at from public.child_mode_sessions where id = $1',
      [session.id],
    )
    .then(rows => rows[0]);

const daysOf = session =>
  db.admin(
    'select day, seen, hidden, screen_time_ms from public.child_mode_days where session_id = $1 order by day',
    [session.id],
  );

const appsOf = session =>
  db.admin(
    'select package_name, app_name, used_ms from public.child_mode_apps where session_id = $1 order by used_ms desc, package_name',
    [session.id],
  );

const addChild = async (parent, name = 'Ali') =>
  (
    await parent.call('create_child', {
      p_name: name,
      p_child_id: randomUUID(),
    })
  ).child_id;

/** A parent with one linked child, and the parent's own shared phone. */
async function newSharingFamily() {
  const family = await db.newLinkedFamily();
  return { ...family, shared: await db.newSharedPhone(family.parent) };
}

// ------------------------------------------------------------- registration

describe('registering a shared phone', () => {
  const register = (phone, code, model = 'Parent Phone') =>
    phone.call('register_shared_phone', { p_code: code, p_model: model });
  const issue = async parent =>
    (await parent.call('issue_shared_phone_code')).code;

  test('a phone registers with a code of its parent', async () => {
    const { parent, childId } = await db.newFamily();
    const issued = await parent.call('issue_shared_phone_code');
    expect(issued).toEqual({
      code: expect.stringMatching(/^[0-9a-f-]{36}$/),
      expires_in_ms: 300000,
    });
    const phone = await db.newPhone();
    expect(await register(phone, issued.code, '  Pixel 9  ')).toEqual({
      status: 'registered',
      registered: true,
      children: [
        {
          child_id: childId,
          child_name: 'Sara',
          demo_mode: false,
          daily_limit: 0,
          screen_time_limit: 0,
          other_phones: [],
        },
      ],
    });
    expect(await parent.query('select * from public.shared_phones')).toEqual([
      {
        id: phone.id,
        parent_id: parent.id,
        model: 'Pixel 9',
        registered_at: expect.any(Date),
        last_seen_at: expect.any(Date),
        protection_on: null,
        protection_changed_at: null,
      },
    ]);
    // It is not the child's phone.
    expect(await parent.query('select id from public.devices')).toEqual([]);
    expect(await phone.call('sync_device')).toEqual({ linked: false });
  });

  test('registering again ends a session that the phone has lost', async () => {
    const { parent, childId, shared } = await newSharingFamily();
    const other = await db.newSharedPhone(parent);
    const lost = newSession(childId);
    const elsewhere = newSession(childId);
    await send(shared, [lost]);
    await send(other, [elsewhere]);
    const [{ last_seen_at }] = await db.admin(
      'select last_seen_at from public.shared_phones where id = $1',
      [shared.id],
    );
    expect((await register(shared, await issue(parent))).status).toBe(
      'registered',
    );
    expect((await saved(lost)).ended_at).toEqual(last_seen_at);
    expect((await saved(elsewhere)).ended_at).toBeNull();
    // The real end, if the phone knows it after all, still counts.
    const ended_at = ago(-1000);
    await send(shared, [{ ...lost, ended_at }]);
    expect((await saved(lost)).ended_at).toEqual(new Date(ended_at));
  });

  test('a code works for one phone only, and again for that phone', async () => {
    const parent = await db.newParent();
    const code = await issue(parent);
    const phones = await Promise.all(Array.from({ length: 6 }, db.newPhone));
    const replies = await Promise.all(
      phones.map(phone => register(phone, code)),
    );
    const statuses = replies.map(reply => reply.status);
    expect([...statuses].sort()).toEqual([
      'registered',
      ...Array(5).fill('used'),
    ]);
    const winner = phones[statuses.indexOf('registered')];
    expect((await register(winner, code)).status).toBe('registered');
    expect(await parent.query('select id from public.shared_phones')).toEqual([
      { id: winner.id },
    ]);
  });

  test('the same phone asking several times at once registers once', async () => {
    const parent = await db.newParent();
    const phone = await db.newPhone();
    const code = await issue(parent);
    const replies = await Promise.all(
      Array.from({ length: 4 }, () => register(phone, code)),
    );
    expect(replies.map(reply => reply.status)).toEqual(
      Array(4).fill('registered'),
    );
  });

  test('wrong, expired and replaced codes are refused', async () => {
    const parent = await db.newParent();
    const phone = await db.newPhone();
    expect(await register(phone, randomUUID())).toEqual({
      status: 'not_found',
    });
    expect(await register(phone, null)).toEqual({ status: 'not_found' });

    const old = await issue(parent);
    const code = await issue(parent);
    expect(await register(phone, old)).toEqual({ status: 'not_found' });
    await db.admin(
      "update private.shared_phone_codes set expires_at = now() - interval '1 second' where code = $1",
      [code],
    );
    expect(await register(phone, code)).toEqual({ status: 'expired' });
    expect(await phone.call('sync_shared_phone')).toEqual({
      registered: false,
    });
  });

  test("a child's pairing code and a shared phone code do not mix", async () => {
    const { parent, code } = await db.newFamily();
    const phone = await db.newPhone();
    await expect(register(phone, code)).rejects.toMatchObject({
      code: '22P02',
    });
    expect(
      await phone.call('redeem_pairing_code', {
        p_code: await issue(parent),
        p_model: 'X',
      }),
    ).toEqual({ status: 'not_found' });
  });

  test("a child's own phone cannot become a shared phone", async () => {
    const { parent, phone, childId } = await db.newLinkedFamily();
    expect(await register(phone, await issue(parent))).toEqual({
      status: 'already_linked',
    });
    expect((await phone.call('sync_device')).child_id).toBe(childId);
  });

  test('a shared phone that becomes a child phone stops being shared', async () => {
    const { parent, childId, shared } = await newSharingFamily();
    const session = newSession(childId);
    await send(shared, [session]);
    const other = await db.newFamily();
    expect(
      await shared.call('redeem_pairing_code', {
        p_code: other.code,
        p_model: 'X',
      }),
    ).toMatchObject({ status: 'linked', child_id: other.childId });
    expect(await parent.query('select id from public.shared_phones')).toEqual(
      [],
    );
    expect((await saved(session)).ended_at).toEqual(expect.any(Date));
    expect(await shared.call('sync_shared_phone')).toEqual({
      registered: false,
    });
  });

  test('a phone moves to another parent only with their code', async () => {
    const first = await newSharingFamily();
    const session = newSession(first.childId);
    await send(first.shared, [session]);
    const second = await db.newFamily();

    const reply = await register(first.shared, await issue(second.parent));
    expect(reply.children.map(child => child.child_id)).toEqual([
      second.childId,
    ]);
    expect((await saved(session)).ended_at).toEqual(expect.any(Date));
    expect(
      await first.parent.query('select id from public.shared_phones'),
    ).toEqual([]);
    expect(
      (await send(first.shared, [newSession(first.childId)])).rejected,
    ).toEqual([{ id: expect.any(String), reason: 'child_not_found' }]);
  });

  test('registering does not reset the count of wrong pairing codes', async () => {
    const { code } = await db.newFamily();
    const phone = await db.newPhone();
    const guess = value =>
      phone.call('redeem_pairing_code', { p_code: value, p_model: 'X' });
    for (let i = 0; i < 10; i++) {
      await guess('ZZZZZZ');
    }
    await register(phone, await issue(await db.newParent()));
    expect(await guess(code)).toEqual({ status: 'too_many_attempts' });
  });

  test('keeps 20 phones; the one not heard from longest makes room', async () => {
    const parent = await db.newParent();
    const phones = [];
    for (let i = 0; i < 20; i++) {
      phones.push(await db.newSharedPhone(parent));
    }
    await phones[0].call('sync_shared_phone');
    const added = await db.newSharedPhone(parent);
    const kept = (
      await parent.query('select id from public.shared_phones')
    ).map(row => row.id);
    expect(kept.sort()).toEqual(
      [phones[0], ...phones.slice(2), added].map(phone => phone.id).sort(),
    );
  });
});

// --------------------------------------------------------------- who may what

describe('child mode of one family is closed to others', () => {
  let family;
  let session;
  let stranger;

  beforeAll(async () => {
    family = await newSharingFamily();
    stranger = await newSharingFamily();
    session = newSession(family.childId, {
      days: [
        {
          day: await dayFromToday(),
          seen: 2,
          hidden: 1,
          total_ms: 9000,
          apps: [{ package: 'a.b', name: 'A', ms: 9000 }],
        },
      ],
    });
    expect((await send(family.shared, [session])).rejected).toEqual([]);
  });

  test.each([
    'select id from public.shared_phones where id = $2',
    'select id, child_id, phone_id, phone_model, started_at, ended_at from public.child_mode_sessions where id = $1',
    'select * from public.child_mode_days where session_id = $1',
    'select * from public.child_mode_apps where session_id = $1',
  ])('only the parent can read: %s', async sql => {
    // Both values are used, whichever table is read.
    const query = `with ids as (select $1::uuid, $2::uuid) ${sql}`;
    const ids = [session.id, family.shared.id];
    expect(await family.parent.query(query, ids)).toHaveLength(1);
    for (const user of [
      stranger.parent,
      stranger.phone,
      stranger.shared,
      family.phone,
      family.shared,
    ]) {
      expect(await user.query(query, ids)).toEqual([]);
    }
    await expect(
      db.request('anon', null, run => run(query, ids)),
    ).rejects.toMatchObject(DENIED);
  });

  test.each([
    "insert into public.shared_phones (id, parent_id, model) values ($1, $1, 'X')",
    'update public.shared_phones set parent_id = $1',
    'delete from public.shared_phones where id <> $1',
    "insert into public.child_mode_sessions (id, child_id, phone_id, phone_model, started_at) values ($1, $1, $1, 'X', now())",
    'update public.child_mode_sessions set ended_at = now() where id <> $1',
    'delete from public.child_mode_sessions where id <> $1',
    'insert into public.child_mode_days (session_id, day) values ($1, now())',
    'update public.child_mode_days set seen = 0 where session_id <> $1',
    'delete from public.child_mode_days where session_id <> $1',
    "insert into public.child_mode_apps values ($1, now(), 'a', 'a', 1)",
    'delete from public.child_mode_apps where session_id <> $1',
    'select code from private.shared_phone_codes where parent_id = $1',
    'select recent_batch_ids from public.child_mode_sessions where id = $1',
    'select private.shared_phone_state($1)',
    'select private.use_on_other_phones($1, $1)',
  ])('refused for the parent and the phone: %s', async sql => {
    for (const user of [family.parent, family.shared]) {
      await expect(user.query(sql, [user.id])).rejects.toMatchObject(DENIED);
    }
  });

  test("parents and phones cannot use each other's functions", async () => {
    const { parent, shared } = family;
    const code = { p_code: randomUUID(), p_model: 'X' };
    for (const [user, name, args] of [
      [shared, 'issue_shared_phone_code', {}],
      [shared, 'remove_shared_phone', { p_phone_id: shared.id }],
      [shared, 'create_child', { p_name: 'X', p_child_id: randomUUID() }],
      [shared, 'delete_my_account', {}],
      [parent, 'register_shared_phone', code],
      [parent, 'sync_shared_phone', {}],
      // A login without the "anonymous" mark is trusted with neither.
      [db.session(parent.id, undefined), 'issue_shared_phone_code', {}],
      [db.session(shared.id, undefined), 'sync_shared_phone', {}],
    ]) {
      await expect(user.call(name, args)).rejects.toMatchObject(DENIED);
    }
    for (const call of [
      'public.issue_shared_phone_code()',
      'public.register_shared_phone(null, null)',
      'public.remove_shared_phone(null)',
      'public.sync_shared_phone()',
    ]) {
      await expect(
        db.request('anon', null, run => run(`select ${call}`)),
      ).rejects.toMatchObject(DENIED);
    }
  });

  test('ids of another family are refused and change nothing', async () => {
    const day = await dayFromToday();
    const before = [await saved(session), await daysOf(session)];
    const days = [{ day, seen: 50, hidden: 50, total_ms: 99000 }];

    // Another family's child, and a child that does not exist: same answer.
    const forged = newSession(family.childId, { days });
    const unknown = newSession(randomUUID(), { days });
    // Another family's session, with their child and with its own.
    const stolen = { ...session, ended_at: ago(0), days };
    const renamed = { ...stolen, child_id: stranger.childId };
    const reply = await send(stranger.shared, [forged, unknown]);
    expect(reply.rejected).toHaveLength(2);
    reply.rejected.forEach(({ reason }) =>
      expect(reason).toBe('child_not_found'),
    );
    expect((await send(stranger.shared, [stolen])).rejected).toEqual([
      { id: session.id, reason: 'child_not_found' },
    ]);
    expect((await send(stranger.shared, [renamed])).rejected).toEqual([
      { id: session.id, reason: 'session_conflict' },
    ]);
    expect(await saved(forged)).toBeUndefined();
    expect([await saved(session), await daysOf(session)]).toEqual(before);

    await stranger.parent.call('remove_shared_phone', {
      p_phone_id: family.shared.id,
    });
    expect(
      await family.parent.query('select id from public.shared_phones'),
    ).toEqual([{ id: family.shared.id }]);
  });

  test('a phone that is not registered saves nothing', async () => {
    const phone = await db.newPhone();
    const attempt = newSession(family.childId);
    expect(await send(phone, [attempt])).toEqual({ registered: false });
    expect(await family.phone.call('sync_shared_phone')).toEqual({
      registered: false,
    });
    expect(await saved(attempt)).toBeUndefined();
  });
});

// ------------------------------------------------------------------- reports

describe("the shared phone's report", () => {
  test('returns the controls of every child, and only of this family', async () => {
    const { parent, childId, shared } = await newSharingFamily();
    await newSharingFamily();
    const second = await addChild(parent);
    await parent.query(
      'update public.children set daily_limit = 5, screen_time_limit = 60, demo_mode = true where id = $1',
      [childId],
    );
    expect(await shared.call('sync_shared_phone')).toEqual({
      registered: true,
      rejected: [],
      children: [
        {
          child_id: childId,
          child_name: 'Sara',
          demo_mode: true,
          daily_limit: 5,
          screen_time_limit: 60,
          other_phones: [],
        },
        {
          child_id: second,
          child_name: 'Ali',
          demo_mode: false,
          daily_limit: 0,
          screen_time_limit: 0,
          other_phones: [],
        },
      ],
    });
  });

  test('records the status, and when protection last changed', async () => {
    const { parent, shared } = await newSharingFamily();
    const status = async () =>
      (await parent.query('select * from public.shared_phones'))[0];
    await shared.call('sync_shared_phone', { p_protection_on: true });
    const first = await status();
    expect(first.protection_on).toBe(true);
    await shared.call('sync_shared_phone', { p_protection_on: true });
    await shared.call('sync_shared_phone');
    const second = await status();
    expect(second.protection_on).toBe(true);
    expect(second.protection_changed_at).toEqual(first.protection_changed_at);
    expect(second.last_seen_at.getTime()).toBeGreaterThan(
      first.last_seen_at.getTime(),
    );
    await shared.call('sync_shared_phone', { p_protection_on: false });
    const third = await status();
    expect(third.protection_on).toBe(false);
    expect(third.protection_changed_at.getTime()).toBeGreaterThan(
      first.protection_changed_at.getTime(),
    );
  });

  test('a session starts, is reported and ends', async () => {
    const { childId, shared } = await newSharingFamily();
    const day = await dayFromToday();
    const session = newSession(childId);
    await send(shared, [session]);
    expect(await saved(session)).toEqual({
      child_id: childId,
      phone_id: shared.id,
      phone_model: 'Parent Phone',
      started_at: new Date(session.started_at),
      ended_at: null,
    });

    const youtube = ms => [{ package: 'com.youtube', name: 'YouTube', ms }];
    await send(shared, [
      {
        ...session,
        days: [
          { day, seen: 2, hidden: 0, total_ms: 60000, apps: youtube(60000) },
        ],
      },
    ]);
    const ended_at = ago(0);
    await send(shared, [
      {
        ...session,
        ended_at,
        days: [
          { day, seen: 1, hidden: 1, total_ms: 90000, apps: youtube(80000) },
        ],
      },
    ]);
    expect((await saved(session)).ended_at).toEqual(new Date(ended_at));
    expect(await daysOf(session)).toEqual([
      { day, seen: 3, hidden: 1, screen_time_ms: 90000 },
    ]);
    expect(await appsOf(session)).toEqual([
      { package_name: 'com.youtube', app_name: 'YouTube', used_ms: 80000 },
    ]);
  });

  test('adds each batch of counts once, however often it is sent', async () => {
    const { childId, shared } = await newSharingFamily();
    const day = await dayFromToday();
    const session = newSession(childId, {
      days: [{ day, seen: 3, hidden: 1, total_ms: 5000 }],
    });
    const batch = randomUUID();
    await Promise.all(
      Array.from({ length: 5 }, () => send(shared, [session], batch)),
    );
    await shared.call('sync_shared_phone');
    await send(shared, [session], batch);
    expect(await daysOf(session)).toEqual([
      { day, seen: 3, hidden: 1, screen_time_ms: 5000 },
    ]);
    await send(shared, [session]);
    expect(await daysOf(session)).toEqual([
      { day, seen: 6, hidden: 2, screen_time_ms: 5000 },
    ]);
  });

  test('a repeat that arrives after newer batches is not added', async () => {
    const { childId, shared } = await newSharingFamily();
    const day = await dayFromToday();
    const session = newSession(childId, { days: [{ day, seen: 1 }] });
    const late = randomUUID();
    await send(shared, [session], late);
    for (let i = 0; i < 19; i++) {
      await send(shared, [session]);
    }
    await send(shared, [session], late);
    expect(await daysOf(session)).toMatchObject([{ seen: 20 }]);
  });

  test('a repeat is recognised after the phone was removed and came back', async () => {
    const { parent, childId, shared } = await newSharingFamily();
    const day = await dayFromToday();
    const session = newSession(childId, { days: [{ day, seen: 3 }] });
    const batch = randomUUID();
    await send(shared, [session], batch);
    await parent.call('remove_shared_phone', { p_phone_id: shared.id });
    expect(await send(shared, [session], batch)).toEqual({
      registered: false,
    });
    const { code } = await parent.call('issue_shared_phone_code');
    await shared.call('register_shared_phone', { p_code: code, p_model: 'X' });
    const ended = { ...session, ended_at: ago(0) };
    expect((await send(shared, [ended], batch)).rejected).toEqual([]);
    expect(await daysOf(session)).toMatchObject([{ day, seen: 3 }]);
    expect((await saved(session)).ended_at).toEqual(new Date(ended.ended_at));
  });

  test('sessions need a batch id', async () => {
    const { shared } = await newSharingFamily();
    await expect(
      shared.call('sync_shared_phone', { p_sessions: [] }),
    ).rejects.toMatchObject({ message: 'batch_id_required' });
  });

  test('the time without protection is kept, and never goes down', async () => {
    const { parent, childId, shared } = await newSharingFamily();
    const session = newSession(childId);
    const read = async () =>
      (
        await parent.query(
          'select unprotected_ms::integer as ms from public.child_mode_sessions where id = $1',
          [session.id],
        )
      )[0].ms;
    await send(shared, [session]);
    expect(await read()).toBe(0);
    await send(shared, [{ ...session, unprotected_ms: 90000 }]);
    expect(await read()).toBe(90000);
    for (const unprotected_ms of [60000, -5, null]) {
      await send(shared, [{ ...session, unprotected_ms }]);
      expect(await read()).toBe(90000);
    }
    await send(shared, [
      { ...session, unprotected_ms: 120000, ended_at: ago(0) },
    ]);
    expect(await read()).toBe(120000);
  });

  test('two sessions in a day, made and ended without internet', async () => {
    const { parent, childId, shared } = await newSharingFamily();
    const second = await addChild(parent);
    const day = await dayFromToday();
    const morning = newSession(childId, {
      started_at: ago(5 * HOUR),
      ended_at: ago(4 * HOUR),
      days: [{ day, seen: 4, total_ms: 1000 }],
    });
    const noon = newSession(childId, {
      started_at: ago(3 * HOUR),
      ended_at: ago(2 * HOUR),
      days: [{ day, seen: 5, total_ms: 2000 }],
    });
    const now = newSession(second, { days: [{ day, seen: 6 }] });
    // In any order, all in one report.
    const reply = await send(shared, [now, noon, morning]);
    expect(reply.rejected).toEqual([]);
    expect(await daysOf(morning)).toMatchObject([{ seen: 4 }]);
    expect(await daysOf(noon)).toMatchObject([{ seen: 5 }]);
    expect((await saved(now)).ended_at).toBeNull();
    expect((await saved(noon)).ended_at).toEqual(new Date(noon.ended_at));

    expect(
      await parent.query(
        `select s.child_id, sum(d.seen) as seen
         from public.child_mode_sessions s
         join public.child_mode_days d on d.session_id = s.id
         group by s.child_id order by seen`,
      ),
    ).toEqual([
      { child_id: second, seen: 6 },
      { child_id: childId, seen: 9 },
    ]);
  });

  test('a session over midnight has both days', async () => {
    const { childId, shared } = await newSharingFamily();
    const [yesterday, today] = [await dayFromToday(-1), await dayFromToday()];
    const session = newSession(childId, {
      started_at: ago(DAY),
      days: [
        { day: yesterday, seen: 2, total_ms: 100 },
        { day: today, seen: 3, total_ms: 200 },
      ],
    });
    await send(shared, [session]);
    await send(shared, [
      { ...session, days: [{ day: today, seen: 1, total_ms: 300 }] },
    ]);
    expect(await daysOf(session)).toEqual([
      { day: yesterday, seen: 2, hidden: 0, screen_time_ms: 100 },
      { day: today, seen: 4, hidden: 0, screen_time_ms: 300 },
    ]);
  });

  test('a new session ends one that was left running on the same phone', async () => {
    const { childId, shared } = await newSharingFamily();
    const left = newSession(childId, { started_at: ago(3 * HOUR) });
    const next = newSession(childId, { started_at: ago(HOUR) });
    await send(shared, [left]);
    await send(shared, [next]);
    expect((await saved(left)).ended_at).toEqual(new Date(next.started_at));
    expect((await saved(next)).ended_at).toBeNull();
  });

  test('two shared phones can be in child mode at the same time', async () => {
    const { parent, childId, shared } = await newSharingFamily();
    const tablet = await db.newSharedPhone(parent, 'Tablet');
    const [one, two] = [newSession(childId), newSession(childId)];
    await send(shared, [one]);
    await send(tablet, [two]);
    expect((await saved(one)).ended_at).toBeNull();
    expect((await saved(two)).ended_at).toBeNull();
    // Nor can one phone of a family change the other's session.
    expect(
      (await send(tablet, [{ ...one, ended_at: ago(0) }])).rejected,
    ).toEqual([{ id: one.id, reason: 'session_conflict' }]);
  });

  test('recorded usage never goes down', async () => {
    const { parent, childId, shared } = await newSharingFamily();
    const second = await addChild(parent);
    const day = await dayFromToday();
    const app = ms => [{ package: 'a.b', name: 'A', ms }];
    const session = newSession(childId, {
      ended_at: ago(MINUTE),
      days: [{ day, seen: 5, hidden: 2, total_ms: 9000, apps: app(9000) }],
    });
    await send(shared, [session]);
    await send(shared, [
      {
        ...session,
        started_at: ago(30 * MINUTE),
        ended_at: ago(20 * MINUTE),
        days: [{ day, seen: -5, hidden: -2, total_ms: 1, apps: app(1) }],
      },
    ]);
    await send(shared, [{ ...session, ended_at: null, days: [] }]);
    expect(
      (await send(shared, [{ ...session, child_id: second }])).rejected,
    ).toEqual([{ id: session.id, reason: 'session_conflict' }]);

    expect(await saved(session)).toMatchObject({
      child_id: childId,
      started_at: new Date(session.started_at),
      ended_at: new Date(session.ended_at),
    });
    expect(await daysOf(session)).toEqual([
      { day, seen: 5, hidden: 2, screen_time_ms: 9000 },
    ]);
    expect(await appsOf(session)).toMatchObject([{ used_ms: 9000 }]);
  });

  test('refuses impossible times, and still saves the good sessions', async () => {
    const { childId, shared } = await newSharingFamily();
    const good = newSession(childId);
    const bad = [
      { id: null },
      { started_at: null },
      { started_at: ago(-2 * DAY) },
      { started_at: ago(41 * DAY), ended_at: ago(40 * DAY) },
      { started_at: 'infinity' },
      { started_at: '-infinity' },
      { ended_at: 'infinity' },
      { ended_at: ago(-2 * DAY) },
      { ended_at: ago(2 * HOUR) },
    ].map(changes => newSession(childId, changes));
    const reply = await send(shared, [...bad, good]);
    expect(reply.rejected).toHaveLength(bad.length);
    reply.rejected.forEach(({ reason }) => expect(reason).toBe('invalid'));
    expect(await saved(good)).toBeDefined();
    expect(
      await db.admin(
        'select id from public.child_mode_sessions where child_id = $1',
        [childId],
      ),
    ).toEqual([{ id: good.id }]);
  });

  test('ignores wrong dates and impossible numbers', async () => {
    const { childId, shared } = await newSharingFamily();
    const today = await dayFromToday();
    const session = newSession(childId, {
      started_at: ago(HOUR),
      ended_at: ago(0),
      days: [
        { day: '1970-01-01', seen: 5 },
        { day: await dayFromToday(-3), seen: 5 },
        { day: await dayFromToday(2), seen: 5 },
        { day: null, seen: 5 },
        { day: today, seen: -5, hidden: 2000000000, total_ms: 999999999999 },
        { day: today, hidden: 2000000000, apps: 'broken' },
      ],
    });
    expect((await send(shared, [session])).rejected).toEqual([]);
    const [only, ...others] = await daysOf(session);
    expect(others).toEqual([]);
    expect(only).toMatchObject({ day: today, seen: 0, hidden: 100000 });
    // Not longer than the session itself.
    expect(only.screen_time_ms).toBeGreaterThanOrEqual(HOUR - 1000);
    expect(only.screen_time_ms).toBeLessThanOrEqual(HOUR + 1000);

    const broken = newSession(childId, { days: 'broken' });
    expect((await send(shared, [broken])).rejected).toEqual([]);
    expect(await daysOf(broken)).toEqual([]);
  });

  test('keeps the 10 most-used apps', async () => {
    const { childId, shared } = await newSharingFamily();
    const day = await dayFromToday();
    const apps = Array.from({ length: 14 }, (_, i) => ({
      package: `app.${i}`,
      name: i === 13 ? '' : `App ${i}`,
      ms: i,
    }));
    const session = newSession(childId, { days: [{ day, apps }] });
    await send(shared, [session]);
    // An app that is missing from a later report keeps its time.
    await send(shared, [
      {
        ...session,
        days: [
          {
            day,
            apps: [
              { package: 'app.0', name: 'App 0', ms: 50 },
              { package: '', name: 'No package', ms: 99 },
              { name: 'Missing package', ms: 99 },
            ],
          },
        ],
      },
    ]);
    const kept = await appsOf(session);
    expect(kept.map(app => app.used_ms)).toEqual([
      50, 13, 12, 11, 10, 9, 8, 7, 6, 5,
    ]);
    expect(kept[1].app_name).toBe('app.13');
  });

  test('stops at 200 sessions of a child in a day', async () => {
    const { childId, shared } = await newSharingFamily();
    const sessions = Array.from({ length: 201 }, (_, i) =>
      newSession(childId, {
        started_at: ago(HOUR - i * 1000),
        ended_at: ago(HOUR - i * 1000),
      }),
    );
    expect((await send(shared, sessions)).rejected).toEqual([
      { id: sessions[200].id, reason: 'too_many_sessions' },
    ]);
    // Those already saved can still be reported.
    expect((await send(shared, [sessions[0]])).rejected).toEqual([]);
  });
});

// --------------------------------------------------- one limit, all phones

describe('a daily limit counts for all phones together', () => {
  const useOf = (reply, childId) =>
    reply.children.find(child => child.child_id === childId).other_phones;

  test("the child's phone learns what was used on shared phones", async () => {
    const { parent, childId, phone, shared } = await newSharingFamily();
    const [yesterday, day] = [await dayFromToday(-1), await dayFromToday()];
    const before = await phone.call('sync_device');
    expect(before).toEqual({
      linked: true,
      child_id: childId,
      child_name: 'Sara',
      paired_at: expect.any(String),
      demo_mode: false,
      daily_limit: 0,
      screen_time_limit: 0,
      other_phones: [],
    });

    const tablet = await db.newSharedPhone(parent);
    await send(shared, [
      newSession(childId, {
        started_at: ago(DAY),
        ended_at: ago(HOUR),
        days: [
          { day: yesterday, seen: 9, total_ms: 900 },
          { day, seen: 2, hidden: 1, total_ms: 100 },
        ],
      }),
      newSession(childId, { days: [{ day, seen: 3, total_ms: 50 }] }),
    ]);
    await send(tablet, [
      newSession(childId, { days: [{ day, seen: 4, total_ms: 7 }] }),
      // Another child's use does not count.
      newSession(await addChild(parent), { days: [{ day, seen: 70 }] }),
    ]);
    // Nor does the phone's own.
    const reply = await phone.call('sync_device', {
      p_batch_id: randomUUID(),
      p_counts: [{ day, seen: 30, hidden: 0 }],
    });
    expect(reply.other_phones).toEqual([
      { day: yesterday, seen: 9, hidden: 0, screen_time_ms: 900 },
      { day, seen: 9, hidden: 1, screen_time_ms: 157 },
    ]);
  });

  test("a shared phone learns what was used on the child's phone and others", async () => {
    const { parent, childId, phone, shared } = await newSharingFamily();
    const day = await dayFromToday();
    const tablet = await db.newSharedPhone(parent);
    await phone.call('sync_device', {
      p_batch_id: randomUUID(),
      p_counts: [
        { day, seen: 5, hidden: 2 },
        { day: await dayFromToday(-5), seen: 80, hidden: 0 },
      ],
      p_screen_time: [{ day, total_ms: 1000 }],
    });
    await send(tablet, [
      newSession(childId, { days: [{ day, seen: 1, total_ms: 10 }] }),
    ]);
    const reply = await send(shared, [
      newSession(childId, { days: [{ day, seen: 40, total_ms: 400 }] }),
    ]);
    expect(useOf(reply, childId)).toEqual([
      { day, seen: 6, hidden: 2, screen_time_ms: 1010 },
    ]);
  });

  test('old sessions are left out', async () => {
    const { childId, phone, shared } = await newSharingFamily();
    await send(shared, [
      newSession(childId, {
        started_at: ago(6 * DAY),
        ended_at: ago(5 * DAY),
        days: [{ day: await dayFromToday(-5), seen: 9 }],
      }),
    ]);
    expect((await phone.call('sync_device')).other_phones).toEqual([]);
  });
});

// ------------------------------------------------------------------ removing

describe('removing', () => {
  test('a child removed during a session takes it along', async () => {
    const { parent, childId, shared } = await newSharingFamily();
    const second = await addChild(parent);
    const day = await dayFromToday();
    const session = newSession(childId, {
      days: [{ day, seen: 1, apps: [{ package: 'a', name: 'A', ms: 1 }] }],
    });
    await send(shared, [session]);
    await parent.query('delete from public.children where id = $1', [childId]);
    expect(await saved(session)).toBeUndefined();
    expect(await daysOf(session)).toEqual([]);
    expect(await appsOf(session)).toEqual([]);

    // The phone is told, and can carry on with another child.
    const next = newSession(second);
    const reply = await send(shared, [session, next]);
    expect(reply).toMatchObject({
      registered: true,
      rejected: [{ id: session.id, reason: 'child_not_found' }],
    });
    expect(reply.children.map(child => child.child_id)).toEqual([second]);
    expect(await saved(next)).toBeDefined();
  });

  test('removing a shared phone ends its session and keeps the history', async () => {
    const { parent, childId, shared } = await newSharingFamily();
    const day = await dayFromToday();
    const session = newSession(childId, { days: [{ day, seen: 1 }] });
    await send(shared, [session]);
    const [{ last_seen_at }] = await parent.query(
      'select last_seen_at from public.shared_phones',
    );
    await parent.call('remove_shared_phone', { p_phone_id: shared.id });
    expect(await saved(session)).toMatchObject({
      phone_model: 'Parent Phone',
      ended_at: last_seen_at,
    });
    expect(await daysOf(session)).toHaveLength(1);
    expect(await shared.call('sync_shared_phone')).toEqual({
      registered: false,
    });
    // Removing it again is fine.
    await parent.call('remove_shared_phone', { p_phone_id: shared.id });
  });

  test("unlinking the child's phone does not touch child mode", async () => {
    const { parent, childId, shared } = await newSharingFamily();
    const session = newSession(childId);
    await send(shared, [session]);
    await parent.query('delete from public.devices');
    expect((await saved(session)).ended_at).toBeNull();
    expect((await send(shared, [session])).rejected).toEqual([]);
  });

  test('deleting the account removes everything and nothing else', async () => {
    const mine = await newSharingFamily();
    const other = await newSharingFamily();
    const day = await dayFromToday();
    for (const family of [mine, other]) {
      family.session = newSession(family.childId, {
        days: [{ day, seen: 1, apps: [{ package: 'a', name: 'A', ms: 1 }] }],
      });
      await send(family.shared, [family.session]);
    }
    await mine.parent.call('delete_my_account');
    const left = async ({ parent, session }) =>
      Object.values(
        (
          await db.admin(
            `select
               (select count(*) from public.shared_phones where parent_id = $1) as phones,
               (select count(*) from private.shared_phone_codes where parent_id = $1) as codes,
               (select count(*) from public.child_mode_sessions where id = $2) as sessions,
               (select count(*) from public.child_mode_days where session_id = $2) as days,
               (select count(*) from public.child_mode_apps where session_id = $2) as apps`,
            [parent.id, session.id],
          )
        )[0],
      );
    expect(await left(mine)).toEqual([0, 0, 0, 0, 0]);
    expect(await left(other)).toEqual([1, 1, 1, 1, 1]);
    expect(await mine.shared.call('sync_shared_phone')).toEqual({
      registered: false,
    });
  });
});

// ----------------------------------------------------------- at the same time

describe('child mode while other things happen', () => {
  // PostgreSQL can lose a shared lock on a row that is being changed at that
  // moment, and then a report and the removal of the child block each other.
  // So nobody may change the child until the report is saved.
  test.each(['sync_device', 'sync_shared_phone'])(
    '%s keeps the child as it is until the report is saved',
    async report => {
      const { parent, childId, phone, shared } = await newSharingFamily();
      const [table, from] =
        report === 'sync_device'
          ? ['public.devices', phone]
          : ['public.shared_phones', shared];
      const changeChild = () =>
        db.request('authenticated', parent.claims, async run => {
          await run("set local lock_timeout = '300ms'");
          await run('update public.children set daily_limit = 9 where id = $1', [
            childId,
          ]);
        });

      let reporting;
      // Holds the report up in the middle, after it has locked the child.
      await db.request('postgres', null, async run => {
        await run(`select 1 from ${table} where id = $1 for update`, [from.id]);
        reporting = from.call(report);
        const isWaiting = async () =>
          (
            await db.admin(
              "select 1 from pg_stat_activity where wait_event_type = 'Lock' and query like $1",
              [`%public.${report}(%`],
            )
          ).length > 0;
        while (!(await isWaiting())) {
          await new Promise(resolve => setTimeout(resolve, 10));
        }
        await expect(changeChild()).rejects.toThrow('lock timeout');
      });
      await reporting;
      await changeChild();
      expect(
        await db.admin('select daily_limit from public.children where id = $1', [
          childId,
        ]),
      ).toEqual([{ daily_limit: 9 }]);
    },
  );

  test('reporting while the parent changes or removes never gets stuck', async () => {
    const day = await dayFromToday();
    const oneFamily = async index => {
      const { parent, childId, phone, shared } = await newSharingFamily();
      const second = await addChild(parent);
      const tablet = await db.newSharedPhone(parent);
      const moving = await db.newFamily();
      const session = newSession(childId);
      const report = (from, id) =>
        send(from, [
          { ...session, id, days: [{ day, seen: 1, total_ms: 5 }] },
          newSession(second, { days: [{ day, seen: 1 }] }),
        ]);
      // One child at a time, as the app does it.
      const removeChild = () =>
        parent.query('delete from public.children where id = $1', [childId]);
      const changeLimits = id =>
        parent.query(
          'update public.children set daily_limit = 9 where id = $1',
          [id],
        );
      await Promise.all([
        ...Array.from({ length: 4 }, () => report(shared, session.id)),
        ...Array.from({ length: 2 }, () => report(tablet, randomUUID())),
        phone.call('sync_device', {
          p_batch_id: randomUUID(),
          p_counts: [{ day, seen: 1, hidden: 1 }],
        }),
        ...[
          () => [removeChild()],
          () => [
            parent.call('remove_shared_phone', { p_phone_id: shared.id }),
            removeChild(),
          ],
          () => [
            changeLimits(childId),
            changeLimits(second),
            parent.call('delete_my_account'),
          ],
          () => [
            parent.call('delete_my_account'),
            shared.call('redeem_pairing_code', {
              p_code: moving.code,
              p_model: 'X',
            }),
          ],
          () => [
            parent.call('delete_my_account'),
            moving.parent.call('issue_shared_phone_code').then(({ code }) =>
              shared.call('register_shared_phone', {
                p_code: code,
                p_model: 'X',
              }),
            ),
          ],
        ][index % 5](),
      ]); // a deadlock would reject one of these
    };
    for (let round = 0; round < 10; round++) {
      await Promise.all(
        Array.from({ length: 5 }, (_, i) => oneFamily(round + i)),
      );
    }
  }, 60000);
});

// ------------------------------------------------------------ live updates

describe('live updates of child mode', () => {
  test('tells the parent about changes that matter, and only those', async () => {
    const { parent, childId } = await db.newLinkedFamily();
    const day = await dayFromToday();
    const messages = () =>
      db.admin(
        "select payload ->> 'table' as table, payload ->> 'child_id' as child_id, event, private from realtime.messages where topic = $1 order by inserted_at",
        ['family:' + parent.id],
      );
    let known = (await messages()).length;
    const newMessages = async work => {
      await work();
      const all = await messages();
      const fresh = all.slice(known);
      known = all.length;
      fresh.forEach(message =>
        expect(message).toMatchObject({
          child_id: message.table === 'shared_phones' ? null : childId,
          event: 'family_changed',
          private: true,
        }),
      );
      return fresh.map(message => message.table);
    };

    let shared;
    expect(
      await newMessages(async () => {
        shared = await db.newSharedPhone(parent);
      }),
    ).toEqual(['shared_phones']);
    const status = () =>
      shared.call('sync_shared_phone', { p_protection_on: true });
    expect(await newMessages(status)).toEqual(['shared_phones']);
    expect(await newMessages(status)).toEqual([]);

    const session = newSession(childId);
    const report = changes => () => send(shared, [{ ...session, ...changes }]);
    expect(await newMessages(report())).toEqual(['child_mode_sessions']);
    expect(await newMessages(report())).toEqual([]);
    expect(await newMessages(report({ days: [{ day, seen: 1 }] }))).toEqual([
      'child_mode_days',
    ]);
    expect(await newMessages(report({ days: [{ day, seen: 1 }] }))).toEqual([
      'child_mode_days',
    ]);
    expect(await newMessages(report({ days: [{ day, total_ms: 5 }] }))).toEqual(
      [],
    );
    expect(await newMessages(report({ ended_at: ago(0) }))).toEqual([
      'child_mode_sessions',
    ]);
    expect(
      await newMessages(() =>
        parent.call('remove_shared_phone', { p_phone_id: shared.id }),
      ),
    ).toEqual(['shared_phones']);
  });
});

// ---------------------------------------------------------- the family read

describe("the parent app's single request", () => {
  /**
   * The Data API follows foreign keys to read several tables at once, and
   * refuses if there are two ways from one table to the other.
   */
  test('there is exactly one way between the tables it reads', async () => {
    const rows = await db.admin(
      `select conrelid::regclass::text || ' > ' || confrelid::regclass::text as way
       from pg_constraint
       where contype = 'f' and connamespace = 'public'::regnamespace
         and confrelid <> 'auth.users'::regclass
       order by 1`,
    );
    expect(rows.map(row => row.way)).toEqual([
      'child_mode_apps > child_mode_days',
      'child_mode_days > child_mode_sessions',
      'child_mode_sessions > children',
      'children > profiles',
      'daily_app_usage > daily_reports',
      'daily_reports > children',
      'devices > children',
      'pairing_codes > children',
      'shared_phones > profiles',
    ]);
  });
});

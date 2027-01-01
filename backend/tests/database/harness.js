/** Helpers for the database tests. server.js starts the database itself. */
const { randomUUID } = require('crypto');
const { Pool, types } = require('pg');

// Keep dates as "yyyy-mm-dd" text and counts as numbers.
types.setTypeParser(types.builtins.DATE, value => value);
types.setTypeParser(types.builtins.INT8, Number);

const pool = new Pool({ ...JSON.parse(process.env.TEST_DATABASE), max: 30 });

/** Runs a query as the database owner, past all rules. */
async function admin(sql, values) {
  return (await pool.query(sql, values)).rows;
}

/** Runs `work` in one transaction, as the Data API does for each request. */
async function request(role, claims, work) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query(
      "select set_config('request.jwt.claims', $1, true), set_config('role', $2, true)",
      [claims ? JSON.stringify(claims) : '', role],
    );
    const result = await work(async (sql, values) => {
      return (await client.query(sql, values)).rows;
    });
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}

/** Someone who is signed in: `query` and `call` run with their rights. */
function session(id, isAnonymous, extraClaims = {}) {
  const claims = {
    sub: id,
    role: 'authenticated',
    is_anonymous: isAnonymous,
    amr: [
      {
        method: isAnonymous ? 'anonymous' : 'password',
        timestamp: Math.floor(Date.now() / 1000),
      },
    ],
    ...extraClaims,
  };
  const query = (sql, values) =>
    request('authenticated', claims, run => run(sql, values));
  return {
    id,
    claims,
    query,
    /** Calls a database function with named arguments, like supabase.rpc(). */
    async call(name, args = {}) {
      const keys = Object.keys(args);
      const list = keys.map((key, i) => `${key} => $${i + 1}`).join(', ');
      const values = keys.map(key =>
        args[key] !== null && typeof args[key] === 'object'
          ? JSON.stringify(args[key])
          : args[key],
      );
      const rows = await query(
        `select public.${name}(${list}) as result`,
        values,
      );
      return rows[0].result;
    },
  };
}

async function signUp(isAnonymous, metadata) {
  const id = randomUUID();
  // Supabase's login service adds the user with its own role.
  await request('supabase_auth_admin', null, run =>
    run(
      'insert into auth.users (id, email, raw_user_meta_data, is_anonymous) values ($1, $2, $3, $4)',
      [id, isAnonymous ? null : `${id}@example.com`, metadata, isAnonymous],
    ),
  );
  return session(id, isAnonymous);
}

const newParent = (metadata = { display_name: 'Test Parent' }) =>
  signUp(false, metadata);
const newPhone = () => signUp(true, null);

/** A parent with one child, not linked yet. */
async function newFamily() {
  const parent = await newParent();
  const issued = await parent.call('create_child', {
    p_name: 'Sara',
    p_child_id: randomUUID(),
  });
  return { parent, childId: issued.child_id, code: issued.code };
}

/** A parent with one child whose phone is linked. */
async function newLinkedFamily() {
  const family = await newFamily();
  const phone = await newPhone();
  const reply = await phone.call('redeem_pairing_code', {
    p_code: family.code,
    p_model: 'Test Phone',
  });
  if (reply.status !== 'linked') {
    throw new Error(`Could not link the test phone: ${reply.status}`);
  }
  return { ...family, phone };
}

/** A phone of this parent that can be given to a child. */
async function newSharedPhone(parent, model = 'Parent Phone') {
  const phone = await newPhone();
  const { code } = await parent.call('issue_shared_phone_code');
  const reply = await phone.call('register_shared_phone', {
    p_code: code,
    p_model: model,
  });
  if (reply.status !== 'registered') {
    throw new Error(`Could not register the shared phone: ${reply.status}`);
  }
  return phone;
}

module.exports = {
  admin,
  close: () => pool.end(),
  newFamily,
  newLinkedFamily,
  newParent,
  newPhone,
  newSharedPhone,
  request,
  session,
};

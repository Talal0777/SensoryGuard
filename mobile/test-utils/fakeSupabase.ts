import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  ChildRow,
  SessionRow,
  SharedPhoneRow,
} from '../src/family/familyApi';
import {
  SESSION_KEY,
  SUPABASE_KEY,
  SUPABASE_URL,
} from '../src/backend/supabase';

/**
 * A small fake of the Supabase server, kept in memory. The app under test uses
 * the real Supabase library: only its network requests end up here.
 */

type Account = {
  id: string;
  email: string;
  password: string | null;
  confirmed: boolean;
  provider: 'email' | 'google';
  metadata: Record<string, unknown>;
};

type Call = {
  /** For example "POST /auth/v1/token?grant_type=password". */
  name: string;
  body: Record<string, any>;
};

type Failure = { match: string; status: number; code: string } | 'offline';

export const PASSWORD = 'correct-password';
export const EMAIL_CODE = '123456';
export const SHARED_PHONE_CODE = '5f0c7f3e-8a53-4f0e-9b57-2f8f3c1d6a10';
const HOUR = 60 * 60;

/** A row of the children table, with its phone and reports inside it. */
export type FakeChild = ChildRow & { parent_id: string };

let children: FakeChild[] = [];
/** Child mode: the parent's own phones, and when a child had them. */
let sharedPhones: SharedPhoneRow[] = [];
let sessions: SessionRow[] = [];
/** False: the database file for child mode was not run yet. */
let hasChildMode = true;
const accounts = new Map<string, Account>();
const tokens = new Map<string, string>(); // token -> email
let calls: Call[] = [];
let failures: Failure[] = [];
/** The request with this in its name is carried out, but its reply is lost. */
let loseReplyTo: string | null = null;
let offline = false;
let confirmEmails = true;
let googleEmail = 'google.user@gmail.com';
let counter = 0;

// Node has btoa; React Native's types do not know it.
declare function btoa(text: string): string;

const encode = (value: object) =>
  btoa(JSON.stringify(value))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/[=]+$/, '');

function userOf(account: Account) {
  return {
    id: account.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: account.email,
    app_metadata: { provider: account.provider, providers: [account.provider] },
    user_metadata: account.metadata,
    identities: [{ provider: account.provider }],
    is_anonymous: false,
    created_at: '2026-12-31T00:00:00Z',
  };
}

function sessionOf(account: Account, expiresIn = HOUR) {
  counter += 1;
  const now = Math.floor(Date.now() / 1000);
  const accessToken = [
    encode({ alg: 'HS256', typ: 'JWT' }),
    encode({ sub: account.id, exp: now + expiresIn, n: counter }),
    encode({ signature: counter }),
  ].join('.');
  const refreshToken = `refresh-${counter}`;
  tokens.set(accessToken, account.email);
  tokens.set(refreshToken, account.email);
  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    token_type: 'bearer',
    expires_in: expiresIn,
    expires_at: now + expiresIn,
    user: userOf(account),
  };
}

function addAccount(email: string, details: Partial<Account> = {}): Account {
  const account: Account = {
    id: `uid-${email}`,
    email,
    password: PASSWORD,
    confirmed: true,
    provider: 'email',
    metadata: {},
    ...details,
  };
  accounts.set(email, account);
  return account;
}

const reply = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'X-Supabase-Api-Version': '2024-01-01',
    },
  });

const refuse = (status: number, code: string) =>
  reply(status, { code, message: code });

const nowIso = () => new Date().toISOString();

const newCode = (childId: string) => {
  counter += 1;
  const code = `ABC${String(222 + counter).replace(/[01]/g, '2')}`;
  return reply(200, {
    child_id: childId,
    code,
    expires_in_ms: 10 * 60 * 1000,
  });
};

/** The tables, as the security rules show them to this parent. */
function handleTable(
  method: string,
  table: string,
  params: URLSearchParams,
  body: Call['body'],
  caller: Account | undefined,
): Response {
  if (!caller) {
    return refuse(401, '42501');
  }
  const mine = children.filter(child => child.parent_id === caller.id);
  const equals = (column: string) => params.get(column)?.replace('eq.', '');

  if (method === 'GET' && table === 'children') {
    const fromDay = (params.get('daily_reports.day') ?? '').replace('gte.', '');
    return reply(
      200,
      mine.map(child => ({
        ...child,
        daily_reports: child.daily_reports.filter(({ day }) => day >= fromDay),
      })),
    );
  }
  if (table === 'shared_phones' || table === 'child_mode_sessions') {
    if (!hasChildMode) {
      return refuse(404, 'PGRST205');
    }
    return reply(
      200,
      table === 'shared_phones'
        ? sharedPhones
        : sessions.filter(row => mine.some(({ id }) => id === row.child_id)),
    );
  }
  if (method === 'PATCH' && table === 'children') {
    const child = mine.find(({ id }) => id === equals('id'));
    Object.assign(child ?? {}, body);
    return reply(200, child ? [{ id: child.id }] : []);
  }
  if (method === 'DELETE' && table === 'children') {
    children = children.filter(
      child => !(mine.includes(child) && child.id === equals('id')),
    );
    return reply(204);
  }
  if (method === 'DELETE' && table === 'devices') {
    mine
      .filter(({ id }) => id === equals('child_id'))
      .forEach(child => {
        child.devices = null;
      });
    return reply(204);
  }
  throw new Error(`The fake Supabase does not know: ${method} ${table}`);
}

function handle(name: string, body: Call['body'], token: string): Response {
  const account = accounts.get(String(body.email));
  const caller = accounts.get(tokens.get(token) ?? '');

  const [, method, table, query] =
    name.match(/^(\w+) \/rest\/v1\/(\w+)\?(.*)$/) ?? [];
  if (table) {
    return handleTable(method, table, new URLSearchParams(query), body, caller);
  }

  if (!hasChildMode && name.includes('shared_phone')) {
    return refuse(404, 'PGRST202');
  }
  switch (name) {
    case 'POST /auth/v1/signup': {
      if (account?.confirmed) {
        return reply(200, { ...userOf(account), identities: [] });
      }
      // Like the real server, a second sign-up keeps the first password.
      const created =
        account ??
        addAccount(body.email, {
          password: body.password,
          confirmed: !confirmEmails,
          metadata: body.data,
        });
      return reply(
        200,
        created.confirmed ? sessionOf(created) : userOf(created),
      );
    }
    case 'POST /auth/v1/token?grant_type=password':
      if (!account || account.password !== body.password) {
        return refuse(400, 'invalid_credentials');
      }
      return account.confirmed
        ? reply(200, sessionOf(account))
        : refuse(400, 'email_not_confirmed');
    case 'POST /auth/v1/token?grant_type=id_token':
      return reply(
        200,
        sessionOf(
          accounts.get(googleEmail) ??
            addAccount(googleEmail, {
              password: null,
              provider: 'google',
              metadata: { full_name: 'Google User' },
            }),
        ),
      );
    case 'POST /auth/v1/token?grant_type=refresh_token': {
      const owner = accounts.get(tokens.get(body.refresh_token) ?? '');
      tokens.delete(body.refresh_token); // works once
      return owner
        ? reply(200, sessionOf(owner))
        : refuse(400, 'refresh_token_not_found');
    }
    case 'POST /auth/v1/verify':
      if (!account || body.token !== EMAIL_CODE) {
        return refuse(403, 'otp_expired');
      }
      account.confirmed = true;
      return reply(200, sessionOf(account));
    case 'POST /auth/v1/resend':
    case 'POST /auth/v1/recover':
      return reply(200, {});
    case 'GET /auth/v1/user':
      return caller
        ? reply(200, userOf(caller))
        : refuse(403, 'user_not_found');
    case 'PUT /auth/v1/user':
      if (!caller) {
        return refuse(403, 'bad_jwt');
      }
      if (body.password && body.password === caller.password) {
        return refuse(422, 'same_password');
      }
      caller.password = body.password ?? caller.password;
      caller.metadata = { ...caller.metadata, ...body.data };
      return reply(200, userOf(caller));
    case 'POST /auth/v1/logout?scope=local':
      return caller ? reply(204) : refuse(403, 'session_not_found');
    case 'POST /rest/v1/rpc/create_child':
      if (!caller) {
        return refuse(401, '42501');
      }
      if (!children.some(({ id }) => id === body.p_child_id)) {
        children.push({
          id: body.p_child_id,
          parent_id: caller.id,
          name: body.p_name,
          demo_mode: false,
          daily_limit: 0,
          screen_time_limit: 0,
          created_at: nowIso(),
          devices: null,
          daily_reports: [],
        });
      }
      return newCode(body.p_child_id);
    case 'POST /rest/v1/rpc/issue_pairing_code':
      return newCode(body.p_child_id);
    case 'POST /rest/v1/rpc/issue_shared_phone_code':
      return caller
        ? reply(200, { code: SHARED_PHONE_CODE, expires_in_ms: 300000 })
        : refuse(401, 'PGRST301');
    case 'POST /rest/v1/rpc/remove_shared_phone':
      if (!caller) {
        return refuse(401, 'PGRST301');
      }
      sharedPhones = sharedPhones.filter(({ id }) => id !== body.p_phone_id);
      return reply(204);
    case 'POST /rest/v1/rpc/delete_my_account':
      if (!caller) {
        return refuse(401, 'PGRST301');
      }
      accounts.delete(caller.email);
      return reply(204);
    default:
      throw new Error(`The fake Supabase does not know: ${name}`);
  }
}

async function fakeFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const url = String(input);
  const headers = new Headers(init.headers);
  if (!url.startsWith(SUPABASE_URL) || headers.get('apikey') !== SUPABASE_KEY) {
    throw new Error(`Unexpected request: ${url}`);
  }
  const name = `${init.method ?? 'GET'} ${url.slice(SUPABASE_URL.length)}`;
  const body = init.body ? JSON.parse(String(init.body)) : {};
  calls.push({ name, body });

  if (offline) {
    throw new TypeError('Network request failed');
  }
  const index = failures.findIndex(
    failure => failure === 'offline' || name.includes(failure.match),
  );
  if (index >= 0) {
    const [failure] = failures.splice(index, 1);
    if (failure === 'offline') {
      throw new TypeError('Network request failed');
    }
    return refuse(failure.status, failure.code);
  }
  const answer = handle(
    name,
    body,
    (headers.get('Authorization') ?? '').replace('Bearer ', ''),
  );
  if (loseReplyTo && name.includes(loseReplyTo)) {
    loseReplyTo = null;
    throw new TypeError('Network request failed');
  }
  return answer;
}

export const supabaseMock = {
  reset() {
    accounts.clear();
    tokens.clear();
    children = [];
    sharedPhones = [];
    sessions = [];
    hasChildMode = true;
    calls = [];
    failures = [];
    loseReplyTo = null;
    offline = false;
    confirmEmails = true;
    googleEmail = 'google.user@gmail.com';
    globalThis.fetch = fakeFetch as typeof fetch;
  },
  addAccount,
  children: () => children,
  /** Adds a child, or replaces the one with the same id. */
  putChild(child: FakeChild) {
    children = [...children.filter(({ id }) => id !== child.id), child].sort(
      (a, b) => a.created_at.localeCompare(b.created_at),
    );
  },
  removeChild(childId: string) {
    children = children.filter(({ id }) => id !== childId);
  },
  putSharedPhone(phone: SharedPhoneRow) {
    sharedPhones = [...sharedPhones.filter(({ id }) => id !== phone.id), phone];
  },
  /** The latest session first, as the app asks for them. */
  putSession(session: SessionRow) {
    sessions = [
      ...sessions.filter(({ id }) => id !== session.id),
      session,
    ].sort((a, b) => b.started_at.localeCompare(a.started_at));
  },
  sharedPhones: () => sharedPhones,
  setChildModeInstalled(installed: boolean) {
    hasChildMode = installed;
  },
  account: (email: string) => accounts.get(email),
  /** Saves a sign-in on the "phone", as if the parent logged in earlier. */
  async signIn(
    email: string,
    displayName: string | null = null,
    options: { provider?: Account['provider']; expiresIn?: number } = {},
  ) {
    const account = addAccount(email, {
      provider: options.provider ?? 'email',
      metadata: displayName ? { display_name: displayName } : {},
    });
    await AsyncStorage.setItem(
      SESSION_KEY,
      JSON.stringify(sessionOf(account, options.expiresIn)),
    );
  },
  /** The next request whose name contains `match` fails with `code`. */
  failNext(match: string, code: string, status = 400) {
    failures.push({ match, status, code });
  },
  dropNextRequest() {
    failures.push('offline');
  },
  loseReply(match: string) {
    loseReplyTo = match;
  },
  setOffline(value: boolean) {
    offline = value;
  },
  setConfirmEmails(value: boolean) {
    confirmEmails = value;
  },
  setGoogleEmail(value: string) {
    googleEmail = value;
  },
  calls: (match = '') => calls.filter(call => call.name.includes(match)),
};

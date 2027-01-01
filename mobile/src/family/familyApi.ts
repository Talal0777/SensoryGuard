import { supabase } from '../backend/supabase';
import { noonOf } from '../reports/dayKey';
import type {
  ChildChanges,
  ChildRecord,
  ChildSession,
  DayCounts,
  IssuedCode,
  SharedPhone,
} from './types';

/**
 * The parent's requests to the database. Its security rules only ever return
 * or change the signed-in parent's own family (backend/supabase/migrations).
 */

export const MAX_CHILD_NAME_LENGTH = 40;

/** The children with their own phones. */
const CHILD_COLUMNS =
  'id, name, demo_mode, daily_limit, screen_time_limit, created_at, ' +
  'devices(model, paired_at, last_seen_at, protection_on, ' +
  'protection_changed_at, uninstall_protection_on, usage_access_on), ' +
  'daily_reports(day, seen, hidden, screen_time_ms, ' +
  'daily_app_usage(package_name, app_name, used_ms))';

type DeviceRow = {
  model: string;
  paired_at: string;
  last_seen_at: string;
  protection_on: boolean | null;
  protection_changed_at: string | null;
  uninstall_protection_on: boolean | null;
  usage_access_on: boolean | null;
};

type AppRow = { package_name: string; app_name: string; used_ms: number };

type ReportRow = {
  day: string;
  seen: number;
  hidden: number;
  screen_time_ms: number;
  daily_app_usage: AppRow[];
};

export type ChildRow = {
  id: string;
  name: string;
  demo_mode: boolean;
  daily_limit: number;
  screen_time_limit: number;
  created_at: string;
  /** One phone at most, so not a list. */
  devices: DeviceRow | null;
  daily_reports: ReportRow[];
};

/** Child mode on the parent's phones. */
const SESSION_COLUMNS =
  'id, child_id, phone_id, phone_model, started_at, ended_at, unprotected_ms, ' +
  'child_mode_days(day, seen, hidden, screen_time_ms, ' +
  'child_mode_apps(package_name, app_name, used_ms))';

/** Far more than a week of Child mode has; the latest ones are read. */
const MAX_SESSIONS = 300;

export type SessionRow = {
  id: string;
  child_id: string;
  phone_id: string | null;
  phone_model: string;
  started_at: string;
  ended_at: string | null;
  unprotected_ms: number;
  child_mode_days: (Omit<ReportRow, 'daily_app_usage'> & {
    child_mode_apps: AppRow[];
  })[];
};

export type SharedPhoneRow = {
  id: string;
  model: string;
  last_seen_at: string;
  protection_on: boolean | null;
  protection_changed_at: string | null;
};

const toMs = (time: string | null | undefined): number | null =>
  time ? Date.parse(time) : null;

function toDayCounts(
  row: Omit<ReportRow, 'daily_app_usage'>,
  apps: AppRow[],
): DayCounts {
  return {
    seen: row.seen,
    hidden: row.hidden,
    screenTimeMs: row.screen_time_ms,
    topApps: apps
      .map(app => ({
        name: app.app_name,
        packageName: app.package_name,
        ms: app.used_ms,
      }))
      .sort((a, b) => b.ms - a.ms),
  };
}

function toSharedPhone(row: SharedPhoneRow): SharedPhone {
  return {
    id: row.id,
    model: row.model,
    lastSeenAtMs: Date.parse(row.last_seen_at),
    protectionOn: row.protection_on,
    protectionChangedAtMs: toMs(row.protection_changed_at),
  };
}

function toChildSession(row: SessionRow, phones: SharedPhone[]): ChildSession {
  return {
    id: row.id,
    phoneId: row.phone_id,
    phoneModel: row.phone_model,
    startedAtMs: Date.parse(row.started_at),
    endedAtMs: toMs(row.ended_at),
    unprotectedMs: row.unprotected_ms,
    days: Object.fromEntries(
      row.child_mode_days.map(day => [
        day.day,
        toDayCounts(day, day.child_mode_apps),
      ]),
    ),
    phone: phones.find(({ id }) => id === row.phone_id) ?? null,
  };
}

export function toChildRecord(
  row: ChildRow,
  sessionRows: SessionRow[] = [],
  phones: SharedPhone[] = [],
): ChildRecord {
  const sessions = sessionRows
    .filter(session => session.child_id === row.id)
    .map(session => toChildSession(session, phones));
  const phone = row.devices;
  return {
    id: row.id,
    name: row.name,
    status: phone ? 'connected' : 'waiting',
    demoMode: row.demo_mode,
    dailyLimit: row.daily_limit,
    screenTimeLimit: row.screen_time_limit,
    createdAtMs: toMs(row.created_at),
    deviceModel: phone?.model ?? null,
    pairedAtMs: toMs(phone?.paired_at),
    lastSeenAtMs: toMs(phone?.last_seen_at),
    protectionOn: phone?.protection_on ?? null,
    protectionChangedAtMs: toMs(phone?.protection_changed_at),
    uninstallProtectionOn: phone?.uninstall_protection_on ?? null,
    usageAccessOn: phone?.usage_access_on ?? null,
    days: Object.fromEntries(
      row.daily_reports.map(report => [
        report.day,
        toDayCounts(report, report.daily_app_usage),
      ]),
    ),
    sessions,
    usesChildMode: sessions.length > 0 || phones.length > 0,
  };
}

/**
 * The rows of a table of Child mode. None if its database file is not
 * installed yet: everything else must work as before.
 */
function childModeRows<Row>({
  data,
  error,
}: {
  data: unknown;
  error: { code?: string } | null;
}): Row[] {
  if (error?.code === 'PGRST205' || error?.code === '42P01') {
    return [];
  }
  if (error) {
    throw error;
  }
  return data as Row[];
}

export type Family = { children: ChildRecord[]; sharedPhones: SharedPhone[] };

/**
 * The parent's children, oldest first, with their reports since `fromDay`,
 * and the parent's own phones.
 */
export async function fetchFamily(fromDay: string): Promise<Family> {
  const since = noonOf(fromDay, -1).toISOString();
  const [children, phoneAnswer, sessionAnswer] = await Promise.all([
    supabase
      .from('children')
      .select(CHILD_COLUMNS)
      .gte('daily_reports.day', fromDay)
      .order('created_at')
      .order('id'),
    supabase
      .from('shared_phones')
      .select('id, model, last_seen_at, protection_on, protection_changed_at')
      .order('registered_at'),
    supabase
      .from('child_mode_sessions')
      .select(SESSION_COLUMNS)
      .or(`ended_at.is.null,ended_at.gte.${since}`)
      .order('started_at', { ascending: false })
      .limit(MAX_SESSIONS),
  ]);
  if (children.error) {
    throw children.error;
  }
  const sharedPhones =
    childModeRows<SharedPhoneRow>(phoneAnswer).map(toSharedPhone);
  const sessions = childModeRows<SessionRow>(sessionAnswer);
  return {
    children: (children.data as unknown as ChildRow[]).map(row =>
      toChildRecord(row, sessions, sharedPhones),
    ),
    sharedPhones,
  };
}

/** A running session on that phone counts as ended from then on. */
export async function removeSharedPhone(phoneId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_shared_phone', {
    p_phone_id: phoneId,
  });
  if (error) {
    throw error;
  }
}

export async function updateChild(
  childId: string,
  changes: ChildChanges,
): Promise<void> {
  const { data, error } = await supabase
    .from('children')
    .update({
      // Fields that are undefined are left out of the request.
      name: changes.name,
      demo_mode: changes.demoMode,
      daily_limit: changes.dailyLimit,
      screen_time_limit: changes.screenTimeLimit,
    })
    .eq('id', childId)
    .select('id');
  if (error) {
    throw error;
  }
  if (data.length === 0) {
    throw new Error('child_not_found');
  }
}

/** Unlinks the child's phone, so a phone can be linked again with a new code. */
export async function unlinkPhone(childId: string): Promise<void> {
  const { error } = await supabase
    .from('devices')
    .delete()
    .eq('child_id', childId);
  if (error) {
    throw error;
  }
}

/** Removes a child. The database also removes its phone link and reports. */
export async function removeChild(childId: string): Promise<void> {
  const { error } = await supabase.from('children').delete().eq('id', childId);
  if (error) {
    throw error;
  }
}

/** The database sends a duration, so a wrong clock here does not matter. */
function toIssuedCode(answer: {
  child_id: string;
  code: string;
  expires_in_ms: number;
}): IssuedCode {
  return {
    childId: answer.child_id,
    code: answer.code,
    expiresAtMs: Date.now() + answer.expires_in_ms,
  };
}

/**
 * Adds a child and its first pairing code. Asking again with the same
 * `childId` (after a lost reply) does not add the child twice.
 */
export async function createChild(
  childId: string,
  name: string,
): Promise<IssuedCode> {
  const { data, error } = await supabase.rpc('create_child', {
    p_child_id: childId,
    p_name: name,
  });
  if (error) {
    throw error;
  }
  return toIssuedCode(data);
}

/** Replaces the pairing code of a child that has no phone yet. */
export async function issueCode(childId: string): Promise<IssuedCode> {
  const { data, error } = await supabase.rpc('issue_pairing_code', {
    p_child_id: childId,
  });
  if (error) {
    throw error;
  }
  return toIssuedCode(data);
}

/** A random (version 4) UUID for a new child. It is an id, not a secret. */
export function newChildId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, place => {
    const random = Math.floor(Math.random() * 16);
    // The "y" place may only be 8, 9, a or b.
    return (place === 'x' ? random : 8 + (random % 4)).toString(16);
  });
}

import { supabase } from '../backend/supabase';
import type { ChildChanges, ChildRecord, DayCounts, IssuedCode } from './types';

/**
 * The parent's requests to the database. Its security rules only ever return
 * or change the signed-in parent's own family (backend/supabase/migrations).
 */

export const MAX_CHILD_NAME_LENGTH = 40;

/** Everything the parent's screens show, read in one request. */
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

type ReportRow = {
  day: string;
  seen: number;
  hidden: number;
  screen_time_ms: number;
  daily_app_usage: {
    package_name: string;
    app_name: string;
    used_ms: number;
  }[];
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

const toMs = (time: string | null | undefined): number | null =>
  time ? Date.parse(time) : null;

function toDayCounts(row: ReportRow): DayCounts {
  return {
    seen: row.seen,
    hidden: row.hidden,
    screenTimeMs: row.screen_time_ms,
    topApps: row.daily_app_usage
      .map(app => ({
        name: app.app_name,
        packageName: app.package_name,
        ms: app.used_ms,
      }))
      .sort((a, b) => b.ms - a.ms),
  };
}

export function toChildRecord(row: ChildRow): ChildRecord {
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
      row.daily_reports.map(report => [report.day, toDayCounts(report)]),
    ),
  };
}

/** The parent's children, oldest first, with their reports since `fromDay`. */
export async function fetchChildren(fromDay: string): Promise<ChildRecord[]> {
  const { data, error } = await supabase
    .from('children')
    .select(CHILD_COLUMNS)
    .gte('daily_reports.day', fromDay)
    .order('created_at')
    .order('id');
  if (error) {
    throw error;
  }
  return (data as unknown as ChildRow[]).map(toChildRecord);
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

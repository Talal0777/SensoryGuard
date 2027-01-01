import {
  formatLastSeen,
  getPresence,
  ONLINE_WINDOW_MS,
} from '../src/family/presence';
import type { ChildRecord } from '../src/family/types';

const NOW = 1_800_000_000_000;
const MIN = 60 * 1000;

function child(overrides: Partial<ChildRecord>): ChildRecord {
  return {
    id: 'c1',
    name: 'Ali',
    status: 'connected',
    deviceModel: 'Phone',
    createdAtMs: NOW - 60 * MIN,
    pairedAtMs: null,
    lastSeenAtMs: null,
    protectionOn: null,
    protectionChangedAtMs: null,
    uninstallProtectionOn: null,
    usageAccessOn: null,
    sessions: [],
    usesChildMode: false,
    demoMode: false,
    dailyLimit: 0,
    screenTimeLimit: 0,
    days: {},
    ...overrides,
  };
}

describe('getPresence', () => {
  test('a child without a phone is waiting', () => {
    expect(getPresence(child({ status: 'waiting' }), NOW)).toEqual({
      kind: 'waiting',
    });
  });

  test('a recent heartbeat means online', () => {
    expect(getPresence(child({ lastSeenAtMs: NOW - MIN }), NOW)).toEqual({
      kind: 'online',
    });
  });

  test('just after pairing counts as online', () => {
    expect(getPresence(child({ pairedAtMs: NOW - MIN }), NOW)).toEqual({
      kind: 'online',
    });
  });

  test('an old heartbeat means offline, with the time it was last seen', () => {
    const last = NOW - ONLINE_WINDOW_MS - 1;
    expect(getPresence(child({ lastSeenAtMs: last }), NOW)).toEqual({
      kind: 'offline',
      lastSeenMs: last,
    });
  });

  test('a removed or switched-off phone shows offline within 3 minutes', () => {
    expect(ONLINE_WINDOW_MS).toBe(3 * MIN);
    expect(
      getPresence(child({ lastSeenAtMs: NOW - 2.5 * MIN }), NOW).kind,
    ).toBe('online');
    expect(
      getPresence(child({ lastSeenAtMs: NOW - 3.5 * MIN }), NOW).kind,
    ).toBe('offline');
  });

  test('linked with no activity recorded yet', () => {
    expect(getPresence(child({}), NOW)).toEqual({ kind: 'connected' });
  });
});

describe('formatLastSeen', () => {
  test.each([
    [20 * 1000, 'Last seen just now'],
    [5 * MIN, 'Last seen 5 min ago'],
    [3 * 60 * MIN, 'Last seen 3 h ago'],
    [24 * 60 * MIN, 'Last seen 1 day ago'],
    [3 * 24 * 60 * MIN, 'Last seen 3 days ago'],
  ])('%i ms ago → %s', (ago, text) => {
    expect(formatLastSeen(NOW - ago, NOW)).toBe(text);
  });
});

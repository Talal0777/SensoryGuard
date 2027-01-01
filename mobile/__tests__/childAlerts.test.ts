import {
  getChildAlerts,
  NO_CONTACT_WARNING_MS,
} from '../src/parent/childAlerts';
import { summarize } from '../src/parent/screens/AlertsScreen';
import type { ChildRecord } from '../src/family/types';

const NOW = 1_800_000_000_000;
const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

function child(overrides: Partial<ChildRecord> = {}): ChildRecord {
  return {
    id: 'c1',
    name: 'Ali',
    status: 'connected',
    deviceModel: 'Phone',
    createdAtMs: NOW - 10 * DAY,
    pairedAtMs: NOW - 10 * DAY,
    lastSeenAtMs: NOW - MIN,
    protectionOn: true,
    protectionChangedAtMs: null,
    uninstallProtectionOn: true,
    usageAccessOn: true,
    sessions: [],
    usesChildMode: false,
    demoMode: false,
    dailyLimit: 0,
    screenTimeLimit: 0,
    days: {},
    ...overrides,
  };
}

const keys = (record: ChildRecord) =>
  getChildAlerts(record, NOW).map(alert => alert.key);

describe('getChildAlerts', () => {
  test('a healthy phone has no alerts', () => {
    expect(keys(child())).toEqual([]);
  });

  test('a waiting child has no alerts', () => {
    expect(keys(child({ status: 'waiting', protectionOn: false }))).toEqual([]);
  });

  test('protection off is the most serious, with when it happened', () => {
    const alerts = getChildAlerts(
      child({ protectionOn: false, protectionChangedAtMs: NOW - 5 * MIN }),
      NOW,
    );
    expect(alerts[0]).toMatchObject({
      key: 'protection-off',
      tone: 'danger',
      title: 'Protection turned off 5 min ago',
    });
  });

  test('no contact for a day or more', () => {
    expect(keys(child({ lastSeenAtMs: NOW - DAY + MIN }))).toEqual([]);
    const alerts = getChildAlerts(
      child({ lastSeenAtMs: NOW - NO_CONTACT_WARNING_MS - MIN }),
      NOW,
    );
    expect(alerts[0]).toMatchObject({
      key: 'no-contact',
      title: 'No contact for 1 day',
    });
  });

  test('uninstall protection off, but not when unknown', () => {
    expect(keys(child({ uninstallProtectionOn: false }))).toEqual([
      'uninstall-protection-off',
    ]);
    expect(keys(child({ uninstallProtectionOn: null }))).toEqual([]);
  });

  test('orders alerts from most to least serious', () => {
    expect(
      keys(
        child({
          protectionOn: false,
          uninstallProtectionOn: false,
          lastSeenAtMs: NOW - 3 * DAY,
        }),
      ),
    ).toEqual(['protection-off', 'no-contact', 'uninstall-protection-off']);
  });
});

describe('alerts summary', () => {
  test.each([
    [[], "Warnings about your children's phones will show here."],
    [[child({ status: 'waiting' })], 'No warnings right now.'],
    [[child(), child({ id: 'c2' })], 'No warnings right now.'],
    [
      [child(), child({ id: 'c2', protectionOn: false })],
      '1 phone needs your attention.',
    ],
    [
      [
        child({ protectionOn: false }),
        child({ id: 'c2', protectionOn: false }),
      ],
      '2 phones need your attention.',
    ],
  ])('%#', (children, text) => {
    expect(summarize(children, NOW)).toBe(text);
  });
});

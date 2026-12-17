import { act, fireEvent, screen } from '@testing-library/react-native';
import { getChildAlerts } from '../src/parent/childAlerts';
import { dayKey } from '../src/reports/dayKey';
import { formatDuration, formatLimit } from '../src/reports/formatDuration';
import { toDayCounts } from '../src/reports/reportsRepository';
import { lastDays } from '../src/reports/useDayHistory';
import {
  firestoreMock,
  renderApp,
  resetAppState,
  timestampIn,
} from '../test-utils/helpers';

const PARENT = { email: 'ayesha@example.com', displayName: 'Ayesha Khan' };
const PARENT_UID = `uid-${PARENT.email}`;
const CHILD_PATH = `families/${PARENT_UID}/children/child-1`;
const MIN = 60 * 1000;
const HOUR = 60 * MIN;

beforeEach(async () => {
  jest.useFakeTimers();
  await resetAppState();
});

afterEach(() => {
  jest.useRealTimers();
});

const app = (name: string, ms: number) => ({
  name,
  packageName: `com.example.${name.toLowerCase()}`,
  ms,
});

async function seedChild(extra: Record<string, unknown> = {}) {
  await act(async () => {
    firestoreMock.seed(CHILD_PATH, {
      name: 'Ali',
      status: 'connected',
      deviceId: 'device-uid',
      deviceModel: 'Phone',
      createdAt: timestampIn(-HOUR),
      pairedAt: timestampIn(-HOUR),
      lastSeenAt: timestampIn(-MIN),
      protectionOn: true,
      uninstallProtectionOn: true,
      usageAccessOn: true,
      ...extra,
    });
  });
}

async function seedToday(data: Record<string, unknown>) {
  await act(async () => {
    firestoreMock.seed(`${CHILD_PATH}/days/${dayKey(Date.now())}`, data);
  });
}

async function openDetail() {
  await renderApp({ role: 'parent', user: PARENT });
  await fireEvent.press(await screen.findByTestId('child-card-child-1'));
  await screen.findByTestId('child-detail');
}

describe('screen time for the parent', () => {
  test("the child card shows today's screen time", async () => {
    await seedChild();
    await seedToday({ seen: 3, hidden: 0, screenTimeMs: 2 * HOUR + 15 * MIN });
    await renderApp({ role: 'parent', user: PARENT });
    expect(
      await screen.findByTestId('child-screen-time-child-1'),
    ).toHaveTextContent('Screen time: 2 h 15 min');
  });

  test('details show the total, the most-used apps and the limit', async () => {
    await seedChild({ screenTimeLimit: 180 });
    await seedToday({
      screenTimeMs: 2 * HOUR,
      topApps: [app('TikTok', 20 * MIN), app('YouTube', 70 * MIN)],
    });
    await openDetail();
    expect(screen.getByTestId('detail-screen-today')).toHaveTextContent('2 h');
    expect(screen.getByTestId('detail-screen-limit')).toHaveTextContent(
      '1 h left of 3 h today.',
    );
    const apps = screen.getByTestId('detail-top-apps');
    expect(apps).toHaveTextContent(/^YouTube1 h 10 minTikTok20 min$/);
  });

  test('says when the screen time limit is reached', async () => {
    await seedChild({ screenTimeLimit: 60 });
    await seedToday({ screenTimeMs: 65 * MIN });
    await openDetail();
    expect(screen.getByTestId('detail-screen-limit')).toHaveTextContent(
      /Daily limit of 1 h reached/,
    );
  });

  test('charts screen time for the last 7 days', async () => {
    await seedChild();
    const days = lastDays(dayKey(Date.now()), 7);
    await act(async () => {
      firestoreMock.seed(`${CHILD_PATH}/days/${days[0]}`, {
        screenTimeMs: 3 * HOUR,
      });
      firestoreMock.seed(`${CHILD_PATH}/days/${days[6]}`, {
        screenTimeMs: 30 * MIN,
      });
    });
    await openDetail();
    expect(screen.getByTestId(`screen-chart-${days[0]}`)).toHaveTextContent(
      /^3\.0h/,
    );
    expect(screen.getByTestId(`screen-chart-${days[6]}`)).toHaveTextContent(
      '30mToday',
    );
    expect(screen.getByTestId('screen-chart-total')).toHaveTextContent(
      'Average 30 min a day',
    );
  });

  test('sets a daily screen time limit', async () => {
    await seedChild();
    await openDetail();
    await fireEvent.press(screen.getByTestId('screen-limit-120'));
    expect(firestoreMock.get(CHILD_PATH)!.screenTimeLimit).toBe(120);
    await fireEvent.press(screen.getByTestId('screen-limit-0'));
    expect(firestoreMock.get(CHILD_PATH)!.screenTimeLimit).toBe(0);
  });

  test('explains when usage access is off on the phone', async () => {
    await seedChild({ usageAccessOn: false });
    await openDetail();
    expect(screen.getByTestId('detail-screen-time')).toHaveTextContent(
      /Screen time is not measured yet/,
    );
    expect(
      screen.getByTestId('detail-alert-usage-access-off'),
    ).toBeOnTheScreen();
  });
});

describe('screen time helpers', () => {
  test.each([
    [0, '0 min'],
    [30 * 1000, 'less than 1 min'],
    [45 * MIN, '45 min'],
    [HOUR, '1 h'],
    [2 * HOUR + 15 * MIN, '2 h 15 min'],
  ])('formatDuration(%i) → %s', (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });

  test('formatLimit', () => {
    expect(formatLimit(0)).toBe('No limit');
    expect(formatLimit(90)).toBe('1 h 30 min');
  });

  test('daily reports tolerate missing or odd fields', () => {
    expect(toDayCounts(undefined)).toEqual({
      seen: 0,
      hidden: 0,
      screenTimeMs: 0,
      topApps: [],
    });
    expect(
      toDayCounts({
        seen: 2.7,
        screenTimeMs: -5,
        topApps: [
          null,
          { packageName: 'com.a', ms: 10 },
          { packageName: 'com.b', name: 'B', ms: 20 },
        ],
      }),
    ).toEqual({
      seen: 2,
      hidden: 0,
      screenTimeMs: 0,
      topApps: [
        { packageName: 'com.b', name: 'B', ms: 20 },
        { packageName: 'com.a', name: 'com.a', ms: 10 },
      ],
    });
  });

  test('usage access off is a warning, not reported yet is not', () => {
    const base = {
      id: 'c1',
      name: 'Ali',
      status: 'connected' as const,
      deviceId: 'd1',
      deviceModel: 'Phone',
      createdAtMs: Date.now(),
      pairedAtMs: Date.now(),
      lastSeenAtMs: Date.now(),
      protectionOn: true,
      protectionChangedAtMs: null,
      uninstallProtectionOn: true,
      demoMode: false,
      dailyLimit: 0,
      screenTimeLimit: 0,
    };
    expect(
      getChildAlerts({ ...base, usageAccessOn: false }, Date.now()).map(
        alert => alert.key,
      ),
    ).toEqual(['usage-access-off']);
    expect(
      getChildAlerts({ ...base, usageAccessOn: null }, Date.now()),
    ).toEqual([]);
  });
});

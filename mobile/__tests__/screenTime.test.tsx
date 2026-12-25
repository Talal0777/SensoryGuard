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

async function openReports() {
  await renderApp({ role: 'parent', user: PARENT });
  await screen.findByTestId('child-switcher');
  await fireEvent.press(screen.getByTestId('tab-reports'));
  await screen.findByTestId('reports');
}

describe('screen time for the parent', () => {
  test("Home shows today's screen time", async () => {
    await seedChild();
    await seedToday({ seen: 3, hidden: 0, screenTimeMs: 2 * HOUR + 15 * MIN });
    await renderApp({ role: 'parent', user: PARENT });
    expect(await screen.findByTestId('home-screen-time')).toHaveTextContent(
      '2 h 15 min',
    );
    expect(screen.getByTestId('home-screen-limit')).toHaveTextContent(
      'No daily limit',
    );
  });

  test('Reports show the total, the most-used apps and the limit', async () => {
    await seedChild({ screenTimeLimit: 180 });
    await seedToday({
      screenTimeMs: 2 * HOUR,
      topApps: [app('TikTok', 20 * MIN), app('YouTube', 70 * MIN)],
    });
    await openReports();
    expect(screen.getByTestId('report-screen-today')).toHaveTextContent('2 h');
    expect(screen.getByTestId('report-screen-left')).toHaveTextContent('1 h');
    // Longest first, each with its first letter as a picture.
    expect(screen.getByTestId('top-apps')).toHaveTextContent(
      /YouTube1 h 10 min.*TikTok20 min$/,
    );
  });

  test('says when the screen time limit is reached', async () => {
    await seedChild({ screenTimeLimit: 60 });
    await seedToday({ screenTimeMs: 65 * MIN });
    await openReports();
    expect(screen.getByTestId('report-screen-left')).toHaveTextContent('0 min');
    await fireEvent.press(screen.getByTestId('tab-home'));
    expect(screen.getByTestId('home-screen-limit')).toHaveTextContent(
      'Daily limit of 1 h reached',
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
    await openReports();
    expect(screen.getByTestId(`screen-chart-${days[0]}`)).toHaveTextContent(
      /^3\.0h/,
    );
    expect(screen.getByTestId(`screen-chart-${days[6]}`)).toHaveTextContent(
      '30mToday',
    );
    expect(screen.getByTestId('week-average')).toHaveTextContent('30 min');
  });

  test('sets a daily screen time limit', async () => {
    await seedChild();
    await openReports();
    await fireEvent.press(screen.getByTestId('change-limit'));
    await fireEvent.press(await screen.findByTestId('screen-limit-120'));
    expect(firestoreMock.get(CHILD_PATH)!.screenTimeLimit).toBe(120);
    await fireEvent.press(screen.getByTestId('screen-limit-0'));
    expect(firestoreMock.get(CHILD_PATH)!.screenTimeLimit).toBe(0);
  });

  test('explains when usage access is off on the phone', async () => {
    await seedChild({ usageAccessOn: false });
    await openReports();
    expect(screen.getByTestId('screen-time-off')).toHaveTextContent(
      /Screen time is not measured yet/,
    );
    await fireEvent.press(screen.getByTestId('tab-home'));
    expect(screen.getByTestId('home-screen-time-off')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('tile-protection'));
    expect(
      await screen.findByTestId('detail-alert-usage-access-off'),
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

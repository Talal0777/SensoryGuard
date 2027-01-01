import { Alert } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import {
  announceChange,
  PARENT,
  protectionMock,
  renderApp,
  resetAppState,
  seedChild,
  seedDay,
  seedSession,
  seedSharedPhone,
  supabaseMock,
} from '../test-utils/helpers';

const MINUTE = 60 * 1000;

const press = async (testID: string) =>
  fireEvent.press(await screen.findByTestId(testID));

const openHome = async () => {
  await renderApp({ role: 'parent', user: PARENT });
  await screen.findByTestId('parent-home');
};

beforeEach(async () => {
  jest.useFakeTimers();
  // At noon, so that "30 minutes ago" is never yesterday.
  jest.setSystemTime(new Date(2027, 0, 1, 12));
  await resetAppState();
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const linkedAli = () =>
  seedChild({
    protectionOn: true,
    uninstallProtectionOn: true,
    usageAccessOn: true,
    dailyLimit: 30,
  });

describe('a child with their own phone who also uses the parent’s', () => {
  beforeEach(async () => {
    await linkedAli();
    await seedDay({
      seen: 14,
      hidden: 1,
      screenTimeMs: 55 * MINUTE,
      apps: [{ name: 'YouTube', ms: 30 * MINUTE }],
    });
    await seedSharedPhone();
    await seedSession({
      endedAgoMs: 5 * MINUTE,
      seen: 4,
      hidden: 2,
      screenTimeMs: 15 * MINUTE,
      apps: [{ name: 'YouTube', ms: 10 * MINUTE }],
    });
    await seedSession({
      id: 'session-2',
      startedAgoMs: 120 * MINUTE,
      endedAgoMs: 100 * MINUTE,
      seen: 2,
      screenTimeMs: 10 * MINUTE,
    });
  });

  test('Home shows one total and how it is split', async () => {
    await openHome();
    expect(await screen.findByTestId('home-seen')).toHaveTextContent('20');
    expect(screen.getByTestId('home-hidden')).toHaveTextContent('3');
    expect(screen.getByTestId('home-left')).toHaveTextContent('10');
    expect(screen.getByTestId('home-screen-time')).toHaveTextContent(
      /1 h 20 min/,
    );
    expect(screen.getByTestId('split-own')).toHaveTextContent(
      "Ali's phone14 Shorts, 55 min",
    );
    expect(screen.getByTestId('split-child-mode')).toHaveTextContent(
      'Your phone6 Shorts, 25 min',
    );
  });

  test('Reports shows the same total, with an app on two phones once', async () => {
    await openHome();
    await press('tab-reports');
    await press('section-shorts');
    expect(await screen.findByTestId('report-seen-today')).toHaveTextContent(
      /20/,
    );
    await press('section-screen');
    expect(await screen.findByTestId('report-screen-today')).toHaveTextContent(
      /1 h 20 min/,
    );
    expect(screen.getByTestId('top-apps')).toHaveTextContent(/YouTube40 min/);
    expect(screen.getByTestId('split-own')).toBeOnTheScreen();
  });

  test('the history has each time, the latest first', async () => {
    await openHome();
    await press('open-history');
    await screen.findByTestId('child-mode-history');
    const cards = screen.getAllByTestId(/^session-session-\d$/);
    expect(cards.map(card => card.props.testID)).toEqual([
      'session-session-1',
      'session-session-2',
    ]);
    expect(cards[0]).toHaveTextContent(/Samsung Galaxy A54/);
    expect(cards[0]).toHaveTextContent(/4 Shorts watched, 2 hidden, 15 min/);
    expect(cards[0]).toHaveTextContent(/Apps: YouTube 10 min/);
  });

  test('without the phone’s reports the own numbers stay', async () => {
    supabaseMock.setChildModeInstalled(false);
    await openHome();
    expect(await screen.findByTestId('home-seen')).toHaveTextContent('14');
    expect(screen.queryByTestId('phone-split')).toBeNull();
    expect(screen.queryByTestId('open-history')).toBeNull();
  });
});

describe('a child without a phone', () => {
  beforeEach(async () => {
    await seedChild({ linked: false });
    await seedSharedPhone();
  });

  test('looks right everywhere, with no false warnings', async () => {
    await seedSession({ endedAgoMs: 5 * MINUTE, seen: 6 });
    await openHome();
    expect(await screen.findByTestId('home-seen')).toHaveTextContent('6');
    expect(screen.getByText('No phone of their own')).toBeOnTheScreen();
    expect(screen.queryByText(/Offline|Waiting to link/)).toBeNull();
    expect(screen.queryByTestId('home-alert')).toBeNull();
    expect(screen.queryByTestId('tile-protection')).toBeNull();
    expect(screen.queryByTestId('phone-split')).toBeNull();

    await press('tab-alerts');
    expect(await screen.findByTestId('alerts-child-1')).toHaveTextContent(
      /has no phone of their own. Child mode protects them on yours./,
    );
    await press('tab-reports');
    expect(await screen.findByTestId('reports')).toBeOnTheScreen();
    await press('tab-home');

    // A phone can still be linked.
    await press('tile-own-phone');
    expect(await screen.findByTestId('link-phone-card')).toBeOnTheScreen();
  });

  test('has an empty history that says so', async () => {
    await openHome();
    await press('open-history');
    expect(await screen.findByTestId('history-empty')).toBeOnTheScreen();
  });

  test('a running session is live only while the phone reports', async () => {
    await seedSession({ seen: 3 });
    await openHome();
    expect(await screen.findByTestId('child-mode-running')).toHaveTextContent(
      /Ali is using Samsung Galaxy A54.*On now/,
    );
    await seedSharedPhone({ lastSeenAgoMs: 20.5 * MINUTE });
    expect(await screen.findByTestId('child-mode-running')).toHaveTextContent(
      /Last heard from 20 min ago/,
    );
    expect(screen.queryByText(/On now/)).toBeNull();
    await press('tab-alerts');
    expect(
      await screen.findByText(/No Child mode report for 20 min/),
    ).toBeOnTheScreen();
  });

  test('warns if protection is off during a session, and after it', async () => {
    await seedSharedPhone({ protectionOn: false });
    await seedSession();
    await openHome();
    expect(
      await screen.findByText('Child mode protection is off'),
    ).toBeOnTheScreen();
    await seedSession({ endedAgoMs: 0, unprotectedMs: 5 * MINUTE });
    expect(screen.queryByText('Child mode protection is off')).toBeNull();
    await press('open-history');
    expect(
      await screen.findByTestId('session-session-1-off'),
    ).toHaveTextContent('Protection was off for 5 min');
  });

  test('a session that ended here without internet is not shown as running', async () => {
    await seedSession();
    protectionMock.setChildMode({
      registered: true,
      sessions: [
        {
          id: 'session-1',
          childId: 'child-1',
          childName: 'Ali',
          startedAtMs: Date.now() - 30 * MINUTE,
          endedAtMs: Date.now(),
          endedBy: 'pin',
          seen: 0,
          hidden: 0,
          screenTimeMs: 0,
          apps: [],
          gaps: [],
          sent: false,
        },
      ],
    });
    await openHome();
    await screen.findByTestId('open-history');
    expect(screen.queryByTestId('child-mode-running')).toBeNull();
  });
});

test('a child without a phone and without Child mode still waits to be linked', async () => {
  await seedChild({ linked: false });
  await openHome();
  expect(await screen.findByTestId('link-phone-card')).toBeOnTheScreen();
  expect(screen.getByTestId('give-phone-card')).toBeOnTheScreen();
});

test('damaged Child mode data is told on Home', async () => {
  await seedChild();
  protectionMock.setChildMode({ dataLost: true });
  await openHome();
  expect(await screen.findByTestId('data-lost')).toBeOnTheScreen();
});

describe('shared phones in Settings', () => {
  const answer = async (alert: jest.SpyInstance, text: string) => {
    const [, , buttons] = alert.mock.calls[alert.mock.calls.length - 1];
    await act(async () => {
      buttons
        .find((button: { text: string }) => button.text === text)
        .onPress?.();
    });
  };

  async function openSettings() {
    await seedSharedPhone();
    await seedSharedPhone({
      id: 'shared-phone-2',
      model: 'Old phone',
      lastSeenAgoMs: 60 * MINUTE,
    });
    protectionMock.setChildMode({ phoneId: 'shared-phone-1' });
    await renderApp({ role: 'parent', user: PARENT });
    await press('tab-settings');
  }

  test('a phone is removed only after a confirmation', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await openSettings();
    expect(
      await screen.findByTestId('shared-phone-shared-phone-1'),
    ).toHaveTextContent(/This phone/);
    await press('shared-phone-shared-phone-2');
    await answer(alert, 'Cancel');
    expect(supabaseMock.sharedPhones()).toHaveLength(2);
    await answer(alert, 'Remove');
    expect(supabaseMock.sharedPhones().map(({ id }) => id)).toEqual([
      'shared-phone-1',
    ]);
    await announceChange();
    expect(screen.queryByTestId('shared-phone-shared-phone-2')).toBeNull();
  });

  test('without internet it stays, and says so', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await openSettings();
    await press('shared-phone-shared-phone-2');
    supabaseMock.setOffline(true);
    await answer(alert, 'Remove');
    expect(alert).toHaveBeenLastCalledWith(
      "Couldn't remove the phone",
      expect.any(String),
    );
    expect(screen.getByTestId('shared-phone-shared-phone-2')).toBeOnTheScreen();
  });

  test('logging out warns about reports that are not sent', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderApp({ role: 'parent', user: PARENT });
    await act(async () => protectionMock.setChildMode({ unsentSessions: 1 }));
    await press('tab-settings');
    await press('logout-button');
    expect(alert).toHaveBeenLastCalledWith(
      'Log out?',
      expect.stringMatching(/not sent yet/),
      expect.any(Array),
    );
  });
});

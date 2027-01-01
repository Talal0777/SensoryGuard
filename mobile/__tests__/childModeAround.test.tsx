import { Alert, PermissionsAndroid, Platform } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { PASSWORD } from '../test-utils/fakeSupabase';
import {
  nativeProtection,
  PARENT,
  protectionMock,
  renderApp,
  resetAppState,
  seedChild,
  seedSession,
  seedSharedPhone,
  supabaseMock,
} from '../test-utils/helpers';

const PIN = '482913';
const MINUTE = 60 * 1000;

const press = async (testID: string) =>
  fireEvent.press(await screen.findByTestId(testID));

const requestOpen = (to: Parameters<typeof protectionMock.requestOpen>[0]) =>
  act(async () => protectionMock.requestOpen(to));

const parentHome = async () => {
  await renderApp({ role: 'parent', user: PARENT });
  await screen.findByTestId('parent-home');
};

const ready = {
  registered: true,
  parentId: `uid-${PARENT.email}`,
  phoneId: 'shared-phone-1',
  children: [
    {
      id: 'child-1',
      name: 'Ali',
      demoMode: false,
      dailyLimit: 20,
      screenTimeLimitMinutes: 60,
      seenToday: 0,
      screenTimeTodayMs: 0,
    },
  ],
  pinSet: true,
  recoveryCodeSet: true,
  accessibilityEnabled: true,
  usageAccessEnabled: true,
  serviceRunning: true,
};

const running = {
  ...ready,
  running: true,
  sessions: [
    {
      id: 'session-1',
      childId: 'child-1',
      childName: 'Ali',
      startedAtMs: 0,
      endedAtMs: 0,
      endedBy: '' as const,
      seen: 0,
      hidden: 0,
      screenTimeMs: 0,
      apps: [],
      gaps: [],
      sent: false,
    },
  ],
};

const android = Object.getOwnPropertyDescriptor(Platform, 'Version')!;
const setAndroid = (version: number) =>
  Object.defineProperty(Platform, 'Version', {
    configurable: true,
    get: () => version,
  });

beforeEach(async () => {
  jest.useFakeTimers();
  // At noon, so that "30 minutes ago" is never yesterday.
  jest.setSystemTime(new Date(2027, 0, 1, 12));
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await resetAppState();
  protectionMock.setLock({ pin: PIN, code: 'K7PM4QXT9HRW' });
});

afterEach(() => {
  Object.defineProperty(Platform, 'Version', android);
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('the quick settings button, while Child mode is off', () => {
  test('opens the checks before a start, and never starts', async () => {
    await seedChild({ dailyLimit: 20 });
    protectionMock.setChildMode({ ...ready, usageAccessEnabled: false });
    protectionMock.requestOpen('give_phone');
    await renderApp({ role: 'parent', user: PARENT });
    expect(await screen.findByTestId('get-ready')).toBeOnTheScreen();
    expect(nativeProtection.startChildMode).not.toHaveBeenCalled();
  });

  test('works while the app is open; many taps open it once', async () => {
    await seedChild({ dailyLimit: 20 });
    protectionMock.setChildMode(ready);
    await parentHome();
    await requestOpen('give_phone');
    await requestOpen('give_phone');
    await requestOpen('give_phone');
    expect(await screen.findByTestId('start-child-mode')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(await screen.findByTestId('parent-home')).toBeOnTheScreen();
    expect(screen.queryByTestId('give-phone')).toBeNull();
  });

  test('does not interrupt a parent who is setting a PIN', async () => {
    await seedChild();
    protectionMock.setChildMode({ ...ready, pinSet: false });
    await parentHome();
    await requestOpen('give_phone');
    await press('setup-pin-button');
    await press('pin-4');
    await requestOpen('give_phone');
    expect(screen.getByTestId('pin-4')).toBeOnTheScreen();
    expect(nativeProtection.takeOpenRequest()).toBe('');
  });

  test('without a parent it leads to the login, and then goes on', async () => {
    supabaseMock.addAccount(PARENT.email);
    await renderApp({ role: 'parent' });
    await screen.findByTestId('login-screen');
    await requestOpen('give_phone');
    await fireEvent.changeText(screen.getByTestId('login-email'), PARENT.email);
    await fireEvent.changeText(screen.getByTestId('login-password'), PASSWORD);
    await press('login-submit');
    expect(await screen.findByTestId('get-ready')).toBeOnTheScreen();
  });

  test('on a new phone the first page shows', async () => {
    protectionMock.requestOpen('give_phone');
    await renderApp();
    expect(await screen.findByTestId('use-child-mode')).toBeOnTheScreen();
  });

  test('a child’s phone stays as it is', async () => {
    protectionMock.setLink({ childId: 'child-1', childName: 'Ali' });
    protectionMock.requestOpen('give_phone');
    await renderApp({ role: 'child' });
    expect(screen.queryByTestId('get-ready')).toBeNull();
    expect(screen.queryByTestId('login-screen')).toBeNull();
    expect(nativeProtection.takeOpenRequest()).toBe('');
  });

  test('an old tap on the notification opens nothing', async () => {
    await seedChild();
    protectionMock.requestOpen('enter_pin');
    await parentHome();
    expect(screen.queryByTestId('enter-pin')).toBeNull();
    expect(nativeProtection.takeOpenRequest()).toBe('');
  });
});

describe('while Child mode is on', () => {
  beforeEach(async () => {
    await seedChild();
    protectionMock.setChildMode(running);
  });

  test('"No, I’m the parent" opens the PIN screen, also at a cold start', async () => {
    protectionMock.requestOpen('enter_pin');
    await renderApp({ role: 'parent', user: PARENT });
    expect(await screen.findByTestId('enter-pin')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(await screen.findByTestId('child-mode-on')).toBeOnTheScreen();
  });

  test('the notification and the button show only "Child mode is on"', async () => {
    await renderApp({ role: 'parent', user: PARENT });
    await press('i-am-the-parent');
    await screen.findByTestId('enter-pin');
    for (const request of ['child_mode', 'give_phone'] as const) {
      await requestOpen(request);
      expect(await screen.findByTestId('child-mode-on')).toBeOnTheScreen();
      expect(screen.queryByTestId('enter-pin')).toBeNull();
      expect(screen.queryByTestId('parent-home')).toBeNull();
    }
    expect(nativeProtection.stopWithPin).not.toHaveBeenCalled();
  });

  test('asking for the PIN from "Forgot PIN" goes back to it', async () => {
    await renderApp({ role: 'parent', user: PARENT });
    await press('i-am-the-parent');
    await press('forgot-pin');
    await requestOpen('enter_pin');
    await fireEvent.press(await screen.findByLabelText('Back'));
    expect(await screen.findByTestId('child-mode-on')).toBeOnTheScreen();
  });
});

describe('the notification permission', () => {
  const openSetup = async () => {
    await seedChild({ dailyLimit: 20 });
    protectionMock.setChildMode({
      ...ready,
      usageAccessEnabled: false,
      notificationAllowed: false,
    });
    await parentHome();
    await press('give-phone-card');
    await screen.findByTestId('setup-notification');
  };

  test('is asked only after a tap, and may be refused', async () => {
    setAndroid(34);
    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(false);
    const request = jest
      .spyOn(PermissionsAndroid, 'request')
      .mockResolvedValue(PermissionsAndroid.RESULTS.DENIED);
    await openSetup();
    expect(request).not.toHaveBeenCalled();
    await press('setup-notification-button');
    expect(request).toHaveBeenCalledTimes(1);
    expect(nativeProtection.openNotificationSettings).not.toHaveBeenCalled();

    // Child mode starts without it.
    await act(async () =>
      protectionMock.setChildMode({ usageAccessEnabled: true }),
    );
    await press('setup-continue');
    await press('start-child-mode');
    expect(await screen.findByTestId('child-mode-on')).toBeOnTheScreen();
  });

  test('opens the settings if Android does not ask any more', async () => {
    setAndroid(34);
    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(false);
    jest
      .spyOn(PermissionsAndroid, 'request')
      .mockResolvedValue(PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN);
    await openSetup();
    await press('setup-notification-button');
    expect(nativeProtection.openNotificationSettings).toHaveBeenCalledTimes(1);
  });

  test('before Android 13 there is nothing to ask, only the settings', async () => {
    setAndroid(30);
    const request = jest.spyOn(PermissionsAndroid, 'request');
    await openSetup();
    await press('setup-notification-button');
    expect(request).not.toHaveBeenCalled();
    expect(nativeProtection.openNotificationSettings).toHaveBeenCalledTimes(1);
  });
});

describe('adding the quick settings button', () => {
  const openSettings = async () => {
    await seedChild();
    await parentHome();
    await press('tab-settings');
    await screen.findByTestId('child-mode-settings');
  };

  test('Android asks, and then the offer is gone', async () => {
    protectionMock.setChildMode(ready);
    await openSettings();
    await press('quick-button-row');
    expect(nativeProtection.addQuickSettingsButton).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('quick-button-row')).toBeNull();
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  test('if Android cannot ask, it says how', async () => {
    protectionMock.setChildMode({ ...ready, quickSettingsButton: 'by_hand' });
    await openSettings();
    await press('quick-button-row');
    expect(nativeProtection.addQuickSettingsButton).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith(
      'Add it yourself',
      expect.stringContaining('drag "Child mode"'),
    );
  });
});

describe('when reports stop', () => {
  const openHistory = async () => {
    await parentHome();
    await press('open-history');
    await screen.findByTestId('session-session-1');
  };

  beforeEach(() => seedChild({ linked: false }));

  test('a phone that is offline for a short time gives no warning', async () => {
    await seedSharedPhone({ lastSeenAgoMs: 14 * MINUTE });
    await seedSession();
    await parentHome();
    await screen.findByTestId('child-mode-running');
    expect(screen.queryByTestId('home-alert')).toBeNull();
    await press('open-history');
    await screen.findByTestId('session-session-1');
    expect(screen.queryByTestId('session-session-1-silent')).toBeNull();
  });

  test('a silent session is told in Home and the history, without blame', async () => {
    await seedSharedPhone({ lastSeenAgoMs: 40 * MINUTE });
    await seedSession({ startedAgoMs: 90 * MINUTE });
    await parentHome();
    expect(await screen.findByTestId('home-alert')).toHaveTextContent(
      /No Child mode report for 40 min/,
    );
    await press('open-history');
    expect(
      await screen.findByTestId('session-session-1-silent'),
    ).toHaveTextContent(
      'No report for 40 min. The phone may be switched off or offline, or SensoryGuard may have been stopped.',
    );
  });

  test('a session that was stopped normally never gives a warning', async () => {
    await seedSharedPhone({ lastSeenAgoMs: 300 * MINUTE });
    await seedSession({ startedAgoMs: 360 * MINUTE, endedAgoMs: 300 * MINUTE });
    await openHistory();
    expect(screen.queryByTestId('session-session-1-silent')).toBeNull();
    expect(screen.queryByTestId('home-alert')).toBeNull();
  });

  test('the history says since when protection is off', async () => {
    await seedSharedPhone({
      protectionOn: false,
      protectionChangedAgoMs: 10 * MINUTE,
    });
    await seedSession();
    await openHistory();
    expect(screen.getByTestId('session-session-1-off-now')).toHaveTextContent(
      'Protection was turned off 10 min ago',
    );
  });
});

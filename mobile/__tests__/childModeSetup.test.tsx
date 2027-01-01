import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen } from '@testing-library/react-native';
import {
  describeAllowed,
  readAllowedApps,
  saveAllowedApps,
  YOUTUBE,
} from '../src/childMode/allowedApps';
import { describeLeft } from '../src/childMode/leftToday';
import { isEasyPin } from '../src/childMode/screens/SetPinScreen';
import { startProblem } from '../src/childMode/startChild';
import { PASSWORD } from '../test-utils/fakeSupabase';
import {
  nativeProtection,
  PARENT,
  protectionMock,
  renderApp,
  resetAppState,
  savedChild,
  seedChild,
  supabaseMock,
} from '../test-utils/helpers';

const PIN = '482913';
const PARENT_ID = `uid-${PARENT.email}`;
const MINUTE = 60 * 1000;

const app = (name: string, isBrowser = false) => ({
  packageName: `com.example.${name.toLowerCase()}`,
  name,
  icon: '',
  isBrowser,
});

const nativeChild = (extra = {}) => ({
  id: 'child-1',
  name: 'Ali',
  demoMode: false,
  dailyLimit: 20,
  screenTimeLimitMinutes: 60,
  seenToday: 8,
  screenTimeTodayMs: 20 * MINUTE,
  ...extra,
});

/** Everything that a start needs is there. */
function makeReady(
  extra: Parameters<typeof protectionMock.setChildMode>[0] = {},
) {
  protectionMock.setLock({
    pin: PIN,
    code: 'K7PM4QXT9HRW',
    apps: [app('Camera'), app('Chrome', true)],
  });
  protectionMock.setChildMode({
    registered: true,
    parentId: PARENT_ID,
    phoneId: 'shared-phone-1',
    children: [nativeChild()],
    pinSet: true,
    recoveryCodeSet: true,
    accessibilityEnabled: true,
    usageAccessEnabled: true,
    serviceRunning: true,
    ...extra,
  });
}

const press = async (testID: string) =>
  fireEvent.press(await screen.findByTestId(testID));

const wait = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

async function enterPin(pin: string) {
  for (const digit of pin) {
    await press(`pin-${digit}`);
  }
}

async function setPin(first: string, second: string) {
  await enterPin(first);
  await press('pin-continue');
  await screen.findByText('Type it again');
  await enterPin(second);
  await press('pin-continue');
}

async function openGivePhone() {
  await renderApp({ role: 'parent', user: PARENT });
  await press('give-phone-card');
}

async function pressAlert(text: string) {
  const { calls } = (Alert.alert as jest.Mock).mock;
  const buttons: { text: string; onPress?: () => void }[] =
    calls[calls.length - 1][2];
  await act(async () => {
    buttons.find(button => button.text === text)?.onPress?.();
  });
}

beforeEach(async () => {
  jest.useFakeTimers();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await resetAppState();
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('the way to "Give phone to child"', () => {
  test('choosing Child mode opens it after the login, once', async () => {
    supabaseMock.addAccount(PARENT.email);
    await renderApp();
    await press('use-child-mode');
    await press('continue-button');
    await screen.findByTestId('login-screen');
    await fireEvent.changeText(screen.getByTestId('login-email'), PARENT.email);
    await fireEvent.changeText(screen.getByTestId('login-password'), PASSWORD);
    await press('login-submit');
    expect(await screen.findByText('Get this phone ready')).toBeOnTheScreen();
    await screen.unmount();

    await renderApp({ role: 'parent' });
    expect(await screen.findByTestId('parent-home')).toBeOnTheScreen();
    expect(screen.queryByTestId('get-ready')).toBeNull();
  });

  test('a phone updated with a saved role goes Home, with the new button', async () => {
    await seedChild();
    await renderApp({ role: 'parent', user: PARENT });
    expect(await screen.findByTestId('parent-home')).toBeOnTheScreen();
    expect(screen.getByText('Give phone to child')).toBeOnTheScreen();
    expect(
      screen.getByText('Start Child mode on this phone'),
    ).toBeOnTheScreen();
  });

  test('registers the phone the first time only', async () => {
    await seedChild({ dailyLimit: 20 });
    await openGivePhone();
    await screen.findByTestId('get-ready');
    expect(nativeProtection.registerSharedPhone).toHaveBeenCalledTimes(1);
    await wait(10 * 1000);
    expect(nativeProtection.registerSharedPhone).toHaveBeenCalledTimes(1);
  });

  test('without internet it says what is needed, and tries again', async () => {
    await seedChild();
    await renderApp({ role: 'parent', user: PARENT });
    await screen.findByTestId('parent-home');
    supabaseMock.setOffline(true);
    await press('give-phone-card');
    expect(await screen.findByTestId('give-phone-problem')).toHaveTextContent(
      /needs internet the first time/,
    );
    supabaseMock.setOffline(false);
    await press('give-phone-retry');
    expect(await screen.findByTestId('get-ready')).toBeOnTheScreen();
  });

  test('without the new database file it says so, and the rest works', async () => {
    supabaseMock.setChildModeInstalled(false);
    await seedChild({ protectionOn: true });
    await renderApp({ role: 'parent', user: PARENT });
    expect(await screen.findByTestId('home-seen')).toBeOnTheScreen();
    expect(screen.queryByTestId('open-history')).toBeNull();
    await press('give-phone-card');
    expect(await screen.findByTestId('give-phone-problem')).toHaveTextContent(
      /Child mode cannot start: our server is not ready for it yet/,
    );
    await press('header-back');
    await press('tab-reports');
    expect(await screen.findByTestId('reports')).toBeOnTheScreen();
  });

  test('a phone linked to a child cannot be shared', async () => {
    await seedChild();
    protectionMock.setLink({ childId: 'child-1', childName: 'Ali' });
    await openGivePhone();
    expect(await screen.findByTestId('give-phone-problem')).toHaveTextContent(
      /linked as a child's phone/,
    );
  });
});

describe('"Get this phone ready"', () => {
  beforeEach(() => seedChild({ dailyLimit: 20 }));

  test('goes through the PIN, the code and both permissions', async () => {
    await openGivePhone();
    await screen.findByText('We check these before every start.');
    expect(screen.getByText('0 of 3 done')).toBeOnTheScreen();
    expect(
      screen.getByText(
        /When Child mode is off, SensoryGuard does not check, count or cover/,
      ),
    ).toBeOnTheScreen();

    await press('setup-pin-button');
    expect(
      await screen.findByText(
        "You need it to take your phone back. Don't use your phone's own PIN.",
      ),
    ).toBeOnTheScreen();
    await setPin(PIN, PIN);
    await screen.findByText('Save your recovery code');
    expect(await screen.findByTestId('recovery-code-value')).toHaveTextContent(
      'K7PM 4QXT 9HRW',
    );
    expect(nativeProtection.setScreenshotsBlocked).toHaveBeenLastCalledWith(
      true,
    );
    await press('recovery-code-done');
    expect(await screen.findByText('1 of 3 done')).toBeOnTheScreen();
    expect(nativeProtection.setScreenshotsBlocked).toHaveBeenLastCalledWith(
      false,
    );
    expect(screen.queryByTestId('setup-pin-button')).toBeNull();

    // Agreeing opens Android's settings, declining does not.
    await press('setup-protection-button');
    expect(
      await screen.findByText(/It does this only while Child mode is on/),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/together with your parent/)).toBeNull();
    await press('consent-decline');
    expect(nativeProtection.openAccessibilitySettings).not.toHaveBeenCalled();
    await press('setup-protection-button');
    await press('consent-agree');
    expect(nativeProtection.openAccessibilitySettings).toHaveBeenCalledTimes(1);
    await act(async () =>
      protectionMock.setChildMode({
        accessibilityEnabled: true,
        serviceRunning: true,
      }),
    );
    expect(await screen.findByText('2 of 3 done')).toBeOnTheScreen();

    await press('setup-usage-button');
    await press('consent-agree');
    expect(nativeProtection.openUsageAccessSettings).toHaveBeenCalledTimes(1);
    await act(async () =>
      protectionMock.setChildMode({ usageAccessEnabled: true }),
    );
    expect(await screen.findByText('3 of 3 done')).toBeOnTheScreen();
    await press('setup-continue');
    expect(
      await screen.findByText('Who is using this phone?'),
    ).toBeOnTheScreen();
  });

  test('opens only for what is missing', async () => {
    makeReady({ usageAccessEnabled: false });
    await openGivePhone();
    expect(await screen.findByText('2 of 3 done')).toBeOnTheScreen();
    expect(screen.queryByTestId('setup-pin-button')).toBeNull();
    expect(screen.queryByTestId('setup-protection-button')).toBeNull();
    expect(screen.getByTestId('setup-usage-button')).toBeOnTheScreen();
  });

  test('is skipped if nothing is missing', async () => {
    makeReady();
    await openGivePhone();
    expect(await screen.findByTestId('start-child-mode')).toBeOnTheScreen();
    expect(screen.queryByTestId('get-ready')).toBeNull();
  });

  test('a code that was never written down counts as missing', async () => {
    makeReady();
    await AsyncStorage.setItem('@sensoryguard/recovery-code-unseen', 'yes');
    await openGivePhone();
    expect(await screen.findByText('Make a recovery code')).toBeOnTheScreen();
  });

  test('tells about the accessibility shortcut', async () => {
    makeReady({ usageAccessEnabled: false, accessibilityShortcut: 'on' });
    await openGivePhone();
    expect(await screen.findByTestId('shortcut-on')).toBeOnTheScreen();
    await act(async () =>
      protectionMock.setChildMode({ accessibilityShortcut: 'unknown' }),
    );
    expect(await screen.findByTestId('shortcut-tip')).toBeOnTheScreen();
    await act(async () =>
      protectionMock.setChildMode({ accessibilityShortcut: 'off' }),
    );
    expect(screen.queryByTestId('shortcut-tip')).toBeNull();
  });
});

describe('the PIN and the recovery code', () => {
  async function openSettings() {
    makeReady();
    await renderApp({ role: 'parent', user: PARENT });
    await press('tab-settings');
  }

  test('an easy PIN and two different PINs are refused', async () => {
    await seedChild();
    await openGivePhone();
    await press('setup-pin-button');
    await enterPin('123456');
    await press('pin-continue');
    expect(screen.getByTestId('pin-error')).toHaveTextContent(/easy to guess/);
    await setPin(PIN, '482914');
    expect(await screen.findByTestId('pin-error')).toHaveTextContent(
      'The two PINs were different. Try again.',
    );
    expect(nativeProtection.setChildModePin).not.toHaveBeenCalled();
    expect(['000000', '123456', '654321'].every(isEasyPin)).toBe(true);
    expect(isEasyPin(PIN)).toBe(false);
  });

  test('leaving the code without writing it down asks first', async () => {
    await seedChild();
    await openGivePhone();
    await press('setup-pin-button');
    await setPin(PIN, PIN);
    await screen.findByTestId('recovery-code-value');
    await press('header-back');
    expect(Alert.alert).toHaveBeenLastCalledWith(
      'Have you written it down?',
      expect.any(String),
      expect.any(Array),
    );
    expect(screen.getByTestId('recovery-code')).toBeOnTheScreen();
    await pressAlert('Leave');
    expect(await screen.findByText('Make a recovery code')).toBeOnTheScreen();
  });

  test('Settings changes the PIN after asking for the current one', async () => {
    await openSettings();
    await press('change-pin-row');
    await enterPin('111111');
    await press('check-pin');
    expect(await screen.findByTestId('pin-error')).toHaveTextContent(
      /That PIN is not right. 4 tries left/,
    );
    await enterPin(PIN);
    await press('check-pin');
    await screen.findByText('Choose 6 numbers');
    await setPin('739164', '739164');
    expect(await screen.findByTestId('settings')).toBeOnTheScreen();
    expect(nativeProtection.setChildModePin).toHaveBeenCalledWith('739164');
  });

  test('Settings makes a new code after asking for the PIN', async () => {
    await openSettings();
    await press('new-code-row');
    await screen.findByText('Enter your current PIN');
    expect(nativeProtection.createRecoveryCode).not.toHaveBeenCalled();
    await enterPin(PIN);
    await press('check-pin');
    await screen.findByTestId('recovery-code-value');
    await press('recovery-code-done');
    expect(await screen.findByTestId('settings')).toBeOnTheScreen();
  });

  test('Settings has neither before a PIN is set', async () => {
    await renderApp({ role: 'parent', user: PARENT });
    await press('tab-settings');
    expect(screen.queryByTestId('child-mode-settings')).toBeNull();
  });
});

describe('giving the phone', () => {
  test('shows what is left, and starts with YouTube only', async () => {
    await seedChild({ dailyLimit: 20, screenTimeLimit: 60 });
    makeReady();
    await openGivePhone();
    expect(
      await screen.findByText('12 Shorts and 40 min left today'),
    ).toBeOnTheScreen();
    expect(await screen.findByTestId('allowed-apps')).toHaveTextContent(
      /YouTube and phone calls. All other apps are locked./,
    );
    await press('start-child-mode');
    expect(await screen.findByText('Hi, Ali')).toBeOnTheScreen();
    expect(nativeProtection.startChildMode).toHaveBeenCalledWith('child-1', [
      YOUTUBE,
    ]);
    expect(screen.queryByTestId('give-phone')).toBeNull();
  });

  test('starts without internet once the phone is registered', async () => {
    await seedChild({ dailyLimit: 20 });
    makeReady();
    await renderApp({ role: 'parent', user: PARENT });
    await screen.findByTestId('parent-home');
    supabaseMock.setOffline(true);
    protectionMock.setOffline(true);
    await press('give-phone-card');
    await press('start-child-mode');
    expect(await screen.findByTestId('child-mode-on')).toBeOnTheScreen();
  });

  test('with two children nobody is chosen for the parent', async () => {
    await seedChild({ dailyLimit: 20, createdAgoMs: 90 * MINUTE });
    await seedChild({ id: 'child-2', name: 'Sara', linked: false });
    makeReady({
      children: [nativeChild(), nativeChild({ id: 'child-2', name: 'Sara' })],
    });
    await openGivePhone();
    await press('pick-child-2');
    expect(screen.getByTestId('pick-child-2')).toBeChecked();
    expect(screen.getByTestId('pick-child-1')).not.toBeChecked();
    expect(screen.getByText('No limits set')).toBeOnTheScreen();
  });

  test('a child without limits asks first', async () => {
    await seedChild();
    makeReady();
    await openGivePhone();
    await press('start-child-mode');
    expect(await screen.findByText('Set limits for Ali?')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Without limits, Child mode counts Shorts and screen time but does not stop them.',
      ),
    ).toBeOnTheScreen();
    expect(nativeProtection.startChildMode).not.toHaveBeenCalled();
    await press('set-limits');
    expect(await screen.findByTestId('limits')).toBeOnTheScreen();
    await press('header-back');
    await press('start-child-mode');
    await press('start-without-limits');
    expect(await screen.findByTestId('child-mode-on')).toBeOnTheScreen();
  });

  test('a child can be added without a phone', async () => {
    makeReady({ children: [] });
    await openGivePhone();
    expect(await screen.findByTestId('give-phone-empty')).toBeOnTheScreen();
    expect(screen.getByTestId('start-child-mode')).toBeDisabled();
    await press('give-phone-add-child');
    await fireEvent.changeText(
      await screen.findByTestId('new-child-input'),
      'Sara',
    );
    supabaseMock.loseReply('rpc/create_child');
    await press('new-child-save');
    expect(await screen.findByTestId('new-child-error')).toHaveTextContent(
      /Couldn't add the child/,
    );
    await press('new-child-save');
    await wait(1000);
    expect(screen.queryByTestId('new-child-dialog')).toBeNull();
    expect(supabaseMock.children().map(({ name }) => name)).toEqual(['Sara']);
    const [{ id }] = supabaseMock.children();
    expect(await screen.findByTestId(`pick-${id}`)).toBeChecked();
  });

  test('a child added a moment ago is read again before the start', async () => {
    await seedChild({ dailyLimit: 20 });
    makeReady({ children: [] });
    await openGivePhone();
    await screen.findByTestId('start-child-mode');
    nativeProtection.refreshSharedPhone.mockImplementationOnce(async () => {
      protectionMock.setChildMode({ children: [nativeChild()] });
    });
    await press('start-child-mode');
    expect(await screen.findByTestId('child-mode-on')).toBeOnTheScreen();
    expect(nativeProtection.startChildMode).toHaveBeenCalledTimes(2);
  });

  test('says why it did not start', async () => {
    await seedChild({ dailyLimit: 20 });
    makeReady();
    await openGivePhone();
    nativeProtection.startChildMode.mockResolvedValueOnce(
      'protection_not_running',
    );
    await press('start-child-mode');
    expect(await screen.findByTestId('start-problem')).toHaveTextContent(
      /Protection is still starting/,
    );
    expect(screen.getByTestId('start-child-mode')).toBeEnabled();
    expect(startProblem('pin_missing')).toBeNull();
    expect(startProblem('not_saved')).toMatch(/storage/);
  });

  test('a permission switched off meanwhile brings the setup back', async () => {
    await seedChild({ dailyLimit: 20 });
    makeReady();
    await openGivePhone();
    await screen.findByTestId('start-child-mode');
    await act(async () =>
      protectionMock.setChildMode({ accessibilityEnabled: false }),
    );
    expect(
      await screen.findByTestId('setup-protection-button'),
    ).toBeOnTheScreen();
  });
});

describe('"Allowed apps"', () => {
  beforeEach(async () => {
    await seedChild({ dailyLimit: 20 });
    makeReady();
  });

  async function openApps() {
    await openGivePhone();
    await press('choose-apps');
    await screen.findByTestId('allowed-apps-screen');
  }

  test('only YouTube is on at first; browsers have a warning', async () => {
    await openApps();
    expect(
      await screen.findByTestId('app-toggle-com.example.camera'),
    ).not.toBeChecked();
    expect(screen.getByTestId(`app-toggle-${YOUTUBE}`)).toBeChecked();
    expect(screen.getByTestId('app-calls')).toHaveTextContent(/Always$/);
    expect(
      screen.getByTestId('app-toggle-com.example.chrome'),
    ).toHaveTextContent(/Shorts in a browser are not counted/);
    expect(screen.queryByTestId('app-search')).toBeNull();
    expect(
      screen.getByText(/Always locked: Settings, Play Store and email./),
    ).toBeOnTheScreen();
  });

  test('the choice is remembered for this child and used', async () => {
    await openApps();
    await press('app-toggle-com.example.camera');
    await press(`app-toggle-${YOUTUBE}`);
    await press('save-apps');
    expect(await screen.findByTestId('allowed-apps')).toHaveTextContent(
      /Camera and phone calls/,
    );
    expect(Alert.alert).not.toHaveBeenCalled();
    await press('start-child-mode');
    await screen.findByTestId('child-mode-on');
    expect(nativeProtection.startChildMode).toHaveBeenCalledWith('child-1', [
      'com.example.camera',
    ]);
    expect(await readAllowedApps(PARENT_ID, 'child-2')).toEqual([YOUTUBE]);
    expect(await readAllowedApps('uid-other', 'child-1')).toEqual([YOUTUBE]);
  });

  test('leaving with changes asks first', async () => {
    await openApps();
    await press('app-toggle-com.example.camera');
    await press('header-back');
    expect(screen.getByTestId('allowed-apps-screen')).toBeOnTheScreen();
    await pressAlert('Leave');
    await screen.findByTestId('start-child-mode');
    expect(await readAllowedApps(PARENT_ID, 'child-1')).toEqual([YOUTUBE]);
  });

  test('a long list can be searched', async () => {
    protectionMock.setLock({
      apps: Array.from({ length: 20 }, (_, index) => app(`Game${index}`)),
    });
    await openApps();
    await fireEvent.changeText(
      await screen.findByTestId('app-search'),
      'game12',
    );
    expect(
      screen.getByTestId('app-toggle-com.example.game12'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('app-toggle-com.example.game1')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('app-search'), 'zzz');
    expect(screen.getByTestId('no-apps-found')).toBeOnTheScreen();
  });

  test('if the apps cannot be read, it can be tried again', async () => {
    await openGivePhone();
    await screen.findByTestId('allowed-apps');
    nativeProtection.getInstalledApps.mockRejectedValueOnce(new Error('no'));
    await press('choose-apps');
    await press('apps-retry');
    expect(
      await screen.findByTestId('app-toggle-com.example.camera'),
    ).toBeOnTheScreen();
  });
});

describe('words', () => {
  test('what is left', () => {
    const used = { seen: 19, screenTimeMs: 90 * MINUTE };
    expect(describeLeft({ dailyLimit: 20, screenTimeLimit: 0 }, used)).toBe(
      '1 Short left today',
    );
    expect(describeLeft({ dailyLimit: 0, screenTimeLimit: 60 }, used)).toMatch(
      /^0 min left today$/,
    );
    expect(describeLeft({ dailyLimit: 0, screenTimeLimit: 0 }, used)).toBe(
      'No limits set',
    );
  });

  test('which apps open', () => {
    const many = Array.from({ length: 8 }, (_, index) => app(`App${index}`));
    expect(describeAllowed([], many)).toBe(
      'Phone calls. All other apps are locked.',
    );
    expect(
      describeAllowed([YOUTUBE, ...many.map(a => a.packageName)], many),
    ).toBe(
      'YouTube, App0, App1, App2, App3, 4 more and phone calls. All other apps are locked.',
    );
  });
});

test('logging out forgets what was kept for Child mode', async () => {
  await seedChild();
  makeReady();
  await saveAllowedApps(PARENT_ID, 'child-1', []);
  await renderApp({ role: 'parent', user: PARENT });
  await press('tab-settings');
  await press('logout-button');
  await pressAlert('Log out');
  await screen.findByTestId('login-screen');
  expect(
    (await AsyncStorage.getAllKeys()).filter(key =>
      /allowed-apps|child-mode|recovery/.test(key),
    ),
  ).toEqual([]);
  expect(savedChild()).toBeTruthy();
});

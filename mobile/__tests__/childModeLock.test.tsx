import { AppState, BackHandler, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import App from '../src/App';
import { SESSION_KEY } from '../src/backend/supabase';
import { rememberAccount } from '../src/childMode/passwordStop';
import { unprotectedMs } from '../src/childMode/gaps';
import {
  cleanRecoveryCode,
  formatRecoveryCode,
} from '../src/childMode/recoveryCode';
import { saveRole } from '../src/shared/storage/roleStorage';
import { EMAIL_CODE, PASSWORD } from '../test-utils/fakeSupabase';
import {
  liveMock,
  nativeProtection,
  PARENT,
  protectionMock,
  resetAppState,
  seedChild,
  supabaseMock,
} from '../test-utils/helpers';

const PIN = '482913';
const CODE = 'K7PM4QXT9HRW';
const MINUTE = 60 * 1000;
/** Every screen and word of the parent starts with one of these. */
const PARENT_SCREENS = [
  'parent-home',
  'splash-screen',
  'login-screen',
  'child-link',
  'settings',
  'reports',
  'give-phone',
  'continue-button',
];

const ALI = {
  id: 'child-1',
  name: 'Ali',
  demoMode: false,
  dailyLimit: 20,
  screenTimeLimitMinutes: 60,
  seenToday: 8,
  screenTimeTodayMs: 20 * MINUTE,
};

const session = {
  id: 'session-1',
  childId: 'child-1',
  childName: 'Ali',
  startedAtMs: 0,
  endedAtMs: 0,
  endedBy: '' as const,
  seen: 8,
  hidden: 2,
  screenTimeMs: 20 * MINUTE,
  apps: [
    { packageName: 'com.google.android.youtube', name: 'YouTube', ms: 900000 },
    { packageName: 'com.example.maths', name: 'Maths', ms: 300000 },
  ],
  gaps: [],
  sent: false,
};

/** Ali has the phone. */
function giveToAli(
  extra: Parameters<typeof protectionMock.setChildMode>[0] = {},
) {
  protectionMock.setLock({ pin: PIN, code: CODE });
  protectionMock.setChildMode({
    running: true,
    registered: true,
    parentId: `uid-${PARENT.email}`,
    children: [ALI],
    pinSet: true,
    recoveryCodeSet: true,
    accessibilityEnabled: true,
    usageAccessEnabled: true,
    serviceRunning: true,
    seenToday: 8,
    screenTimeTodayMs: 20 * MINUTE,
    sessions: [{ ...session, startedAtMs: Date.now() - 30 * MINUTE }],
    ...extra,
  });
}

const press = async (testID: string) =>
  fireEvent.press(await screen.findByTestId(testID));

async function enterPin(pin: string) {
  for (const digit of pin) {
    await press(`pin-${digit}`);
  }
}

async function tryPin(pin: string) {
  await enterPin(pin);
  await press('stop-child-mode');
}

const wait = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

function expectLocked() {
  PARENT_SCREENS.forEach(testID =>
    expect(screen.queryByTestId(testID)).toBeNull(),
  );
}

beforeEach(async () => {
  jest.useFakeTimers();
  await resetAppState();
  await seedChild();
  await saveRole('parent');
  await supabaseMock.signIn(PARENT.email, PARENT.displayName);
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('while a child has the phone', () => {
  test('a restart shows only Child mode, from the first frame', async () => {
    giveToAli();
    await render(<App />);
    expect(screen.getByTestId('child-mode-on')).toBeOnTheScreen();
    expectLocked();
    expect(await screen.findByText('Hi, Ali')).toBeOnTheScreen();
    expect(screen.getByText('Child mode is on')).toBeOnTheScreen();
    await wait(5 * MINUTE);
    expectLocked();
  });

  test('nothing of the parent is loaded', async () => {
    giveToAli();
    await render(<App />);
    await screen.findByText('Hi, Ali');
    await wait(5 * MINUTE);
    expect(supabaseMock.calls()).toHaveLength(0);
    expect(liveMock.listeners()).toBe(0);
  });

  test('the child sees what is left, and what the parent can see', async () => {
    giveToAli();
    await render(<App />);
    expect(await screen.findByTestId('left-shorts')).toHaveTextContent(
      '12 Shorts leftYou watched 8 of 20',
    );
    expect(screen.getByTestId('left-screen-time')).toHaveTextContent(
      '40 min leftYou used 20 min of 1 h',
    );
    expect(
      screen.getByText(
        'Your parent can see your Shorts and screen time each day, and can set daily limits.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('protection-off')).toBeNull();
  });

  test('without limits it says so; with protection off it tells the child', async () => {
    giveToAli({
      children: [{ ...ALI, dailyLimit: 0, screenTimeLimitMinutes: 0 }],
      accessibilityEnabled: false,
    });
    await render(<App />);
    expect(await screen.findByTestId('left-shorts')).toHaveTextContent(
      /No Shorts limit/,
    );
    expect(screen.getByText('No screen time limit')).toBeOnTheScreen();
    expect(screen.getByTestId('protection-off')).toBeOnTheScreen();
  });

  test('if the phone cannot tell, the parent’s screens stay closed', async () => {
    protectionMock.setLock({ unreadable: true });
    const answer = nativeProtection.getChildMode.getMockImplementation();
    nativeProtection.getChildMode.mockImplementation(async () => {
      throw new Error('broken');
    });
    await render(<App />);
    await wait(MINUTE);
    expect(screen.getByTestId('child-mode-on')).toBeOnTheScreen();
    expect(screen.getByTestId('i-am-the-parent')).toBeOnTheScreen();
    expectLocked();
    nativeProtection.getChildMode.mockImplementation(answer);
  });

  test('Android’s back does not leave it', async () => {
    const handlers = new Set<() => boolean | null | undefined>();
    jest
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation((_event, handler) => {
        const listener = handler as () => boolean;
        handlers.add(listener);
        return { remove: () => handlers.delete(listener) };
      });
    giveToAli();
    await render(<App />);
    await screen.findByText('Hi, Ali');
    const back = () =>
      act(async () => {
        [...handlers].reverse().some(handler => handler() === true);
      });
    await back();
    expectLocked();
    await press('i-am-the-parent');
    await press('forgot-pin');
    await screen.findByTestId('forgot-pin-screen');
    await back();
    await back();
    await back();
    expect(screen.getByTestId('child-mode-on')).toBeOnTheScreen();
    expectLocked();
  });

  test('a link from outside opens nothing', async () => {
    const opened: ((event: { url: string }) => void)[] = [];
    jest
      .spyOn(Linking, 'addEventListener')
      .mockImplementation((_type, listener) => {
        opened.push(listener);
        return { remove: () => undefined } as never;
      });
    jest
      .spyOn(Linking, 'getInitialURL')
      .mockResolvedValue('sensoryguard://settings');
    giveToAli();
    await render(<App />);
    await screen.findByText('Hi, Ali');
    await act(async () => {
      ['sensoryguard://settings', 'sensoryguard://ParentTabs'].forEach(url =>
        opened.forEach(listener => listener({ url })),
      );
    });
    await wait(1000);
    expect(screen.getByTestId('child-mode-on')).toBeOnTheScreen();
    expectLocked();
  });

  test('coming back, and an announcement, change nothing', async () => {
    const listeners: ((state: 'active' | 'background') => void)[] = [];
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_type, listener) => {
        listeners.push(listener as (typeof listeners)[number]);
        return { remove: () => undefined } as never;
      });
    giveToAli();
    await render(<App />);
    await screen.findByText('Hi, Ali');
    await act(async () => {
      listeners.forEach(listener => listener('background'));
      listeners.forEach(listener => listener('active'));
      liveMock.announce();
    });
    await wait(MINUTE);
    expect(screen.getByTestId('child-mode-on')).toBeOnTheScreen();
    expectLocked();
  });

  test.each([
    ['logged out on another phone', null],
    ['with an expired login', 'expired'],
  ])('%s, it stays locked and the PIN still works', async (_name, login) => {
    if (login) {
      await supabaseMock.signIn(PARENT.email, PARENT.displayName, {
        expiresIn: -10,
      });
    } else {
      await AsyncStorage.removeItem(SESSION_KEY);
    }
    giveToAli();
    await render(<App />);
    await screen.findByText('Hi, Ali');
    await wait(MINUTE);
    expectLocked();
    await press('i-am-the-parent');
    await tryPin(PIN);
    expect(await screen.findByTestId('summary')).toBeOnTheScreen();
  });

  test('starting it closes the parent’s screens at once', async () => {
    await render(<App />);
    await wait(3000);
    await screen.findByTestId('parent-home');
    await act(async () => giveToAli());
    expect(await screen.findByTestId('child-mode-on')).toBeOnTheScreen();
    expectLocked();
  });
});

describe('the PIN', () => {
  beforeEach(async () => {
    giveToAli();
    await render(<App />);
    await press('i-am-the-parent');
    await screen.findByText('Are you the parent?');
  });

  test('no recording of the screen can show it, nor what stops it instead', async () => {
    const isBlocked = () =>
      nativeProtection.setScreenshotsBlocked.mock.lastCall?.[0] === true;
    expect(await screen.findByTestId('pin-1')).toBeOnTheScreen();
    expect(isBlocked()).toBe(true);

    await press('forgot-pin');
    expect(await screen.findByTestId('recovery-code-input')).toBeOnTheScreen();
    expect(isBlocked()).toBe(true);
    await fireEvent.press(screen.getAllByLabelText('Back').at(-1)!);
    await screen.findByTestId('enter-pin');
    expect(isBlocked()).toBe(true);

    await tryPin(PIN);
    expect(await screen.findByTestId('summary')).toBeOnTheScreen();
    expect(isBlocked()).toBe(false);
  });

  test('needs 6 numbers, and a number can be taken back', async () => {
    await enterPin('48291');
    expect(screen.getByTestId('stop-child-mode')).toBeDisabled();
    await press('pin-3');
    expect(screen.getByTestId('stop-child-mode')).toBeEnabled();
    await press('pin-9'); // A seventh number is ignored.
    expect(screen.getByLabelText('6 of 6 numbers entered')).toBeOnTheScreen();
    await press('pin-delete');
    expect(screen.getByTestId('stop-child-mode')).toBeDisabled();
  });

  test('two fast taps on Stop cost one try', async () => {
    await enterPin('111111');
    const button = screen.getByTestId('stop-child-mode');
    await act(async () => {
      // Both taps arrive before anything is drawn again.
      button.props.onClick();
      button.props.onClick();
    });
    expect(nativeProtection.stopWithPin).toHaveBeenCalledTimes(1);
  });

  test('a wrong one says how many tries are left', async () => {
    await tryPin('111111');
    expect(await screen.findByTestId('pin-error')).toHaveTextContent(
      'That PIN is not right. 4 tries left before you have to wait.',
    );
    expect(screen.getByLabelText('0 of 6 numbers entered')).toBeOnTheScreen();
    for (let count = 0; count < 3; count += 1) {
      await tryPin('111111');
    }
    expect(screen.getByTestId('pin-error')).toHaveTextContent(/1 try left/);
  });

  test('after 5 wrong tries there is a wait with a countdown, also after a restart', async () => {
    for (let count = 0; count < 5; count += 1) {
      await tryPin('111111');
    }
    expect(await screen.findByText('Too many wrong tries')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'The wait gets longer after each set of 5 wrong tries, up to 15 minutes at most.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('wait-countdown')).toHaveTextContent('1:00');
    expect(screen.getByTestId('stop-child-mode')).toBeDisabled();
    await wait(15 * 1000);
    expect(screen.getByTestId('wait-countdown')).toHaveTextContent('0:45');

    // The other ways share the wait.
    await press('forgot-pin');
    await screen.findByTestId('forgot-pin-screen');
    expect(await screen.findByTestId('wait-card')).toBeOnTheScreen();
    expect(screen.queryByTestId('recovery-code-input')).toBeNull();

    await screen.unmount();
    protectionMock.setChildMode({ waitMs: 30 * 1000 });
    await render(<App />);
    await press('i-am-the-parent');
    expect(await screen.findByTestId('wait-countdown')).toHaveTextContent(
      '0:30',
    );
    protectionMock.setChildMode({ waitMs: 0 });
    await wait(31 * 1000);
    expect(screen.queryByTestId('wait-card')).toBeNull();
    await tryPin(PIN);
    expect(await screen.findByTestId('summary')).toBeOnTheScreen();
  });

  test('the right one stops it without internet, and Done goes Home', async () => {
    supabaseMock.setOffline(true);
    await tryPin(PIN);
    expect(await screen.findByTestId('summary-time')).toHaveTextContent(
      '20 min',
    );
    expect(screen.getByTestId('summary-range')).toHaveTextContent(
      /^Ali used your phone, /,
    );
    expect(screen.getByTestId('summary-seen')).toHaveTextContent('8');
    expect(screen.getByTestId('summary-hidden')).toHaveTextContent('2');
    expect(screen.getByTestId('summary-left')).toHaveTextContent('12');
    expect(
      screen.getByTestId('summary-app-com.example.maths'),
    ).toHaveTextContent('Maths5 min');
    expect(screen.getByText('Your phone is back to normal')).toBeOnTheScreen();
    expect(screen.queryByTestId('summary-protection-off')).toBeNull();
    expectLocked();

    supabaseMock.setOffline(false);
    await press('summary-done');
    expect(await screen.findByTestId('parent-home')).toBeOnTheScreen();
  });
});

test('the summary says how long protection was off', async () => {
  const startedAtMs = Date.now() - 30 * MINUTE;
  giveToAli({
    sessions: [
      {
        ...session,
        startedAtMs,
        gaps: [
          {
            kind: 'accessibility',
            fromMs: startedAtMs,
            toMs: startedAtMs + 5 * MINUTE,
          },
        ],
      },
    ],
  });
  await render(<App />);
  await press('i-am-the-parent');
  await tryPin(PIN);
  expect(await screen.findByTestId('summary-protection-off')).toHaveTextContent(
    /Protection was off for 5 min/,
  );
});

describe('"Forgot PIN?"', () => {
  async function openForgotPin() {
    await rememberAccount();
    giveToAli();
    await render(<App />);
    await press('i-am-the-parent');
    await press('forgot-pin');
    await screen.findByTestId('recovery-code-input');
  }

  async function usePassword(password: string) {
    await fireEvent.changeText(
      await screen.findByTestId('account-password-input'),
      password,
    );
    await press('use-password');
  }

  test('the recovery code stops it without internet, as it was typed', async () => {
    await openForgotPin();
    supabaseMock.setOffline(true);
    await fireEvent.changeText(
      screen.getByTestId('recovery-code-input'),
      'k7pm 4qxt-9hrw',
    );
    await press('use-recovery-code');
    expect(await screen.findByTestId('summary')).toBeOnTheScreen();
  });

  test('a code that is too short costs no try, a wrong one does', async () => {
    await openForgotPin();
    const type = (text: string) =>
      fireEvent.changeText(screen.getByTestId('recovery-code-input'), text);
    await type('K7PM');
    await press('use-recovery-code');
    expect(
      screen.getByText('The code has 12 letters and numbers.'),
    ).toBeOnTheScreen();
    expect(nativeProtection.stopWithRecoveryCode).not.toHaveBeenCalled();
    await type('AAAABBBBCCCC');
    await press('use-recovery-code');
    expect(
      await screen.findByText(/That code is not right. 4 tries left/),
    ).toBeOnTheScreen();
    expectLocked();
  });

  test('the password stops it and leaves the login alone', async () => {
    await openForgotPin();
    const login = await AsyncStorage.getItem(SESSION_KEY);
    await usePassword(PASSWORD);
    expect(await screen.findByTestId('summary')).toBeOnTheScreen();
    expect(await AsyncStorage.getItem(SESSION_KEY)).toBe(login);
  });

  test('a wrong password counts, changes no login and is not logged', async () => {
    const logs = (['log', 'warn', 'error', 'info'] as const).map(level =>
      jest.spyOn(console, level).mockImplementation(() => undefined),
    );
    await openForgotPin();
    const login = await AsyncStorage.getItem(SESSION_KEY);
    await usePassword('my-wrong-password');
    expect(
      await screen.findByText(/That password is not right. 4 tries left/),
    ).toBeOnTheScreen();
    expect(await AsyncStorage.getItem(SESSION_KEY)).toBe(login);
    expect(JSON.stringify(logs.map(log => log.mock.calls))).not.toContain(
      'my-wrong-password',
    );
    const stored = await AsyncStorage.multiGet(await AsyncStorage.getAllKeys());
    expect(JSON.stringify(stored)).not.toContain('my-wrong-password');
    expectLocked();
  });

  test('without internet the password says what it needs, and costs no try', async () => {
    await openForgotPin();
    supabaseMock.setOffline(true);
    await usePassword(PASSWORD);
    expect(
      await screen.findByText(
        /The password could not be checked. It needs internet./,
      ),
    ).toBeOnTheScreen();
    expect(nativeProtection.finishPasswordTry).toHaveBeenCalledWith(
      expect.any(String),
      'no_answer',
    );
    expectLocked();
  });

  test('the account is still known after the login is gone', async () => {
    await rememberAccount();
    await AsyncStorage.removeItem(SESSION_KEY);
    giveToAli();
    await render(<App />);
    await press('i-am-the-parent');
    await press('forgot-pin');
    await usePassword(PASSWORD);
    expect(await screen.findByTestId('summary')).toBeOnTheScreen();
  });

  test('a Google account has only the recovery code', async () => {
    await supabaseMock.signIn('google.user@gmail.com', 'Google User', {
      provider: 'google',
    });
    await openForgotPin();
    await wait(1000);
    expect(screen.queryByTestId('account-password-input')).toBeNull();
    expect(screen.getByTestId('recovery-code-input')).toBeOnTheScreen();
  });

  test('never offers or sends a code by email', async () => {
    await openForgotPin();
    await screen.findByTestId('account-password-input');
    expect(screen.queryByText(/reset|forgot password/i)).toBeNull();
    ['recover', 'resend', 'verify', EMAIL_CODE].forEach(part =>
      expect(supabaseMock.calls(part)).toHaveLength(0),
    );
  });
});

describe('helpers', () => {
  test('time without protection counts overlapping gaps once', () => {
    const gap = (fromMs: number, toMs: number) => ({
      kind: 'stopped' as const,
      fromMs,
      toMs,
    });
    expect(
      unprotectedMs({
        gaps: [gap(50, 0), gap(10, 30), gap(20, 40)],
        endedAtMs: 60,
      }),
    ).toBe(40);
  });

  test('the recovery code is shown in groups and read in any form', () => {
    expect(formatRecoveryCode(CODE)).toBe('K7PM 4QXT 9HRW');
    expect(cleanRecoveryCode(' k7pm-4qxt 9hrw ')).toBe(CODE);
  });
});

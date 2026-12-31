import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';
import { REQUEST_TIMEOUT_MS } from '../src/backend/network';
import { SESSION_KEY, supabase } from '../src/backend/supabase';
import { EMAIL_CODE, PASSWORD } from '../test-utils/fakeSupabase';
import { renderApp, resetAppState, supabaseMock } from '../test-utils/helpers';

const EMAIL = 'ayesha@example.com';
const LOG_IN = 'token?grant_type=password';
const HOUR = 60 * 60;
const GOOGLE_LOG_IN = 'token?grant_type=id_token';

beforeEach(async () => {
  jest.useFakeTimers();
  await resetAppState();
});

afterEach(() => {
  jest.useRealTimers();
});

async function type(testID: string, text: string) {
  await fireEvent.changeText(screen.getByTestId(testID), text);
}

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));

async function savedSession() {
  const saved = await AsyncStorage.getItem(SESSION_KEY);
  return saved ? JSON.parse(saved) : null;
}

describe('log in', () => {
  beforeEach(async () => {
    await renderApp({ role: 'parent' });
  });

  test('shows errors when the form is empty', async () => {
    await press('login-submit');
    expect(screen.getByText('Enter your email.')).toBeOnTheScreen();
    expect(screen.getByText('Enter your password.')).toBeOnTheScreen();
    expect(supabaseMock.calls()).toEqual([]);
  });

  test('rejects an invalid email before asking the server', async () => {
    await type('login-email', 'not-an-email');
    await type('login-password', 'secret123');
    await press('login-submit');
    expect(screen.getByText('Enter a valid email address.')).toBeOnTheScreen();
    expect(supabaseMock.calls()).toEqual([]);
  });

  test('logs in with email, opens parent home and stays signed in', async () => {
    supabaseMock.addAccount(EMAIL);
    await type('login-email', '  Ayesha@example.com ');
    await type('login-password', PASSWORD);
    await press('login-submit');

    expect(await screen.findByTestId('parent-home')).toBeOnTheScreen();
    expect(supabaseMock.calls(LOG_IN)).toHaveLength(1);
    expect(supabaseMock.calls(LOG_IN)[0].body).toMatchObject({
      email: EMAIL,
      password: PASSWORD,
    });
    expect((await savedSession()).user.email).toBe(EMAIL);
    await press('tab-settings');
    expect(await screen.findByTestId('settings')).toBeOnTheScreen();
    expect(screen.getByText(EMAIL)).toBeOnTheScreen();
  });

  test('shows a friendly message for a wrong password', async () => {
    supabaseMock.addAccount(EMAIL);
    await type('login-email', EMAIL);
    await type('login-password', 'wrong-password');
    await press('login-submit');

    expect(
      await screen.findByText('Email or password is incorrect.'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('login-screen')).toBeOnTheScreen();
    expect(await savedSession()).toBeNull();
  });

  test('explains a missing connection, and works on the next try', async () => {
    supabaseMock.addAccount(EMAIL);
    supabaseMock.dropNextRequest();
    await type('login-email', EMAIL);
    await type('login-password', PASSWORD);
    await press('login-submit');
    expect(await screen.findByText(/No internet connection/)).toBeOnTheScreen();

    await press('login-submit');
    expect(await screen.findByTestId('parent-home')).toBeOnTheScreen();
  });

  test('stops waiting when the server never answers', async () => {
    globalThis.fetch = jest.fn(
      (_input: unknown, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new Error('Aborted')),
          );
        }),
    ) as unknown as typeof fetch;
    await type('login-email', EMAIL);
    await type('login-password', PASSWORD);
    await act(async () => {
      const pressed = press('login-submit');
      await jest.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
      await pressed;
    });
    expect(await screen.findByText(/No internet connection/)).toBeOnTheScreen();
  });

  test('an unconfirmed email gets a new code and continues from there', async () => {
    supabaseMock.addAccount(EMAIL, { confirmed: false });
    await type('login-email', EMAIL);
    await type('login-password', PASSWORD);
    await press('login-submit');

    expect(await screen.findByTestId('code-screen')).toBeOnTheScreen();
    expect(supabaseMock.calls('/resend')).toHaveLength(1);
    await type('code-input', EMAIL_CODE);
    await press('code-submit');
    expect(await screen.findByTestId('parent-home')).toBeOnTheScreen();
  });

  test('logs in with Google', async () => {
    await press('google-signin-native');

    expect(await screen.findByText('Hi, Google')).toBeOnTheScreen();
    expect(GoogleSignin.hasPlayServices).toHaveBeenCalled();
    expect(supabaseMock.calls(GOOGLE_LOG_IN)[0].body).toMatchObject({
      provider: 'google',
      id_token: 'mock-id-token',
    });
  });

  test('does nothing when the Google account picker is closed', async () => {
    jest
      .mocked(GoogleSignin.signIn)
      .mockResolvedValueOnce({ type: 'cancelled', data: null });
    await press('google-signin-native');

    expect(supabaseMock.calls()).toEqual([]);
    expect(screen.getByTestId('login-screen')).toBeOnTheScreen();
    expect(screen.queryByTestId('login-error')).toBeNull();
  });

  test('"I\'m not a parent" goes back to role selection', async () => {
    await press('not-a-parent');
    expect(await screen.findByText('Which one are you?')).toBeOnTheScreen();
  });
});

describe('sign up', () => {
  const NEW_PASSWORD = 'strongpass1';

  beforeEach(async () => {
    await renderApp({ role: 'parent' });
    await press('go-to-signup');
    await screen.findByTestId('signup-screen');
  });

  async function fillIn(name = 'Ayesha Khan') {
    await type('signup-name', name);
    await type('signup-email', EMAIL);
    await type('signup-password', NEW_PASSWORD);
    await type('signup-confirm', NEW_PASSWORD);
    await press('signup-submit');
  }

  test('checks every field', async () => {
    await type('signup-email', 'bad');
    await type('signup-password', 'short');
    await type('signup-confirm', 'different');
    await press('signup-submit');

    expect(screen.getByText('Enter your name.')).toBeOnTheScreen();
    expect(screen.getByText('Enter a valid email address.')).toBeOnTheScreen();
    expect(screen.getByText('Use at least 8 characters.')).toBeOnTheScreen();
    expect(screen.getByText('Passwords do not match.')).toBeOnTheScreen();
    expect(supabaseMock.calls()).toEqual([]);
  });

  test('creates the account, confirms the email and opens parent home', async () => {
    await fillIn();
    expect(await screen.findByTestId('code-screen')).toBeOnTheScreen();
    expect(screen.getByText(/We sent a 6-digit code to/)).toBeOnTheScreen();
    expect(supabaseMock.calls('/signup')[0].body).toMatchObject({
      email: EMAIL,
      password: NEW_PASSWORD,
      data: { display_name: 'Ayesha Khan' },
    });
    expect(await savedSession()).toBeNull();

    await type('code-input', EMAIL_CODE);
    await press('code-submit');
    expect(await screen.findByText('Hi, Ayesha')).toBeOnTheScreen();
    expect((await savedSession()).user.email).toBe(EMAIL);
  });

  test('checks the code: complete, right, and only then signed in', async () => {
    await fillIn();
    await screen.findByTestId('code-screen');

    await type('code-input', '12 34');
    await press('code-submit');
    expect(screen.getByText('Enter the 6-digit code.')).toBeOnTheScreen();
    expect(supabaseMock.calls('/verify')).toEqual([]);

    await type('code-input', '999999');
    await press('code-submit');
    expect(
      await screen.findByText(/That code is wrong or has expired/),
    ).toBeOnTheScreen();
    expect(await savedSession()).toBeNull();

    await type('code-input', EMAIL_CODE);
    await press('code-submit');
    expect(await screen.findByTestId('parent-home')).toBeOnTheScreen();
  });

  test('a lost connection after the code was accepted does not waste it', async () => {
    await fillIn();
    await screen.findByTestId('code-screen');
    await type('code-input', EMAIL_CODE);
    supabaseMock.failNext('PUT /auth/v1/user', 'unexpected_failure', 500);
    await press('code-submit');
    expect(await screen.findByTestId('code-error')).toBeOnTheScreen();
    expect(await savedSession()).toBeNull();

    await press('code-submit');
    expect(await screen.findByTestId('parent-home')).toBeOnTheScreen();
    expect(supabaseMock.calls('/verify')).toHaveLength(1);
  });

  test("replaces a password that someone else chose for the parent's email", async () => {
    supabaseMock.addAccount(EMAIL, {
      confirmed: false,
      password: 'attackers-password',
      metadata: { display_name: 'Attacker' },
    });
    await fillIn();
    await screen.findByTestId('code-screen');
    await type('code-input', EMAIL_CODE);
    await press('code-submit');
    expect(await screen.findByText('Hi, Ayesha')).toBeOnTheScreen();
    expect(supabaseMock.account(EMAIL)?.password).toBe(NEW_PASSWORD);
  });

  test('sends a new code after a minute, not before', async () => {
    await fillIn();
    await screen.findByTestId('code-screen');
    expect(screen.getByText('Send a new code in 60 s')).toBeOnTheScreen();
    await press('code-resend');
    expect(supabaseMock.calls('/resend')).toEqual([]);

    for (let second = 0; second < 60; second++) {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1000);
      });
    }
    await press('code-resend');
    expect(
      await screen.findByText('A new code is on its way.'),
    ).toBeOnTheScreen();
    expect(supabaseMock.calls('/resend')[0].body).toMatchObject({
      type: 'signup',
      email: EMAIL,
    });
    expect(screen.getByText('Send a new code in 60 s')).toBeOnTheScreen();
  });

  test('going back and trying again within a minute still works', async () => {
    await fillIn();
    await screen.findByTestId('code-screen');
    await press('code-back');
    await screen.findByTestId('signup-screen');
    supabaseMock.failNext('/signup', 'over_email_send_rate_limit', 429);
    await press('signup-submit');
    expect(await screen.findByTestId('code-screen')).toBeOnTheScreen();
  });

  test('opens parent home at once if the project needs no code', async () => {
    supabaseMock.setConfirmEmails(false);
    await fillIn();
    expect(await screen.findByText('Hi, Ayesha')).toBeOnTheScreen();
  });

  test('explains when the email is already registered', async () => {
    supabaseMock.addAccount(EMAIL);
    await fillIn();
    expect(
      await screen.findByText(
        'An account with this email already exists. Try logging in.',
      ),
    ).toBeOnTheScreen();
    expect(supabaseMock.account(EMAIL)?.password).toBe(PASSWORD);
  });

  test('"Log in" goes back to the login screen', async () => {
    await press('go-to-login');
    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
  });
});

describe('forgot password', () => {
  beforeEach(async () => {
    supabaseMock.addAccount(EMAIL);
    await renderApp({ role: 'parent' });
    await type('login-email', EMAIL);
    await press('go-to-forgot');
    await screen.findByTestId('forgot-screen');
  });

  async function enterNewPassword(password: string) {
    await type('code-input', EMAIL_CODE);
    await type('code-password', password);
    await type('code-confirm', password);
    await press('code-submit');
  }

  test('sends a code, sets the new password and logs in', async () => {
    expect(screen.getByTestId('forgot-email')).toHaveDisplayValue(EMAIL);
    await press('forgot-submit');
    expect(await screen.findByTestId('code-screen')).toBeOnTheScreen();
    expect(supabaseMock.calls('/recover')[0].body).toMatchObject({
      email: EMAIL,
    });

    await type('code-input', EMAIL_CODE);
    await type('code-password', 'short');
    await type('code-confirm', 'other');
    await press('code-submit');
    expect(screen.getByText('Use at least 8 characters.')).toBeOnTheScreen();
    expect(screen.getByText('Passwords do not match.')).toBeOnTheScreen();
    expect(supabaseMock.calls('/verify')).toEqual([]);

    await enterNewPassword('brand-new-pass');
    expect(await screen.findByTestId('parent-home')).toBeOnTheScreen();
    expect(supabaseMock.account(EMAIL)?.password).toBe('brand-new-pass');
  });

  test('stays on the screen until a refused password is replaced', async () => {
    await press('forgot-submit');
    await screen.findByTestId('code-screen');
    supabaseMock.failNext('PUT /auth/v1/user', 'weak_password', 422);
    await enterNewPassword('password');
    expect(
      await screen.findByText(/That password is too weak/),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('parent-home')).toBeNull();

    await enterNewPassword('brand-new-pass');
    expect(await screen.findByTestId('parent-home')).toBeOnTheScreen();
    expect(supabaseMock.calls('/verify')).toHaveLength(1);
  });

  test('the old password may be used again', async () => {
    await press('forgot-submit');
    await screen.findByTestId('code-screen');
    await enterNewPassword(PASSWORD);
    expect(await screen.findByTestId('parent-home')).toBeOnTheScreen();
  });

  test('a code from earlier can be entered without sending another', async () => {
    await press('have-code');
    expect(await screen.findByTestId('code-screen')).toBeOnTheScreen();
    expect(supabaseMock.calls()).toEqual([]);
  });
});

describe('staying signed in', () => {
  const openAppAgain = () => renderApp({ role: 'parent' });
  const REFRESH = 'token?grant_type=refresh_token';

  test('opens parent home from the saved sign-in', async () => {
    await supabaseMock.signIn(EMAIL, 'Ayesha Khan');
    await openAppAgain();
    expect(screen.getByText('Hi, Ayesha')).toBeOnTheScreen();
  });

  test('works without internet, even when the sign-in needs renewing', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await supabaseMock.signIn(EMAIL, 'Ayesha Khan', { expiresIn: -HOUR });
    supabaseMock.setOffline(true);
    await openAppAgain();
    expect(screen.getByText('Hi, Ayesha')).toBeOnTheScreen();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(2 * 60 * 1000);
    });
    expect(screen.getByText('Hi, Ayesha')).toBeOnTheScreen();

    // Opening the app again is what renews the sign-in on a phone.
    supabaseMock.setOffline(false);
    await act(async () => {
      await supabase.auth.startAutoRefresh();
      await jest.advanceTimersByTimeAsync(2 * 60 * 1000);
    });
    expect(supabaseMock.calls(REFRESH).length).toBeGreaterThan(1);
    expect((await savedSession()).expires_at * 1000).toBeGreaterThan(
      Date.now(),
    );
    expect(screen.getByText('Hi, Ayesha')).toBeOnTheScreen();
    await supabase.auth.stopAutoRefresh();
    warn.mockRestore();
  });

  test('returns to login when the server has ended the sign-in', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await supabaseMock.signIn(EMAIL, 'Ayesha Khan', { expiresIn: -HOUR });
    supabaseMock.failNext(REFRESH, 'refresh_token_not_found');
    await openAppAgain();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(60 * 1000);
    });
    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
    expect(await savedSession()).toBeNull();
    warn.mockRestore();
  });

  test('a damaged saved sign-in opens the login screen', async () => {
    await AsyncStorage.setItem(SESSION_KEY, '{broken');
    await openAppAgain();
    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
  });
});

describe('log out', () => {
  async function logOut() {
    const alertSpy = jest.spyOn(Alert, 'alert');
    await press('tab-settings');
    await fireEvent.press(await screen.findByTestId('logout-button'));
    expect(alertSpy).toHaveBeenCalledWith(
      'Log out?',
      expect.any(String),
      expect.any(Array),
    );
    const buttons = alertSpy.mock.calls[0][2] as Array<{
      text: string;
      onPress?: () => void;
    }>;
    const confirm = buttons.find(b => b.text === 'Log out');
    expect(confirm).toBeDefined();
    await act(async () => {
      confirm?.onPress?.();
    });
    alertSpy.mockRestore();
  }

  test('asks for confirmation, then returns to the login screen', async () => {
    await renderApp({
      role: 'parent',
      user: { email: EMAIL, displayName: 'Ayesha Khan' },
    });
    await logOut();
    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
    expect(await savedSession()).toBeNull();
    expect(supabaseMock.calls('/logout?scope=local')).toHaveLength(1);
    await waitFor(() => expect(GoogleSignin.signOut).toHaveBeenCalled());
  });

  test('works without internet', async () => {
    await renderApp({ role: 'parent', user: { email: EMAIL } });
    supabaseMock.setOffline(true);
    await logOut();
    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
    expect(await savedSession()).toBeNull();
  });
});

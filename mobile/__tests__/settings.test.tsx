import { Alert } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { APP_VERSION } from '../src/config/app';
import { PASSWORD } from '../test-utils/fakeSupabase';
import { renderApp, resetAppState, supabaseMock } from '../test-utils/helpers';

const PARENT = { email: 'ayesha@example.com', displayName: 'Ayesha Khan' };
const DELETE = 'rpc/delete_my_account';
const GOOGLE_EMAIL = 'google.user@gmail.com';

beforeEach(async () => {
  jest.useFakeTimers();
  await resetAppState();
});

afterEach(() => {
  jest.useRealTimers();
});

async function openSettings() {
  await renderApp({ role: 'parent', user: PARENT });
  await fireEvent.press(await screen.findByTestId('tab-settings'));
  await screen.findByTestId('settings');
}

type AlertButton = { text: string; onPress?: () => void };

async function pressAlertButton(spy: jest.SpyInstance, text: string) {
  const buttons: AlertButton[] = spy.mock.calls[spy.mock.calls.length - 1][2];
  await act(async () => {
    buttons.find(b => b.text === text)?.onPress?.();
  });
}

describe('settings', () => {
  test('shows the account, privacy information and version', async () => {
    await openSettings();
    expect(screen.getByText('Ayesha Khan')).toBeOnTheScreen();
    expect(screen.getByText('ayesha@example.com')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('account-row'));
    expect(await screen.findByTestId('account-card')).toHaveTextContent(
      /Email and password/,
    );
    await fireEvent.press(screen.getByTestId('header-back'));

    await fireEvent.press(screen.getByTestId('privacy-row'));
    await screen.findByTestId('privacy-card');
    expect(screen.getByTestId('privacy-card')).toHaveTextContent(
      /does not record videos, messages, passwords/,
    );
    expect(screen.getByTestId('privacy-card')).toHaveTextContent(
      /daily screen time, and its most-used apps/,
    );
    await fireEvent.press(screen.getByTestId('header-back'));

    await fireEvent.press(screen.getByTestId('about-row'));
    expect(await screen.findByTestId('app-version')).toHaveTextContent(
      `Version ${APP_VERSION}`,
    );
  });

  test('goes back to the home screen', async () => {
    await openSettings();
    await fireEvent.press(screen.getByTestId('tab-home'));
    expect(await screen.findByTestId('parent-home')).toBeOnTheScreen();
  });
});

describe('delete account', () => {
  let alertSpy: jest.SpyInstance;

  beforeEach(() => {
    alertSpy = jest.spyOn(Alert, 'alert');
  });

  afterEach(() => {
    alertSpy.mockRestore();
  });

  async function startDelete() {
    await fireEvent.press(screen.getByTestId('delete-account-button'));
    await pressAlertButton(alertSpy, 'Continue');
    await screen.findByTestId('delete-dialog');
  }

  async function confirmWith(password: string) {
    await fireEvent.changeText(
      screen.getByTestId('delete-password-input'),
      password,
    );
    await fireEvent.press(screen.getByTestId('delete-confirm'));
  }

  test('deletes the account after the password is confirmed', async () => {
    await openSettings();
    await startDelete();
    await confirmWith(PASSWORD);

    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
    expect(supabaseMock.account(PARENT.email)).toBeUndefined();
    expect(supabaseMock.calls(DELETE)).toHaveLength(1);
  });

  test('a wrong password deletes nothing', async () => {
    await openSettings();
    await startDelete();
    await confirmWith('wrong-password');

    expect(await screen.findByTestId('delete-error')).toHaveTextContent(
      'Email or password is incorrect.',
    );
    expect(supabaseMock.calls(DELETE)).toEqual([]);
  });

  test('a lost connection keeps the parent signed in, to try again', async () => {
    await openSettings();
    await startDelete();
    supabaseMock.failNext(DELETE, 'unexpected_failure', 500);
    await confirmWith(PASSWORD);
    expect(await screen.findByTestId('delete-error')).toBeOnTheScreen();
    expect(screen.getByTestId('settings')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('delete-confirm'));
    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
  });

  test('a lost reply after deleting is noticed on the next try', async () => {
    await openSettings();
    await startDelete();
    supabaseMock.loseReply(DELETE);
    await confirmWith(PASSWORD);
    expect(await screen.findByTestId('delete-error')).toHaveTextContent(
      /No internet connection/,
    );

    await fireEvent.press(screen.getByTestId('delete-confirm'));
    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
    expect(supabaseMock.calls(DELETE)).toHaveLength(1);
  });

  test('asks for the password before trying', async () => {
    await openSettings();
    await startDelete();
    await fireEvent.press(screen.getByTestId('delete-confirm'));
    expect(screen.getByTestId('delete-error')).toHaveTextContent(
      'Enter your password.',
    );
    expect(supabaseMock.calls('/auth/')).toEqual([]);
  });

  test('cancelling the first question changes nothing', async () => {
    await openSettings();
    await fireEvent.press(screen.getByTestId('delete-account-button'));
    await pressAlertButton(alertSpy, 'Cancel');
    expect(screen.queryByTestId('delete-dialog')).toBeNull();
    expect(supabaseMock.account(PARENT.email)).toBeDefined();
  });

  describe('with a Google account', () => {
    beforeEach(async () => {
      await supabaseMock.signIn(GOOGLE_EMAIL, 'Google User', {
        provider: 'google',
      });
      await renderApp({ role: 'parent' });
      await fireEvent.press(await screen.findByTestId('tab-settings'));
      expect(
        await screen.findByText('Signed in with Google'),
      ).toBeOnTheScreen();
      await startDelete();
    });

    test('confirms with Google instead of a password', async () => {
      expect(screen.queryByTestId('delete-password-input')).toBeNull();
      await fireEvent.press(screen.getByTestId('delete-confirm'));
      expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
      expect(supabaseMock.account(GOOGLE_EMAIL)).toBeUndefined();
    });

    test('choosing another Google account deletes and creates nothing', async () => {
      jest.mocked(GoogleSignin.signIn).mockResolvedValueOnce({
        type: 'success',
        data: { idToken: 'other', user: { email: 'other@gmail.com' } },
      } as Awaited<ReturnType<typeof GoogleSignin.signIn>>);
      await fireEvent.press(screen.getByTestId('delete-confirm'));
      expect(await screen.findByTestId('delete-error')).toHaveTextContent(
        /That is a different account/,
      );
      expect(supabaseMock.calls('POST /auth/')).toEqual([]);
      expect(supabaseMock.calls(DELETE)).toEqual([]);
    });

    test('closing the Google picker deletes nothing', async () => {
      jest
        .mocked(GoogleSignin.signIn)
        .mockResolvedValueOnce({ type: 'cancelled', data: null });
      await fireEvent.press(screen.getByTestId('delete-confirm'));
      expect(screen.getByTestId('delete-dialog')).toBeOnTheScreen();
      expect(supabaseMock.calls(DELETE)).toEqual([]);
    });
  });
});

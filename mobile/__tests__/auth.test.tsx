import { act, fireEvent, screen } from '@testing-library/react-native';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut,
} from '@react-native-firebase/auth';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { Alert } from 'react-native';
import { authMock, renderApp, resetAppState } from '../test-utils/helpers';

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

describe('log in', () => {
  beforeEach(async () => {
    await renderApp({ role: 'parent' });
  });

  test('shows errors when the form is empty', async () => {
    await fireEvent.press(screen.getByTestId('login-submit'));
    expect(screen.getByText('Enter your email.')).toBeOnTheScreen();
    expect(screen.getByText('Enter your password.')).toBeOnTheScreen();
    expect(signInWithEmailAndPassword).not.toHaveBeenCalled();
  });

  test('rejects an invalid email before calling Firebase', async () => {
    await type('login-email', 'not-an-email');
    await type('login-password', 'secret123');
    await fireEvent.press(screen.getByTestId('login-submit'));
    expect(screen.getByText('Enter a valid email address.')).toBeOnTheScreen();
    expect(signInWithEmailAndPassword).not.toHaveBeenCalled();
  });

  test('logs in with email and opens parent home', async () => {
    await type('login-email', '  ayesha@example.com ');
    await type('login-password', 'secret123');
    await fireEvent.press(screen.getByTestId('login-submit'));

    expect(signInWithEmailAndPassword).toHaveBeenCalledWith(
      expect.anything(),
      'ayesha@example.com',
      'secret123',
    );
    expect(await screen.findByTestId('parent-home')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('settings-button'));
    expect(await screen.findByTestId('account-card')).toBeOnTheScreen();
    expect(screen.getByText('ayesha@example.com')).toBeOnTheScreen();
  });

  test('shows a friendly message for a wrong password', async () => {
    authMock.failNextCall('auth/invalid-credential');
    await type('login-email', 'ayesha@example.com');
    await type('login-password', 'wrong-password');
    await fireEvent.press(screen.getByTestId('login-submit'));

    expect(
      await screen.findByText('Email or password is incorrect.'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('login-screen')).toBeOnTheScreen();
  });

  test('logs in with Google', async () => {
    await fireEvent.press(screen.getByTestId('google-signin-native'));

    expect(GoogleSignin.hasPlayServices).toHaveBeenCalled();
    expect(signInWithCredential).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ idToken: 'mock-id-token' }),
    );
    expect(await screen.findByText('Hi, Google')).toBeOnTheScreen();
  });

  test('does nothing when the Google account picker is closed', async () => {
    jest
      .mocked(GoogleSignin.signIn)
      .mockResolvedValueOnce({ type: 'cancelled', data: null });
    await fireEvent.press(screen.getByTestId('google-signin-native'));

    expect(signInWithCredential).not.toHaveBeenCalled();
    expect(screen.getByTestId('login-screen')).toBeOnTheScreen();
    expect(screen.queryByTestId('login-error')).toBeNull();
  });

  test('"I\'m not a parent" goes back to role selection', async () => {
    await fireEvent.press(screen.getByTestId('not-a-parent'));
    expect(await screen.findByText('Which one are you?')).toBeOnTheScreen();
  });
});

describe('sign up', () => {
  beforeEach(async () => {
    await renderApp({ role: 'parent' });
    await fireEvent.press(screen.getByTestId('go-to-signup'));
    await screen.findByTestId('signup-screen');
  });

  test('checks every field', async () => {
    await type('signup-email', 'bad');
    await type('signup-password', 'short');
    await type('signup-confirm', 'different');
    await fireEvent.press(screen.getByTestId('signup-submit'));

    expect(screen.getByText('Enter your name.')).toBeOnTheScreen();
    expect(screen.getByText('Enter a valid email address.')).toBeOnTheScreen();
    expect(screen.getByText('Use at least 8 characters.')).toBeOnTheScreen();
    expect(screen.getByText('Passwords do not match.')).toBeOnTheScreen();
    expect(createUserWithEmailAndPassword).not.toHaveBeenCalled();
  });

  test('creates the account, saves the name and opens parent home', async () => {
    await type('signup-name', 'Ayesha Khan');
    await type('signup-email', 'ayesha@example.com');
    await type('signup-password', 'strongpass1');
    await type('signup-confirm', 'strongpass1');
    await fireEvent.press(screen.getByTestId('signup-submit'));

    expect(createUserWithEmailAndPassword).toHaveBeenCalledWith(
      expect.anything(),
      'ayesha@example.com',
      'strongpass1',
    );
    expect(await screen.findByText('Hi, Ayesha')).toBeOnTheScreen();
  });

  test('explains when the email is already registered', async () => {
    authMock.failNextCall('auth/email-already-in-use');
    await type('signup-name', 'Ayesha Khan');
    await type('signup-email', 'ayesha@example.com');
    await type('signup-password', 'strongpass1');
    await type('signup-confirm', 'strongpass1');
    await fireEvent.press(screen.getByTestId('signup-submit'));

    expect(
      await screen.findByText(
        'An account with this email already exists. Try logging in.',
      ),
    ).toBeOnTheScreen();
  });

  test('"Log in" goes back to the login screen', async () => {
    await fireEvent.press(screen.getByTestId('go-to-login'));
    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
  });
});

describe('forgot password', () => {
  beforeEach(async () => {
    await renderApp({ role: 'parent' });
    await type('login-email', 'ayesha@example.com');
    await fireEvent.press(screen.getByTestId('go-to-forgot'));
    await screen.findByTestId('forgot-screen');
  });

  test('pre-fills the email from the login screen and sends the link', async () => {
    expect(screen.getByTestId('forgot-email')).toHaveDisplayValue(
      'ayesha@example.com',
    );
    await fireEvent.press(screen.getByTestId('forgot-submit'));

    expect(sendPasswordResetEmail).toHaveBeenCalledWith(
      expect.anything(),
      'ayesha@example.com',
    );
    expect(await screen.findByTestId('forgot-success')).toBeOnTheScreen();
  });
});

describe('log out', () => {
  test('asks for confirmation, then returns to the login screen', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert');
    await renderApp({
      role: 'parent',
      user: { email: 'ayesha@example.com', displayName: 'Ayesha Khan' },
    });

    await fireEvent.press(screen.getByTestId('settings-button'));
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

    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
    expect(signOut).toHaveBeenCalled();
    expect(GoogleSignin.signOut).toHaveBeenCalled();
    alertSpy.mockRestore();
  });
});

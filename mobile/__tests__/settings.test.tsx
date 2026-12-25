import { Alert } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { APP_VERSION } from '../src/config/app';
import {
  authMock,
  firestoreMock,
  renderApp,
  resetAppState,
  timestampIn,
} from '../test-utils/helpers';

const PARENT = { email: 'ayesha@example.com', displayName: 'Ayesha Khan' };
const PARENT_UID = `uid-${PARENT.email}`;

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

  async function seedFamily() {
    await act(async () => {
      firestoreMock.seed(`families/${PARENT_UID}`, { ownerId: PARENT_UID });
      firestoreMock.seed(`families/${PARENT_UID}/children/child-1`, {
        name: 'Ali',
        status: 'connected',
        deviceId: 'device-uid',
        deviceModel: 'Phone',
        createdAt: timestampIn(0),
        pairedAt: timestampIn(0),
      });
      firestoreMock.seed(`families/${PARENT_UID}/children/child-1/days/x`, {
        seen: 1,
        hidden: 0,
      });
      firestoreMock.seed('devices/device-uid', {
        familyId: PARENT_UID,
        childId: 'child-1',
      });
    });
  }

  async function startDelete() {
    await fireEvent.press(screen.getByTestId('delete-account-button'));
    await pressAlertButton(alertSpy, 'Continue');
    await screen.findByTestId('delete-dialog');
  }

  test('deletes all data and the account after the password is confirmed', async () => {
    await seedFamily();
    await openSettings();
    await startDelete();
    await fireEvent.changeText(
      screen.getByTestId('delete-password-input'),
      authMock.password(),
    );
    await fireEvent.press(screen.getByTestId('delete-confirm'));

    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
    expect(firestoreMock.paths()).toEqual([]);
  });

  test('a wrong password deletes nothing', async () => {
    await seedFamily();
    await openSettings();
    await startDelete();
    await fireEvent.changeText(
      screen.getByTestId('delete-password-input'),
      'wrong-password',
    );
    await fireEvent.press(screen.getByTestId('delete-confirm'));

    expect(await screen.findByTestId('delete-error')).toHaveTextContent(
      'Email or password is incorrect.',
    );
    expect(firestoreMock.get(`families/${PARENT_UID}`)).toBeDefined();
    expect(firestoreMock.get('devices/device-uid')).toBeDefined();
  });

  test('asks for the password before trying', async () => {
    await openSettings();
    await startDelete();
    await fireEvent.press(screen.getByTestId('delete-confirm'));
    expect(screen.getByTestId('delete-error')).toHaveTextContent(
      'Enter your password.',
    );
  });

  test('cancelling the first question changes nothing', async () => {
    await seedFamily();
    await openSettings();
    await fireEvent.press(screen.getByTestId('delete-account-button'));
    await pressAlertButton(alertSpy, 'Cancel');
    expect(screen.queryByTestId('delete-dialog')).toBeNull();
    expect(firestoreMock.get(`families/${PARENT_UID}`)).toBeDefined();
  });

  test('a Google account confirms with Google instead of a password', async () => {
    authMock.setUser('google.user@gmail.com', 'Google User', 'google.com');
    await renderApp({ role: 'parent' });
    await fireEvent.press(await screen.findByTestId('tab-settings'));
    expect(await screen.findByText('Signed in with Google')).toBeOnTheScreen();
    await startDelete();
    expect(screen.queryByTestId('delete-password-input')).toBeNull();
    await fireEvent.press(screen.getByTestId('delete-confirm'));
    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
  });
});

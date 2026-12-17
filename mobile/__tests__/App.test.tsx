import React from 'react';
import { BackHandler } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import App from '../src/App';
import { firestoreMock, renderApp, resetAppState } from '../test-utils/helpers';

beforeEach(async () => {
  jest.useFakeTimers();
  await resetAppState();
});

afterEach(() => {
  jest.useRealTimers();
});

test('shows the splash screen first', async () => {
  await render(<App />);
  expect(screen.getByTestId('splash-screen')).toBeOnTheScreen();
  expect(screen.getByText('SensoryGuard')).toBeOnTheScreen();
});

test('goes to role selection on first launch', async () => {
  await renderApp();
  expect(await screen.findByText('Which one are you?')).toBeOnTheScreen();
});

test('a parent who is logged out sees the login screen', async () => {
  await renderApp({ role: 'parent' });
  expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
  expect(screen.getByText('Welcome back')).toBeOnTheScreen();
});

test('a parent who is logged in goes straight to parent home', async () => {
  await renderApp({
    role: 'parent',
    user: { email: 'ayesha@example.com', displayName: 'Ayesha Khan' },
  });
  expect(await screen.findByText('Hi, Ayesha')).toBeOnTheScreen();
  expect(screen.getByTestId('home-summary')).toHaveTextContent(
    'Add your child to start protecting their phone on YouTube Shorts.',
  );
});

test('a child device that is not linked yet asks to link to a parent', async () => {
  await renderApp({ role: 'child' });
  expect(await screen.findByText('Link to your parent')).toBeOnTheScreen();
});

describe('child phone that is not linked yet: going back', () => {
  test('the Back button returns to the role choice', async () => {
    await renderApp({ role: 'child' });
    await fireEvent.press(await screen.findByTestId('header-back'));
    expect(await screen.findByText('Which one are you?')).toBeOnTheScreen();
    expect(await AsyncStorage.getItem('@sensoryguard/role')).toBeNull();
  });

  test("Android's back gesture also returns to the role choice", async () => {
    const addListener = jest.spyOn(BackHandler, 'addEventListener');
    await renderApp({ role: 'child' });
    await screen.findByTestId('child-link');

    // Like Android: the most recently added listener runs first, and the
    // first one that returns true handles the press.
    const handlers = addListener.mock.calls
      .filter(([event]) => event === 'hardwareBackPress')
      .map(([, handler]) => handler)
      .reverse();
    let handled: boolean | undefined = false;
    await act(async () => {
      for (const handler of handlers) {
        if (handler({} as never)) {
          handled = true;
          break;
        }
      }
    });
    expect(handled).toBe(true);
    expect(await screen.findByText('Which one are you?')).toBeOnTheScreen();
    addListener.mockRestore();
  });
});

test('a linked child phone has no way back to the role choice', async () => {
  firestoreMock.seed('families/parent-1/children/child-1', {
    name: 'Ali',
    status: 'connected',
    deviceId: 'device-uid',
  });
  firestoreMock.seed('devices/device-uid', {
    familyId: 'parent-1',
    childId: 'child-1',
    childName: 'Ali',
    pairingCode: 'ABC234',
    model: 'Test Phone',
  });
  await renderApp({ role: 'child' });
  await screen.findByTestId('child-linked');
  expect(screen.queryByTestId('header-back')).toBeNull();
});

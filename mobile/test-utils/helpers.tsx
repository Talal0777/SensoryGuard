import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render } from '@testing-library/react-native';
import App from '../src/App';
import { SPLASH_DURATION_MS } from '../src/onboarding/screens/SplashScreen';
import { saveRole } from '../src/shared/storage/roleStorage';
import type { UserRole } from '../src/shared/types/role';

type AuthMock = {
  reset: () => void;
  setUser: (email: string | null, displayName?: string | null) => void;
  failNextCall: (code: string) => void;
};

/** Controls for the fake Firebase Auth defined in jest.setup.js. */
export const authMock: AuthMock = jest.requireMock(
  '@react-native-firebase/auth',
).__mock;

export async function resetAppState() {
  authMock.reset();
  await AsyncStorage.clear();
  jest.clearAllMocks();
}

/** Renders the whole app and waits past the splash screen. */
export async function renderApp(
  options: {
    role?: UserRole;
    user?: { email: string; displayName?: string };
  } = {},
) {
  if (options.role) {
    await saveRole(options.role);
  }
  if (options.user) {
    authMock.setUser(options.user.email, options.user.displayName ?? null);
  }
  const result = await render(<App />);
  await act(async () => {
    jest.advanceTimersByTime(SPLASH_DURATION_MS);
  });
  return result;
}

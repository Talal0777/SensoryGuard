import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render } from '@testing-library/react-native';
import App from '../src/App';
import { SPLASH_DURATION_MS } from '../src/onboarding/screens/SplashScreen';
import { saveRole } from '../src/shared/storage/roleStorage';
import type { UserRole } from '../src/shared/types/role';

type AuthMock = {
  reset: () => void;
  setUser: (
    email: string | null,
    displayName?: string | null,
    providerId?: 'password' | 'google.com',
  ) => void;
  failNextCall: (code: string) => void;
  /** The password the fake accepts when confirming identity. */
  password: () => string;
};

/** Controls for the fake Firebase Auth defined in jest.setup.js. */
export const authMock: AuthMock = jest.requireMock(
  '@react-native-firebase/auth',
).__mock;

type FirestoreMock = {
  reset: () => void;
  seed: (path: string, data: Record<string, unknown>) => void;
  get: (path: string) => Record<string, any> | undefined;
  paths: () => string[];
  failNextCommit: (code: string) => void;
};

/** Controls for the fake Firestore defined in jest.setup.js. */
export const firestoreMock: FirestoreMock = jest.requireMock(
  '@react-native-firebase/firestore',
).__mock;

type ProtectionMock = {
  set: (status: Partial<Record<string, boolean | number | string>>) => void;
  reset: () => void;
};

/** Controls for the fake native protection module (jest.setup.js). */
export const protectionMock: ProtectionMock = jest.requireMock(
  '../src/native/NativeProtection',
).__mock;

/** The fake native protection module's functions, to check calls. */
export const nativeProtection = jest.requireMock(
  '../src/native/NativeProtection',
).default;

/** Builds a Firestore Timestamp from the fake module. */
export function timestampIn(ms: number) {
  const { Timestamp } = jest.requireMock('@react-native-firebase/firestore');
  return Timestamp.fromMillis(Date.now() + ms);
}

/** Simulates scanning QR codes on the fake camera. */
export function scanQr(...values: string[]) {
  jest.requireMock('react-native-vision-camera-barcode-scanner').__scan(values);
}

export async function resetAppState() {
  authMock.reset();
  firestoreMock.reset();
  protectionMock.reset();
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

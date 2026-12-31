import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render } from '@testing-library/react-native';
import App from '../src/App';
import { SPLASH_DURATION_MS } from '../src/onboarding/screens/SplashScreen';
import { LIVE_DELAY_MS } from '../src/family/FamilyStore';
import type { ChildControls } from '../src/family/types';
import { dayKey } from '../src/reports/dayKey';
import { saveRole } from '../src/shared/storage/roleStorage';
import type { UserRole } from '../src/shared/types/role';
import { supabaseMock } from './fakeSupabase';

export { supabaseMock };

type ProtectionMock = {
  set: (status: Partial<Record<string, boolean | number | string>>) => void;
  setCode: (
    code: string,
    answer: string | { childId: string; childName: string },
  ) => void;
  setLink: (child: { childId: string; childName: string } | null) => void;
  setOffline: (offline: boolean) => void;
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

type LiveMock = {
  announce: () => void;
  reconnect: () => void;
  listeners: () => number;
  reset: () => void;
};

/** Controls for the fake live connection (jest.setup.js). */
export const liveMock: LiveMock = jest.requireMock(
  '../src/backend/liveUpdates',
).__mock;

/** The database announces a change and the app reads it. */
export async function announceChange() {
  await act(async () => {
    liveMock.announce();
    await jest.advanceTimersByTimeAsync(LIVE_DELAY_MS);
  });
}

export const PARENT = {
  email: 'ayesha@example.com',
  displayName: 'Ayesha Khan',
};

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const MINUTE = 60 * 1000;

type SeedChild = Partial<ChildControls> & {
  id?: string;
  name?: string;
  createdAgoMs?: number;
  /** False: no phone is linked. */
  linked?: boolean;
  model?: string;
  pairedAgoMs?: number;
  lastSeenAgoMs?: number;
  protectionOn?: boolean | null;
  protectionChangedAgoMs?: number;
  uninstallProtectionOn?: boolean | null;
  usageAccessOn?: boolean | null;
};

/**
 * Puts a child of PARENT in the fake database: by default with a linked phone
 * where everything is switched on. Keeps the reports it already had.
 */
export async function seedChild(child: SeedChild = {}) {
  const id = child.id ?? 'child-1';
  const createdAgoMs = child.createdAgoMs ?? 60 * MINUTE;
  supabaseMock.putChild({
    id,
    parent_id: `uid-${PARENT.email}`,
    name: child.name ?? 'Ali',
    demo_mode: child.demoMode ?? false,
    daily_limit: child.dailyLimit ?? 0,
    screen_time_limit: child.screenTimeLimit ?? 0,
    created_at: ago(createdAgoMs),
    devices:
      child.linked === false
        ? null
        : {
            model: child.model ?? 'Xiaomi Redmi 12',
            paired_at: ago(child.pairedAgoMs ?? createdAgoMs),
            last_seen_at: ago(child.lastSeenAgoMs ?? MINUTE),
            protection_on: child.protectionOn ?? null,
            protection_changed_at:
              child.protectionChangedAgoMs === undefined
                ? null
                : ago(child.protectionChangedAgoMs),
            uninstall_protection_on: child.uninstallProtectionOn ?? null,
            usage_access_on: child.usageAccessOn ?? null,
          },
    daily_reports: savedChild(id)?.daily_reports ?? [],
  });
  await announceChange();
}

type SeedDay = {
  seen?: number;
  hidden?: number;
  screenTimeMs?: number;
  apps?: { name: string; ms: number }[];
};

/** Puts one day's report in the fake database (today unless given). */
export async function seedDay(
  report: SeedDay,
  { childId = 'child-1', day = dayKey(Date.now()) } = {},
) {
  const child = savedChild(childId)!;
  child.daily_reports = [
    ...child.daily_reports.filter(other => other.day !== day),
    {
      day,
      seen: report.seen ?? 0,
      hidden: report.hidden ?? 0,
      screen_time_ms: report.screenTimeMs ?? 0,
      daily_app_usage: (report.apps ?? []).map(({ name, ms }) => ({
        package_name: `com.example.${name.toLowerCase()}`,
        app_name: name,
        used_ms: ms,
      })),
    },
  ];
  await announceChange();
}

/** A child as it is in the fake database now. */
export function savedChild(id = 'child-1') {
  return supabaseMock.children().find(child => child.id === id);
}

/** Simulates scanning QR codes on the fake camera. */
export function scanQr(...values: string[]) {
  jest.requireMock('react-native-vision-camera-barcode-scanner').__scan(values);
}

export async function resetAppState() {
  supabaseMock.reset();
  liveMock.reset();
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
    await supabaseMock.signIn(options.user.email, options.user.displayName);
  }
  const result = await render(<App />);
  await act(async () => {
    jest.advanceTimersByTime(SPLASH_DURATION_MS);
  });
  return result;
}

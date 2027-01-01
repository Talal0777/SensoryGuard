import AsyncStorage from '@react-native-async-storage/async-storage';
import type { InstalledApp } from '../native/NativeProtection';

/** The apps a parent allowed for each child, on this phone only. */
const KEY = '@sensoryguard/allowed-apps';

export const YOUTUBE = 'com.google.android.youtube';

/** Before the parent chose anything. Phone calls always work. */
const DEFAULT_APPS = [YOUTUBE];

type Saved = { parentUid: string; children: Record<string, string[]> };

async function readAll(parentUid: string): Promise<Saved> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '');
    if (saved.parentUid === parentUid && saved.children) {
      return saved;
    }
  } catch {
    // Nothing chosen yet.
  }
  return { parentUid, children: {} };
}

export async function readAllowedApps(
  parentUid: string,
  childId: string,
): Promise<string[]> {
  const apps = (await readAll(parentUid)).children[childId];
  return Array.isArray(apps) ? apps : DEFAULT_APPS;
}

export async function saveAllowedApps(
  parentUid: string,
  childId: string,
  apps: string[],
): Promise<void> {
  const saved = await readAll(parentUid);
  saved.children[childId] = apps;
  await AsyncStorage.setItem(KEY, JSON.stringify(saved));
}

export function forgetAllowedApps(): void {
  AsyncStorage.removeItem(KEY).catch(() => undefined);
}

const MAX_NAMES = 5;

/** "YouTube, Camera and phone calls. All other apps are locked." */
export function describeAllowed(
  allowed: string[],
  installed: InstalledApp[],
): string {
  const names = [
    ...(allowed.includes(YOUTUBE) ? ['YouTube'] : []),
    // An app that was removed meanwhile is not in the list any more.
    ...installed
      .filter(app => allowed.includes(app.packageName))
      .map(app => app.name),
  ];
  const shown = names.slice(0, MAX_NAMES);
  if (names.length > MAX_NAMES) {
    shown.push(`${names.length - MAX_NAMES} more`);
  }
  const first = shown.length === 0 ? 'Phone calls' : shown.join(', ');
  return `${first}${
    shown.length === 0 ? '' : ' and phone calls'
  }. All other apps are locked.`;
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ChildRecord } from './types';

/** The last known family, so the app shows something as soon as it opens. */
const FAMILY_KEY = '@sensoryguard/family';

/** Raised when ChildRecord changes, so an old copy is never misread. */
const VERSION = 1;

export type SavedFamily = { savedAtMs: number; children: ChildRecord[] };

export async function readSavedFamily(
  parentUid: string,
): Promise<SavedFamily | null> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(FAMILY_KEY)) ?? '');
    return saved.version === VERSION && saved.parentUid === parentUid
      ? { savedAtMs: saved.savedAtMs, children: saved.children }
      : null;
  } catch {
    return null; // Nothing saved yet.
  }
}

export function saveFamily(parentUid: string, family: SavedFamily): void {
  AsyncStorage.setItem(
    FAMILY_KEY,
    JSON.stringify({ version: VERSION, parentUid, ...family }),
  ).catch(() => undefined);
}

export function forgetSavedFamily(): void {
  AsyncStorage.removeItem(FAMILY_KEY).catch(() => undefined);
}

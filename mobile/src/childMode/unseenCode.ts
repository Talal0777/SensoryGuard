import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * A recovery code is shown only once. If the app is closed before the parent
 * says it is written down, it counts as missing and a new one is made.
 */
const KEY = '@sensoryguard/recovery-code-unseen';

export async function setCodeUnseen(unseen: boolean): Promise<void> {
  await (unseen
    ? AsyncStorage.setItem(KEY, 'yes')
    : AsyncStorage.removeItem(KEY));
}

export async function isCodeUnseen(): Promise<boolean> {
  return (await AsyncStorage.getItem(KEY).catch(() => null)) !== null;
}

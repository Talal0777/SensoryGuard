import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Child mode was chosen on the first page: once the parent is logged in, the
 * app opens "Give phone to child". The parent may have to sign up first, so
 * this survives a restart.
 */
const KEY = '@sensoryguard/open-child-mode';

export async function setOpenChildMode(open: boolean): Promise<void> {
  await (open
    ? AsyncStorage.setItem(KEY, 'yes')
    : AsyncStorage.removeItem(KEY));
}

/** True once after Child mode was chosen. */
export async function takeOpenChildMode(): Promise<boolean> {
  try {
    const open = (await AsyncStorage.getItem(KEY)) !== null;
    if (open) {
      await AsyncStorage.removeItem(KEY);
    }
    return open;
  } catch {
    return false;
  }
}

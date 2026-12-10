import AsyncStorage from '@react-native-async-storage/async-storage';
import { isUserRole, type UserRole } from '../types/role';

const ROLE_KEY = '@sensoryguard/role';

/** Returns the saved role, or null if none is saved or the value is invalid. */
export async function getSavedRole(): Promise<UserRole | null> {
  const value = await AsyncStorage.getItem(ROLE_KEY);
  return isUserRole(value) ? value : null;
}

export async function saveRole(role: UserRole): Promise<void> {
  await AsyncStorage.setItem(ROLE_KEY, role);
}

export async function clearSavedRole(): Promise<void> {
  await AsyncStorage.removeItem(ROLE_KEY);
}

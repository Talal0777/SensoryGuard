import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  clearSavedRole,
  getSavedRole,
  saveRole,
} from '../src/shared/storage/roleStorage';

beforeEach(async () => {
  await AsyncStorage.clear();
});

test('returns null when no role is saved', async () => {
  expect(await getSavedRole()).toBeNull();
});

test('saves and reads back a role', async () => {
  await saveRole('child');
  expect(await getSavedRole()).toBe('child');
});

test('ignores an invalid stored value', async () => {
  await AsyncStorage.setItem('@sensoryguard/role', 'admin');
  expect(await getSavedRole()).toBeNull();
});

test('clears the saved role', async () => {
  await saveRole('parent');
  await clearSavedRole();
  expect(await getSavedRole()).toBeNull();
});

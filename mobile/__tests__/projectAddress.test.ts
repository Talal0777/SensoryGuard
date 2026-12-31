import { SUPABASE_KEY, SUPABASE_URL } from '../src/backend/supabase';

// Node's own modules: React Native's types do not know them.
declare const __dirname: string;
const { readFileSync } = jest.requireActual('fs');
const { join } = jest.requireActual('path');

test('the app and the protection service use the same Supabase project', () => {
  const kotlin = readFileSync(
    join(
      __dirname,
      '../android/app/src/main/java/com/sensoryguard/protection/SupabaseApi.kt',
    ),
    'utf8',
  );
  expect(kotlin).toContain(`URL = "${SUPABASE_URL}"`);
  expect(kotlin).toContain(`KEY = "${SUPABASE_KEY}"`);
});

test('the key in the app is the public one', () => {
  expect(SUPABASE_KEY).toMatch(/^sb_publishable_/);
});

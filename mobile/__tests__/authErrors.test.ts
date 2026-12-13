import { getAuthErrorMessage } from '../src/auth/authErrors';

const withCode = (code: string | number) =>
  Object.assign(new Error('x'), { code });

test('maps common Firebase errors', () => {
  expect(getAuthErrorMessage(withCode('auth/invalid-credential'))).toBe(
    'Email or password is incorrect.',
  );
  expect(getAuthErrorMessage(withCode('auth/network-request-failed'))).toMatch(
    /No internet connection/,
  );
  expect(getAuthErrorMessage(withCode('auth/too-many-requests'))).toMatch(
    /Too many attempts/,
  );
});

test('explains a Google setup problem (wrong SHA-1)', () => {
  expect(getAuthErrorMessage(withCode(10))).toMatch(/SHA-1/);
  expect(getAuthErrorMessage(withCode('DEVELOPER_ERROR'))).toMatch(/SHA-1/);
});

test('explains missing Google Play services', () => {
  expect(getAuthErrorMessage(withCode('PLAY_SERVICES_NOT_AVAILABLE'))).toMatch(
    /Google Play services/,
  );
});

test('falls back to a generic message', () => {
  expect(getAuthErrorMessage(withCode('auth/something-new'))).toBe(
    'Something went wrong. Please try again.',
  );
  expect(getAuthErrorMessage('boom')).toBe(
    'Something went wrong. Please try again.',
  );
});

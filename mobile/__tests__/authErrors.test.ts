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

test('a Google setup problem suggests email and password instead', () => {
  expect(getAuthErrorMessage(withCode(10))).toMatch(
    /Log in with your email and password instead/,
  );
  expect(getAuthErrorMessage(withCode('DEVELOPER_ERROR'))).toMatch(
    /Log in with your email and password instead/,
  );
  expect(getAuthErrorMessage(withCode(10))).not.toMatch(/SHA-1/);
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

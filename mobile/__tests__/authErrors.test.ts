import { errorCode, getAuthErrorMessage } from '../src/auth/authErrors';

const withCode = (code: string | number) =>
  Object.assign(new Error('x'), { code });

test('maps common Supabase errors', () => {
  expect(getAuthErrorMessage(withCode('invalid_credentials'))).toBe(
    'Email or password is incorrect.',
  );
  expect(getAuthErrorMessage(withCode('over_request_rate_limit'))).toMatch(
    /Too many attempts/,
  );
  expect(getAuthErrorMessage(withCode('otp_expired'))).toMatch(
    /wrong or has expired/,
  );
});

test('recognises a missing connection', () => {
  expect(
    getAuthErrorMessage({ name: 'AuthRetryableFetchError', status: 0 }),
  ).toMatch(/No internet connection/);
  expect(
    getAuthErrorMessage({
      message: 'TypeError: Network request failed',
      code: '',
    }),
  ).toMatch(/No internet connection/);
  // The server answered, so the connection is fine.
  expect(
    getAuthErrorMessage({ name: 'AuthRetryableFetchError', status: 503 }),
  ).toBe('Something went wrong. Please try again.');
});

test('reads the code that a database function puts in its message', () => {
  const error = { code: '42501', message: 'recent_sign_in_required' };
  expect(errorCode(error)).toBe('recent_sign_in_required');
  expect(getAuthErrorMessage(error)).toMatch(/log out, log back in/);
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
  for (const error of [withCode('something_new'), 'boom', null, undefined]) {
    expect(getAuthErrorMessage(error)).toBe(
      'Something went wrong. Please try again.',
    );
  }
});

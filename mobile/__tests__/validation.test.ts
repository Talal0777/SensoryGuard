import {
  validateEmail,
  validateEmailCode,
  validateName,
  validateNewPassword,
  validatePasswordMatch,
  validatePasswordPresent,
} from '../src/auth/validation';

test('name', () => {
  expect(validateName('')).toBe('Enter your name.');
  expect(validateName(' A ')).toBe('Name is too short.');
  expect(validateName('Ali')).toBeNull();
});

test('email', () => {
  expect(validateEmail('')).toBe('Enter your email.');
  expect(validateEmail('ali@')).toBe('Enter a valid email address.');
  expect(validateEmail('ali @x.com')).toBe('Enter a valid email address.');
  expect(validateEmail(' ali@example.com ')).toBeNull();
});

test('password for login only needs to be present', () => {
  expect(validatePasswordPresent('')).toBe('Enter your password.');
  expect(validatePasswordPresent('x')).toBeNull();
});

test('new password needs 8 characters', () => {
  expect(validateNewPassword('')).toBe('Create a password.');
  expect(validateNewPassword('1234567')).toBe('Use at least 8 characters.');
  expect(validateNewPassword('12345678')).toBeNull();
});

test('passwords must match', () => {
  expect(validatePasswordMatch('abcdefgh', '')).toBe('Re-enter your password.');
  expect(validatePasswordMatch('abcdefgh', 'abcdefgX')).toBe(
    'Passwords do not match.',
  );
  expect(validatePasswordMatch('abcdefgh', 'abcdefgh')).toBeNull();
});

test('email code has exactly 6 digits', () => {
  expect(validateEmailCode('')).toBe('Enter the 6-digit code.');
  expect(validateEmailCode('12345')).toBe('Enter the 6-digit code.');
  expect(validateEmailCode('123456')).toBeNull();
});

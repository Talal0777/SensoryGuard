export const MIN_PASSWORD_LENGTH = 8;

/** Must match "Email OTP length" in Supabase → Authentication → Email. */
export const EMAIL_CODE_LENGTH = 6;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Each validator returns an error message, or null when the value is fine. */

export function validateName(name: string): string | null {
  if (name.trim().length === 0) {
    return 'Enter your name.';
  }
  if (name.trim().length < 2) {
    return 'Name is too short.';
  }
  return null;
}

export function validateEmail(email: string): string | null {
  if (email.trim().length === 0) {
    return 'Enter your email.';
  }
  if (!EMAIL_PATTERN.test(email.trim())) {
    return 'Enter a valid email address.';
  }
  return null;
}

export function validateEmailCode(code: string): string | null {
  return code.length === EMAIL_CODE_LENGTH
    ? null
    : `Enter the ${EMAIL_CODE_LENGTH}-digit code.`;
}

/** For login: only checks that something was typed. */
export function validatePasswordPresent(password: string): string | null {
  return password.length === 0 ? 'Enter your password.' : null;
}

/** For sign-up: enforces the minimum length. */
export function validateNewPassword(password: string): string | null {
  if (password.length === 0) {
    return 'Create a password.';
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return null;
}

export function validatePasswordMatch(
  password: string,
  confirm: string,
): string | null {
  if (confirm.length === 0) {
    return 'Re-enter your password.';
  }
  return password === confirm ? null : 'Passwords do not match.';
}

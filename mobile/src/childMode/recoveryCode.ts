export const RECOVERY_CODE_LENGTH = 12;

/** The code without spaces and dashes, as the parent may have typed them. */
export function cleanRecoveryCode(typed: string): string {
  return typed.replace(/[\s-]/g, '').toUpperCase();
}

/** "K7PM4QXT9HRW" → "K7PM 4QXT 9HRW" */
export function formatRecoveryCode(code: string): string {
  return code.replace(/(.{4})(?=.)/g, '$1 ');
}

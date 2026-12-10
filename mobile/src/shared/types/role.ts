/** Which side of the family this device belongs to. */
export type UserRole = 'parent' | 'child';

export const USER_ROLES: readonly UserRole[] = ['parent', 'child'];

export function isUserRole(value: unknown): value is UserRole {
  return value === 'parent' || value === 'child';
}

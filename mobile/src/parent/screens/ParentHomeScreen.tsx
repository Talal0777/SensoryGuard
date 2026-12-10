import React from 'react';
import { ModePlaceholder } from '../../shared/components/ModePlaceholder';
import { clearSavedRole } from '../../shared/storage/roleStorage';
import type { RootScreenProps } from '../../navigation/types';

export function ParentHomeScreen({
  navigation,
}: RootScreenProps<'ParentHome'>) {
  const resetRole = async () => {
    await clearSavedRole();
    navigation.replace('RoleSelect');
  };

  return (
    <ModePlaceholder
      title="Parent mode"
      description="Here you'll add your child's phone and see reports of blocked Shorts."
      nextSteps={[
        'Log in / sign up',
        'Add a child with a QR code',
        'View session reports',
      ]}
      onResetRole={resetRole}
    />
  );
}

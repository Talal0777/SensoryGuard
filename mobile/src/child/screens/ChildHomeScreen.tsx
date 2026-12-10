import React from 'react';
import { ModePlaceholder } from '../../shared/components/ModePlaceholder';
import { clearSavedRole } from '../../shared/storage/roleStorage';
import type { RootScreenProps } from '../../navigation/types';

export function ChildHomeScreen({ navigation }: RootScreenProps<'ChildHome'>) {
  const resetRole = async () => {
    await clearSavedRole();
    navigation.replace('RoleSelect');
  };

  return (
    <ModePlaceholder
      title="Child mode"
      description="This phone will be protected while watching YouTube Shorts."
      nextSteps={[
        "Scan the parent's QR code",
        'Allow the required permissions',
        'Turn on protection',
      ]}
      onResetRole={resetRole}
    />
  );
}

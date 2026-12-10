import React from 'react';
import { ModePlaceholder } from '../../shared/components/ModePlaceholder';
import { useRole } from '../../shared/state/RoleProvider';

export function ChildHomeScreen() {
  const { resetRole } = useRole();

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

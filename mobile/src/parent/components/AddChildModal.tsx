import React, { useCallback, useRef } from 'react';
import { newChildId } from '../../family/familyApi';
import { useFamilyStore } from '../FamilyProvider';
import { ChildNameModal } from './ChildNameModal';

type Props = {
  visible: boolean;
  onClose: () => void;
  onAdded: (childId: string) => void;
};

const addError = (error: unknown) =>
  (error as { message?: string } | null)?.message === 'too_many_children'
    ? 'You have reached the most children one account can have. Remove one to add another.'
    : "Couldn't add the child. Check your internet connection and try again.";

/** Adds a child who needs no phone of their own. */
export function AddChildModal({ visible, onClose, onAdded }: Props) {
  const family = useFamilyStore();
  /** Kept until it worked, so a retry after a lost reply adds nobody twice. */
  const requested = useRef<{ childId: string; name: string } | null>(null);

  const add = useCallback(
    async (name: string) => {
      const earlier = requested.current;
      const child = earlier ?? { childId: newChildId(), name };
      requested.current = child;
      // It also makes a link code, which is not needed here and expires.
      await family.createChild(child.childId, child.name);
      if (child.name !== name) {
        // The first try did arrive, with the name as it was then.
        await family.updateChild(child.childId, { name });
      }
      requested.current = null;
      onAdded(child.childId);
      onClose();
    },
    [family, onAdded, onClose],
  );

  return (
    <ChildNameModal
      visible={visible}
      testID="new-child"
      title="Add child"
      currentName=""
      saveLabel="Add child"
      errorText={addError}
      onCancel={onClose}
      onSave={add}
    />
  );
}

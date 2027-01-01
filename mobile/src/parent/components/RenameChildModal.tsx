import React from 'react';
import { ChildNameModal } from './ChildNameModal';

type Props = {
  visible: boolean;
  currentName: string;
  onCancel: () => void;
  /** Saves the new name; throws if it could not be saved. */
  onSave: (name: string) => Promise<void>;
};

const saveError = () =>
  "Couldn't save the name. Check your internet connection.";

/** Small dialog to change a child's name. */
export function RenameChildModal(props: Props) {
  return (
    <ChildNameModal
      {...props}
      testID="rename"
      title="Rename child"
      saveLabel="Save"
      errorText={saveError}
    />
  );
}

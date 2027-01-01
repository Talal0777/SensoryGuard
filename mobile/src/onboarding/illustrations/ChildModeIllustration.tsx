import React from 'react';
import { PersonPair } from './PersonPair';

/** A parent and a child, who share one phone. */
export function ChildModeIllustration() {
  return (
    <PersonPair
      left={{ look: 'dad', background: '#FFFFFF' }}
      right={{ look: 'boy', background: '#F59CA9' }}
    />
  );
}

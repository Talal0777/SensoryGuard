import React from 'react';
import { PersonPair } from './PersonPair';

/** Two children side by side. */
export function ChildIllustration() {
  return (
    <PersonPair
      left={{ look: 'boy', background: '#F59CA9' }}
      right={{ look: 'girl', background: '#FFFFFF' }}
    />
  );
}

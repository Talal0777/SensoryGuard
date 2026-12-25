import React from 'react';
import { PersonPair } from './PersonPair';

/** Two adults side by side. */
export function ParentsIllustration() {
  return (
    <PersonPair
      left={{ look: 'dad', background: '#FFFFFF' }}
      right={{ look: 'mum', background: '#FFE3D3' }}
    />
  );
}

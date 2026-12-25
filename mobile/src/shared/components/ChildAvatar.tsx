import React from 'react';
import { PersonAvatar } from './PersonAvatar';

const COLOURS = [
  { background: '#F9B9C2', shirt: '#FFFFFF' },
  { background: '#C6D0FA', shirt: '#243F9C' },
  { background: '#FFD7A6', shirt: '#B4304F' },
  { background: '#BDEBCF', shirt: '#0F6139' },
];

/** Always gives the same colours to the same child. */
function coloursFor(childId: string) {
  let sum = 0;
  for (let i = 0; i < childId.length; i++) {
    sum += childId.charCodeAt(i);
  }
  return COLOURS[sum % COLOURS.length];
}

type Props = {
  childId: string;
  size?: number;
  ring?: boolean;
};

/** A child's picture, in colours that help to tell children apart. */
export function ChildAvatar({ childId, size, ring }: Props) {
  return (
    <PersonAvatar
      look="child"
      size={size}
      ring={ring}
      {...coloursFor(childId)}
    />
  );
}

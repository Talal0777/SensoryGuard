import {
  buildPairingQrValue,
  formatPairingCode,
  isValidPairingCode,
  normalizePairingCode,
  parsePairingQrValue,
} from '../src/pairing/pairingCode';
import { formatCountdown } from '../src/shared/hooks/useNow';

test('normalizes typed codes', () => {
  expect(normalizePairingCode(' abc-234 ')).toBe('ABC234');
  expect(normalizePairingCode('abc 234')).toBe('ABC234');
});

test('validates codes', () => {
  expect(isValidPairingCode('ABC234')).toBe(true);
  expect(isValidPairingCode('ABC23')).toBe(false);
  expect(isValidPairingCode('ABC2340')).toBe(false);
  expect(isValidPairingCode('ABC10O')).toBe(false);
});

test('formats a code in two halves', () => {
  expect(formatPairingCode('ABC234')).toBe('ABC 234');
});

test('reads codes from QR values', () => {
  expect(parsePairingQrValue(buildPairingQrValue('ABC234'))).toBe('ABC234');
  expect(parsePairingQrValue('https://sensoryguard.app/get?c=abc234')).toBe(
    'ABC234',
  );
  expect(parsePairingQrValue('https://x.y/pair?foo=1&code=ABC234#top')).toBe(
    'ABC234',
  );
  expect(parsePairingQrValue('abc234')).toBe('ABC234');
  expect(parsePairingQrValue('https://youtube.com/watch?v=abc')).toBeNull();
  expect(parsePairingQrValue('hello world')).toBeNull();
});

test('formats countdowns', () => {
  expect(formatCountdown(600000)).toBe('10:00');
  expect(formatCountdown(125000)).toBe('2:05');
  expect(formatCountdown(500)).toBe('0:01');
  expect(formatCountdown(-5000)).toBe('0:00');
});

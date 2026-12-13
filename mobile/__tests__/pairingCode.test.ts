import {
  buildPairingQrValue,
  formatPairingCode,
  generatePairingCode,
  isValidPairingCode,
  normalizePairingCode,
  PAIRING_CODE_ALPHABET,
  PAIRING_CODE_LENGTH,
  parsePairingQrValue,
} from '../src/pairing/pairingCode';
import { formatCountdown } from '../src/shared/hooks/useNow';

test('generates codes of the right length from the safe alphabet', () => {
  for (let i = 0; i < 200; i++) {
    const code = generatePairingCode();
    expect(code).toHaveLength(PAIRING_CODE_LENGTH);
    expect(isValidPairingCode(code)).toBe(true);
  }
});

test('uses the whole alphabet range, including the last character', () => {
  expect(generatePairingCode(() => 0)).toBe('AAAAAA');
  expect(generatePairingCode(() => 0.9999)).toBe(
    PAIRING_CODE_ALPHABET.slice(-1).repeat(PAIRING_CODE_LENGTH),
  );
});

test('never uses look-alike characters', () => {
  expect(PAIRING_CODE_ALPHABET).not.toMatch(/[01OIL]/);
});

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

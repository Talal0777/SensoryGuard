/**
 * Pairing codes link a child's phone to a parent's family.
 *
 * A code is 6 characters from an alphabet without look-alikes
 * (no 0/O, 1/I/L), so it is easy to read out and type.
 * 31^6 ≈ 887 million combinations, and each code expires after 10 minutes.
 * The database makes the codes (backend/supabase, part 3).
 */

export const PAIRING_CODE_LENGTH = 6;
export const PAIRING_CODE_TTL_MS = 10 * 60 * 1000;
const PAIRING_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const QR_PREFIX = 'sensoryguard://pair?code=';
const CODE_PATTERN = new RegExp(
  `^[${PAIRING_CODE_ALPHABET}]{${PAIRING_CODE_LENGTH}}$`,
);

/** Uppercases and removes spaces and dashes, e.g. "abc-123" → "ABC123". */
export function normalizePairingCode(input: string): string {
  return input.toUpperCase().replace(/[\s-]/g, '');
}

export function isValidPairingCode(code: string): boolean {
  return CODE_PATTERN.test(code);
}

/** Shows a code as "ABC 123" so it is easier to read. */
export function formatPairingCode(code: string): string {
  const half = Math.ceil(code.length / 2);
  return `${code.slice(0, half)} ${code.slice(half)}`;
}

/** The text stored inside the QR code shown on the parent's phone. */
export function buildPairingQrValue(code: string): string {
  return `${QR_PREFIX}${code}`;
}

/**
 * Reads a pairing code from a scanned QR value. Accepts our app link,
 * a website link with ?c= or ?code=, or a bare code. Returns null otherwise.
 */
export function parsePairingQrValue(value: string): string | null {
  const trimmed = value.trim();

  const match = trimmed.match(/[?&](?:c|code)=([^&#\s]+)/i);
  const candidate = normalizePairingCode(
    match ? decodeURIComponent(match[1]) : trimmed,
  );

  return isValidPairingCode(candidate) ? candidate : null;
}

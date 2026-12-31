const PROBLEMS: Record<string, string> = {
  not_found: 'That code was not found. Check it and try again.',
  used: 'That code has already been used. Ask your parent for a new one.',
  expired: 'That code has expired. Ask your parent for a new one.',
  too_many_attempts:
    'Too many wrong codes. Wait 15 minutes, then try a new code.',
};

export const NO_ANSWER =
  "Couldn't reach SensoryGuard. Check your internet connection and try again.";

/** Turns the answer to a pairing code into a sentence for the child's screen. */
export function getPairingProblem(status: string): string {
  return (
    PROBLEMS[status] ?? 'Something went wrong while linking. Please try again.'
  );
}

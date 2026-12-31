import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import NativeProtection, { type PhoneLink } from '../native/NativeProtection';
import { getPairingProblem, NO_ANSWER } from './pairingErrors';

/**
 * While this app is open it checks this often whether the parent unlinked the
 * phone. In the background the protection service reports by itself.
 */
export const LINK_CHECK_MS = 15 * 1000;

export type PhoneLinkState =
  | { status: 'loading' }
  | { status: 'unlinked' }
  | { status: 'linked'; childId: string; childName: string };

const UNLINKED: PhoneLinkState = { status: 'unlinked' };

/**
 * Whether this phone is linked to a parent. The native side keeps the link
 * and does all reporting (CloudReporter.kt); this shows it and links with a
 * code. `linkWithCode` returns a sentence for the screen if it did not work.
 */
export function usePhoneLink(): {
  link: PhoneLinkState;
  linkWithCode: (code: string) => Promise<string | null>;
} {
  const [link, setLink] = useState<PhoneLinkState>({ status: 'loading' });

  const show = useCallback(({ status, childId, childName }: PhoneLink) => {
    const next: PhoneLinkState =
      status === 'linked' ? { status, childId, childName } : UNLINKED;
    setLink(current =>
      JSON.stringify(current) === JSON.stringify(next) ? current : next,
    );
  }, []);

  // The saved link shows at once, also without internet.
  useEffect(() => {
    if (!NativeProtection) {
      setLink(UNLINKED);
      return;
    }
    NativeProtection.getLink()
      .then(show)
      .catch(() => setLink(UNLINKED));
  }, [show]);

  const loaded = link.status !== 'loading';
  const linked = link.status === 'linked';
  useEffect(() => {
    if (!loaded) {
      return undefined;
    }
    const check = () => {
      if (AppState.currentState !== 'background') {
        // No answer: keep what is on screen and ask again later.
        NativeProtection?.syncNow()
          .then(show)
          .catch(() => undefined);
      }
    };
    check();
    const timer = linked ? setInterval(check, LINK_CHECK_MS) : undefined;
    const subscription = AppState.addEventListener('change', check);
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [loaded, linked, show]);

  const linkWithCode = useCallback(
    async (code: string) => {
      try {
        const answer = await NativeProtection?.linkPhone(code);
        if (answer?.status === 'linked') {
          show(answer);
          return null;
        }
        return getPairingProblem(answer?.status ?? '');
      } catch {
        return NO_ANSWER;
      }
    },
    [show],
  );

  return { link, linkWithCode };
}

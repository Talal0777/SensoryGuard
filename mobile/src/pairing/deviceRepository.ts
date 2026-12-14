import { Platform } from 'react-native';
import {
  getAuth,
  signInAnonymously,
  signOut,
} from '@react-native-firebase/auth';
import {
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from '@react-native-firebase/firestore';
import type { DeviceLink } from './types';

/**
 * Child-side Firestore access. The child's phone signs in anonymously, so
 * it has its own Firebase uid, which becomes its device id.
 */

type Unsubscribe = () => void;

export class PairingError extends Error {
  constructor(
    public readonly reason: 'not-found' | 'used' | 'expired',
    message: string,
  ) {
    super(message);
    this.name = 'PairingError';
  }
}

/** Signs this phone in as an anonymous "device" user and returns its uid. */
export async function ensureDeviceSignedIn(): Promise<string> {
  const auth = getAuth();
  const current = auth.currentUser;
  if (current?.isAnonymous) {
    return current.uid;
  }
  if (current) {
    // A parent account is signed in on this phone: switch to a device identity.
    await signOut(auth);
  }
  const credential = await signInAnonymously(auth);
  return credential.user.uid;
}

function deviceModel(): string {
  if (Platform.OS === 'android') {
    const constants = Platform.constants as { Brand?: string; Model?: string };
    return (
      [constants.Brand, constants.Model].filter(Boolean).join(' ') ||
      'Android phone'
    );
  }
  return 'Phone';
}

function toMillis(value: unknown): number | null {
  const maybe = value as { toMillis?: () => number } | null | undefined;
  return typeof maybe?.toMillis === 'function' ? maybe.toMillis() : null;
}

/**
 * Uses a pairing code to link this phone to a child profile.
 * Three documents change together, so either all succeed or none do.
 */
export async function redeemPairingCode(code: string): Promise<DeviceLink> {
  const deviceId = await ensureDeviceSignedIn();
  const db = getFirestore();
  const codeRef = doc(db, 'pairingCodes', code);

  const snapshot = await getDoc(codeRef);
  const data = snapshot.data() as Record<string, unknown> | undefined;
  if (!data) {
    throw new PairingError(
      'not-found',
      'That code was not found. Check it and try again.',
    );
  }
  if (data.used === true) {
    throw new PairingError(
      'used',
      'That code has already been used. Ask your parent for a new one.',
    );
  }
  const expiresAtMs = toMillis(data.expiresAt);
  if (expiresAtMs === null || expiresAtMs <= Date.now()) {
    throw new PairingError(
      'expired',
      'That code has expired. Ask your parent for a new one.',
    );
  }

  const familyId = String(data.familyId);
  const childId = String(data.childId);
  const childName = String(data.childName);
  const model = deviceModel();

  const batch = writeBatch(db);
  batch.update(codeRef, {
    used: true,
    usedBy: deviceId,
    usedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'devices', deviceId), {
    familyId,
    childId,
    childName,
    pairingCode: code,
    model,
    pairedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'families', familyId, 'children', childId), {
    status: 'connected',
    deviceId,
    deviceModel: model,
    pairedAt: serverTimestamp(),
  });
  await batch.commit();

  return { deviceId, familyId, childId, childName, pairedAtMs: Date.now() };
}

/** Watches this phone's link document. Calls back with null when unlinked. */
export function subscribeToDeviceLink(
  deviceId: string,
  onChange: (link: DeviceLink | null) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    doc(getFirestore(), 'devices', deviceId),
    snapshot => {
      const data = snapshot.data() as Record<string, unknown> | undefined;
      onChange(
        data
          ? {
              deviceId,
              familyId: String(data.familyId),
              childId: String(data.childId),
              childName: String(data.childName),
              pairedAtMs: toMillis(data.pairedAt),
            }
          : null,
      );
    },
    onError,
  );
}

/**
 * Heartbeat: records that this phone is active, so the parent can see
 * "Online" or "Last seen …". Fails quietly if the phone was unlinked.
 */
export async function sendHeartbeat(link: DeviceLink): Promise<void> {
  try {
    await updateDoc(
      doc(getFirestore(), 'families', link.familyId, 'children', link.childId),
      { lastSeenAt: serverTimestamp() },
    );
  } catch {
    // Offline or unlinked: the next heartbeat will try again.
  }
}

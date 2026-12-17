import {
  collection,
  doc,
  getDocs,
  getFirestore,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  writeBatch,
} from '@react-native-firebase/firestore';
import { generatePairingCode, PAIRING_CODE_TTL_MS } from './pairingCode';
import type { ChildRecord, ChildStatus } from './types';

/**
 * Parent-side Firestore access: the family, its children and pairing codes.
 * The parent's Firebase uid is used as the family id.
 */

const MAX_CODE_ATTEMPTS = 3;
export const MAX_CHILD_NAME_LENGTH = 40;

type Unsubscribe = () => void;

function toMillis(value: unknown): number | null {
  const maybe = value as { toMillis?: () => number } | null | undefined;
  return typeof maybe?.toMillis === 'function' ? maybe.toMillis() : null;
}

function toChildRecord(id: string, data: Record<string, unknown>): ChildRecord {
  return {
    id,
    name: typeof data.name === 'string' ? data.name : 'Child',
    status: (data.status === 'connected'
      ? 'connected'
      : 'waiting') as ChildStatus,
    deviceId: typeof data.deviceId === 'string' ? data.deviceId : null,
    deviceModel: typeof data.deviceModel === 'string' ? data.deviceModel : null,
    createdAtMs: toMillis(data.createdAt),
    pairedAtMs: toMillis(data.pairedAt),
    lastSeenAtMs: toMillis(data.lastSeenAt),
    protectionOn:
      typeof data.protectionOn === 'boolean' ? data.protectionOn : null,
    protectionChangedAtMs: toMillis(data.protectionChangedAt),
    uninstallProtectionOn:
      typeof data.uninstallProtectionOn === 'boolean'
        ? data.uninstallProtectionOn
        : null,
    usageAccessOn:
      typeof data.usageAccessOn === 'boolean' ? data.usageAccessOn : null,
    demoMode: data.demoMode === true,
    dailyLimit:
      typeof data.dailyLimit === 'number' && data.dailyLimit > 0
        ? Math.floor(data.dailyLimit)
        : 0,
    screenTimeLimit:
      typeof data.screenTimeLimit === 'number' && data.screenTimeLimit > 0
        ? Math.floor(data.screenTimeLimit)
        : 0,
  };
}

export type IssuedCode = {
  childId: string;
  code: string;
  expiresAtMs: number;
};

/**
 * Writes a new pairing code for an existing child. If the random code is
 * already taken, the security rules reject the write and we try another.
 */
async function writeCode(
  parentUid: string,
  childId: string,
  childName: string,
  extraWrites?: (batch: ReturnType<typeof writeBatch>) => void,
): Promise<IssuedCode> {
  const db = getFirestore();
  let lastError: unknown;

  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
    const code = generatePairingCode();
    const expiresAtMs = Date.now() + PAIRING_CODE_TTL_MS;
    const batch = writeBatch(db);

    extraWrites?.(batch);
    batch.set(doc(db, 'pairingCodes', code), {
      familyId: parentUid,
      childId,
      childName,
      used: false,
      createdAt: serverTimestamp(),
      expiresAt: Timestamp.fromMillis(expiresAtMs),
    });

    try {
      await batch.commit();
      return { childId, code, expiresAtMs };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

/** Creates a child profile and its first pairing code in one write. */
export async function createChildWithCode(
  parentUid: string,
  rawName: string,
): Promise<IssuedCode> {
  const db = getFirestore();
  const name = rawName.trim().slice(0, MAX_CHILD_NAME_LENGTH);
  const familyRef = doc(db, 'families', parentUid);
  const childRef = doc(collection(db, 'families', parentUid, 'children'));

  return writeCode(parentUid, childRef.id, name, batch => {
    batch.set(
      familyRef,
      { ownerId: parentUid, updatedAt: serverTimestamp() },
      { merge: true },
    );
    batch.set(childRef, {
      name,
      status: 'waiting',
      deviceId: null,
      deviceModel: null,
      createdAt: serverTimestamp(),
      pairedAt: null,
    });
  });
}

/** Issues a fresh code for a child that is not linked yet. */
export function issueNewCode(
  parentUid: string,
  childId: string,
  childName: string,
): Promise<IssuedCode> {
  return writeCode(parentUid, childId, childName);
}

export function subscribeToChildren(
  parentUid: string,
  onChange: (children: ChildRecord[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const db = getFirestore();
  const childrenQuery = query(
    collection(db, 'families', parentUid, 'children'),
    orderBy('createdAt', 'asc'),
  );
  return onSnapshot(
    childrenQuery,
    snapshot => {
      onChange(
        snapshot.docs.map(childDoc =>
          toChildRecord(
            childDoc.id,
            childDoc.data() as Record<string, unknown>,
          ),
        ),
      );
    },
    onError,
  );
}

export function subscribeToChild(
  parentUid: string,
  childId: string,
  onChange: (child: ChildRecord | null) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const db = getFirestore();
  return onSnapshot(
    doc(db, 'families', parentUid, 'children', childId),
    snapshot => {
      const data = snapshot.data() as Record<string, unknown> | undefined;
      onChange(data ? toChildRecord(snapshot.id, data) : null);
    },
    onError,
  );
}

/**
 * Unlinks the child's phone. The child goes back to "waiting", so the parent
 * can link a phone again with a new code (for example after a reinstall).
 * The phone's own link document is deleted in the same write.
 */
export async function unlinkChild(
  parentUid: string,
  child: Pick<ChildRecord, 'id' | 'deviceId'>,
): Promise<void> {
  const db = getFirestore();
  const batch = writeBatch(db);
  batch.update(doc(db, 'families', parentUid, 'children', child.id), {
    status: 'waiting',
    deviceId: null,
    deviceModel: null,
    pairedAt: null,
    lastSeenAt: null,
    protectionOn: null,
    protectionChangedAt: null,
    uninstallProtectionOn: null,
    usageAccessOn: null,
  });
  if (child.deviceId) {
    batch.delete(doc(db, 'devices', child.deviceId));
  }
  await batch.commit();
}

/** Renames a child. */
export async function renameChild(
  parentUid: string,
  childId: string,
  rawName: string,
): Promise<void> {
  const name = rawName.trim().slice(0, MAX_CHILD_NAME_LENGTH);
  await updateDoc(
    doc(getFirestore(), 'families', parentUid, 'children', childId),
    {
      name,
    },
  );
}

export type ChildControls = {
  demoMode?: boolean;
  dailyLimit?: number;
  /** Minutes per day; 0 = no limit. */
  screenTimeLimit?: number;
};

/** Changes the parent's controls for a child's phone. */
export async function updateChildControls(
  parentUid: string,
  childId: string,
  controls: ChildControls,
): Promise<void> {
  await updateDoc(
    doc(getFirestore(), 'families', parentUid, 'children', childId),
    controls,
  );
}

/** Firestore allows at most 500 writes in one batch. */
const MAX_BATCH_WRITES = 450;

/**
 * Removes a child from the family and unlinks their phone, if any.
 * The child's daily reports are deleted first.
 */
export async function removeChild(
  parentUid: string,
  child: Pick<ChildRecord, 'id' | 'deviceId'>,
): Promise<void> {
  const db = getFirestore();
  const days = await getDocs(
    collection(db, 'families', parentUid, 'children', child.id, 'days'),
  );
  for (let start = 0; start < days.docs.length; start += MAX_BATCH_WRITES) {
    const daysBatch = writeBatch(db);
    days.docs
      .slice(start, start + MAX_BATCH_WRITES)
      .forEach(day =>
        daysBatch.delete(
          doc(db, 'families', parentUid, 'children', child.id, 'days', day.id),
        ),
      );
    await daysBatch.commit();
  }

  const batch = writeBatch(db);
  batch.delete(doc(db, 'families', parentUid, 'children', child.id));
  if (child.deviceId) {
    batch.delete(doc(db, 'devices', child.deviceId));
  }
  await batch.commit();
}

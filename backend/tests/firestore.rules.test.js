/**
 * Tests for firestore.rules, run against the local Firestore emulator.
 *   cd backend
 *   npm install
 *   npm test
 * Needs Java 11+ installed (the emulator is a Java program).
 */
const fs = require('fs');
const path = require('path');
const {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} = require('@firebase/rules-unit-testing');
const {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
} = require('firebase/firestore');

const PARENT = 'parent-uid';
const OTHER_PARENT = 'other-parent-uid';
const DEVICE = 'device-uid';
const OTHER_DEVICE = 'other-device-uid';
const CHILD = 'child-1';
const CODE = 'ABC234';

let testEnv;

const inMinutes = minutes => Timestamp.fromMillis(Date.now() + minutes * 60 * 1000);

function parentDb(uid = PARENT) {
  return testEnv.authenticatedContext(uid).firestore();
}

function deviceDb(uid = DEVICE) {
  return testEnv
    .authenticatedContext(uid, { firebase: { sign_in_provider: 'anonymous' } })
    .firestore();
}

/** Seeds a family with one waiting child and a pairing code, bypassing rules. */
async function seedWaitingChild({ expiresAt = inMinutes(10), used = false } = {}) {
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'families', PARENT), { ownerId: PARENT });
    await setDoc(doc(db, 'families', PARENT, 'children', CHILD), {
      name: 'Ali',
      status: 'waiting',
      deviceId: null,
      deviceModel: null,
      createdAt: Timestamp.now(),
      pairedAt: null,
    });
    await setDoc(doc(db, 'pairingCodes', CODE), {
      familyId: PARENT,
      childId: CHILD,
      childName: 'Ali',
      used,
      createdAt: Timestamp.now(),
      expiresAt,
    });
  });
}

/** The exact batch the app writes when a child's phone redeems a code. */
function pairingBatch(db, { deviceId = DEVICE, childId = CHILD, code = CODE } = {}) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'pairingCodes', code), {
    used: true,
    usedBy: deviceId,
    usedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'devices', deviceId), {
    familyId: PARENT,
    childId,
    childName: 'Ali',
    pairingCode: code,
    model: 'Test Phone',
    pairedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'families', PARENT, 'children', childId), {
    status: 'connected',
    deviceId,
    deviceModel: 'Test Phone',
    pairedAt: serverTimestamp(),
  });
  return batch;
}

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-sensoryguard',
    firestore: {
      rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8'),
      host: '127.0.0.1',
      port: 8085,
    },
  });
});

afterEach(async () => {
  await testEnv.clearFirestore();
});

afterAll(async () => {
  await testEnv.cleanup();
});

describe('parent: family and children', () => {
  test('creates a child and its first code in one batch (as the app does)', async () => {
    const db = parentDb();
    const childRef = doc(collection(db, 'families', PARENT, 'children'));
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'families', PARENT),
      { ownerId: PARENT, updatedAt: serverTimestamp() },
      { merge: true },
    );
    batch.set(childRef, {
      name: 'Ali',
      status: 'waiting',
      deviceId: null,
      deviceModel: null,
      createdAt: serverTimestamp(),
      pairedAt: null,
    });
    batch.set(doc(db, 'pairingCodes', CODE), {
      familyId: PARENT,
      childId: childRef.id,
      childName: 'Ali',
      used: false,
      createdAt: serverTimestamp(),
      expiresAt: inMinutes(10),
    });
    await assertSucceeds(batch.commit());
  });

  test('reads own children but not another family', async () => {
    await seedWaitingChild();
    await assertSucceeds(getDocs(collection(parentDb(), 'families', PARENT, 'children')));
    await assertFails(
      getDocs(collection(parentDb(OTHER_PARENT), 'families', PARENT, 'children')),
    );
  });

  test('an anonymous (child) user cannot create a family', async () => {
    await assertFails(setDoc(doc(deviceDb(), 'families', DEVICE), { ownerId: DEVICE }));
  });

  test('a new child must start as waiting with no device', async () => {
    await assertFails(
      setDoc(doc(parentDb(), 'families', PARENT, 'children', 'x'), {
        name: 'Ali',
        status: 'connected',
        deviceId: 'someone',
        deviceModel: null,
        createdAt: serverTimestamp(),
        pairedAt: null,
      }),
    );
  });
});

describe('parent: pairing codes', () => {
  test('rejects a code that lives longer than 15 minutes', async () => {
    await seedWaitingChild();
    await assertFails(
      setDoc(doc(parentDb(), 'pairingCodes', 'ZZZ234'), {
        familyId: PARENT,
        childId: CHILD,
        childName: 'Ali',
        used: false,
        createdAt: serverTimestamp(),
        expiresAt: inMinutes(60),
      }),
    );
  });

  test('rejects a code for a child outside the family', async () => {
    await assertFails(
      setDoc(doc(parentDb(), 'pairingCodes', 'ZZZ234'), {
        familyId: PARENT,
        childId: 'no-such-child',
        childName: 'Ali',
        used: false,
        createdAt: serverTimestamp(),
        expiresAt: inMinutes(10),
      }),
    );
  });

  test('cannot overwrite an existing code (code collision)', async () => {
    await seedWaitingChild();
    await assertFails(
      setDoc(doc(parentDb(), 'pairingCodes', CODE), {
        familyId: PARENT,
        childId: CHILD,
        childName: 'Ali',
        used: false,
        createdAt: serverTimestamp(),
        expiresAt: inMinutes(10),
      }),
    );
  });

  test('a signed-in user can look up one code but not list them', async () => {
    await seedWaitingChild();
    await assertSucceeds(getDoc(doc(deviceDb(), 'pairingCodes', CODE)));
    await assertFails(getDocs(collection(deviceDb(), 'pairingCodes')));
  });
});

describe('child phone: redeeming a code', () => {
  test('links the phone with a valid code (as the app does)', async () => {
    await seedWaitingChild();
    await assertSucceeds(pairingBatch(deviceDb()).commit());
  });

  test('then the parent can read the device, another parent cannot', async () => {
    await seedWaitingChild();
    await pairingBatch(deviceDb()).commit();
    await assertSucceeds(getDoc(doc(parentDb(), 'devices', DEVICE)));
    await assertFails(getDoc(doc(parentDb(OTHER_PARENT), 'devices', DEVICE)));
  });

  test('a used code cannot be redeemed again', async () => {
    await seedWaitingChild({ used: true });
    await assertFails(pairingBatch(deviceDb()).commit());
  });

  test('an expired code cannot be redeemed', async () => {
    await seedWaitingChild({ expiresAt: inMinutes(-1) });
    await assertFails(pairingBatch(deviceDb()).commit());
  });

  test('a phone cannot link itself to a different child than the code', async () => {
    await seedWaitingChild();
    await testEnv.withSecurityRulesDisabled(async context => {
      await setDoc(doc(context.firestore(), 'families', PARENT, 'children', 'child-2'), {
        name: 'Sara',
        status: 'waiting',
        deviceId: null,
        deviceModel: null,
        createdAt: Timestamp.now(),
        pairedAt: null,
      });
    });
    await assertFails(pairingBatch(deviceDb(), { childId: 'child-2' }).commit());
  });

  test('a phone cannot create a device document for another phone', async () => {
    await seedWaitingChild();
    await assertFails(pairingBatch(deviceDb(), { deviceId: OTHER_DEVICE }).commit());
  });

  test('marking a child connected without redeeming a code fails', async () => {
    await seedWaitingChild();
    const db = deviceDb();
    const batch = writeBatch(db);
    batch.update(doc(db, 'families', PARENT, 'children', CHILD), {
      status: 'connected',
      deviceId: DEVICE,
      deviceModel: 'Test Phone',
      pairedAt: serverTimestamp(),
    });
    await assertFails(batch.commit());
  });
});

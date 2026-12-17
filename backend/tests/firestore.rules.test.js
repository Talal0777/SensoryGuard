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
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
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

/** Seeds a child that is already linked to DEVICE, bypassing rules. */
async function seedConnectedChild() {
  await seedWaitingChild({ used: true });
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'families', PARENT, 'children', CHILD), {
      name: 'Ali',
      status: 'connected',
      deviceId: DEVICE,
      deviceModel: 'Test Phone',
      createdAt: Timestamp.now(),
      pairedAt: Timestamp.now(),
    });
    await setDoc(doc(db, 'devices', DEVICE), {
      familyId: PARENT,
      childId: CHILD,
      childName: 'Ali',
      pairingCode: CODE,
      model: 'Test Phone',
      pairedAt: Timestamp.now(),
    });
  });
}

/** The exact batch the app writes when a parent unlinks a phone. */
function unlinkBatch(db) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'families', PARENT, 'children', CHILD), {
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
  batch.delete(doc(db, 'devices', DEVICE));
  return batch;
}

const dayDoc = (db, day = '2026-12-17') =>
  doc(db, 'families', PARENT, 'children', CHILD, 'days', day);

/** What the phone writes when it sees a Short (counts go up by one). */
const countWrite = (seen, hidden) => ({ seen, hidden, updatedAt: serverTimestamp() });

describe('child phone: heartbeat', () => {
  test('the linked phone can record when it was last seen', async () => {
    await seedConnectedChild();
    await assertSucceeds(
      updateDoc(doc(deviceDb(), 'families', PARENT, 'children', CHILD), {
        lastSeenAt: serverTimestamp(),
      }),
    );
  });

  test('another phone cannot update the heartbeat', async () => {
    await seedConnectedChild();
    await assertFails(
      updateDoc(doc(deviceDb(OTHER_DEVICE), 'families', PARENT, 'children', CHILD), {
        lastSeenAt: serverTimestamp(),
      }),
    );
  });

  test('the phone can report that protection was switched off', async () => {
    await seedConnectedChild();
    await assertSucceeds(
      updateDoc(doc(deviceDb(), 'families', PARENT, 'children', CHILD), {
        lastSeenAt: serverTimestamp(),
        protectionOn: false,
        protectionChangedAt: serverTimestamp(),
      }),
    );
  });

  test('protection must be true or false, with the server time', async () => {
    await seedConnectedChild();
    const ref = doc(deviceDb(), 'families', PARENT, 'children', CHILD);
    await assertFails(
      updateDoc(ref, { lastSeenAt: serverTimestamp(), protectionOn: 'off' }),
    );
    await assertFails(
      updateDoc(ref, {
        lastSeenAt: serverTimestamp(),
        protectionOn: false,
        protectionChangedAt: inMinutes(-60),
      }),
    );
  });

  test('the heartbeat cannot change anything else', async () => {
    await seedConnectedChild();
    await assertFails(
      updateDoc(doc(deviceDb(), 'families', PARENT, 'children', CHILD), {
        lastSeenAt: serverTimestamp(),
        name: 'Hacked',
      }),
    );
  });
});

describe('parent: unlinking and removing', () => {
  test('the parent can unlink the phone (as the app does)', async () => {
    await seedConnectedChild();
    await assertSucceeds(unlinkBatch(parentDb()).commit());
  });

  test('then the same child can be linked again with a new code', async () => {
    await seedConnectedChild();
    await unlinkBatch(parentDb()).commit();
    await assertSucceeds(
      setDoc(doc(parentDb(), 'pairingCodes', 'NEW234'), {
        familyId: PARENT,
        childId: CHILD,
        childName: 'Ali',
        used: false,
        createdAt: serverTimestamp(),
        expiresAt: inMinutes(10),
      }),
    );
    await assertSucceeds(
      pairingBatch(deviceDb(OTHER_DEVICE), { deviceId: OTHER_DEVICE, code: 'NEW234' }).commit(),
    );
  });

  test('another parent cannot unlink the phone', async () => {
    await seedConnectedChild();
    await assertFails(unlinkBatch(parentDb(OTHER_PARENT)).commit());
  });

  test('unlinking must clear the device', async () => {
    await seedConnectedChild();
    await assertFails(
      updateDoc(doc(parentDb(), 'families', PARENT, 'children', CHILD), {
        status: 'waiting',
        deviceId: 'someone-else',
        deviceModel: null,
        pairedAt: null,
      }),
    );
  });

  test('the parent can remove a child and its phone', async () => {
    await seedConnectedChild();
    const db = parentDb();
    const batch = writeBatch(db);
    batch.delete(doc(db, 'families', PARENT, 'children', CHILD));
    batch.delete(doc(db, 'devices', DEVICE));
    await assertSucceeds(batch.commit());
  });
});

describe('daily Shorts counts', () => {
  test('the linked phone can create and increase the counts', async () => {
    await seedConnectedChild();
    await assertSucceeds(setDoc(dayDoc(deviceDb()), countWrite(1, 0)));
    await assertSucceeds(setDoc(dayDoc(deviceDb()), countWrite(5, 2)));
  });

  test('the parent can read them, another parent cannot', async () => {
    await seedConnectedChild();
    await setDoc(dayDoc(deviceDb()), countWrite(3, 1));
    await assertSucceeds(getDoc(dayDoc(parentDb())));
    await assertFails(getDoc(dayDoc(parentDb(OTHER_PARENT))));
  });

  test('counts cannot go down', async () => {
    await seedConnectedChild();
    await setDoc(dayDoc(deviceDb()), countWrite(5, 2));
    await assertFails(setDoc(dayDoc(deviceDb()), countWrite(4, 2)));
    await assertFails(setDoc(dayDoc(deviceDb()), countWrite(5, 1)));
  });

  test('another phone or an unlinked phone cannot write counts', async () => {
    await seedConnectedChild();
    await assertFails(setDoc(dayDoc(deviceDb(OTHER_DEVICE)), countWrite(1, 0)));
    await unlinkBatch(parentDb()).commit();
    await assertFails(setDoc(dayDoc(deviceDb()), countWrite(1, 0)));
  });

  test('only counts with a real date are accepted', async () => {
    await seedConnectedChild();
    await assertFails(setDoc(dayDoc(deviceDb(), 'today'), countWrite(1, 0)));
    await assertFails(
      setDoc(dayDoc(deviceDb()), { ...countWrite(1, 0), note: 'extra field' }),
    );
    await assertFails(setDoc(dayDoc(deviceDb()), countWrite(-1, 0)));
  });

  test('the parent can delete them when removing a child', async () => {
    await seedConnectedChild();
    await setDoc(dayDoc(deviceDb()), countWrite(3, 1));
    await assertSucceeds(deleteDoc(dayDoc(parentDb())));
  });
});

describe("parent controls and the phone's view of them", () => {
  const childRef = db => doc(db, 'families', PARENT, 'children', CHILD);

  test('the parent can rename a child and set demo mode and a daily limit', async () => {
    await seedConnectedChild();
    await assertSucceeds(updateDoc(childRef(parentDb()), { name: 'Ali Khan' }));
    await assertSucceeds(
      updateDoc(childRef(parentDb()), { demoMode: true, dailyLimit: 30 }),
    );
    await assertSucceeds(updateDoc(childRef(parentDb()), { dailyLimit: 0 }));
  });

  test('controls must have valid values', async () => {
    await seedConnectedChild();
    await assertFails(updateDoc(childRef(parentDb()), { demoMode: 'yes' }));
    await assertFails(updateDoc(childRef(parentDb()), { dailyLimit: -1 }));
    await assertFails(updateDoc(childRef(parentDb()), { dailyLimit: 5000 }));
    await assertFails(updateDoc(childRef(parentDb()), { dailyLimit: 2.5 }));
    await assertFails(updateDoc(childRef(parentDb()), { name: '' }));
  });

  test('the phone cannot change the controls itself', async () => {
    await seedConnectedChild();
    await assertFails(updateDoc(childRef(deviceDb()), { demoMode: false }));
    await assertFails(updateDoc(childRef(deviceDb()), { dailyLimit: 0 }));
  });

  test('the linked phone can read its own child profile, others cannot', async () => {
    await seedConnectedChild();
    await assertSucceeds(getDoc(childRef(deviceDb())));
    await assertFails(getDoc(childRef(deviceDb(OTHER_DEVICE))));
  });

  test('the phone reports uninstall protection with the heartbeat', async () => {
    await seedConnectedChild();
    await assertSucceeds(
      updateDoc(childRef(deviceDb()), {
        lastSeenAt: serverTimestamp(),
        uninstallProtectionOn: true,
      }),
    );
    await assertFails(
      updateDoc(childRef(deviceDb()), {
        lastSeenAt: serverTimestamp(),
        uninstallProtectionOn: 'on',
      }),
    );
  });
});

describe('screen time', () => {
  const childRef = db => doc(db, 'families', PARENT, 'children', CHILD);
  const screenTime = (ms, apps = []) => ({
    screenTimeMs: ms,
    topApps: apps,
    updatedAt: serverTimestamp(),
  });
  const app = (name, ms) => ({ name, packageName: `com.example.${name}`, ms });

  test('the phone can report screen time before any Shorts were seen', async () => {
    await seedConnectedChild();
    await assertSucceeds(
      setDoc(dayDoc(deviceDb()), screenTime(3600000, [app('YouTube', 1800000)]), {
        merge: true,
      }),
    );
  });

  test('screen time and Shorts counts live in the same daily report', async () => {
    await seedConnectedChild();
    await setDoc(dayDoc(deviceDb()), countWrite(4, 1));
    await assertSucceeds(
      setDoc(dayDoc(deviceDb()), screenTime(600000), { merge: true }),
    );
    const snapshot = await getDoc(dayDoc(parentDb()));
    expect(snapshot.data()).toMatchObject({ seen: 4, hidden: 1, screenTimeMs: 600000 });
  });

  test('screen time must be a realistic number of milliseconds', async () => {
    await seedConnectedChild();
    await assertFails(setDoc(dayDoc(deviceDb()), screenTime(-1)));
    await assertFails(setDoc(dayDoc(deviceDb()), screenTime(90000000)));
    await assertFails(setDoc(dayDoc(deviceDb()), screenTime('1 hour')));
  });

  test('at most 10 top apps', async () => {
    await seedConnectedChild();
    const apps = Array.from({ length: 11 }, (_, i) => app(`app${i}`, 1000));
    await assertFails(setDoc(dayDoc(deviceDb()), screenTime(11000, apps)));
  });

  test('the parent sets a daily screen time limit within a day', async () => {
    await seedConnectedChild();
    await assertSucceeds(updateDoc(childRef(parentDb()), { screenTimeLimit: 120 }));
    await assertSucceeds(updateDoc(childRef(parentDb()), { screenTimeLimit: 0 }));
    await assertFails(updateDoc(childRef(parentDb()), { screenTimeLimit: 1441 }));
    await assertFails(updateDoc(childRef(deviceDb()), { screenTimeLimit: 0 }));
  });

  test('the phone reports whether usage access is on', async () => {
    await seedConnectedChild();
    await assertSucceeds(
      updateDoc(childRef(deviceDb()), {
        lastSeenAt: serverTimestamp(),
        usageAccessOn: false,
      }),
    );
  });
});

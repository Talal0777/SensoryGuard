# Backend

Firebase project: `sensoryguard-ebc44`. Everything runs on the free Spark plan:
no Cloud Functions yet.

## Files

| File | What it is |
|---|---|
| `firestore.rules` | Security rules: who may read and write each collection |
| `tests/firestore.rules.test.js` | Tests for the rules, run on a local emulator |
| `firebase.json` | Emulator settings (Firestore on port 8085) |

## Data model

```
families/{parentUid}                       { ownerId, updatedAt }
  children/{childId}                       { name, status: waiting|connected,
                                             deviceId, deviceModel, createdAt, pairedAt }
pairingCodes/{code}                        { familyId, childId, childName, used,
                                             usedBy, usedAt, createdAt, expiresAt }
devices/{deviceUid}                        { familyId, childId, childName,
                                             pairingCode, model, pairedAt }
```

- A parent signs in with email or Google. Their uid is the family id.
- A child's phone signs in **anonymously**. Its uid is the device id.
- Pairing codes are 6 characters, single use, and expire after 10 minutes.
- When a child's phone redeems a code, three documents change in one batch:
  the code is marked used, `devices/{uid}` is created, and the child is marked
  connected. The rules check that all three match each other.

## Publishing the rules

**Option 1, Firebase console (simplest):** go to Firestore Database → Rules,
replace everything with the contents of `firestore.rules`, then click **Publish**.

**Option 2, command line:**

```bash
cd backend
npm install
npx firebase login
npm run deploy:rules
```

Publish again every time `firestore.rules` changes.

## Testing the rules

Needs Java 11 or newer (`java -version`).

```bash
cd backend
npm install
npm test
```

The first run downloads the Firestore emulator (about 60 MB). The tests use a
`demo-` project, so they never touch the real database.

# Backend

Firebase project: `sensoryguard-ebc44`. Everything runs on the free Spark plan,
with no Cloud Functions: the app talks to Firestore directly, and these
security rules decide who may read and write each document.

## Files

| File | What it is |
|---|---|
| `firestore.rules` | Security rules: who may read and write each collection |
| `tests/firestore.rules.test.js` | Tests for the rules, run on a local emulator |
| `firebase.json` | Emulator settings (Firestore on port 8085) |

## Data model

```
families/{parentUid}                        { ownerId, updatedAt }
  children/{childId}                        { name, status: waiting|connected,
                                              deviceId, deviceModel, createdAt, pairedAt,
                                              lastSeenAt, protectionOn, protectionChangedAt,
                                              uninstallProtectionOn, usageAccessOn,
                                              demoMode, dailyLimit, screenTimeLimit }
    days/{yyyy-mm-dd}                       { seen, hidden, screenTimeMs,
                                              topApps: [{ name, packageName, ms }],
                                              updatedAt }
pairingCodes/{code}                         { familyId, childId, childName, used,
                                              usedBy, usedAt, createdAt, expiresAt }
devices/{deviceUid}                         { familyId, childId, childName,
                                              pairingCode, model, pairedAt }
```

- A parent signs in with email or Google. Their uid is the family id.
- A child's phone signs in **anonymously**. Its uid is the device id.
- Pairing codes are 6 characters, single use, and expire after 10 minutes.
- When a child's phone redeems a code, three documents change in one batch:
  the code is marked used, `devices/{uid}` is created, and the child is marked
  connected. The rules check that all three match each other.

## Who may write what

| Writer | May change |
|---|---|
| Parent | Their family; each child's name and controls (`demoMode`, `dailyLimit` 0–1000, `screenTimeLimit` 0–1440 minutes); unlinking or removing a child |
| Linked child phone | Its heartbeat (`lastSeenAt` must be the server time, status flags must be true or false); its daily reports (Shorts counts only go up, screen time at most 24 hours, at most 10 top apps) |
| Unlinked or other phone | Nothing |

The linked phone may also read its own child profile, to follow the
parent's controls.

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
npm ci
npm test
```

The first run downloads the Firestore emulator (about 60 MB). The tests use a
`demo-` project, so they never touch the real database.

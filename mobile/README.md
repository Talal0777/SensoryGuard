# SensoryGuard mobile app

One React Native app with two modes:

- **Parent mode:** add a child with a QR code and view reports
- **Child mode:** protects the phone while watching YouTube Shorts

Android only. React Native 0.89, TypeScript.

## Requirements

- Node.js 22.13 or newer (`node -v`)
- JDK 17 (`java -version`)
- Android Studio with Android SDK Platform 37 and Build-Tools installed
- `ANDROID_HOME` set to your SDK folder (usually `%LOCALAPPDATA%\Android\Sdk`)
- An Android phone with USB debugging on (`adb devices` should list it)

## First run

```bash
cd mobile
npm install
npm start          # terminal 1: starts Metro
npm run android    # terminal 2: builds and installs on the phone
```

The first Android build downloads Gradle and libraries, so it can take 5 to 15 minutes.

## Scripts

| Command | What it does |
|---|---|
| `npm start` | Starts the Metro bundler |
| `npm run android` | Builds and installs the debug app |
| `npm test` | Runs the Jest tests |
| `npm run lint` | Runs ESLint |
| `npm run typecheck` | Runs the TypeScript compiler |
| `npm run check` | Typecheck + lint + tests (run before every pull request) |
| `npm run format` | Formats code with Prettier |

## Folder structure

```
src/
├── App.tsx                 root: providers + navigation
├── config/firebase.ts      Google web client ID
├── navigation/             RootNavigator (decides which screens exist), route types
├── theme/                  colors, spacing, typography (white + blue)
├── auth/
│   ├── AuthProvider.tsx    who is logged in (Firebase listener)
│   ├── authService.ts      all Firebase / Google sign-in calls
│   ├── authErrors.ts       turns error codes into friendly messages
│   ├── validation.ts       email, password, name checks
│   ├── components/         AuthLayout, GoogleButton, OrDivider
│   └── screens/            LoginScreen, SignUpScreen, ForgotPasswordScreen
├── onboarding/
│   ├── screens/            SplashScreen, RoleSelectScreen
│   ├── components/         RoleCard
│   └── illustrations/      ParentsIllustration, ChildIllustration
├── pairing/                linking a child's phone to a parent
│   ├── pairingCode.ts      generate / validate / parse codes and QR values
│   ├── familyRepository.ts parent side: children + pairing codes (Firestore)
│   ├── deviceRepository.ts child side: anonymous sign-in + redeeming a code
│   └── useChildren.ts, useDeviceLink.ts   live Firestore listeners
├── parent/
│   ├── screens/            ParentHomeScreen (children list), AddChildScreen (QR)
│   └── components/         ChildCard
├── child/
│   ├── screens/            ChildHomeScreen (link / linked), ScanCodeScreen
│   └── components/         QrScanner (rear camera + QR detection)
└── shared/
    ├── components/         buttons, TextField, TextLink, FormMessage, Logo, ...
    ├── state/              RoleProvider (parent / child choice)
    ├── storage/            roleStorage
    └── types/              UserRole
__tests__/                  Jest tests
test-utils/                 test helpers (renderApp, fake Firebase controls)
android/                    native Android project
```

## How the app decides what to show

| Situation | Screen |
|---|---|
| Loading (at least 1.5 s) | Splash |
| No role chosen | Role select |
| Child | Child home (link to parent, or linked) → Scan code |
| Parent, logged out | Login → Sign up / Forgot password |
| Parent, logged in | Parent home → Add child |

Logging in, logging out or changing the role switches screens automatically.

## Firebase setup

- Project: `sensoryguard-ebc44`, Android package `com.sensoryguard`
- `android/app/google-services.json` is **not** in Git. Each developer downloads it from
  Firebase console → Project settings → Your apps, or gets it from a teammate.
- Sign-in methods enabled: Email/Password, Google, and Anonymous (used by child phones).
- Firestore security rules live in `../backend/firestore.rules`. Publish them
  whenever they change (see `../backend/README.md`).
- Google sign-in only works for builds signed with a key whose SHA-1 is added in Firebase.
  The debug key (`android/app/debug.keystore`) SHA-1 is
  `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`.
  A release key must be added separately before building a release APK.

## Linking a child's phone (pairing)

1. Parent phone: Add child → enter a name → a QR code and a 6-character code appear (valid 10 minutes).
2. Child phone: choose "I'm a child" → Scan QR code (or type the code).
3. Both screens update live: the child shows "Linked", the parent shows "Connected".

The child's phone needs the camera permission only to scan the QR code.

## Troubleshooting on Windows

- **"Filename longer than 260 characters"** during the build: enable long paths. Run PowerShell as administrator:
  `New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name "LongPathsEnabled" -Value 1 -PropertyType DWORD -Force`
  then restart. If it still fails, move the project to a short path without spaces, such as `D:\FYP\SensoryGuard`.
- **Build errors after changing native libraries:** `cd android && gradlew clean`, then `npm run android` again.
- **App shows a red error screen:** make sure `npm start` is running and the phone is on USB.
- **Google sign-in says "not set up correctly":** the SHA-1 of the key that signed the app
  is missing in Firebase, or `google-services.json` is outdated. Add the SHA-1, download
  the file again, and rebuild with `npm run android`.
- **Changed native libraries or `google-services.json`:** stop Metro and rebuild with
  `npm run android`. Reloading JavaScript is not enough.

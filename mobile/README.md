# SensoryGuard mobile app

One React Native app for parents and children:

- **Parent mode:** link a child's phone with a QR code, see each child's
  status, Shorts and screen time, and set limits
- **Child's phone:** protects the phone while watching YouTube Shorts and
  reports to the parent
- **Child mode:** a parent gives their own phone to a child for a while. Only
  the apps they allowed open, and a PIN takes the phone back

Android only. React Native 0.89 (New Architecture), TypeScript.

## Requirements

- Node.js 22.13 or newer (`node -v`)
- JDK 17 (`java -version`)
- Android Studio with Android SDK Platform 37 and Build-Tools installed
- `ANDROID_HOME` set to your SDK folder (usually `%LOCALAPPDATA%\Android\Sdk`)
- An Android phone with USB debugging on (`adb devices` should list it)

## First run

```bash
cd mobile
npm ci
npm start          # terminal 1: starts Metro
npm run android    # terminal 2: builds and installs on the phone
```

The first Android build downloads Gradle and libraries, so it can take 5 to 15 minutes.

## Release APK

```bash
cd mobile/android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

The APK is written to `android/app/build/outputs/apk/release/app-release.apk`.
Building only `arm64-v8a` (64-bit phones from about 2017 on) is several times
faster. Leave the option out to build for all phone types.

Installing an APK outside the Play Store: Google Play Protect may block it,
because SensoryGuard uses Accessibility and device admin. On a test phone,
turn off Play Store → Play Protect → ⚙ → "Scan apps with Play Protect",
install, then turn it back on.

## Scripts

| Command             | What it does                                             |
| ------------------- | -------------------------------------------------------- |
| `npm start`         | Starts the Metro bundler                                 |
| `npm run android`   | Builds and installs the debug app                        |
| `npm test`          | Runs the Jest tests                                      |
| `npm run lint`      | Runs ESLint                                              |
| `npm run typecheck` | Runs the TypeScript compiler                             |
| `npm run check`     | Typecheck + lint + tests (run before every pull request) |
| `npm run format`    | Formats code with Prettier                               |

The rules of the protection service have their own tests. They run on the PC, from
the `android` folder: `.\gradlew testDebugUnitTest`.

## Folder structure

```
src/
├── App.tsx                 root: providers + navigation
├── backend/                the connection to Supabase, live updates, request time limit
├── config/                 Google web client ID, app version
├── navigation/             RootNavigator (decides which screens exist), ParentTabs,
│                           TabBar, route types
├── theme/                  colors, spacing, typography, shadows (white + navy blue)
├── auth/
│   ├── AuthProvider.tsx    who is logged in (saved sign-in + Supabase listener)
│   ├── authService.ts      all Supabase / Google sign-in calls
│   ├── accountService.ts   confirm identity and delete the account
│   ├── session.ts          reads the saved sign-in from the phone
│   ├── authErrors.ts       turns error codes into friendly messages
│   ├── validation.ts       email, password, name and code checks
│   ├── components/         AuthLayout, GoogleButton
│   └── screens/            LoginScreen, SignUpScreen, ForgotPasswordScreen,
│                           EnterCodeScreen (6-digit code from the email)
├── onboarding/
│   ├── screens/            SplashScreen, RoleSelectScreen (Child mode or two phones),
│   │                       WhoAreYouScreen (parent or child)
│   ├── components/         RoleCard
│   └── illustrations/      the pictures on the cards
├── family/                 the parent's children: requests, live updates, saved copy
├── pairing/                linking a child's phone to a parent with a code
├── reports/                today and the 7-day history
├── native/                 interface to the Kotlin protection module
├── childMode/              a parent's own phone, given to a child
│   ├── ChildModeGate.tsx   stands above the whole app: while a child has the phone,
│   │                       only Child mode's own screens exist
│   ├── ChildModeNavigator.tsx  those screens, with their own navigation
│   ├── sharedPhone.ts      registering this phone, logging out
│   ├── startChild.ts       starting, and what is in the way
│   ├── passwordStop.ts     stopping with the account password
│   ├── allowedApps.ts      the apps chosen for each child, on this phone
│   ├── screens/            before: GivePhone, SetPin, RecoveryCode, AllowedApps,
│   │                       NoLimits; during: ChildModeOn, EnterPin, ForgotPin;
│   │                       after: Summary, ChildModeHistory
│   └── components/         PinPad, WaitCard, PhoneSetup, PhoneSplit, SessionCard, ...
├── protection/             protection status, settings shortcuts, setup steps and
│                           disclosures.ts (what the consent screens say)
├── parent/
│   ├── screens/            tabs: ParentHomeScreen, ReportsScreen, AlertsScreen,
│   │                       SettingsScreen; also AddChildScreen (QR),
│   │                       ChildDetailScreen, LimitsScreen, InfoScreen
│   ├── components/         ChildSwitcher, WeekChart, AlertCard, LinkPhoneCard, ...
│   ├── FamilyProvider.tsx  the parent's children and which one is selected
│   ├── describePresence.ts "Online", "Last seen 3 h ago", ...
│   └── childAlerts.ts      warnings shown to the parent
├── child/
│   ├── screens/            ChildHomeScreen (link / linked), ScanCodeScreen,
│   │                       ConsentScreen (explains a setup step, asks to agree)
│   └── components/         ProtectionSetup, QrScanner
└── shared/
    ├── components/         HeroScreen, PastelCard, Icon, buttons, TextField, ...
    ├── hooks/              useNow (a clock for "last seen" and countdowns)
    ├── state/              RoleProvider (parent / child choice)
    ├── storage/            roleStorage
    └── types/              UserRole
__tests__/                  Jest tests
test-utils/                 test helpers (renderApp, fake Supabase)
android/                    native Android project
└── app/src/main/java/com/sensoryguard/protection/
    ├── ShortsAccessibilityService.kt  notices Shorts, covers them, enforces limits
    ├── ShortCounter.kt                decides when a new Short starts (counting)
    ├── OverlayController.kt           the black cover
    ├── ShortsBook.kt                  where Shorts are counted, and with which limits
    ├── ScreenTime.kt                  screen time per app from usage events
    ├── CloudReporter.kt               reports to the parent in the background
    ├── DeviceSession.kt               the child phone's own anonymous sign-in
    ├── SupabaseApi.kt                 requests to Supabase
    ├── UninstallGuard.kt              uninstall protection (device admin)
    ├── ProtectionStore.kt             link, controls and counts on the phone
    ├── ProtectionModule.kt            the bridge to the JavaScript side
    └── childmode/                     a parent's own phone, given to a child
        ├── ChildMode.kt               start, stop, saving, what the parent is told
        ├── ChildModeState.kt          sessions, counts, limits and batches (rules only)
        ├── ChildModeJson.kt           the state as text, to save it
        ├── ChildModeLock.kt           PIN, recovery code and wrong tries on the phone
        ├── Secrets.kt, TryLimit.kt    hashes and waiting times (rules only)
        ├── DailyUse.kt, DayParts.kt   use per day, limits, splitting at midnight
        ├── SyncMessages.kt            what is sent to the database and what it answers
        ├── InstalledApps.kt           asks Android which app does what
        ├── AppRules.kt                which apps are open, allowed or locked (rules only)
        ├── WindowWatcher.kt           reads the windows on the screen
        └── WindowRules.kt             what to cover (rules only)
```

## How the app decides what to show

| Situation                | Screen                                                                                        |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| Loading (at least 1.5 s) | Splash                                                                                        |
| A child has this phone   | Child mode is on → Enter PIN → Forgot PIN; then the summary. Nothing else                     |
| No role chosen           | Role select → Which one are you?                                                              |
| Child                    | Child home (link to parent, or setup and today) → Scan code                                   |
| Parent, logged out       | Login → Sign up / Forgot password → Enter code                                                |
| Parent, logged in        | Tabs: Home, Reports, Alerts, Settings → Add child, Limits, Child details, Give phone to child |

Logging in, logging out or changing the role switches screens automatically.

## Design

Use the colours, text styles and spacing in `src/theme` instead of raw values.
The font is Figtree (SIL Open Font License), in `android/app/src/main/assets/fonts`.
Each weight is its own font family, so use `fonts.bold` and not `fontWeight`.

## Supabase setup

Parent accounts are in Supabase. `src/backend/supabase.ts` holds the project URL
and the publishable key. Both are public; the secret key must never be in the app.
Dashboard settings the app depends on (Authentication):

- Email: on, confirm email on, minimum password length 8, email OTP length **6**.
- Google: on, with the web client ID from `src/config/google.ts`.
- Anonymous sign-ins: on (used by child phones and by Child mode).
- Custom SMTP, and `{{ .Token }}` in the "Confirm sign up" and "Reset password"
  email templates, because the app asks for the code and not a link.

The database itself is described in `../backend/README.md`.

### How the two phones stay in touch

- **Parent:** `FamilyStore` shows the copy saved on the phone at once, then reads
  the whole family again: on opening, when the database announces a
  change, and every minute while the app is open. In the background it is silent.
- **Child:** `CloudReporter.kt` calls one database function (`sync_device`) about
  once a minute. It sends the status, new Shorts counts and screen time, and gets
  the parent's controls back. Counts wait on the phone while there is no internet
  and are never added twice.
- **Child mode:** the same service on the parent's phone calls `sync_shared_phone`
  while a child has it, and after that until everything is sent. It has its own
  anonymous sign-in and never the parent's. Otherwise it is silent.

## Google sign-in

It only works for builds signed with a key whose SHA-1 is on an Android OAuth
client (package `com.sensoryguard`) in the Google Cloud project that
`src/config/google.ts` belongs to. The debug key (`android/app/debug.keystore`) has
`5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`.

## Release key

Without a key of your own, the release APK is signed with the debug key. That key
is public, so it is only for testing. For real users, put a private key next to
`android/keystore.properties` (neither goes in Git; keep a backup of both):

```
storeFile=release.keystore
storePassword=...
keyAlias=...
keyPassword=...
```

Then add the key's SHA-1 for Google sign-in, as above.

## Linking and setting up a child's phone

1. Parent phone: Add child → enter a name → a QR code and a 6-character code appear (valid 10 minutes).
2. Child phone: choose "Supervise other devices", then "I'm a child" → Scan QR code (or type the code).
3. Child phone: finish the three setup steps:

   - **Turn on protection** (Accessibility → SensoryGuard protection)
   - **Allow screen time** (Usage access → SensoryGuard)
   - **Turn on uninstall protection** (device admin)

   On Android 13 and newer, an app installed from an APK first needs
   App info → ⋮ → "Allow restricted settings". The app explains this.

4. The parent's phone shows the child as online, with today's Shorts and screen time.

Calls, messages and Settings always stay usable when the screen time limit is reached.

To uninstall SensoryGuard from a child's phone, first turn off
Settings → Security → Device admin apps → SensoryGuard uninstall protection.

## Child mode on the parent's phone

1. Home: Give phone to child. The first time it needs internet, and it asks for
   what is missing: a PIN, a recovery code, Accessibility and Usage access.
2. Choose the child and the allowed apps, then Start Child mode. This also works
   without internet.
3. To take the phone back: open SensoryGuard → I'm the parent → PIN. The recovery
   code or the account password also work. All three share the wait after 5 wrong
   tries.

Around it, on the parent's phone:

- **Quick settings button** (Settings → Add quick settings button): opens "Give
  phone to child", or "Child mode is on". It never starts or stops anything.
- **Notification** "Child mode is on": quiet and optional.
- **"Is Ali still using this phone?"** is asked when the phone is unlocked after
  15 minutes or more, or after a restart. It waits for calls and alarms.
- **Warnings** in Home, Alerts and the history when protection is off, or when a
  running session has not reported for 15 minutes.

The daily limits count the child's own phone and Child mode together. It needs
`20261231000006_child_mode.sql` in the database; without it, everything else works
and the app says that Child mode cannot start yet.

## Troubleshooting on Windows

- **"Filename longer than 260 characters"** during the build: enable long paths. Run PowerShell as administrator:
  `New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name "LongPathsEnabled" -Value 1 -PropertyType DWORD -Force`
  then restart. If it still fails, move the project to a short path without spaces, such as `D:\SG`.
- **"ninja: manifest 'build.ninja' still dirty"**: the project path is too long or has spaces. Use a short path such as `D:\SG`.
- **"detected dubious ownership"** from Git: run `git config --global --add safe.directory D:/SG`.
- **Build errors after changing native libraries:** `cd android && gradlew clean`, then build again.
- **App shows a red error screen:** make sure `npm start` is running and the phone is on USB.
- **Google sign-in "isn't available right now":** the SHA-1 of the key that signed the app
  is missing in Google Cloud. See "Google sign-in" above.
- **Changed native libraries:** stop Metro and rebuild with `npm run android`.
  Reloading JavaScript is not enough.
- **The old app icon still shows after an update:** the phone's launcher keeps old icons.
  Restart the phone, or uninstall the old app first.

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
├── navigation/             RootNavigator, route types
├── theme/                  colors, spacing, typography (white + blue)
├── onboarding/
│   ├── screens/            SplashScreen, RoleSelectScreen
│   ├── components/         RoleCard
│   └── illustrations/      ParentsIllustration, ChildIllustration
├── parent/screens/         ParentHomeScreen (placeholder)
├── child/screens/          ChildHomeScreen (placeholder)
└── shared/
    ├── components/         PrimaryButton, SecondaryButton, ScreenContainer, Logo
    ├── storage/            roleStorage (saves parent/child choice)
    └── types/              UserRole
__tests__/                  Jest tests
android/                    native Android project (Kotlin goes here later)
```

## How the app starts

1. Splash screen shows the logo for 1.5 seconds and reads the saved role.
2. No saved role → role selection. Saved role → that mode's home screen.
3. In development builds, the home screens have a "Change role (dev only)" button.

## Troubleshooting on Windows

- **"Filename longer than 260 characters"** during the build: enable long paths. Run PowerShell as administrator:
  `New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name "LongPathsEnabled" -Value 1 -PropertyType DWORD -Force`
  then restart. If it still fails, move the project to a short path without spaces, such as `D:\FYP\SensoryGuard`.
- **Build errors after changing native libraries:** `cd android && gradlew clean`, then `npm run android` again.
- **App shows a red error screen:** make sure `npm start` is running and the phone is on USB.

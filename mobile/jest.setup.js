/* global jest */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

/** Fake Google Sign-In: always picks a test account unless told otherwise. */
jest.mock('@react-native-google-signin/google-signin', () => {
  const { Pressable, Text } = require('react-native');
  const mockReact = require('react');

  const GoogleSigninButton = ({ onPress, disabled }) =>
    mockReact.createElement(
      Pressable,
      {
        onPress,
        disabled,
        testID: 'google-signin-native',
        accessibilityRole: 'button',
      },
      mockReact.createElement(Text, null, 'Sign in with Google'),
    );
  GoogleSigninButton.Size = { Icon: 2, Standard: 0, Wide: 1 };
  GoogleSigninButton.Color = { Dark: 'dark', Light: 'light' };

  return {
    GoogleSignin: {
      configure: jest.fn(),
      hasPlayServices: jest.fn(async () => true),
      signIn: jest.fn(async () => ({
        type: 'success',
        data: {
          idToken: 'mock-id-token',
          user: { email: 'google.user@gmail.com' },
        },
      })),
      signOut: jest.fn(async () => null),
    },
    GoogleSigninButton,
    isSuccessResponse: response => response.type === 'success',
    statusCodes: {
      SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
      IN_PROGRESS: 'IN_PROGRESS',
      PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
      SIGN_IN_REQUIRED: 'SIGN_IN_REQUIRED',
    },
  };
});

jest.mock('react-native-keyboard-controller', () =>
  require('react-native-keyboard-controller/jest'),
);

/**
 * Fake live connection to the database: tests announce changes with
 * __mock.announce(). Requests go to the fake server in test-utils.
 */
jest.mock('./src/backend/liveUpdates', () => {
  const mockListeners = new Set();
  return {
    listenToChannel: jest.fn((topic, event, listener) => {
      mockListeners.add(listener);
      return () => mockListeners.delete(listener);
    }),
    __mock: {
      announce: () => mockListeners.forEach(({ onMessage }) => onMessage()),
      reconnect: () =>
        mockListeners.forEach(({ onConnected }) => onConnected()),
      listeners: () => mockListeners.size,
      reset: () => mockListeners.clear(),
    },
  };
});

/** Fake QR code: renders the encoded value as an accessibility label. */
jest.mock('react-native-qrcode-svg', () => {
  const { View } = require('react-native');
  const mockReact = require('react');
  return ({ value, testID }) =>
    mockReact.createElement(View, { testID, accessibilityLabel: value });
});

/**
 * Fake camera: permission granted and a rear camera present, unless a test
 * makes useCameraDevice return undefined (no camera).
 */
jest.mock('react-native-vision-camera', () => {
  const { View } = require('react-native');
  const mockReact = require('react');
  return {
    useCameraPermission: jest.fn(() => ({
      status: 'authorized',
      hasPermission: true,
      canRequestPermission: false,
      requestPermission: jest.fn(async () => true),
    })),
    useCameraDevice: jest.fn(() => ({ id: 'back-camera', position: 'back' })),
    Camera: () => mockReact.createElement(View, { testID: 'mock-camera' }),
  };
});

/** Fake scanner output: tests call __scan([...values]) to simulate QR codes. */
jest.mock('react-native-vision-camera-barcode-scanner', () => {
  const mockScanner = { onBarcodeScanned: null };
  return {
    useBarcodeScannerOutput: options => {
      mockScanner.onBarcodeScanned = options.onBarcodeScanned;
      return { type: 'mock-barcode-output' };
    },
    __scan(values) {
      mockScanner.onBarcodeScanned?.(values.map(rawValue => ({ rawValue })));
    },
  };
});

/**
 * Fake native protection module (the real one is Kotlin, Android only).
 * Tests change what the "phone" reports with __mock.set().
 */
jest.mock('./src/native/NativeProtection', () => {
  const initial = {
    accessibilityEnabled: false,
    uninstallProtectionEnabled: false,
    usageAccessEnabled: false,
    screenTimeTodayMs: 0,
    screenTimeLimitMinutes: 0,
    demoMode: false,
    dailyLimit: 0,
    seenToday: 0,
    hiddenToday: 0,
    seenOnOtherPhones: 0,
    screenTimeOnOtherPhonesMs: 0,
    lastShortAtMs: 0,
    debugInfo: '',
  };
  const mockStatus = { ...initial };
  const unlinked = { status: 'unlinked', childId: '', childName: '' };
  const mockPhone = { link: unlinked, codes: {}, offline: false };
  const childModeOff = {
    running: false,
    registered: false,
    parentId: '',
    phoneId: '',
    children: [],
    pinSet: false,
    recoveryCodeSet: false,
    accessibilityEnabled: false,
    usageAccessEnabled: false,
    serviceRunning: false,
    accessibilityShortcut: 'off',
    notificationAllowed: true,
    quickSettingsButton: 'not_added',
    allowedApps: [],
    seenToday: 0,
    screenTimeTodayMs: 0,
    waitMs: 0,
    triesLeft: 5,
    unsentSessions: 0,
    dataLost: false,
    sessions: [],
  };
  const mockChildMode = { ...childModeOff };
  const mockListeners = new Set();
  // Which screen quick settings, the notification or the question asks for.
  const mockOpen = { screen: '', listeners: new Set() };
  const setChildMode = partial => {
    Object.assign(mockChildMode, partial);
    mockListeners.forEach(listener => listener());
  };
  // The lock of child mode, as in ChildModeLock.kt: one wait for all ways.
  const initialLock = {
    pin: null,
    code: null,
    wrongTries: 0,
    token: '',
    apps: [],
    unreadable: false,
  };
  const mockLock = { ...initialLock };
  const answerOf = (status, more = {}) => ({
    status,
    waitMs: mockChildMode.waitMs,
    triesLeft: mockChildMode.triesLeft,
    token: '',
    ...more,
  });
  const countTry = () => {
    mockLock.wrongTries += 1;
    mockChildMode.triesLeft = 5 - (mockLock.wrongTries % 5);
    mockChildMode.waitMs = mockLock.wrongTries % 5 === 0 ? 60000 : 0;
  };
  const takeBackTries = () => {
    mockLock.wrongTries = 0;
    mockChildMode.triesLeft = 5;
    mockChildMode.waitMs = 0;
  };
  const attempt = (right, onRight) => {
    if (mockChildMode.waitMs > 0) {
      return answerOf('wait');
    }
    if (!right) {
      countTry();
      return answerOf('wrong');
    }
    takeBackTries();
    return onRight();
  };
  const stopChildMode = endedBy => {
    if (endedBy !== 'pin') {
      Object.assign(mockLock, { pin: null, code: null });
      Object.assign(mockChildMode, { pinSet: false, recoveryCodeSet: false });
    }
    const [session] = mockChildMode.sessions;
    setChildMode({
      running: false,
      sessions: session ? [{ ...session, endedAtMs: Date.now(), endedBy }] : [],
    });
    return answerOf('stopped');
  };
  const ifRunning = answer =>
    mockChildMode.running ? answer() : answerOf('not_running');
  const ifOnline = answer => {
    if (mockPhone.offline) {
      throw new Error('no_answer');
    }
    return answer();
  };
  return {
    __esModule: true,
    default: {
      getStatus: jest.fn(async () => ({ ...mockStatus })),
      openAccessibilitySettings: jest.fn(),
      openAppSettings: jest.fn(),
      openUsageAccessSettings: jest.fn(),
      enableUninstallProtection: jest.fn(),
      getLink: jest.fn(async () => mockPhone.link),
      syncNow: jest.fn(async () => ifOnline(() => mockPhone.link)),
      linkPhone: jest.fn(async code =>
        ifOnline(() => {
          const answer = mockPhone.codes[code] ?? 'not_found';
          if (typeof answer === 'string') {
            return { ...unlinked, status: answer };
          }
          mockPhone.link = { status: 'linked', ...answer };
          return mockPhone.link;
        }),
      ),
      onChildModeChanged: jest.fn(listener => {
        mockListeners.add(listener);
        return { remove: () => mockListeners.delete(listener) };
      }),
      getChildMode: jest.fn(async () => ({ ...mockChildMode })),
      onOpenRequest: jest.fn(listener => {
        mockOpen.listeners.add(listener);
        return { remove: () => mockOpen.listeners.delete(listener) };
      }),
      takeOpenRequest: jest.fn(() => {
        const { screen } = mockOpen;
        mockOpen.screen = '';
        return screen;
      }),
      addQuickSettingsButton: jest.fn(async () => {
        setChildMode({ quickSettingsButton: 'added' });
        return true;
      }),
      openNotificationSettings: jest.fn(),
      registerSharedPhone: jest.fn(async (code, parentId) =>
        ifOnline(() => {
          if (mockPhone.link.status === 'linked') {
            return 'already_linked';
          }
          setChildMode({
            registered: true,
            parentId,
            phoneId: 'shared-phone-1',
          });
          return 'registered';
        }),
      ),
      endSharing: jest.fn(async () => {
        if (mockChildMode.running) {
          return { status: 'child_mode_running', phoneId: '' };
        }
        const phoneId = mockChildMode.registered ? 'shared-phone-1' : '';
        setChildMode(childModeOff);
        Object.assign(mockLock, initialLock);
        return { status: 'ended', phoneId };
      }),
      isChildModeOn: jest.fn(() => {
        if (mockLock.unreadable) {
          throw new Error('unreadable');
        }
        return mockChildMode.running;
      }),
      getInstalledApps: jest.fn(async () => mockLock.apps),
      refreshSharedPhone: jest.fn(async () =>
        ifOnline(() => ({ ...mockChildMode })),
      ),
      setScreenshotsBlocked: jest.fn(),
      setChildModePin: jest.fn(async pin => {
        mockLock.pin = pin;
        setChildMode({ pinSet: true });
        return 'saved';
      }),
      createRecoveryCode: jest.fn(async () => {
        mockLock.code = 'K7PM4QXT9HRW';
        setChildMode({ recoveryCodeSet: true });
        return mockLock.code;
      }),
      checkChildModePin: jest.fn(async pin =>
        attempt(pin === mockLock.pin, () => answerOf('correct')),
      ),
      startChildMode: jest.fn(async (childId, apps) => {
        const child = mockChildMode.children.find(({ id }) => id === childId);
        if (!child) {
          return 'unknown_child';
        }
        setChildMode({
          running: true,
          allowedApps: apps,
          sessions: [
            {
              id: 'session-1',
              childId,
              childName: child.name,
              startedAtMs: Date.now(),
              endedAtMs: 0,
              endedBy: '',
              seen: 0,
              hidden: 0,
              screenTimeMs: 0,
              apps: [],
              gaps: [],
              sent: false,
            },
          ],
        });
        return 'started';
      }),
      stopWithPin: jest.fn(async pin =>
        ifRunning(() =>
          attempt(pin === mockLock.pin, () => stopChildMode('pin')),
        ),
      ),
      stopWithRecoveryCode: jest.fn(async code =>
        ifRunning(() =>
          attempt(code === mockLock.code, () => stopChildMode('recovery_code')),
        ),
      ),
      beginPasswordTry: jest.fn(async () =>
        ifRunning(() => {
          if (mockChildMode.waitMs > 0) {
            return answerOf('wait');
          }
          countTry();
          mockLock.token = `try-${mockLock.wrongTries}`;
          return answerOf('ready', { waitMs: 0, token: mockLock.token });
        }),
      ),
      finishPasswordTry: jest.fn(async (token, result) =>
        ifRunning(() => {
          const known = token !== '' && token === mockLock.token;
          mockLock.token = '';
          if (known && result === 'correct') {
            takeBackTries();
            return stopChildMode('password');
          }
          if (known && result === 'no_answer') {
            takeBackTries();
            return answerOf('no_answer');
          }
          return answerOf('wrong');
        }),
      ),
    },
    __mock: {
      set(partial) {
        Object.assign(mockStatus, partial);
      },
      /** What a code does: a child to link to, or a problem like "used". */
      setCode(code, answer) {
        mockPhone.codes[code] = answer;
      },
      setLink(child) {
        mockPhone.link = child ? { status: 'linked', ...child } : unlinked;
      },
      setOffline(offline) {
        mockPhone.offline = offline;
      },
      setChildMode,
      /** As OpenRequest.kt: kept until the app takes it. */
      requestOpen(screen) {
        mockOpen.screen = screen;
        mockOpen.listeners.forEach(listener => listener());
      },
      /** What child mode's lock knows: pin, code, apps, unreadable. */
      setLock(partial) {
        Object.assign(mockLock, partial);
      },
      reset() {
        mockListeners.clear();
        mockOpen.listeners.clear();
        mockOpen.screen = '';
        Object.assign(mockLock, initialLock);
        Object.assign(mockChildMode, childModeOff);
        Object.assign(mockStatus, initial);
        Object.assign(mockPhone, {
          link: unlinked,
          codes: {},
          offline: false,
        });
      },
    },
  };
});

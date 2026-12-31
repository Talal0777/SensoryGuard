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
    lastShortAtMs: 0,
    debugInfo: '',
  };
  const mockStatus = { ...initial };
  const unlinked = { status: 'unlinked', childId: '', childName: '' };
  const mockPhone = { link: unlinked, codes: {}, offline: false };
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
      reset() {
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

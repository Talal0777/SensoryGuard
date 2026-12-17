/* global jest */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

/**
 * Fake Firebase Auth. Keeps one signed-in user in memory and notifies
 * listeners like the real SDK. Tests can control it through __mock.
 */
jest.mock('@react-native-firebase/auth', () => {
  const mockState = {
    user: null,
    listeners: new Set(),
    nextError: null,
    password: 'correct-password',
  };
  const mockAuth = {
    get currentUser() {
      return mockState.user;
    },
  };
  const notify = () => mockState.listeners.forEach(cb => cb(mockState.user));
  const failIfQueued = () => {
    if (mockState.nextError) {
      const error = mockState.nextError;
      mockState.nextError = null;
      throw error;
    }
  };
  const makeUser = (email, displayName = null, providerId = 'password') => ({
    uid: `uid-${email}`,
    email,
    displayName,
    isAnonymous: false,
    providerData: [{ providerId }],
  });

  return {
    getAuth: jest.fn(() => mockAuth),
    onAuthStateChanged: jest.fn((_auth, callback) => {
      mockState.listeners.add(callback);
      callback(mockState.user);
      return () => mockState.listeners.delete(callback);
    }),
    signInWithEmailAndPassword: jest.fn(async (_auth, email) => {
      failIfQueued();
      mockState.user = makeUser(email);
      notify();
      return { user: mockState.user };
    }),
    createUserWithEmailAndPassword: jest.fn(async (_auth, email) => {
      failIfQueued();
      mockState.user = makeUser(email);
      notify();
      return { user: mockState.user };
    }),
    updateProfile: jest.fn(async (user, profile) => {
      user.displayName = profile.displayName ?? null;
    }),
    sendPasswordResetEmail: jest.fn(async () => {
      failIfQueued();
    }),
    signInWithCredential: jest.fn(async () => {
      failIfQueued();
      mockState.user = makeUser(
        'google.user@gmail.com',
        'Google User',
        'google.com',
      );
      notify();
      return { user: mockState.user };
    }),
    signInAnonymously: jest.fn(async () => {
      failIfQueued();
      mockState.user = {
        uid: 'device-uid',
        email: null,
        displayName: null,
        isAnonymous: true,
      };
      notify();
      return { user: mockState.user };
    }),
    signOut: jest.fn(async () => {
      mockState.user = null;
      notify();
    }),
    reauthenticateWithCredential: jest.fn(async (_user, credential) => {
      failIfQueued();
      if (
        credential.providerId === 'password' &&
        credential.password !== mockState.password
      ) {
        throw Object.assign(new Error('auth/invalid-credential'), {
          code: 'auth/invalid-credential',
        });
      }
      return { user: mockState.user };
    }),
    deleteUser: jest.fn(async () => {
      failIfQueued();
      mockState.user = null;
      notify();
    }),
    GoogleAuthProvider: {
      credential: jest.fn(idToken => ({ providerId: 'google.com', idToken })),
    },
    EmailAuthProvider: {
      credential: jest.fn((email, password) => ({
        providerId: 'password',
        email,
        password,
      })),
    },
    __mock: {
      reset() {
        mockState.user = null;
        mockState.listeners.clear();
        mockState.nextError = null;
      },
      setUser(email, displayName, providerId) {
        mockState.user = email
          ? makeUser(email, displayName, providerId)
          : null;
        notify();
      },
      /** The password that reauthentication accepts. */
      password: () => mockState.password,
      failNextCall(code) {
        mockState.nextError = Object.assign(new Error(code), { code });
      },
    },
  };
});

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
 * Fake Firestore kept in memory. Supports the calls the app makes:
 * doc, collection, query/orderBy, getDoc, getDocs, setDoc, updateDoc, deleteDoc,
 * writeBatch (set/update/delete) and onSnapshot.
 * Tests use __mock to seed data, read it back, or make the next write fail.
 */
jest.mock('@react-native-firebase/firestore', () => {
  class Timestamp {
    constructor(ms) {
      this.ms = ms;
    }
    static fromMillis(ms) {
      return new Timestamp(ms);
    }
    static now() {
      return new Timestamp(Date.now());
    }
    toMillis() {
      return this.ms;
    }
  }
  const SERVER_TIMESTAMP = { __serverTimestamp: true };
  const mockStore = new Map();
  const mockListeners = new Set();
  const mockFailures = { nextCommit: null };
  let mockAutoId = 0;

  const db = { __fake: true };
  const join = segments => segments.join('/');
  const parentPath = path => path.split('/').slice(0, -1).join('/');

  const resolve = data => {
    const out = {};
    Object.keys(data).forEach(key => {
      out[key] = data[key] === SERVER_TIMESTAMP ? Timestamp.now() : data[key];
    });
    return out;
  };

  const docSnapshot = path => {
    const data = mockStore.get(path);
    return {
      id: path.split('/').pop(),
      exists: () => data !== undefined,
      data: () => (data ? { ...data } : undefined),
    };
  };

  const querySnapshot = (collectionPath, sort) => {
    let docs = [...mockStore.keys()]
      .filter(path => parentPath(path) === collectionPath)
      .map(docSnapshot);
    if (sort) {
      docs = docs.sort((a, b) => {
        const av = a.data()[sort.field];
        const bv = b.data()[sort.field];
        const an = av && av.toMillis ? av.toMillis() : 0;
        const bn = bv && bv.toMillis ? bv.toMillis() : 0;
        return sort.dir === 'desc' ? bn - an : an - bn;
      });
    }
    return { docs, size: docs.length, empty: docs.length === 0 };
  };

  const notifyAll = () => mockListeners.forEach(listener => listener());

  const applyWrite = write => {
    if (write.type === 'set') {
      const base = write.merge ? mockStore.get(write.ref.path) || {} : {};
      mockStore.set(write.ref.path, { ...base, ...resolve(write.data) });
    } else if (write.type === 'update') {
      const current = mockStore.get(write.ref.path);
      if (!current) {
        throw Object.assign(new Error('not-found'), {
          code: 'firestore/not-found',
        });
      }
      mockStore.set(write.ref.path, { ...current, ...resolve(write.data) });
    } else if (write.type === 'delete') {
      mockStore.delete(write.ref.path);
    }
  };

  const commitWrites = async writes => {
    if (mockFailures.nextCommit) {
      const code = mockFailures.nextCommit;
      mockFailures.nextCommit = null;
      throw Object.assign(new Error(code), { code });
    }
    // Like Firestore, a batch is all-or-nothing: check before applying.
    const exists = new Set(mockStore.keys());
    writes.forEach(write => {
      if (write.type === 'update' && !exists.has(write.ref.path)) {
        throw Object.assign(new Error('not-found'), {
          code: 'firestore/not-found',
        });
      }
      if (write.type === 'set') {
        exists.add(write.ref.path);
      } else if (write.type === 'delete') {
        exists.delete(write.ref.path);
      }
    });
    writes.forEach(applyWrite);
    notifyAll();
  };

  return {
    Timestamp,
    getFirestore: jest.fn(() => db),
    serverTimestamp: jest.fn(() => SERVER_TIMESTAMP),
    collection: jest.fn((_db, ...segments) => ({
      type: 'collection',
      path: join(segments),
    })),
    doc: jest.fn((first, ...segments) => {
      if (first && first.type === 'collection') {
        mockAutoId += 1;
        const id = `auto-${mockAutoId}`;
        return { type: 'doc', path: `${first.path}/${id}`, id };
      }
      const path = join(segments);
      return { type: 'doc', path, id: segments[segments.length - 1] };
    }),
    orderBy: jest.fn((field, dir = 'asc') => ({ field, dir })),
    query: jest.fn((collectionRef, sort) => ({
      type: 'query',
      path: collectionRef.path,
      sort,
    })),
    getDoc: jest.fn(async ref => docSnapshot(ref.path)),
    getDocs: jest.fn(async target => querySnapshot(target.path, target.sort)),
    setDoc: jest.fn(async (ref, data, options = {}) =>
      commitWrites([{ type: 'set', ref, data, merge: !!options.merge }]),
    ),
    updateDoc: jest.fn(async (ref, data) =>
      commitWrites([{ type: 'update', ref, data }]),
    ),
    deleteDoc: jest.fn(async ref => commitWrites([{ type: 'delete', ref }])),
    writeBatch: jest.fn(() => {
      const writes = [];
      return {
        set(ref, data, options = {}) {
          writes.push({ type: 'set', ref, data, merge: !!options.merge });
        },
        update(ref, data) {
          writes.push({ type: 'update', ref, data });
        },
        delete(ref) {
          writes.push({ type: 'delete', ref });
        },
        commit: () => commitWrites(writes),
      };
    }),
    onSnapshot: jest.fn((target, next) => {
      const emit = () =>
        next(
          target.type === 'doc'
            ? docSnapshot(target.path)
            : querySnapshot(target.path, target.sort),
        );
      mockListeners.add(emit);
      emit();
      return () => mockListeners.delete(emit);
    }),
    __mock: {
      reset() {
        mockStore.clear();
        mockListeners.clear();
        mockFailures.nextCommit = null;
        mockAutoId = 0;
      },
      seed(path, data) {
        mockStore.set(path, data);
        notifyAll();
      },
      get(path) {
        return mockStore.get(path);
      },
      paths() {
        return [...mockStore.keys()];
      },
      failNextCommit(code) {
        mockFailures.nextCommit = code;
      },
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
  return {
    __esModule: true,
    default: {
      getStatus: jest.fn(async () => ({ ...mockStatus })),
      openAccessibilitySettings: jest.fn(),
      openAppSettings: jest.fn(),
      openUsageAccessSettings: jest.fn(),
      enableUninstallProtection: jest.fn(),
      setLink: jest.fn(),
      sendHeartbeat: jest.fn(),
    },
    __mock: {
      set(partial) {
        Object.assign(mockStatus, partial);
      },
      reset() {
        Object.assign(mockStatus, initial);
      },
    },
  };
});

import { act, fireEvent, screen } from '@testing-library/react-native';
import { PAIRING_CODE_TTL_MS } from '../src/pairing/pairingCode';
import {
  firestoreMock,
  renderApp,
  resetAppState,
  scanQr,
  timestampIn,
} from '../test-utils/helpers';

const PARENT = { email: 'ayesha@example.com', displayName: 'Ayesha Khan' };
const PARENT_UID = `uid-${PARENT.email}`;

beforeEach(async () => {
  jest.useFakeTimers();
  await resetAppState();
});

afterEach(() => {
  jest.useRealTimers();
});

async function type(testID: string, text: string) {
  await fireEvent.changeText(screen.getByTestId(testID), text);
}

/** Puts a waiting child and a code in the fake database, as a parent would. */
async function seedCode({
  code = 'ABC234',
  expiresInMs = PAIRING_CODE_TTL_MS,
  used = false,
} = {}) {
  await act(async () => {
    seedCodeNow(code, expiresInMs, used);
  });
}

function seedCodeNow(code: string, expiresInMs: number, used: boolean) {
  firestoreMock.seed(`families/${PARENT_UID}/children/child-1`, {
    name: 'Ali',
    status: 'waiting',
    deviceId: null,
    deviceModel: null,
    createdAt: timestampIn(0),
    pairedAt: null,
  });
  firestoreMock.seed(`pairingCodes/${code}`, {
    familyId: PARENT_UID,
    childId: 'child-1',
    childName: 'Ali',
    used,
    createdAt: timestampIn(0),
    expiresAt: timestampIn(expiresInMs),
  });
}

function issuedCode(): string {
  const path = firestoreMock.paths().find(p => p.startsWith('pairingCodes/'));
  return path!.split('/')[1];
}

describe('parent: adding a child', () => {
  beforeEach(async () => {
    await renderApp({ role: 'parent', user: PARENT });
  });

  test('shows an empty list at first', async () => {
    expect(await screen.findByTestId('children-empty')).toBeOnTheScreen();
  });

  test('asks for a name first', async () => {
    await fireEvent.press(screen.getByTestId('add-child-button'));
    await fireEvent.press(await screen.findByTestId('create-code-button'));
    expect(screen.getByText('Enter your name.')).toBeOnTheScreen();
  });

  test('creates the child and shows a QR code with a 6-character code', async () => {
    await fireEvent.press(screen.getByTestId('add-child-button'));
    await type('child-name-input', 'Ali');
    await fireEvent.press(screen.getByTestId('create-code-button'));

    expect(await screen.findByTestId('add-child-code')).toBeOnTheScreen();
    const code = issuedCode();
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    expect(screen.getByTestId('pairing-code')).toHaveTextContent(
      `${code.slice(0, 3)} ${code.slice(3)}`,
    );
    expect(screen.getByTestId('pairing-qr')).toHaveProp(
      'accessibilityLabel',
      `sensoryguard://pair?code=${code}`,
    );
    expect(screen.getByTestId('code-countdown')).toHaveTextContent(
      'Expires in 10:00',
    );
    expect(screen.getByTestId('waiting-for-child')).toBeOnTheScreen();

    const codeDoc = firestoreMock.get(`pairingCodes/${code}`);
    expect(codeDoc).toMatchObject({
      familyId: PARENT_UID,
      childName: 'Ali',
      used: false,
    });
    const child = firestoreMock.get(
      `families/${PARENT_UID}/children/${codeDoc!.childId}`,
    );
    expect(child).toMatchObject({
      name: 'Ali',
      status: 'waiting',
      deviceId: null,
    });
  });

  test('shows "linked" the moment the child connects', async () => {
    await fireEvent.press(screen.getByTestId('add-child-button'));
    await type('child-name-input', 'Ali');
    await fireEvent.press(screen.getByTestId('create-code-button'));
    await screen.findByTestId('add-child-code');

    const { childId } = firestoreMock.get(`pairingCodes/${issuedCode()}`)!;
    const childPath = `families/${PARENT_UID}/children/${childId}`;
    await act(async () => {
      firestoreMock.seed(childPath, {
        ...firestoreMock.get(childPath),
        status: 'connected',
        deviceId: 'device-uid',
        deviceModel: 'Xiaomi Redmi 12',
      });
    });

    expect(await screen.findByText("Ali's phone is linked")).toBeOnTheScreen();
    expect(screen.getByText(/Xiaomi Redmi 12/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('add-child-done'));
    expect(await screen.findByText('Connected')).toBeOnTheScreen();
  });

  test('the code expires after 10 minutes and can be renewed', async () => {
    await fireEvent.press(screen.getByTestId('add-child-button'));
    await type('child-name-input', 'Ali');
    await fireEvent.press(screen.getByTestId('create-code-button'));
    await screen.findByTestId('add-child-code');
    const firstCode = issuedCode();

    await act(async () => {
      jest.advanceTimersByTime(PAIRING_CODE_TTL_MS + 1000);
    });
    expect(screen.getByTestId('code-expired')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('new-code-button'));
    expect(await screen.findByTestId('code-countdown')).toBeOnTheScreen();
    const codes = firestoreMock
      .paths()
      .filter(p => p.startsWith('pairingCodes/'));
    expect(codes).toHaveLength(2);
    expect(codes).toContain(`pairingCodes/${firstCode}`);
  });

  test('explains when the code cannot be created', async () => {
    // Every attempt (the app retries with new codes) fails, e.g. no internet.
    const { writeBatch } = jest.requireMock('@react-native-firebase/firestore');
    const failingBatch = () => ({
      set: jest.fn(),
      update: jest.fn(),
      commit: jest.fn(async () => {
        throw Object.assign(new Error('offline'), {
          code: 'firestore/unavailable',
        });
      }),
    });
    writeBatch
      .mockImplementationOnce(failingBatch)
      .mockImplementationOnce(failingBatch)
      .mockImplementationOnce(failingBatch);

    await fireEvent.press(screen.getByTestId('add-child-button'));
    await type('child-name-input', 'Ali');
    await fireEvent.press(screen.getByTestId('create-code-button'));

    expect(
      await screen.findByText(/Couldn't create a link code/),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('add-child-name')).toBeOnTheScreen();
  });

  test('a waiting child in the list opens a fresh code', async () => {
    await seedCode();
    expect(await screen.findByText('Waiting to link')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('child-card-child-1'));
    expect(await screen.findByTestId('add-child-code')).toBeOnTheScreen();
    expect(screen.getByText("Link Ali's phone")).toBeOnTheScreen();
  });
});

describe("child's phone: linking", () => {
  beforeEach(async () => {
    await renderApp({ role: 'child' });
    await screen.findByTestId('child-link');
  });

  test('rejects a badly formed code without calling the server', async () => {
    await type('pairing-code-input', 'AB1');
    await fireEvent.press(screen.getByTestId('link-button'));
    expect(
      screen.getByText("Enter the 6-character code from your parent's phone."),
    ).toBeOnTheScreen();
  });

  test('links with a typed code and updates all three documents', async () => {
    await seedCode();
    await type('pairing-code-input', 'abc 234');
    await fireEvent.press(screen.getByTestId('link-button'));

    expect(await screen.findByTestId('child-linked')).toBeOnTheScreen();
    expect(
      screen.getByText("This phone is linked as Ali's phone."),
    ).toBeOnTheScreen();

    expect(firestoreMock.get('pairingCodes/ABC234')).toMatchObject({
      used: true,
      usedBy: 'device-uid',
    });
    expect(firestoreMock.get('devices/device-uid')).toMatchObject({
      familyId: PARENT_UID,
      childId: 'child-1',
      childName: 'Ali',
      pairingCode: 'ABC234',
    });
    expect(
      firestoreMock.get(`families/${PARENT_UID}/children/child-1`),
    ).toMatchObject({ status: 'connected', deviceId: 'device-uid' });
  });

  test('explains an unknown code', async () => {
    await type('pairing-code-input', 'ZZZ999');
    await fireEvent.press(screen.getByTestId('link-button'));
    expect(
      await screen.findByText(
        'That code was not found. Check it and try again.',
      ),
    ).toBeOnTheScreen();
  });

  test('explains an expired code', async () => {
    await seedCode({ expiresInMs: -1000 });
    await type('pairing-code-input', 'ABC234');
    await fireEvent.press(screen.getByTestId('link-button'));
    expect(await screen.findByText(/That code has expired/)).toBeOnTheScreen();
  });

  test('explains a code that was already used', async () => {
    await seedCode({ used: true });
    await type('pairing-code-input', 'ABC234');
    await fireEvent.press(screen.getByTestId('link-button'));
    expect(await screen.findByText(/already been used/)).toBeOnTheScreen();
  });

  test('links by scanning the QR code', async () => {
    await seedCode();
    await fireEvent.press(screen.getByTestId('scan-qr-button'));
    expect(await screen.findByTestId('scan-screen')).toBeOnTheScreen();

    await act(async () => {
      scanQr('https://www.youtube.com/watch?v=xyz');
    });
    expect(screen.getByTestId('scan-hint')).toBeOnTheScreen();

    await act(async () => {
      scanQr('sensoryguard://pair?code=ABC234');
    });
    expect(await screen.findByTestId('child-linked')).toBeOnTheScreen();
    expect(firestoreMock.get('devices/device-uid')).toBeDefined();
  });

  test('a second tap while linking is ignored', async () => {
    await seedCode();
    const firestore = jest.requireMock('@react-native-firebase/firestore');

    // Hold the first link request open until we release it.
    let release!: () => void;
    const gate = new Promise<void>(resolve => {
      release = resolve;
    });
    const realWriteBatch = firestore.writeBatch.getMockImplementation();
    firestore.writeBatch.mockImplementationOnce((db: unknown) => {
      const batch = realWriteBatch(db);
      const commit = batch.commit;
      batch.commit = () => gate.then(commit);
      return batch;
    });

    await type('pairing-code-input', 'ABC234');
    await fireEvent.press(screen.getByTestId('link-button')); // starts linking
    await fireEvent.press(screen.getByTestId('link-button')); // ignored

    await act(async () => {
      release();
    });

    expect(await screen.findByTestId('child-linked')).toBeOnTheScreen();
    expect(firestore.getDoc).toHaveBeenCalledTimes(1);
    expect(firestore.writeBatch).toHaveBeenCalledTimes(1);
  });

  test('waits for the camera, then explains if there is none', async () => {
    const { useCameraDevice } = jest.requireMock('react-native-vision-camera');
    useCameraDevice.mockReturnValue(undefined);
    try {
      await fireEvent.press(screen.getByTestId('scan-qr-button'));
      expect(await screen.findByText('Starting camera…')).toBeOnTheScreen();
      expect(screen.queryByTestId('mock-camera')).toBeNull();

      await act(async () => {
        jest.advanceTimersByTime(4000);
      });
      expect(screen.getByTestId('no-camera')).toBeOnTheScreen();
    } finally {
      useCameraDevice.mockReturnValue({ id: 'back-camera', position: 'back' });
    }
  });

  test('shows the camera once it is available', async () => {
    await fireEvent.press(screen.getByTestId('scan-qr-button'));
    expect(await screen.findByTestId('mock-camera')).toBeOnTheScreen();
  });

  test('stays linked after the app restarts', async () => {
    await seedCode();
    await type('pairing-code-input', 'ABC234');
    await fireEvent.press(screen.getByTestId('link-button'));
    await screen.findByTestId('child-linked');

    await screen.unmount();
    await renderApp();
    expect(await screen.findByTestId('child-linked')).toBeOnTheScreen();
  });
});

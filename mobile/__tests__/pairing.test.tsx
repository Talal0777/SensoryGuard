import { Alert } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { PAIRING_CODE_TTL_MS } from '../src/pairing/pairingCode';
import { LINK_CHECK_MS } from '../src/pairing/usePhoneLink';
import {
  nativeProtection,
  PARENT,
  protectionMock,
  renderApp,
  resetAppState,
  savedChild,
  scanQr,
  seedChild,
  seedDay,
  supabaseMock,
} from '../test-utils/helpers';

const ALI = { childId: 'child-1', childName: 'Ali' };
const CREATE = 'rpc/create_child';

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

async function addAli() {
  await fireEvent.press(await screen.findByTestId('add-first-child-button'));
  await type('child-name-input', 'Ali');
  await fireEvent.press(screen.getByTestId('create-code-button'));
}

const shownCode = () =>
  screen.getByTestId('pairing-qr').props.accessibilityLabel.split('=')[1];

describe('parent: adding a child', () => {
  beforeEach(async () => {
    await renderApp({ role: 'parent', user: PARENT });
  });

  test('shows an empty list at first', async () => {
    expect(await screen.findByTestId('children-empty')).toBeOnTheScreen();
  });

  test('asks for a name first', async () => {
    await fireEvent.press(screen.getByTestId('add-first-child-button'));
    await fireEvent.press(await screen.findByTestId('create-code-button'));
    expect(screen.getByText('Enter your name.')).toBeOnTheScreen();
  });

  test('creates the child and shows a QR code with a 6-character code', async () => {
    await addAli();
    expect(await screen.findByTestId('add-child-code')).toBeOnTheScreen();
    const code = shownCode();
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
    expect(supabaseMock.children()).toMatchObject([
      { name: 'Ali', devices: null },
    ]);
  });

  test('shows "linked" the moment the child connects', async () => {
    await addAli();
    await screen.findByTestId('add-child-code');
    await seedChild({ id: supabaseMock.children()[0].id, createdAgoMs: 0 });

    expect(await screen.findByText("Ali's phone is linked")).toBeOnTheScreen();
    expect(screen.getByText(/Xiaomi Redmi 12/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('add-child-done'));
    expect(await screen.findByText('Online')).toBeOnTheScreen();
  });

  test('notices the linked phone even if the live update is lost', async () => {
    await addAli();
    await screen.findByTestId('add-child-code');
    const [child] = supabaseMock.children();
    supabaseMock.putChild({
      ...child,
      devices: {
        model: 'Phone',
        paired_at: child.created_at,
        last_seen_at: child.created_at,
        protection_on: null,
        protection_changed_at: null,
        uninstall_protection_on: null,
        usage_access_on: null,
      },
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(5000);
    });
    expect(screen.getByTestId('add-child-linked')).toBeOnTheScreen();
  });

  test('the code expires after 10 minutes and can be renewed', async () => {
    await addAli();
    await screen.findByTestId('add-child-code');
    const firstCode = shownCode();

    await act(async () => {
      jest.advanceTimersByTime(PAIRING_CODE_TTL_MS + 1000);
    });
    expect(screen.getByTestId('code-expired')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('new-code-button'));
    expect(await screen.findByTestId('code-countdown')).toBeOnTheScreen();
    expect(shownCode()).not.toBe(firstCode);
    expect(supabaseMock.children()).toHaveLength(1);
  });

  test('explains when the code cannot be created, then works', async () => {
    supabaseMock.failNext(CREATE, 'unexpected_failure', 500);
    await addAli();
    expect(
      await screen.findByText(/Couldn't create a link code/),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('add-child-name')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('create-code-button'));
    expect(await screen.findByTestId('add-child-code')).toBeOnTheScreen();
  });

  test('a lost reply never adds the child twice', async () => {
    supabaseMock.loseReply(CREATE);
    await addAli();
    await screen.findByText(/Couldn't create a link code/);
    expect(supabaseMock.children()).toHaveLength(1);

    // The parent also corrects the name before trying again.
    await type('child-name-input', 'Ali Khan');
    await fireEvent.press(screen.getByTestId('create-code-button'));
    expect(await screen.findByText("Link Ali Khan's phone")).toBeOnTheScreen();
    expect(supabaseMock.children()).toMatchObject([{ name: 'Ali Khan' }]);
  });

  test('says when the account has the most children allowed', async () => {
    supabaseMock.failNext(CREATE, 'too_many_children');
    await addAli();
    expect(
      await screen.findByText(/the most children one account can have/),
    ).toBeOnTheScreen();
  });

  test('a waiting child in the list opens a fresh code', async () => {
    await seedChild({ linked: false });
    expect(await screen.findByText('Waiting to link')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('show-code-button'));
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

  async function tryCode(code: string) {
    await type('pairing-code-input', code);
    await fireEvent.press(screen.getByTestId('link-button'));
  }

  test('links with a typed code', async () => {
    protectionMock.setCode('ABC234', ALI);
    await tryCode('abc 234');
    expect(await screen.findByTestId('child-linked')).toBeOnTheScreen();
    expect(screen.getByText('Hi, Ali')).toBeOnTheScreen();
    expect(screen.getByText('Linked to your parent')).toBeOnTheScreen();
    expect(nativeProtection.linkPhone).toHaveBeenCalledWith('ABC234');
  });

  test.each([
    ['not_found', /That code was not found/],
    ['expired', /That code has expired/],
    ['used', /already been used/],
    ['too_many_attempts', /Wait 15 minutes/],
    ['something_new', /Something went wrong/],
  ])('explains the problem "%s"', async (problem, message) => {
    protectionMock.setCode('ABC234', problem);
    await tryCode('ABC234');
    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(screen.getByTestId('child-link')).toBeOnTheScreen();
  });

  test('explains a missing connection, and works on the next try', async () => {
    protectionMock.setCode('ABC234', ALI);
    protectionMock.setOffline(true);
    await tryCode('ABC234');
    expect(
      await screen.findByText(/Check your internet connection/),
    ).toBeOnTheScreen();

    protectionMock.setOffline(false);
    await fireEvent.press(screen.getByTestId('link-button'));
    expect(await screen.findByTestId('child-linked')).toBeOnTheScreen();
  });

  test('links by scanning the QR code', async () => {
    protectionMock.setCode('ABC234', ALI);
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
  });

  test('a second tap while linking is ignored', async () => {
    let finish!: (link: object) => void;
    nativeProtection.linkPhone.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finish = resolve;
        }),
    );
    await type('pairing-code-input', 'ABC234');
    await fireEvent.press(screen.getByTestId('link-button')); // starts linking
    await fireEvent.press(screen.getByTestId('link-button')); // ignored
    await act(async () => {
      protectionMock.setLink(ALI);
      finish({ status: 'linked', ...ALI });
    });

    expect(await screen.findByTestId('child-linked')).toBeOnTheScreen();
    expect(nativeProtection.linkPhone).toHaveBeenCalledTimes(1);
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

  test('stays linked after the app restarts, also without internet', async () => {
    protectionMock.setCode('ABC234', ALI);
    await tryCode('ABC234');
    await screen.findByTestId('child-linked');

    await screen.unmount();
    protectionMock.setOffline(true);
    await renderApp();
    expect(await screen.findByTestId('child-linked')).toBeOnTheScreen();
  });
});

const DAY_MS = 24 * 60 * 60 * 1000;

const seedLinkedChild = (lastSeenAgoMs: number) =>
  seedChild({ createdAgoMs: DAY_MS, lastSeenAgoMs });

type AlertButton = { text: string; onPress?: () => void };

/** Presses a button in the most recent Alert. */
async function pressAlertButton(spy: jest.SpyInstance, text: string) {
  const buttons: AlertButton[] = spy.mock.calls[spy.mock.calls.length - 1][2];
  const button = buttons.find(b => b.text === text);
  expect(button).toBeDefined();
  await act(async () => {
    button!.onPress?.();
  });
}

describe('parent: online status', () => {
  beforeEach(async () => {
    await renderApp({ role: 'parent', user: PARENT });
  });

  test('shows Online when the phone reported recently', async () => {
    await seedLinkedChild(60 * 1000);
    expect(await screen.findByText('Online')).toBeOnTheScreen();
  });

  test('shows Offline with "last seen" when the phone stopped reporting', async () => {
    await seedLinkedChild(3.5 * 60 * 60 * 1000);
    expect(await screen.findByText('Offline')).toBeOnTheScreen();
    expect(screen.getByTestId('child-presence')).toHaveTextContent(
      /Last seen 3 h ago · Xiaomi Redmi 12/,
    );
  });

  test('goes Offline by itself within 4 minutes when the phone stops reporting', async () => {
    await seedLinkedChild(0);
    expect(await screen.findByText('Online')).toBeOnTheScreen();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(2 * 60 * 1000);
    });
    expect(screen.getByText('Online')).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(2 * 60 * 1000);
    });
    expect(screen.getByText('Offline')).toBeOnTheScreen();
  });
});

describe('parent: unlinking and removing', () => {
  let alertSpy: jest.SpyInstance;

  beforeEach(async () => {
    alertSpy = jest.spyOn(Alert, 'alert');
    await renderApp({ role: 'parent', user: PARENT });
  });

  afterEach(() => {
    alertSpy.mockRestore();
  });

  async function openChild(from = 'tile-protection') {
    await fireEvent.press(await screen.findByTestId(from));
    await screen.findByTestId('child-detail');
  }

  test('unlinks the phone so the child can be linked again', async () => {
    await seedLinkedChild(60 * 1000);
    await openChild();
    await fireEvent.press(screen.getByTestId('detail-unlink'));
    expect(alertSpy).toHaveBeenLastCalledWith(
      "Unlink Ali's phone?",
      expect.any(String),
      expect.any(Array),
    );
    await pressAlertButton(alertSpy, 'Unlink');

    expect(await screen.findByTestId('detail-waiting')).toBeOnTheScreen();
    expect(savedChild()!.devices).toBeNull();
  });

  test('removes a child, their daily reports and unlinks their phone', async () => {
    await seedLinkedChild(60 * 1000);
    await seedDay({ seen: 4, hidden: 1 });
    await openChild();
    await fireEvent.press(screen.getByTestId('detail-remove'));
    await pressAlertButton(alertSpy, 'Remove');

    // Back on the home screen, with no children left.
    expect(await screen.findByTestId('children-empty')).toBeOnTheScreen();
    expect(supabaseMock.children()).toEqual([]);
  });

  test('a waiting child can be removed but has no phone to unlink', async () => {
    await seedChild({ linked: false });
    await openChild('child-details-row');
    expect(screen.queryByTestId('detail-unlink')).toBeNull();
    expect(screen.getByTestId('detail-remove')).toBeOnTheScreen();
  });

  test('cancel changes nothing', async () => {
    await seedLinkedChild(60 * 1000);
    await openChild();
    await fireEvent.press(screen.getByTestId('detail-unlink'));
    await pressAlertButton(alertSpy, 'Cancel');
    expect(savedChild()!.devices).not.toBeNull();
  });

  test('explains when unlinking fails', async () => {
    await seedLinkedChild(60 * 1000);
    await openChild();
    await fireEvent.press(screen.getByTestId('detail-unlink'));
    supabaseMock.failNext('DELETE', 'unexpected_failure', 500);
    await pressAlertButton(alertSpy, 'Unlink');
    expect(alertSpy).toHaveBeenLastCalledWith(
      "Couldn't unlink the phone",
      'Check your internet connection and try again.',
    );
    expect(savedChild()!.devices).not.toBeNull();
  });
});

describe("child's phone: keeping in touch", () => {
  beforeEach(async () => {
    protectionMock.setLink(ALI);
    await renderApp({ role: 'child' });
    await screen.findByTestId('child-linked');
  });

  const wait = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });

  test('reports when opened and regularly while open', async () => {
    const before = nativeProtection.syncNow.mock.calls.length;
    expect(before).toBeGreaterThan(0);
    await wait(LINK_CHECK_MS);
    expect(nativeProtection.syncNow).toHaveBeenCalledTimes(before + 1);
  });

  test('goes back to the link screen when the parent unlinks it', async () => {
    protectionMock.setLink(null);
    await wait(LINK_CHECK_MS);
    expect(await screen.findByTestId('child-link')).toBeOnTheScreen();
  });

  test('stays linked while there is no internet', async () => {
    protectionMock.setOffline(true);
    await wait(4 * LINK_CHECK_MS);
    expect(screen.getByTestId('child-linked')).toBeOnTheScreen();
  });

  test("follows the child's new name", async () => {
    protectionMock.setLink({ ...ALI, childName: 'Ali Khan' });
    await wait(LINK_CHECK_MS);
    expect(screen.getByText('Hi, Ali Khan')).toBeOnTheScreen();
  });
});

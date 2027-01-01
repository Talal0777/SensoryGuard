import { listenToChannel } from '../backend/liveUpdates';
import { dayKey, lastDays } from '../reports/dayKey';
import {
  createChild,
  fetchFamily,
  issueCode,
  removeChild,
  removeSharedPhone,
  unlinkPhone,
  updateChild,
} from './familyApi';
import { readSavedFamily, saveFamily } from './familyCache';
import type {
  ChildChanges,
  ChildRecord,
  IssuedCode,
  SharedPhone,
} from './types';

/** Regular refresh while the app is open: "last seen" and screen time. */
export const REFRESH_MS = 60 * 1000;
/** Sooner after a failure, so the app recovers quickly. */
export const RETRY_MS = 15 * 1000;
/** Several changes often arrive together: read them with one request. */
export const LIVE_DELAY_MS = 300;
/** One lost request is not worth an error message; two in a row are. */
const FAILURES_BEFORE_ERROR = 2;

export type FamilyState = {
  children: ChildRecord[];
  /** The parent's own phones that were used for Child mode. */
  sharedPhones: SharedPhone[];
  /** True until there is something to show. */
  loading: boolean;
  error: string | null;
  /**
   * Set while the screen shows what was saved on the phone earlier and the
   * first answer is still on its way: the time it was saved.
   */
  savedAtMs: number | null;
};

const EMPTY_FAMILY: FamilyState = {
  children: [],
  sharedPhones: [],
  loading: true,
  error: null,
  savedAtMs: null,
};

type Change = { childId: string; changes: ChildChanges };

const applyChange = (children: ChildRecord[], { childId, changes }: Change) =>
  children.map(child =>
    child.id === childId ? { ...child, ...changes } : child,
  );

/**
 * Keeps one parent's family up to date for all screens.
 *
 * Shows the copy saved on the phone at once, then reads everything
 * again: when the app opens or comes back, when the database announces a
 * change, and every minute. A parent's own change shows immediately and is
 * taken back if it could not be saved.
 */
export class FamilyStore {
  private state = EMPTY_FAMILY;
  private readonly listeners = new Set<() => void>();

  /** What the database last said. */
  private saved: ChildRecord[] = [];
  /** The parent's changes that are still being saved. */
  private saving: Change[] = [];
  private lastSave: Promise<unknown> = Promise.resolve();
  /** Goes up with every change, to notice answers from before it. */
  private version = 0;

  private active = false;
  private refreshing: Promise<void> | null = null;
  private refreshAgain = false;
  private failures = 0;
  private hasAnswer = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private liveTimer: ReturnType<typeof setTimeout> | undefined;
  private stopListening: (() => void) | undefined;

  /** Without a parent (logged out, or a child's phone) it does nothing. */
  constructor(private readonly parentUid: string | null) {}

  // ------------------------------------------------------------ for React

  readonly getState = () => this.state;

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  // ------------------------------------------------------- on and off

  /** Shows the family saved on this phone, unless an answer came first. */
  async showSaved(): Promise<void> {
    const family = this.parentUid
      ? await readSavedFamily(this.parentUid)
      : null;
    if (family && !this.hasAnswer) {
      this.saved = family.children;
      this.show({
        loading: false,
        sharedPhones: family.sharedPhones,
        savedAtMs: this.failures > 0 ? null : family.savedAtMs,
      });
    }
  }

  /** The app is on screen: keep up to date. */
  start(): void {
    if (this.active || !this.parentUid) {
      return;
    }
    this.active = true;
    this.stopListening = listenToChannel(
      `family:${this.parentUid}`,
      'family_changed',
      {
        onMessage: this.refreshSoon,
        onConnected: this.refreshSoon,
      },
    );
    this.refresh();
  }

  /** The app is in the background, or the parent logged out. */
  stop(): void {
    this.active = false;
    this.refreshAgain = false;
    this.clearTimers();
    this.stopListening?.();
    this.stopListening = undefined;
  }

  // ------------------------------------------------------------- reading

  /** Reads the family now. Never runs twice at the same time. */
  readonly refresh = (): Promise<void> => {
    if (!this.active) {
      return Promise.resolve();
    }
    if (this.refreshing) {
      this.refreshAgain = true;
      return this.refreshing;
    }
    this.clearTimers();
    this.refreshing = this.read().finally(() => {
      this.refreshing = null;
      if (this.refreshAgain) {
        this.refreshAgain = false;
        this.refresh();
      } else {
        this.scheduleNext();
      }
    });
    return this.refreshing;
  };

  private scheduleNext(): void {
    clearTimeout(this.timer);
    if (this.active) {
      const delayMs = this.failures > 0 ? RETRY_MS : REFRESH_MS;
      this.timer = setTimeout(this.refresh, delayMs);
    }
  }

  /** The database announced a change. */
  private readonly refreshSoon = (): void => {
    if (this.active && this.liveTimer === undefined) {
      this.liveTimer = setTimeout(() => {
        this.liveTimer = undefined;
        this.refresh();
      }, LIVE_DELAY_MS);
    }
  };

  private clearTimers(): void {
    clearTimeout(this.timer);
    clearTimeout(this.liveTimer);
    this.liveTimer = undefined;
  }

  private async read(): Promise<void> {
    const { version, parentUid } = this;
    try {
      const [fromDay] = lastDays(dayKey(Date.now()), 7);
      const family = await fetchFamily(fromDay);
      if (!this.active || !parentUid) {
        return;
      }
      this.failures = 0;
      if (version !== this.version) {
        // The parent changed something meanwhile: this answer may be older.
        this.refreshAgain = true;
        return;
      }
      this.hasAnswer = true;
      this.saved = family.children;
      saveFamily(parentUid, { savedAtMs: Date.now(), ...family });
      this.show({
        loading: false,
        error: null,
        savedAtMs: null,
        sharedPhones: family.sharedPhones,
      });
    } catch {
      if (!this.active) {
        return;
      }
      this.failures += 1;
      const nothingToShow = this.state.loading;
      this.show({
        savedAtMs: null,
        error: nothingToShow
          ? "Couldn't load your children. Check your internet connection."
          : this.failures >= FAILURES_BEFORE_ERROR
          ? "Couldn't update. Check your internet connection."
          : this.state.error,
      });
    }
  }

  // ------------------------------------------------------------ changing

  /** Shows the change at once; throws, and undoes it, if saving fails. */
  readonly updateChild = async (
    childId: string,
    changes: ChildChanges,
  ): Promise<void> => {
    const change = { childId, changes };
    this.saving = [...this.saving, change];
    this.changed();

    // One after the other, so quick taps are saved in the order they came.
    const save = this.lastSave.then(() => updateChild(childId, changes));
    this.lastSave = save.catch(() => undefined);
    try {
      await save;
      this.saved = applyChange(this.saved, change);
    } finally {
      this.saving = this.saving.filter(other => other !== change);
      this.changed();
      this.refresh();
    }
  };

  readonly unlinkPhone = async (childId: string): Promise<void> => {
    await unlinkPhone(childId);
    this.saved = this.saved.map(child =>
      child.id === childId
        ? {
            ...child,
            status: 'waiting',
            deviceModel: null,
            pairedAtMs: null,
            lastSeenAtMs: null,
            protectionOn: null,
            protectionChangedAtMs: null,
            uninstallProtectionOn: null,
            usageAccessOn: null,
          }
        : child,
    );
    this.changed();
    this.refresh();
  };

  readonly removeChild = async (childId: string): Promise<void> => {
    await removeChild(childId);
    this.saved = this.saved.filter(child => child.id !== childId);
    this.changed();
    this.refresh();
  };

  /** Takes one of the parent's own phones off the account. */
  readonly removeSharedPhone = async (phoneId: string): Promise<void> => {
    await removeSharedPhone(phoneId);
    this.show({
      sharedPhones: this.state.sharedPhones.filter(({ id }) => id !== phoneId),
    });
    this.changed();
    this.refresh();
  };

  readonly createChild = async (
    childId: string,
    name: string,
  ): Promise<IssuedCode> => {
    const code = await createChild(childId, name);
    this.changed();
    this.refresh();
    return code;
  };

  readonly issueCode = (childId: string): Promise<IssuedCode> =>
    issueCode(childId);

  private changed(): void {
    this.version += 1;
    this.show({});
  }

  /** Tells the screens, but only if something they show is different. */
  private show(next: Partial<FamilyState>): void {
    const state = {
      ...this.state,
      ...next,
      children: this.saving.reduce(applyChange, this.saved),
    };
    if (JSON.stringify(state) !== JSON.stringify(this.state)) {
      this.state = state;
      this.listeners.forEach(listener => listener());
    }
  }
}

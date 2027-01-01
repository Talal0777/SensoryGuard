import type { CodegenTypes, TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

/**
 * Native (Kotlin) side of child-mode protection.
 * Android implementation: android/app/src/main/java/com/sensoryguard/protection/
 */
export type ProtectionStatus = {
  /** SensoryGuard's accessibility service is switched on in Android settings. */
  accessibilityEnabled: boolean;
  /** SensoryGuard is a device admin app, so it cannot simply be uninstalled. */
  uninstallProtectionEnabled: boolean;
  /** "Usage access" is on, so SensoryGuard can measure screen time. */
  usageAccessEnabled: boolean;
  /** Screen time on this phone today, in ms. */
  screenTimeTodayMs: number;
  /** Screen time allowed per day, set by the parent, in minutes; 0 = no limit. */
  screenTimeLimitMinutes: number;
  /** The parent turned on demo mode: every Short is covered. */
  demoMode: boolean;
  /** Shorts allowed per day, set by the parent; 0 means no limit. */
  dailyLimit: number;
  /** Shorts seen on this phone today. */
  seenToday: number;
  /** Shorts covered on this phone today. */
  hiddenToday: number;
  /** Shorts seen today on a parent's phone in child mode. Limits count them. */
  seenOnOtherPhones: number;
  /** Screen time today on a parent's phone in child mode, in ms. */
  screenTimeOnOtherPhonesMs: number;
  /** When the last Short was seen (ms since epoch), 0 if never. */
  lastShortAtMs: number;
  /** What the service last saw in YouTube (shown in development builds only). */
  debugInfo: string;
};

/** Which child this phone is linked to. */
export type PhoneLink = {
  /** "linked" or "unlinked" (or a problem, from linkPhone). */
  status: string;
  /** Empty unless linked. */
  childId: string;
  childName: string;
};

/** One of the parent's children, as last read from the database. */
export type ChildModeChild = {
  id: string;
  name: string;
  demoMode: boolean;
  /** Shorts per day; 0 = no limit. */
  dailyLimit: number;
  /** Minutes per day; 0 = no limit. */
  screenTimeLimitMinutes: number;
  /** Used today on all phones together, as the limits count it. */
  seenToday: number;
  screenTimeTodayMs: number;
};

export type ChildModeAppTime = {
  packageName: string;
  name: string;
  ms: number;
};

/** Time in which child mode could not protect the phone. */
export type ChildModeGap = {
  /** What was switched off, or Android had stopped SensoryGuard. */
  kind: 'accessibility' | 'usage_access' | 'stopped';
  fromMs: number;
  /** 0 while it goes on. */
  toMs: number;
};

/** One time that the phone was given to a child. */
export type ChildModeSession = {
  id: string;
  childId: string;
  childName: string;
  startedAtMs: number;
  /** 0 while it is running. */
  endedAtMs: number;
  /**
   * "data_lost": what was saved on the phone was damaged. Empty while it is
   * running.
   */
  endedBy: '' | 'pin' | 'recovery_code' | 'password' | 'data_lost';
  seen: number;
  hidden: number;
  screenTimeMs: number;
  /** The most used apps first. */
  apps: ChildModeAppTime[];
  gaps: ChildModeGap[];
  /** The database has all of it. */
  sent: boolean;
};

/** Child mode on a parent's own phone. Needs no internet. */
export type ChildModeStatus = {
  running: boolean;
  /** The database knows this phone as the parent's own. */
  registered: boolean;
  /** Which parent it was registered for; empty if none. */
  parentId: string;
  /** The id of this phone in the parent's list; empty if not registered. */
  phoneId: string;
  children: ChildModeChild[];
  pinSet: boolean;
  recoveryCodeSet: boolean;
  accessibilityEnabled: boolean;
  usageAccessEnabled: boolean;
  /** Android has started the protection service, a moment after it is enabled. */
  serviceRunning: boolean;
  /**
   * Whether Android's shortcut can switch SensoryGuard off. "unknown": this
   * phone does not say.
   */
  accessibilityShortcut: 'on' | 'off' | 'unknown';
  /** "Child mode is on" may be shown as a notification. */
  notificationAllowed: boolean;
  /** "by_hand": this version of Android cannot be asked to add it. */
  quickSettingsButton: 'added' | 'not_added' | 'by_hand';
  /** What the parent allowed last time. Phone calls always work. */
  allowedApps: string[];
  /** The child who has the phone, today, on all phones together. */
  seenToday: number;
  screenTimeTodayMs: number;
  /** Time until the next try to stop; 0 = now. */
  waitMs: number;
  /** Tries before the next wait. */
  triesLeft: number;
  /** Sessions that the database does not have completely. */
  unsentSessions: number;
  /** What was saved here was damaged, so a session may have ended by itself. */
  dataLost: boolean;
  /** The running session, or else the last one. Empty if there is none. */
  sessions: ChildModeSession[];
};

/** An app that the parent can allow. Apps that are always locked are left out. */
export type InstalledApp = {
  packageName: string;
  name: string;
  /** Address of a picture ("file://…"), or empty. */
  icon: string;
  /** Opens any web page. Shorts in a browser are not counted. */
  isBrowser: boolean;
};

/** The answer to a try to end child mode. */
export type StopAttempt = {
  /**
   * "wait": nothing was checked. "ready": the password may be checked now.
   * "no_answer": the try did not count. "correct": only from
   * checkChildModePin.
   */
  status:
    | 'stopped'
    | 'correct'
    | 'wrong'
    | 'wait'
    | 'ready'
    | 'no_answer'
    | 'not_running';
  /** Time until the next try; 0 = now. */
  waitMs: number;
  triesLeft: number;
  /** For finishPasswordTry; empty unless "ready". */
  token: string;
};

export type EndSharingResult = {
  status: 'ended' | 'child_mode_running';
  /** The phone to remove from the parent's account; empty if not shared. */
  phoneId: string;
};

/** "started", or what is in the way. */
export type StartResult =
  | 'started'
  | 'already_running'
  | 'linked_phone'
  | 'not_registered'
  | 'unknown_child'
  | 'pin_missing'
  | 'recovery_code_missing'
  | 'accessibility_off'
  | 'protection_not_running'
  | 'usage_access_off'
  | 'not_saved';

/** "registered", or what went wrong with the one-time code. */
export type RegisterResult =
  | 'registered'
  | 'not_found'
  | 'used'
  | 'expired'
  | 'already_linked'
  | 'child_mode_running'
  | 'failed';

export interface Spec extends TurboModule {
  getStatus(): Promise<ProtectionStatus>;
  openAccessibilitySettings(): void;
  openAppSettings(): void;
  /** Opens Android's "Usage access" settings, to measure screen time. */
  openUsageAccessSettings(): void;
  /** Opens Android's screen to switch on uninstall protection. */
  enableUninstallProtection(): void;
  /** The link saved on this phone. Needs no internet. */
  getLink(): Promise<PhoneLink>;
  /**
   * Reports to the parent now and reads the parent's controls, then gives the
   * link as it is after that. Fails if there was no answer.
   */
  syncNow(): Promise<PhoneLink>;
  /**
   * Links this phone to a child with the parent's code. `status` is "linked"
   * or the problem: "not_found", "used", "expired" or "too_many_attempts".
   * Fails if there was no answer.
   */
  linkPhone(code: string): Promise<PhoneLink>;

  // Child mode on the parent's own phone.

  /** Something in getChildMode() changed. */
  readonly onChildModeChanged: CodegenTypes.EventEmitter<void>;
  /**
   * Answers at once, so it is known before the first screen is drawn. True
   * also if the phone cannot tell.
   */
  isChildModeOn(): boolean;
  getChildMode(): Promise<ChildModeStatus>;
  /** takeOpenRequest() has something new. */
  readonly onOpenRequest: CodegenTypes.EventEmitter<void>;
  /**
   * The screen that the quick settings button, the notification or the "still
   * using" question wants to open: "give_phone", "child_mode", "enter_pin" or
   * empty. It is given once.
   */
  takeOpenRequest(): string;
  /** Android asks to add the button. True if it is there now. */
  addQuickSettingsButton(): Promise<boolean>;
  openNotificationSettings(): void;
  /** The apps a parent can choose from, by name. */
  getInstalledApps(): Promise<InstalledApp[]>;
  /**
   * Makes this the parent's own phone, with a code from
   * issue_shared_phone_code(). Fails if there was no answer.
   */
  registerSharedPhone(code: string, parentId: string): Promise<RegisterResult>;
  /** Reads the children and limits again. Fails if there was no answer. */
  refreshSharedPhone(): Promise<ChildModeStatus>;
  /** For logging out: sends what is left, then forgets child mode here. */
  endSharing(): Promise<EndSharingResult>;
  /** "not_saved" also if it is not 6 digits. */
  setChildModePin(
    pin: string,
  ): Promise<'saved' | 'not_saved' | 'child_mode_running'>;
  /** A new code of 12 characters. It is given once and the old one stops working. */
  createRecoveryCode(): Promise<string>;
  /** No screenshots or recordings of the app, for the PIN and the code. */
  setScreenshotsBlocked(blocked: boolean): void;
  /**
   * For changing the PIN or the code: "correct", "wrong" or "wait". Wrong
   * tries count as they do in child mode. Fails while child mode is running.
   */
  checkChildModePin(pin: string): Promise<StopAttempt>;
  /** `apps` has YouTube only if the child may open it. */
  startChildMode(childId: string, apps: string[]): Promise<StartResult>;
  stopWithPin(pin: string): Promise<StopAttempt>;
  stopWithRecoveryCode(code: string): Promise<StopAttempt>;
  /**
   * Call this before checking the account password. Only if it is "ready" may
   * the password be checked; then tell finishPasswordTry the result.
   */
  beginPasswordTry(): Promise<StopAttempt>;
  finishPasswordTry(
    token: string,
    result: 'correct' | 'wrong' | 'no_answer',
  ): Promise<StopAttempt>;
}

/** Null where the native module does not exist (tests, other platforms). */
export default TurboModuleRegistry.get<Spec>('SensoryGuardProtection');

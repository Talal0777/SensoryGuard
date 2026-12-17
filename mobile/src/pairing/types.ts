/** Firestore document shapes used for pairing. */

export type ChildStatus = 'waiting' | 'connected';

/** families/{parentUid}/children/{childId} */
export type ChildRecord = {
  id: string;
  name: string;
  status: ChildStatus;
  deviceId: string | null;
  deviceModel: string | null;
  createdAtMs: number | null;
  pairedAtMs: number | null;
  /** Last heartbeat from the linked phone. */
  lastSeenAtMs: number | null;
  /**
   * Whether protection is switched on, as last reported by the phone
   * (null if the phone has not reported it yet).
   */
  protectionOn: boolean | null;
  /** When protection was last switched on or off. */
  protectionChangedAtMs: number | null;
  /** Whether uninstall protection is on (null if not reported yet). */
  uninstallProtectionOn: boolean | null;
  /** Whether screen time can be measured (null if not reported yet). */
  usageAccessOn: boolean | null;
  /** Parent's control: cover every Short (to show how SensoryGuard works). */
  demoMode: boolean;
  /** Parent's control: Shorts allowed per day; 0 means no limit. */
  dailyLimit: number;
  /** Parent's control: screen time allowed per day in minutes; 0 = no limit. */
  screenTimeLimit: number;
};

/** One app in a day's screen time report. */
export type AppUsage = {
  name: string;
  packageName: string;
  ms: number;
};

/** families/{parentUid}/children/{childId}/days/{yyyy-mm-dd} */
export type DayCounts = {
  /** Shorts the child watched that day. */
  seen: number;
  /** Shorts SensoryGuard covered that day. */
  hidden: number;
  /** Total screen time that day, in ms. */
  screenTimeMs: number;
  /** Most-used apps that day, longest first. */
  topApps: AppUsage[];
};

/** devices/{childDeviceUid} */
export type DeviceLink = {
  deviceId: string;
  familyId: string;
  childId: string;
  childName: string;
  pairedAtMs: number | null;
};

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
  /** Parent's control: cover every Short (to show how SensoryGuard works). */
  demoMode: boolean;
  /** Parent's control: Shorts allowed per day; 0 means no limit. */
  dailyLimit: number;
};

/** families/{parentUid}/children/{childId}/days/{yyyy-mm-dd} */
export type DayCounts = {
  /** Shorts the child watched that day. */
  seen: number;
  /** Shorts SensoryGuard covered that day. */
  hidden: number;
};

/** pairingCodes/{code} */
export type PairingCodeRecord = {
  code: string;
  familyId: string;
  childId: string;
  childName: string;
  expiresAtMs: number;
  used: boolean;
};

/** devices/{childDeviceUid} */
export type DeviceLink = {
  deviceId: string;
  familyId: string;
  childId: string;
  childName: string;
  pairedAtMs: number | null;
};

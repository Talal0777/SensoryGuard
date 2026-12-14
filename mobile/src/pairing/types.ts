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

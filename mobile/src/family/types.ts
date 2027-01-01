export type ChildStatus = 'waiting' | 'connected';

/** One app in a day's screen time report. */
export type AppUsage = {
  name: string;
  packageName: string;
  ms: number;
};

/** What a phone reported for one day. */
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

/** The parent's controls for a child's phone. */
export type ChildControls = {
  /** Cover every Short (to show how SensoryGuard works). */
  demoMode: boolean;
  /** Shorts allowed per day; 0 means no limit. */
  dailyLimit: number;
  /** Screen time allowed per day in minutes; 0 means no limit. */
  screenTimeLimit: number;
};

/** What a parent can change about a child. */
export type ChildChanges = Partial<ChildControls & { name: string }>;

/** A parent's own phone that was used for Child mode. */
export type SharedPhone = {
  id: string;
  model: string;
  lastSeenAtMs: number;
  /** As last reported; it only matters while a child has the phone. */
  protectionOn: boolean | null;
  protectionChangedAtMs: number | null;
};

/** One time that a parent's phone was given to a child. */
export type ChildSession = {
  id: string;
  /** Null if the phone was removed from the account. */
  phoneId: string | null;
  phoneModel: string;
  startedAtMs: number;
  /** Null while it is running, as far as the phone has reported. */
  endedAtMs: number | null;
  /** How long protection was off or stopped. */
  unprotectedMs: number;
  days: Record<string, DayCounts>;
  /** The phone now, as last reported. Null if it was removed. */
  phone: SharedPhone | null;
};

/** A child with its linked phone and the reports of the last week. */
export type ChildRecord = ChildControls & {
  id: string;
  name: string;
  /** "connected" once a phone is linked. */
  status: ChildStatus;
  createdAtMs: number | null;
  deviceModel: string | null;
  pairedAtMs: number | null;
  /** When the linked phone last reported. */
  lastSeenAtMs: number | null;
  /** As last reported by the phone; null if not reported yet. */
  protectionOn: boolean | null;
  protectionChangedAtMs: number | null;
  uninstallProtectionOn: boolean | null;
  /** Whether screen time can be measured. */
  usageAccessOn: boolean | null;
  /** Reports by day ("yyyy-mm-dd"). Days without a report are missing. */
  days: Record<string, DayCounts>;
  /** Child mode on a parent's phone in the last week, the latest first. */
  sessions: ChildSession[];
  /** The family uses Child mode, so this child may need no phone. */
  usesChildMode: boolean;
};

export type IssuedCode = {
  childId: string;
  code: string;
  expiresAtMs: number;
};

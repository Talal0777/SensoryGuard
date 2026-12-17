import type { TurboModule } from 'react-native';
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
  /** When the last Short was seen (ms since epoch), 0 if never. */
  lastShortAtMs: number;
  /** What the service last saw in YouTube (shown in development builds only). */
  debugInfo: string;
};

export interface Spec extends TurboModule {
  getStatus(): Promise<ProtectionStatus>;
  openAccessibilitySettings(): void;
  openAppSettings(): void;
  /** Opens Android's "Usage access" settings, to measure screen time. */
  openUsageAccessSettings(): void;
  /** Opens Android's screen to switch on uninstall protection. */
  enableUninstallProtection(): void;
  /**
   * Tells the native side which child this phone is linked to, so the
   * protection service can report to the parent. Empty ids mean "unlinked".
   */
  setLink(familyId: string, childId: string): void;
  /**
   * Reports "last seen" and the protection status right away, and reads the
   * parent's controls again.
   */
  sendHeartbeat(): void;
}

/** Null where the native module does not exist (tests, other platforms). */
export default TurboModuleRegistry.get<Spec>('SensoryGuardProtection');

import NativeProtection from '../native/NativeProtection';

/** Delay before the test cover appears, so the user can open YouTube first. */
export const TEST_OVERLAY_DELAY_MS = 5000;

export const protectionActions = {
  openAccessibilitySettings: () =>
    NativeProtection?.openAccessibilitySettings(),
  openAppSettings: () => NativeProtection?.openAppSettings(),
  setTestMode: (enabled: boolean) => NativeProtection?.setTestMode(enabled),
  showTestOverlay: () =>
    NativeProtection?.showTestOverlay(TEST_OVERLAY_DELAY_MS),
  resetCounter: () => NativeProtection?.resetCounter(),
};

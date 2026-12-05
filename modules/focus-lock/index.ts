import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

/**
 * The phone side of focus mode (android/src/main/java/.../FocusLockModule.kt):
 * screen pinning, Do Not Disturb and exact alarms. On web, iOS and any
 * build made before this module existed, `available` is false and every
 * call is a quiet no-op, so screens can call these without checking.
 */

export type PinState = 'none' | 'pinned' | 'locked';

type NativeFocusLock = {
  pinState(): PinState;
  startPinning(): Promise<boolean>;
  stopPinning(): Promise<boolean>;
  hasDndAccess(): boolean;
  openDndSettings(): Promise<boolean>;
  setDoNotDisturb(on: boolean): Promise<boolean>;
  canScheduleExactAlarms(): boolean;
  openExactAlarmSettings(): Promise<boolean>;
};

const native: NativeFocusLock | null =
  Platform.OS === 'android' ? requireOptionalNativeModule<NativeFocusLock>('FocusLock') : null;

/** A stand-in for the web preview (dev/focusFixtures.tsx), so the Android-only rows can be looked at. */
let preview: NativeFocusLock | null = null;
export function setFocusLockPreview(fake: NativeFocusLock | null): void {
  preview = fake;
}

function impl(): NativeFocusLock | null {
  return preview ?? native;
}

async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch {
    return fallback;
  }
}

export const FocusLock = {
  /** Pinning and Do Not Disturb can work on this phone. */
  get available(): boolean {
    return impl() !== null;
  },
  pinState(): PinState {
    const m = impl();
    if (!m) return 'none';
    try {
      return m.pinState();
    } catch {
      return 'none';
    }
  },
  startPinning(): Promise<boolean> {
    const m = impl();
    return m ? safe(() => m.startPinning(), false) : Promise.resolve(false);
  },
  stopPinning(): Promise<boolean> {
    const m = impl();
    return m ? safe(() => m.stopPinning(), false) : Promise.resolve(false);
  },
  hasDndAccess(): boolean {
    const m = impl();
    if (!m) return false;
    try {
      return m.hasDndAccess();
    } catch {
      return false;
    }
  },
  openDndSettings(): Promise<boolean> {
    const m = impl();
    return m ? safe(() => m.openDndSettings(), false) : Promise.resolve(false);
  },
  /** Turns Do Not Disturb on (false when there is no access: skipped) or puts the phone's own back. */
  setDoNotDisturb(on: boolean): Promise<boolean> {
    const m = impl();
    return m ? safe(() => m.setDoNotDisturb(on), false) : Promise.resolve(false);
  },
  /** True below Android 12 and wherever the module is missing (nothing to ask for there). */
  canScheduleExactAlarms(): boolean {
    const m = impl();
    if (!m) return true;
    try {
      return m.canScheduleExactAlarms();
    } catch {
      return true;
    }
  },
  openExactAlarmSettings(): Promise<boolean> {
    const m = impl();
    return m ? safe(() => m.openExactAlarmSettings(), false) : Promise.resolve(false);
  },
};

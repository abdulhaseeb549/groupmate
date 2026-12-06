import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

/**
 * The phone side of app pausing (android/src/main/java/.../AppBlockModule.kt
 * and AppBlockService.kt): an Accessibility service, "GroupMate focus", that
 * pauses the apps the student picks while a focus session runs. On web, iOS
 * and any build made before this module existed, `available` is false and
 * every call is a quiet no-op.
 */

export type BlockKind = 'app' | 'reels';
export type Blocked = { pkg: string; kind: BlockKind; at: number };
/** `always`: never paused (GroupMate, calls, WhatsApp, Settings, calculators). */
export type LauncherApp = { pkg: string; label: string; always: boolean };

export const INSTAGRAM = 'com.instagram.android';
export const YOUTUBE = 'com.google.android.youtube';
/** Apps whose Reels / Shorts can be paused while the rest stays open. */
export const REELS_APPS: Record<string, string> = {
  [INSTAGRAM]: 'Instagram Reels',
  [YOUTUBE]: 'YouTube Shorts',
};

export type NativeAppBlock = {
  isEnabled(): boolean;
  openSettings(): Promise<boolean>;
  openAppInfo(): Promise<boolean>;
  set(until: number, apps: string[], reels: string[], strict: boolean, reset: boolean): boolean;
  stop(): boolean;
  tried(): number;
  takeBlocked(): Blocked | null;
  grantPass(pkg: string, ms: number): Promise<boolean>;
  goHome(): Promise<boolean>;
  listApps(): Promise<LauncherApp[]>;
};

const native: NativeAppBlock | null =
  Platform.OS === 'android' ? requireOptionalNativeModule<NativeAppBlock>('AppBlock') : null;

/** A stand-in for the web preview (dev/focusTimerFixtures.tsx). */
let preview: NativeAppBlock | null = null;
export function setAppBlockPreview(fake: NativeAppBlock | null): void {
  preview = fake;
}

function impl(): NativeAppBlock | null {
  return preview ?? native;
}

function quiet<T>(fn: (m: NativeAppBlock) => T, fallback: T): T {
  const m = impl();
  if (!m) return fallback;
  try {
    return fn(m);
  } catch {
    return fallback;
  }
}

async function quietAsync<T>(fn: (m: NativeAppBlock) => Promise<T>, fallback: T): Promise<T> {
  const m = impl();
  if (!m) return fallback;
  try {
    return await fn(m);
  } catch {
    return fallback;
  }
}

export const AppBlock = {
  /** App pausing can work on this phone (Android with this build). */
  get available(): boolean {
    return impl() !== null;
  },
  /** "GroupMate focus" is on in Accessibility settings. */
  isEnabled(): boolean {
    return quiet((m) => m.isEnabled(), false);
  },
  openSettings(): Promise<boolean> {
    return quietAsync((m) => m.openSettings(), false);
  },
  openAppInfo(): Promise<boolean> {
    return quietAsync((m) => m.openAppInfo(), false);
  },
  /** Pauses `apps` (whole) and the Reels/Shorts of `reels` until `until` (ms). `reset`: a new session. */
  set(until: number, apps: string[], reels: string[], strict: boolean, reset: boolean): boolean {
    return quiet((m) => m.set(until, apps, reels, strict, reset), false);
  },
  stop(): boolean {
    return quiet((m) => m.stop(), false);
  },
  /** Different paused apps opened this session. */
  tried(): number {
    return quiet((m) => m.tried(), 0);
  },
  /** The paused app that just brought the student back to GroupMate, once. */
  takeBlocked(): Blocked | null {
    return quiet((m) => m.takeBlocked(), null);
  },
  grantPass(pkg: string, ms: number): Promise<boolean> {
    return quietAsync((m) => m.grantPass(pkg, ms), false);
  },
  goHome(): Promise<boolean> {
    return quietAsync((m) => m.goHome(), false);
  },
  listApps(): Promise<LauncherApp[]> {
    return quietAsync((m) => m.listApps(), []);
  },
};

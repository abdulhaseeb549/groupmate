import { useSyncExternalStore } from 'react';

/**
 * The loading screen is ONE overlay at the root (components/SplashHost).
 * Any <LoadingScreen /> mounted anywhere holds it up, so the animation keeps
 * playing while one loading step hands over to the next (auth → first-run →
 * project) instead of starting again each time.
 */
let holders = 0;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

/** Hold the loading screen up. Returns the release. */
export function holdSplash(): () => void {
  holders += 1;
  emit();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holders -= 1;
    emit();
  };
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

const held = () => holders > 0;

export function useSplashHeld(): boolean {
  return useSyncExternalStore(subscribe, held, held);
}

import { useEffect } from 'react';
import { BackHandler, Platform } from 'react-native';

/**
 * Makes the Android hardware/gesture back button do the same thing as a
 * screen's own on-screen back arrow, instead of falling through to the
 * default "exit the app" behavior. Needed only for full-screen views that
 * swap in without going through React Navigation or RN's <Modal> (which
 * already gets this for free via onRequestClose) — NewProjectScreen, an
 * open chat conversation, and Study's setup/quiz/results phases.
 */
export function useHardwareBackHandler(onBack: () => void, active: boolean = true) {
  useEffect(() => {
    if (!active) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [active, onBack]);
}

/**
 * The last step before Android closes the app: asked only when no screen took
 * the back press. React Native asks the newest listener first, so this one is
 * added when the module loads, before any screen's, and is always asked last.
 */
let fallback: () => boolean = () => false;
if (Platform.OS === 'android') {
  BackHandler.addEventListener('hardwareBackPress', () => fallback());
}

/** Sets what back does when nothing on screen used it; return false to let the app close. */
export function useBackFallback(onBack: () => boolean) {
  useEffect(() => {
    fallback = onBack;
    return () => {
      if (fallback === onBack) fallback = () => false;
    };
  }, [onBack]);
}

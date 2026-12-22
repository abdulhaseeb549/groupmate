import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

/** The phone side of "Open email" (android/.../OpenMailModule.kt). False on web, iOS and builds made before it. */
const native = Platform.OS === 'android' ? requireOptionalNativeModule<{ open(): boolean }>('OpenMail') : null;

export function openMailApp(): boolean {
  try {
    return native?.open() ?? false;
  } catch {
    return false;
  }
}

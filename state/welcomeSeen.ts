import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'groupmate:welcomeSeen';

/**
 * Whether this phone is past the welcome page and the first questions
 * (StartScreen). Per device, like the active project: it's about this
 * install, not the account.
 */
export async function loadWelcomeSeen(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(KEY)) === '1';
  } catch {
    // An unreadable store means we can't tell; showing the welcome once more is harmless.
    return false;
  }
}

export async function saveWelcomeSeen(): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, '1');
  } catch {
    // Seeing the welcome again next time is survivable.
  }
}

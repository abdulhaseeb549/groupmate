import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'groupmate:welcomeSeen';

/**
 * Whether this phone has already shown the three welcome slides. Per device,
 * like the active project: it's about this install, not the account.
 */
export async function loadWelcomeSeen(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(KEY)) === '1';
  } catch {
    // An unreadable store means we can't tell; showing the slides once more is harmless.
    return false;
  }
}

export async function saveWelcomeSeen(): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, '1');
  } catch {
    // Seeing the slides again next time is survivable.
  }
}

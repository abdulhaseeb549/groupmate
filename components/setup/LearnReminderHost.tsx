import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useAuth } from '../../state/AuthProvider';
import { useNavigation } from '../../state/NavigationProvider';
import { LEARN_REMINDER_KIND, reapplyLearnReminder } from '../../state/learnReminder';
import { markSnapPrompted } from '../../state/snapPrompt';

/**
 * The notes reminder's phone work (board LSnap): puts this account's
 * reminders back on app open and on coming back, with this week's classes
 * (it is idempotent), and turns a tap on one into the snap screen
 * (BLearned), including the tap that started the app. That tap also counts
 * as today's "Snap today's notes" (SnapPromptHost). Draws nothing; nothing
 * on web. Mounted next to StudyAlarmHost in App.tsx.
 */

const LAST_TAP_KEY = 'groupmate:learnReminderTap';

function isLearnReminder(data: unknown): boolean {
  return !!data && typeof data === 'object' && (data as { kind?: unknown }).kind === LEARN_REMINDER_KIND;
}

export function LearnReminderHost() {
  const { session } = useAuth();
  const { openPack } = useNavigation();
  const userId = session?.user.id ?? null;
  const openRef = useRef(openPack);
  openRef.current = openPack;
  const userRef = useRef(userId);
  userRef.current = userId;
  const lastRun = useRef(0);

  // This account's reminder, now and whenever the app comes back.
  useEffect(() => {
    if (Platform.OS === 'web' || !userId) return;
    lastRun.current = Date.now();
    void reapplyLearnReminder(userId);
    const app = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || Date.now() - lastRun.current < 60_000) return;
      lastRun.current = Date.now();
      void reapplyLearnReminder(userId);
    });
    return () => app.remove();
  }, [userId]);

  // A tap on the reminder opens the snap screen.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let alive = true;

    async function handle(response: Notifications.NotificationResponse) {
      const req = response.notification.request;
      if (!isLearnReminder(req.content.data)) return;
      // The same tap can arrive twice (the listener and, after a cold start, the last response).
      const key = `${req.identifier}:${response.notification.date}`;
      const last = await AsyncStorage.getItem(LAST_TAP_KEY).catch(() => null);
      if (!alive || last === key) return;
      void AsyncStorage.setItem(LAST_TAP_KEY, key).catch(() => {});
      void Notifications.dismissNotificationAsync(req.identifier).catch(() => {});
      if (userRef.current) void markSnapPrompted(userRef.current);
      openRef.current({ name: 'learned' });
    }

    void Notifications.getLastNotificationResponseAsync()
      .then((r) => {
        // Only a tap from today: an older one was handled when it happened.
        if (r && Date.now() - r.notification.date < 12 * 60 * 60_000) void handle(r);
      })
      .catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener((r) => void handle(r));
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  return null;
}

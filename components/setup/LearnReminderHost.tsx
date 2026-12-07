import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useAuth } from '../../state/AuthProvider';
import { useNavigation } from '../../state/NavigationProvider';
import { afterClassAsk, LEARN_REMINDER_KIND, reapplyLearnReminder } from '../../state/learnReminder';
import { markSnapPrompted } from '../../state/snapPrompt';
import { reapplyTodoReminders, todoReminderDay } from '../../state/todos';
import { useAfterClass } from './AfterClass';

/**
 * The notes reminder's phone work (board LSnap): puts this account's
 * reminders back on app open and on coming back, with this week's classes
 * (it is idempotent), and answers a tap on one, including the tap that
 * started the app. After a class (boards PlanAsk, PlanAskYes): Yes / No /
 * Cancelled mark attendance, Yes then asks for the notes; a tap on the
 * notification itself asks "Were you there?" in the app (AfterClass.tsx).
 * The day's plain reminder opens the snap screen (BLearned). Any of these
 * counts as today's "Snap today's notes" (SnapPromptHost). Nothing on web
 * but the sheets. Mounted next to StudyAlarmHost in App.tsx.
 *
 * The to-do reminders (state/todos.ts) ride along: set again at the same
 * moments, and a tap on one opens the calendar's day.
 */

const LAST_TAP_KEY = 'groupmate:learnReminderTap';

function isLearnReminder(data: unknown): boolean {
  return !!data && typeof data === 'object' && (data as { kind?: unknown }).kind === LEARN_REMINDER_KIND;
}

export function LearnReminderHost() {
  const { session } = useAuth();
  const { openPack, openCalendar } = useNavigation();
  const userId = session?.user.id ?? null;
  const openRef = useRef(openPack);
  openRef.current = openPack;
  const calendarRef = useRef(openCalendar);
  calendarRef.current = openCalendar;
  const after = useAfterClass();
  const afterRef = useRef(after);
  afterRef.current = after;
  const userRef = useRef(userId);
  userRef.current = userId;
  const lastRun = useRef(0);

  // This account's reminder, now and whenever the app comes back.
  useEffect(() => {
    if (Platform.OS === 'web' || !userId) return;
    lastRun.current = Date.now();
    void reapplyLearnReminder(userId);
    void reapplyTodoReminders();
    const app = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || Date.now() - lastRun.current < 60_000) return;
      lastRun.current = Date.now();
      void reapplyLearnReminder(userId);
      void reapplyTodoReminders();
    });
    return () => app.remove();
  }, [userId]);

  // A tap on the reminder: the after-class question's answer, or the snap screen.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let alive = true;

    async function handle(response: Notifications.NotificationResponse) {
      const req = response.notification.request;
      const todoDay = todoReminderDay(req.content.data);
      if (!isLearnReminder(req.content.data) && !todoDay) return;
      // The same tap can arrive twice (the listener and, after a cold start, the last response).
      const key = `${req.identifier}:${response.actionIdentifier}:${response.notification.date}`;
      const last = await AsyncStorage.getItem(LAST_TAP_KEY).catch(() => null);
      if (!alive || last === key) return;
      void AsyncStorage.setItem(LAST_TAP_KEY, key).catch(() => {});
      void Notifications.dismissNotificationAsync(req.identifier).catch(() => {});
      if (todoDay) {
        calendarRef.current('day');
        return;
      }
      if (userRef.current) void markSnapPrompted(userRef.current);
      const ask = afterClassAsk(req.content.data);
      if (!ask) {
        openRef.current({ name: 'learned' });
        return;
      }
      const action = response.actionIdentifier;
      if (action === 'present' || action === 'absent' || action === 'cancelled') void afterRef.current.answer(ask, action);
      else afterRef.current.showAsk(ask);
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

  return after.ui;
}

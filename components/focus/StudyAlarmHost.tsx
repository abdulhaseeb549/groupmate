import { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '../../state/NavigationProvider';
import { focusIsLive, startFocus } from '../../state/focus';
import {
  AlarmData,
  isAlarmData,
  rescheduleStudyAlarms,
  requestAlarmReschedule,
  setupStudyAlarm,
  showAlarmScreen,
  snoozeAlarm,
  SNOOZE_MINUTES,
  useShownAlarm,
} from '../../state/studyAlarm';
import { packApi, Pack } from '../../state/studyPack';
import { useHardwareBackHandler } from '../../utils/hardwareBack';
import { Rise, useReduceMotion } from '../home/homeMotion';
import { look } from '../../theme';
import { font, Icon, night, NightBackdrop, NightChip, QuietButton, SunButton } from './parts';

/**
 * Renders the study alarm screen (board BAlarm) when one is shown, and does
 * the alarm's phone work: the channel and its buttons, rebuilding the
 * alarms on app open and on coming back, and what a tapped alarm does.
 *
 * - Tap on the notification → this screen.
 * - "Start" → straight to today's pack (or the session's pack, or the
 *   calendar for a session without one) with focus mode on.
 * - "In 10 minutes" → the same alarm again in 10 minutes.
 */
export function StudyAlarmHost() {
  const nav = useNavigation();
  const shown = useShownAlarm();
  const handled = useRef(new Set<string>());
  const navRef = useRef(nav);
  navRef.current = nav;
  const lastRun = useRef(0);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    void setupStudyAlarm();
    lastRun.current = Date.now();
    void rescheduleStudyAlarms();

    function handle(response: Notifications.NotificationResponse) {
      const req = response.notification.request;
      const data = req.content.data;
      if (!isAlarmData(data)) return;
      const key = `${req.identifier}:${response.actionIdentifier}:${response.notification.date}`;
      if (handled.current.has(key)) return;
      handled.current.add(key);
      void Notifications.dismissNotificationAsync(req.identifier).catch(() => {});
      if (response.actionIdentifier === 'snooze') {
        // A tap Android kept while the app was closed is too late to snooze.
        if (Date.now() - response.notification.date < 15 * 60_000) void snoozeAlarm(data);
        return;
      }
      if (response.actionIdentifier === 'start') {
        void startFromAlarm(data, null, navRef.current);
        return;
      }
      if (!focusIsLive()) showAlarmScreen(data);
    }

    void Notifications.getLastNotificationResponseAsync()
      .then((r) => {
        if (r && Date.now() - r.notification.date < 30 * 60_000) handle(r);
      })
      .catch(() => {});
    const responses = Notifications.addNotificationResponseReceivedListener(handle);
    // Ringing while the app is open: this screen instead of a banner.
    const received = Notifications.addNotificationReceivedListener((n) => {
      const data = n.request.content.data;
      if (isAlarmData(data) && !focusIsLive()) showAlarmScreen(data);
    });
    const app = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || Date.now() - lastRun.current < 60_000) return;
      lastRun.current = Date.now();
      requestAlarmReschedule(500);
    });
    return () => {
      responses.remove();
      received.remove();
      app.remove();
    };
  }, []);

  if (!shown) return null;
  return <AlarmScreen data={shown} />;
}

type Nav = ReturnType<typeof useNavigation>;

async function startFromAlarm(data: AlarmData, known: Pack | null, nav: Nav) {
  showAlarmScreen(null);
  if (data.source === 'session') {
    if (data.packId) nav.openPack({ name: 'pack', packId: data.packId });
    else nav.openCalendar('day');
    startFocus({ title: data.title ?? 'Study session', minutes: data.minutes, studySessionId: data.sessionId, packId: data.packId });
    return;
  }
  let pack = known;
  if (!pack) {
    const out = await packApi.today().catch(() => null);
    pack = out && out.ok ? out.data : null;
  }
  nav.openPack(pack ? { name: 'pack', packId: pack.id } : { name: 'pack' });
  startFocus({
    title: pack ? pack.topics.map((t) => t.title).join(', ') || pack.title : "Today's study",
    minutes: pack?.minutes || data.minutes,
    packId: pack?.id ?? null,
  });
}

// ---------------------------------------------------------------------------
// BAlarm
// ---------------------------------------------------------------------------

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function dayPart(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  const h = Number(iso.slice(11, 13));
  const part = h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'night';
  return `${WEEKDAYS[d.getDay()] ?? ''} ${part}`.trim();
}

/** "8:00" — the board shows the clock without AM/PM. */
function clock(iso: string): string {
  const h = Number(iso.slice(11, 13));
  return `${h % 12 || 12}:${iso.slice(14, 16)}`;
}

/** BAlarm, with the student's pack (preview: `pack` passed in). */
export function AlarmScreen({ data, pack: given }: { data: AlarmData; pack?: Pack | null }) {
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  const [pack, setPack] = useState<Pack | null>(given ?? null);
  useHardwareBackHandler(() => showAlarmScreen(null));

  useEffect(() => {
    if (given !== undefined || data.source !== 'daily') return;
    let alive = true;
    packApi
      .today()
      .then((out) => alive && out.ok && setPack(out.data))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [data.source, given]);

  const title = data.source === 'session' ? data.title : pack ? pack.topics.map((t) => t.title).join(', ') || pack.title : null;
  const chips: string[] = [];
  if (title) {
    chips.push(`${pack?.minutes || data.minutes} min`);
    if (pack) {
      if (pack.notes.length) chips.push(`${pack.notes.length} notes`);
      const mcq = pack.mcqTotal ?? pack.mcqCount;
      if (mcq) chips.push(`${mcq} MCQs`);
      const written = pack.writtenCount;
      if (written) chips.push(`${written} written`);
    }
  }

  return (
    <View style={[StyleSheet.absoluteFill, s.page]} accessibilityViewIsModal>
      <StatusBar style="light" />
      <NightBackdrop glow={night.glowAlarm} y={0.3} />
      <View style={[s.top, { paddingTop: insets.top + 66 }]}>
        <Bell />
        <Text style={s.eyebrow}>STUDY TIME</Text>
        <Text style={s.time} accessibilityRole="header">
          {clock(data.at)}
        </Text>
        <Text style={s.when}>{dayPart(data.at)}</Text>
      </View>

      {title ? (
        <Rise delay={80}>
          <View style={s.card}>
            <Text style={s.cardTitle} numberOfLines={3}>
              {title}
            </Text>
            <View style={s.chips}>
              {chips.map((c) => (
                <NightChip key={c} bg="rgba(255,255,255,0.14)" fg="#FFFFFF">
                  {c}
                </NightChip>
              ))}
            </View>
          </View>
        </Rise>
      ) : null}

      <View style={[s.bottom, { bottom: insets.bottom + 34 }]}>
        <SunButton label="Start studying" height={64} glow onPress={() => void startFromAlarm(data, pack, nav)} />
        <QuietButton
          label={`In ${SNOOZE_MINUTES} minutes`}
          dim={0.8}
          onPress={() => {
            void snoozeAlarm(data);
            showAlarmScreen(null);
          }}
        />
      </View>
    </View>
  );
}

/** The sun bell with its ring going out (`b-ring`); still when motion is reduced. */
function Bell() {
  const reduce = useReduceMotion();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reduce, t]);
  return (
    <View style={s.bellWrap}>
      {reduce ? null : (
        <Animated.View
          pointerEvents="none"
          style={[
            s.bellRing,
            {
              opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
              transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.5] }) }],
            },
          ]}
        />
      )}
      <View style={s.bell}>
        <Icon name="bell" size={36} color={look.navy} strokeWidth={2} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { backgroundColor: look.night, zIndex: 60, elevation: 60 },
  top: { alignItems: 'center' },
  bellWrap: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center' },
  bellRing: { ...StyleSheet.absoluteFill, borderRadius: 42, borderWidth: 2, borderColor: 'rgba(255,205,77,0.6)' },
  bell: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: look.sun,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 16px 34px rgba(255,205,77,0.35)',
  },
  eyebrow: { marginTop: 30, fontFamily: font.regular, fontSize: 13, lineHeight: 17, letterSpacing: 0.6, color: look.sun },
  time: {
    marginTop: 6,
    fontFamily: font.display,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -0.6,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  when: { marginTop: 2, fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: 'rgba(255,255,255,0.7)' },
  card: {
    marginTop: 48,
    marginHorizontal: 20,
    borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.1)',
    padding: 16,
  },
  cardTitle: { fontFamily: font.semiBold, fontSize: 16, lineHeight: 21, color: '#FFFFFF' },
  chips: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bottom: { position: 'absolute', left: 20, right: 20, alignItems: 'center', gap: 6 },
});

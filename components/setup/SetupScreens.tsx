import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import { KeyboardAvoider } from '../KeyboardAvoider';
import { LoadingScreen } from '../LoadingScreen';
import { Pop, Rise, useReduceMotion } from '../intro/motion';
import { PressScale } from '../home/homeMotion';
import { ActionButton, CircleButton, StartGlyph } from '../start/parts';
import { Bee } from '../mascot/Bee';
import { CalendarOverlay } from '../../screens/CalendarScreen';
import { AboutYou, loadAboutYou, loadSetupSeen, saveAboutYou, saveSetupSeen, StudyTrack } from '../../state/aboutYou';
import { useNavigation } from '../../state/NavigationProvider';
import { registerForPushNotificationsAsync, savePushToken } from '../../state/pushNotifications';
import { useHardwareBackHandler } from '../../utils/hardwareBack';
import { colors, look } from '../../theme';

/**
 * First-run setup (boards EAbout, EAllow): shown once per account on this
 * phone, right after a new account is made, and once to an existing account
 * that has never seen it. Sign up → About you → Reminders → the timetable
 * photo (board ASnap, the calendar's own screen) or straight to Home.
 * Every step can be skipped: Next works with nothing picked, and "Not now"
 * goes to Home.
 *
 * Mounted around the signed-in app in App.tsx, above ProjectProvider, so
 * the app (and PushNotificationRegistrar's own permission request) starts
 * only after the setup is done or skipped.
 */

const font = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semiBold: 'Manrope_600SemiBold',
  display: 'CabinetGrotesk-Bold',
} as const;

// Board colours with no token.
const TRACK_IDLE = '#E4E1EC';
const BELL_INK = '#5A5FD6';

type Step = 'loading' | 'about' | 'allow' | 'timetable' | 'done';

export function FirstRunGate({ userId, children }: { userId: string; children: ReactNode }) {
  const [step, setStep] = useState<Step>('loading');
  const [about, setAbout] = useState<AboutYou | null>(null);
  const { calendarPage, openCalendar } = useNavigation();

  useEffect(() => {
    let alive = true;
    void Promise.all([loadSetupSeen(userId), loadAboutYou(userId)]).then(([seen, saved]) => {
      if (!alive) return;
      // Already filled in (or already shown): straight in.
      if (seen || saved) {
        setStep('done');
        return;
      }
      void saveSetupSeen(userId);
      setStep('about');
    });
    return () => {
      alive = false;
    };
  }, [userId]);

  // The timetable photo is the calendar's own flow; closing it lands in Home.
  useEffect(() => {
    if (step === 'timetable' && calendarPage === null) setStep('done');
  }, [step, calendarPage]);

  if (step === 'done') return <>{children}</>;
  if (step === 'loading') return <LoadingScreen />;
  if (step === 'timetable') {
    return (
      <View style={styles.screen}>
        <CalendarOverlay />
      </View>
    );
  }
  if (step === 'about') {
    return (
      <AboutScreen
        initial={about}
        onSkip={() => setStep('done')}
        onNext={(next) => {
          setAbout(next);
          if (next.track || next.className) void saveAboutYou(userId, next);
          setStep('allow');
        }}
      />
    );
  }
  return (
    <AllowScreen
      onBack={() => setStep('about')}
      onTimetable={() => {
        openCalendar('timetable');
        setStep('timetable');
      }}
      onNotNow={() => setStep('done')}
    />
  );
}

// ---------------------------------------------------------------------------
// Shared: the top bar with the 3-step progress
// ---------------------------------------------------------------------------

function StepBar({ step, onBack }: { step: 1 | 2; onBack?: () => void }) {
  return (
    <View style={styles.topBar}>
      {onBack ? <CircleButton icon="back" label="Back" onPress={onBack} /> : <View style={styles.backSpace} />}
      <View style={styles.bars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {[1, 2, 3].map((n) => (
          <View key={n} style={[styles.bar, { backgroundColor: n <= step ? look.navy : TRACK_IDLE }]} />
        ))}
      </View>
      <Text style={styles.stepText}>{`${step} of 3`}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// EAbout
// ---------------------------------------------------------------------------

type TrackTile = { id: StudyTrack; title: string; sub: string; bg: string; ink: string; icon: ReactNode };

function trackIcon(id: StudyTrack, ink: string): ReactNode {
  const s = { fill: 'none', stroke: ink, strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={23} height={23} viewBox="0 0 24 24">
      {id === 'college' ? (
        <>
          <Path d="M2.5 9.5 12 5l9.5 4.5L12 14z" {...s} />
          <Path d="M6.5 11.8v4c1.5 1.5 3.3 2.2 5.5 2.2s4-.7 5.5-2.2v-4M21.5 9.5v5" {...s} />
        </>
      ) : id === 'class11_12' ? (
        <Path
          d="M12 6.8C10.4 5.6 8.1 5 5.2 5a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1c2.9 0 5.2.6 6.8 1.8 1.6-1.2 3.9-1.8 6.8-1.8a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1c-2.9 0-5.2.6-6.8 1.8zM12 6.8v13"
          {...s}
        />
      ) : id === 'neet' ? (
        <Path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.5 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" {...s} />
      ) : (
        <>
          <Circle cx={12} cy={12} r={1.6} {...s} />
          <Ellipse cx={12} cy={12} rx={9} ry={3.8} {...s} />
          <Ellipse cx={12} cy={12} rx={9} ry={3.8} transform="rotate(60 12 12)" {...s} />
          <Ellipse cx={12} cy={12} rx={9} ry={3.8} transform="rotate(120 12 12)" {...s} />
        </>
      )}
    </Svg>
  );
}

const TRACKS: Omit<TrackTile, 'icon'>[] = [
  { id: 'college', title: 'College', sub: 'Semester exams', bg: look.lavender, ink: look.lavenderInk },
  { id: 'class11_12', title: 'Class 11–12', sub: 'Board exams', bg: look.butter, ink: look.butterInk },
  { id: 'neet', title: 'NEET', sub: 'Medical entrance', bg: look.mintPale, ink: look.mintInk },
  { id: 'jee', title: 'JEE', sub: 'Engineering entrance', bg: look.sky, ink: look.skyInk },
];

export function AboutScreen({
  initial,
  onNext,
  onSkip,
  onBack,
}: {
  initial: AboutYou | null;
  onNext: (about: AboutYou) => void;
  /** Android back on the first step: skip the setup. */
  onSkip: () => void;
  onBack?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [track, setTrack] = useState<StudyTrack | null>(initial?.track ?? null);
  const [className, setClassName] = useState(initial?.className ?? '');
  useHardwareBackHandler(onBack ?? onSkip);

  return (
    <KeyboardAvoider style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.pad, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 120 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <StepBar step={1} onBack={onBack} />
        {/* The Hello bee greets a new student at the top of the first screen. */}
        <Bee pose="hello" size={120} style={styles.bee} />
        <Rise style={styles.beeGap}>
          <Text style={styles.h1} accessibilityRole="header">
            {'What are you\nstudying for?'}
          </Text>
        </Rise>

        <View style={styles.tiles} accessibilityRole="radiogroup">
          {TRACKS.map((t, i) => (
            <Pop key={t.id} delay={150 + i * 70} style={styles.tileCell}>
              <Tile tile={{ ...t, icon: trackIcon(t.id, t.ink) }} on={track === t.id} onPress={() => setTrack(track === t.id ? null : t.id)} />
            </Pop>
          ))}
        </View>

        <Rise delay={400}>
          <View style={styles.lab}>
            <Text style={styles.labText}>Your class</Text>
            <Text style={styles.labText}>to find classmates</Text>
          </View>
        </Rise>
        <Rise delay={450}>
          <ClassField value={className} onChangeText={setClassName} onSubmit={() => onNext({ track, className: className.trim() || null })} />
        </Rise>
      </ScrollView>

      <View style={[styles.bottom, { bottom: insets.bottom + 26 }]}>
        <ActionButton
          label="Next"
          trailing={<StartGlyph name="arrow" size={20} strokeWidth={2.4} color="#FFFFFF" />}
          onPress={() => onNext({ track, className: className.trim() || null })}
          style={styles.flex}
        />
      </View>
    </KeyboardAvoider>
  );
}

/** .e-tile: 124 high, radius 24, a white icon box; picked = a 2.5 navy ring and a navy tick. */
function Tile({ tile, on, onPress }: { tile: TrackTile; on: boolean; onPress: () => void }) {
  const reduce = useReduceMotion();
  const tick = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) {
      tick.setValue(on ? 1 : 0);
      return;
    }
    Animated.timing(tick, { toValue: on ? 1 : 0, duration: 260, easing: Easing.bezier(0.2, 0.8, 0.3, 1.5), useNativeDriver: true }).start();
  }, [on, reduce, tick]);

  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={`${tile.title}, ${tile.sub}`}
      accessibilityState={{ checked: on }}
      style={[styles.tile, { backgroundColor: tile.bg }, on && styles.tileOn]}
    >
      <View style={styles.tileIcon}>{tile.icon}</View>
      <View style={[styles.ck, on && styles.ckOn]}>
        <Animated.View style={{ opacity: tick, transform: [{ scale: tick.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
          <StartGlyph name="check" size={13} strokeWidth={3.2} color="#FFFFFF" />
        </Animated.View>
      </View>
      <View style={styles.tileWords}>
        <Text style={[styles.tileTitle, { color: tile.ink }]} numberOfLines={1}>
          {tile.title}
        </Text>
        <Text style={[styles.tileSub, { color: tile.ink }]} numberOfLines={1}>
          {tile.sub}
        </Text>
      </View>
    </PressScale>
  );
}

/** .e-f: 60 high, #F1EFF5, radius 20, the people mark; white inside a purple ring while typing. */
function ClassField({ value, onChangeText, onSubmit }: { value: string; onChangeText: (t: string) => void; onSubmit: () => void }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.field, focused && styles.fieldFocused]}>
      <StartGlyph name="team" size={20} color={look.soft} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder="CSE 3B, Govt. Engineering College"
        placeholderTextColor={look.soft}
        selectionColor={colors.purple}
        accessibilityLabel="Your class"
        autoCapitalize="words"
        returnKeyType="next"
        maxLength={80}
        onSubmitEditing={onSubmit}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.input}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------
// EAllow
// ---------------------------------------------------------------------------

type PushStatus = 'granted' | 'ask' | 'blocked' | null;

/** Whether this phone lets GroupMate send push; re-read when the app comes back from the phone's settings. */
function usePushStatus() {
  const [status, setStatus] = useState<PushStatus>(null);
  const refresh = useCallback(async () => {
    try {
      const perm = await Notifications.getPermissionsAsync();
      setStatus(perm.status === 'granted' ? 'granted' : perm.canAskAgain ? 'ask' : 'blocked');
    } catch {
      setStatus(null);
    }
  }, []);
  useEffect(() => {
    void refresh();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refresh();
    });
    return () => sub.remove();
  }, [refresh]);
  return { status, refresh };
}

type AllowRow = { key: string; title: string; sub: string; tile: string; icon: ReactNode; on: boolean; busy?: boolean; onPress: () => void };

export function AllowScreen({ onBack, onTimetable, onNotNow }: { onBack: () => void; onTimetable: () => void; onNotNow: () => void }) {
  const insets = useSafeAreaInsets();
  const push = usePushStatus();
  const [asking, setAsking] = useState(false);
  useHardwareBackHandler(onBack);

  async function allowPush() {
    if (push.status === 'granted' || asking) return;
    if (push.status === 'blocked') {
      // The phone won't ask again: its own settings are the only switch.
      void Linking.openSettings().catch(() => {});
      return;
    }
    setAsking(true);
    // The same request and token save the app makes after sign-in.
    const token = await registerForPushNotificationsAsync();
    if (token) await savePushToken(token).catch(() => {});
    setAsking(false);
    void push.refresh();
  }

  // Alarms and "Pause other apps" from the board wait for the alarm and
  // focus work (native, phase 4); only what the app can do today is listed.
  const rows: AllowRow[] = [
    {
      key: 'push',
      title: 'Notifications',
      sub: 'One morning plan',
      tile: look.lavender,
      icon: (
        <Svg width={23} height={23} viewBox="0 0 24 24">
          <Path
            d="M18 8.5a6 6 0 1 0-12 0c0 5-2.5 6.5-2.5 6.5h17S18 13.5 18 8.5zM13.7 19a2 2 0 0 1-3.4 0"
            fill="none"
            stroke={BELL_INK}
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      ),
      on: push.status === 'granted',
      busy: asking,
      onPress: allowPush,
    },
  ];

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.pad, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 170 }]}
        showsVerticalScrollIndicator={false}
      >
        <StepBar step={2} onBack={onBack} />
        <Rise style={styles.titleGap}>
          <Text style={styles.h1} accessibilityRole="header">
            {'Let it do\nthe reminding'}
          </Text>
        </Rise>
        <View style={styles.allowList}>
          {rows.map((r, i) => (
            <Rise key={r.key} delay={150 + i * 80} room>
              <AllowCard row={r} />
            </Rise>
          ))}
        </View>
      </ScrollView>

      <View style={[styles.bottomCol, { bottom: insets.bottom + 26 }]}>
        <ActionButton
          label="Next: your timetable"
          trailing={<StartGlyph name="arrow" size={20} strokeWidth={2.4} color="#FFFFFF" />}
          onPress={onTimetable}
          style={styles.fullWidth}
        />
        <Pressable onPress={onNotNow} accessibilityRole="button" hitSlop={6} style={styles.notNow}>
          <Text style={styles.notNowText}>Not now</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** .e-al: white, 84 high, radius 24; a 48 tile, the words, and the Allow / On pill. */
function AllowCard({ row }: { row: AllowRow }) {
  return (
    <Pressable
      onPress={row.onPress}
      disabled={row.on || row.busy}
      accessibilityRole="switch"
      accessibilityLabel={`${row.title}. ${row.sub}`}
      accessibilityState={{ checked: row.on, busy: !!row.busy }}
      style={styles.allowCard}
    >
      <View style={[styles.allowTile, { backgroundColor: row.tile }]}>{row.icon}</View>
      <View style={styles.allowWords}>
        <Text style={styles.allowTitle} numberOfLines={1}>
          {row.title}
        </Text>
        <Text style={styles.allowSub} numberOfLines={1}>
          {row.sub}
        </Text>
      </View>
      {row.on ? (
        <Pop key="on" style={[styles.pill, styles.pillOn]}>
          <StartGlyph name="check" size={12} strokeWidth={3.4} color={look.mintInk} />
          <Text style={[styles.pillText, { color: look.mintInk }]}>On</Text>
        </Pop>
      ) : (
        <View style={styles.pill}>
          <Text style={styles.pillText}>{row.busy ? '…' : 'Allow'}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  flex: {
    flex: 1,
  },
  fullWidth: {
    alignSelf: 'stretch',
  },
  // .a-pad
  pad: {
    paddingHorizontal: 20,
  },
  topBar: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
  },
  backSpace: {
    width: 44,
    height: 44,
  },
  bars: {
    flex: 1,
    flexDirection: 'row',
    gap: 5,
    marginHorizontal: 14,
  },
  bar: {
    flex: 1,
    height: 6,
    borderRadius: 3,
  },
  stepText: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  titleGap: {
    marginTop: 16,
  },
  bee: {
    marginTop: 14,
    marginLeft: -8,
  },
  beeGap: {
    marginTop: 6,
  },
  // The page title: the one display line on the page (owner's size rule, 5 Dec: 24-26, Cabinet Bold).
  h1: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 20,
  },
  tileCell: {
    width: '47.9%',
    flexGrow: 1,
  },
  tile: {
    height: 124,
    borderRadius: 24,
    padding: 14,
    justifyContent: 'space-between',
  },
  tileOn: {
    boxShadow: '0 0 0 2.5px #1E2257, 0 12px 22px rgba(30,34,87,0.16)',
  },
  tileIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ck: {
    position: 'absolute',
    right: 12,
    top: 12,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ckOn: {
    backgroundColor: look.navy,
  },
  tileWords: {
    gap: 1,
  },
  tileTitle: {
    fontFamily: font.semiBold,
    fontSize: 16,
    lineHeight: 21,
  },
  tileSub: {
    fontFamily: font.regular,
    fontSize: 12,
    lineHeight: 17,
    opacity: 0.85,
  },
  // .a-lab
  lab: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: 22,
    marginBottom: 10,
    marginHorizontal: 2,
  },
  labText: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  field: {
    height: 60,
    borderRadius: 20,
    backgroundColor: look.field,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 16,
    paddingRight: 8,
  },
  fieldFocused: {
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 2px #6C4CE8, 0 10px 22px rgba(108,76,232,0.14)',
  },
  input: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'stretch',
    fontFamily: font.medium,
    fontSize: 16,
    color: colors.ink,
    paddingVertical: 0,
    outlineWidth: 0,
  },
  // .a-bottom
  bottom: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    gap: 10,
  },
  bottomCol: {
    position: 'absolute',
    left: 20,
    right: 20,
    alignItems: 'center',
    gap: 4,
  },
  notNow: {
    height: 48,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  notNowText: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  allowList: {
    gap: 12,
    marginTop: 22,
  },
  allowCard: {
    minHeight: 84,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 14,
    paddingRight: 12,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  allowTile: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  allowWords: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  allowTitle: {
    fontFamily: font.semiBold,
    fontSize: 16,
    lineHeight: 21,
    color: colors.ink,
  },
  allowSub: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  pill: {
    height: 44,
    minWidth: 76,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: colors.purpleSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  pillOn: {
    backgroundColor: look.mintPale,
  },
  pillText: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.purple,
  },
});

import { ReactNode, useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { LoadingScreen } from '../LoadingScreen';
import { Pop, Rise } from '../intro/motion';
import { ActionButton, CircleButton, StartGlyph } from '../start/parts';
import { CalendarOverlay } from '../../screens/CalendarScreen';
import { AboutYou, loadAboutYou, loadSetupSeen, saveAboutYou, saveSetupSeen } from '../../state/aboutYou';
import { adoptStart, loadFirstDay } from '../../state/firstStart';
import { loadKnownCounts } from '../../state/knownCounts';
import { isMedCourse, type MbbsYear, type MedCourse } from '../../state/mbbs';
import { useNavigation } from '../../state/NavigationProvider';
import { registerForPushNotificationsAsync, savePushToken } from '../../state/pushNotifications';
import { useHardwareBackHandler } from '../../utils/hardwareBack';
import { colors, look } from '../../theme';
import { AboutStep, BooksStep, ReminderStep, SyllabusStep, YearStep } from './MbbsSetup';
import { StatusScrim } from '../StatusScrim';

/**
 * The setup (boards MAbout, then EAllow for most, or MYear, MSyllabus,
 * LBooks, LSnap for MBBS): shown once per account on this phone, right
 * after a new account is made, and once to an existing account that has
 * never seen it. Not shown to a student who came through StartScreen (22
 * Dec): the course is known by then. Every step can be skipped: Next works
 * with nothing picked, and "Not now" goes to Home. Android back goes back a
 * step; on the first it skips the setup.
 *
 *   College, Class 11–12, NEET · JEE: About → Reminders (EAllow) → the
 *   timetable photo (board ASnap, the calendar's own screen) or Home.
 *   MBBS: About → year → the NMC syllabus (saved) → books → the daily
 *   "what did you learn" reminder → Home.
 *
 * FirstRunGate is mounted around the signed-in app in App.tsx, above
 * ProjectProvider, so the app (and PushNotificationRegistrar's own
 * permission request) starts only after the setup is done or skipped.
 * Settings opens SetupFlow again ("What you study", "Daily snap reminder").
 */

const font = {
  regular: 'InclusiveSans_400Regular',
  medium: 'InclusiveSans_500Medium',
  semiBold: 'InclusiveSans_600SemiBold',
  display: 'CabinetGrotesk-Bold',
} as const;

// Board colours with no token.
const TRACK_IDLE = '#E4E1EC';
const BELL_INK = '#5A5FD6';

export function FirstRunGate({ userId, createdAt, children }: { userId: string; /** When the account was made. */ createdAt?: string; children: ReactNode }) {
  const [state, setState] = useState<'loading' | 'setup' | 'done'>('loading');
  const done = useCallback(() => setState('done'), []);

  useEffect(() => {
    let alive = true;
    void (async () => {
      await Promise.all([loadFirstDay(userId), loadKnownCounts(userId)]);
      // The course and the five questions from before the account (StartScreen): there is nothing left to ask.
      await adoptStart(userId, createdAt).catch(() => {});
      const [seen, saved] = await Promise.all([loadSetupSeen(userId), loadAboutYou(userId)]);
      if (!alive) return;
      // Already filled in (or already shown): straight in.
      if (seen || saved) {
        setState('done');
        return;
      }
      void saveSetupSeen(userId);
      setState('setup');
    })();
    return () => {
      alive = false;
    };
  }, [userId, createdAt]);

  if (state === 'done') return <>{children}</>;
  if (state === 'loading') return <LoadingScreen />;
  return <SetupFlow userId={userId} mode="first" initialAbout={null} onClose={done} />;
}

export type SetupStep = 'about' | 'allow' | 'timetable' | 'year' | 'syllabus' | 'books' | 'reminder';

/**
 * The steps, in order. `mode` 'first' is the first run; 'settings' is the
 * same flow opened again from Settings, where a non-MBBS pick saves and
 * closes (EAllow and the timetable belong to the first run), and where
 * `start` 'reminder' opens LSnap alone.
 */
export function SetupFlow({
  userId,
  mode,
  start = 'about',
  initialAbout,
  onClose,
}: {
  userId: string;
  mode: 'first' | 'settings';
  start?: 'about' | 'reminder';
  /** Known already (the first run: nothing); read from this phone when left out. */
  initialAbout?: AboutYou | null;
  onClose: () => void;
}) {
  const [step, setStep] = useState<SetupStep>(start);
  const [about, setAbout] = useState<AboutYou | null | undefined>(initialAbout);
  const { calendarPage, openCalendar } = useNavigation();

  useEffect(() => {
    if (initialAbout !== undefined) return;
    let alive = true;
    void loadAboutYou(userId).then((a) => alive && setAbout(a));
    return () => {
      alive = false;
    };
  }, [userId, initialAbout]);

  // The timetable photo is the calendar's own flow; closing it lands in Home.
  useEffect(() => {
    if (step === 'timetable' && calendarPage === null) onClose();
  }, [step, calendarPage, onClose]);

  const settings = mode === 'settings';

  if (step === 'reminder') {
    return (
      <ReminderStep
        userId={userId}
        mode={start === 'reminder' ? 'settings' : 'setup'}
        onDone={onClose}
        onBack={start === 'reminder' ? onClose : () => setStep('books')}
      />
    );
  }
  if (about === undefined) return <View style={styles.screen} />;
  if (step === 'timetable') {
    return (
      <View style={styles.screen}>
        <CalendarOverlay />
      </View>
    );
  }
  if (step === 'about') {
    return (
      <AboutStep
        initial={about}
        stepsFor={(t) => (isMedCourse(t) || t === null ? 5 : settings ? 0 : 3)}
        nextLabel={(t) => (settings && !isMedCourse(t) ? 'Save' : 'Next')}
        onBack={settings ? onClose : undefined}
        onSkip={onClose}
        onNext={(next) => {
          setAbout(next);
          if (next.track || next.className) void saveAboutYou(userId, next);
          if (isMedCourse(next.track)) setStep('year');
          else if (settings) onClose();
          else setStep('allow');
        }}
      />
    );
  }
  // MBBS, BAMS or BHMS: the same year, syllabus and books steps, each with its own syllabus.
  const course: MedCourse = isMedCourse(about?.track) ? about.track : 'mbbs';
  if (step === 'year') {
    return (
      <YearStep
        course={course}
        initialYear={about?.mbbsYear ?? null}
        initialCollege={isMedCourse(about?.track) ? about.className : null}
        onBack={() => setStep('about')}
        onNext={(year, college) => {
          const next: AboutYou = { track: course, className: college, mbbsYear: year };
          setAbout(next);
          void saveAboutYou(userId, next);
          setStep('syllabus');
        }}
      />
    );
  }
  if (step === 'syllabus') {
    return (
      <SyllabusStep userId={userId} course={course} year={about?.mbbsYear ?? 1} onBack={() => setStep('year')} onNext={() => setStep('books')} />
    );
  }
  if (step === 'books') {
    return <BooksStep course={course} year={about?.mbbsYear ?? 1} onBack={() => setStep('syllabus')} onNext={() => setStep('reminder')} />;
  }
  return (
    <AllowScreen
      onBack={() => setStep('about')}
      onTimetable={() => {
        openCalendar('timetable');
        setStep('timetable');
      }}
      onNotNow={onClose}
    />
  );
}

/**
 * "Your syllabus" for an MBBS, BAMS or BHMS student who started with the five
 * questions (first-day Today and Study): the year, then that year's syllabus,
 * and back. Drawn by PackScreens.
 */
export function CourseSyllabus({ userId, onClose }: { userId: string; onClose: () => void }) {
  const [about, setAbout] = useState<AboutYou | null>(null);
  const [year, setYear] = useState<MbbsYear | null>(null);
  useEffect(() => {
    let alive = true;
    void loadAboutYou(userId).then((a) => {
      if (alive) setAbout(a ?? { track: 'mbbs', className: null, mbbsYear: null });
    });
    return () => {
      alive = false;
    };
  }, [userId]);

  if (!about) return <View style={styles.screen} />;
  const course: MedCourse = isMedCourse(about.track) ? about.track : 'mbbs';
  if (year !== null) return <SyllabusStep userId={userId} course={course} year={year} steps={0} onBack={() => setYear(null)} onNext={onClose} />;
  return (
    <YearStep
      course={course}
      initialYear={about.mbbsYear ?? null}
      initialCollege={about.className}
      steps={0}
      onBack={onClose}
      onNext={(picked, college) => {
        const next: AboutYou = { track: course, className: college, mbbsYear: picked };
        setAbout(next);
        void saveAboutYou(userId, next);
        setYear(picked);
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// Shared: the top bar with the 3-step progress (EAllow)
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
      <StatusScrim />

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

import { ReactNode, useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { KeyboardAvoider } from '../components/KeyboardAvoider';
import { Sheet } from '../components/Sheet';
import { PressScale, Rise } from '../components/home/homeMotion';
import { ActionButton, CircleButton, ErrorNote, StartGlyph } from '../components/start/parts';
import { ClassFocusCard } from '../components/focus/timer/ClassFocusCard';
import { aboutChip, loadAboutYou } from '../state/aboutYou';
import { useAuth } from '../state/AuthProvider';
import { classShareMessage, classSpaceApi, MySpace, SpaceDeadline, SpaceDetail } from '../state/classSpace';
import { daysUntil, formatClock, fromYmd, useDeadlines } from '../state/deadlines';
import { forgetMyClass } from '../state/focusBoard';
import { useFocusRoutes } from '../state/focusTimer';
import { useNavigation } from '../state/NavigationProvider';
import { useHardwareBackHandler } from '../utils/hardwareBack';
import { colors, look } from '../theme';

/**
 * Board NClass: the class space. A rep adds the class's deadlines once and
 * everyone who joined with the code sees them in their own Home (backend
 * 0025_class_spaces: class_spaces, class_space_members, deadlines.class_space_id,
 * and the create/join/leave/regenerate RPCs).
 *
 * Left out of the board because the backend can't give them: "12/54 done"
 * (completions are private to each student) and the Class timetable card
 * (no shared timetable). With no class yet, the same page offers making
 * one or joining with a code.
 *
 * Opened from Settings › Class.
 */

const font = {
  regular: 'InclusiveSans_400Regular',
  medium: 'InclusiveSans_500Medium',
  semiBold: 'InclusiveSans_600SemiBold',
  display: 'CabinetGrotesk-Bold',
} as const;

const WEEK = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTH = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'none' }
  | { status: 'ready'; spaces: MySpace[]; current: MySpace };

export function ClassScreen({ onClose }: { onClose: () => void }) {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [pick, setPick] = useState<string | null>(null);

  const refresh = useCallback(
    async (prefer?: string) => {
      const out = await classSpaceApi.mySpaces();
      if (out.error !== null) {
        setLoad({ status: 'error', message: out.error });
        return;
      }
      if (out.data.length === 0) {
        setLoad({ status: 'none' });
        return;
      }
      const want = prefer ?? pick;
      const current = out.data.find((s) => s.id === want) ?? out.data[0];
      setPick(current.id);
      setLoad({ status: 'ready', spaces: out.data, current });
    },
    [pick]
  );

  useEffect(() => {
    void refresh();
    // Only on open; later refreshes are explicit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (load.status === 'ready') {
    return (
      <ClassSpaceView
        key={load.current.id}
        space={load.current}
        others={load.spaces.filter((s) => s.id !== load.current.id)}
        onClose={onClose}
        onSwitch={(id) => void refresh(id)}
        onChanged={(id) => void refresh(id)}
        onLeft={() => {
          setPick(null);
          void refresh('');
        }}
      />
    );
  }
  return (
    <ClassStart
      loading={load.status === 'loading'}
      loadError={load.status === 'error' ? load.message : null}
      onClose={onClose}
      onReady={(id) => void refresh(id)}
    />
  );
}

// ---------------------------------------------------------------------------
// The navy header (shared by both states)
// ---------------------------------------------------------------------------

function Header({
  title,
  onBack,
  chip,
  onMore,
  children,
}: {
  title: string;
  onBack: () => void;
  chip?: string | null;
  onMore?: () => void;
  children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 20 }]}>
      <View style={styles.headerCircles} pointerEvents="none">
        <Svg width={260} height={260} viewBox="0 0 260 260">
          <Circle cx={130} cy={130} r={128} fill="#fff" opacity={0.05} />
          <Circle cx={130} cy={130} r={78} fill="#fff" opacity={0.05} />
        </Svg>
      </View>
      <View style={styles.topBar}>
        <CircleButton icon="back" label="Back" tone="glass" onPress={onBack} />
        {chip ? (
          <View style={styles.chip}>
            <Text style={styles.chipText}>{chip}</Text>
          </View>
        ) : null}
        {onMore ? (
          <PressScale onPress={onMore} accessibilityRole="button" accessibilityLabel="More" hitSlop={4} style={styles.glassCircle}>
            <Svg width={18} height={18} viewBox="0 0 24 24">
              <Circle cx={5.5} cy={12} r={1.7} fill="#FFFFFF" />
              <Circle cx={12} cy={12} r={1.7} fill="#FFFFFF" />
              <Circle cx={18.5} cy={12} r={1.7} fill="#FFFFFF" />
            </Svg>
          </PressScale>
        ) : (
          <View style={styles.glassSpace} />
        )}
      </View>
      <Text style={styles.h1} accessibilityRole="header" numberOfLines={2}>
        {title}
      </Text>
      {children}
    </View>
  );
}

// ---------------------------------------------------------------------------
// A class: board NClass
// ---------------------------------------------------------------------------

function ClassSpaceView({
  space,
  others,
  onClose,
  onSwitch,
  onChanged,
  onLeft,
}: {
  space: MySpace;
  others: MySpace[];
  onClose: () => void;
  onSwitch: (id: string) => void;
  onChanged: (id: string) => void;
  onLeft: () => void;
}) {
  const { session } = useAuth();
  const me = session?.user.id;
  const { addDeadlineOpen, openAddDeadline } = useNavigation();
  const { setClassTarget, reload: reloadHome } = useDeadlines();
  const [detail, setDetail] = useState<SpaceDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const isRep = space.role === 'rep';

  const loadDetail = useCallback(async () => {
    const out = await classSpaceApi.detail(space.id);
    if (out.error !== null) setError(out.error);
    else {
      setError(null);
      setDetail(out.data);
    }
  }, [space.id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  // "Add for class" borrows the app's Add a deadline flow, aimed at this class
  // while it is open; when it closes, the aim is cleared and the list re-read.
  useEffect(() => {
    if (addDeadlineOpen) return;
    setClassTarget?.(null);
    void loadDetail();
  }, [addDeadlineOpen, setClassTarget, loadDetail]);

  // The focus room and board open over this page and take back themselves.
  const focusOver = useFocusRoutes().length > 0;
  useHardwareBackHandler(onClose, !menuOpen && !joinOpen && !leaveOpen && !addDeadlineOpen && !focusOver);

  async function share() {
    try {
      await Share.share({ message: classShareMessage(space) });
    } catch {
      // Share sheet dismissed.
    }
  }

  function addForClass() {
    setClassTarget?.(space.id);
    openAddDeadline();
  }

  async function newLink() {
    setMenuOpen(false);
    const out = await classSpaceApi.newCode(space.id);
    if (out.error !== null) setError(out.error);
    else onChanged(space.id);
  }

  async function leave() {
    setBusy(true);
    const out = await classSpaceApi.leave(space.id);
    setBusy(false);
    setLeaveOpen(false);
    if (out.error !== null) {
      setError(out.error);
      return;
    }
    void reloadHome();
    forgetMyClass();
    onLeft();
  }

  const reps = detail?.reps ?? [];
  const upcoming = detail?.deadlines ?? [];

  return (
    <View style={styles.screen}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollPad}>
        <Header title={space.name} onBack={onClose} chip={isRep ? "You're a rep" : null} onMore={() => setMenuOpen(true)}>
          <View style={styles.stats}>
            <Stat value={detail ? String(detail.memberCount) : '–'} label={detail?.memberCount === 1 ? 'classmate' : 'classmates'} />
            <Stat value={detail ? String(upcoming.length) : '–'} label="coming up" />
            <View style={styles.stat}>
              <View style={styles.faces}>
                {reps.slice(0, 3).map((p, i) => (
                  <View key={p.id} style={[styles.face, { backgroundColor: p.bg }, i > 0 && styles.faceOverlap]}>
                    <Text style={[styles.faceText, { color: p.fg }]}>{p.initials}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.statLabel}>{reps.length === 1 ? '1 rep' : `${reps.length} reps`}</Text>
            </View>
          </View>
        </Header>

        <View style={styles.body}>
          <Rise>
            <View style={styles.actions}>
              <PressScale onPress={share} accessibilityRole="button" accessibilityLabel="Share link" containerStyle={styles.flex} style={styles.softBtn}>
                <StartGlyph name="share" size={18} strokeWidth={2.2} color={colors.purple} />
                <Text style={styles.softBtnText}>Share link</Text>
              </PressScale>
              {isRep ? (
                <ActionButton
                  label="Add for class"
                  leading={<PlusMark />}
                  onPress={addForClass}
                  style={styles.flex}
                />
              ) : null}
            </View>
          </Rise>

          {error ? <ErrorNote style={styles.errorGap}>{error}</ErrorNote> : null}

          <Rise delay={40}>
            <View style={styles.focusGap}>
              <ClassFocusCard spaceId={space.id} spaceName={space.name} />
            </View>
          </Rise>

          <Rise delay={60}>
            <View style={styles.lab}>
              <Text style={styles.labText} accessibilityRole="header">
                Coming up
              </Text>
              <Text style={styles.labText}>in everyone's Home</Text>
            </View>
            <View style={styles.card}>
              <View style={styles.cardClip}>
                {upcoming.length === 0 ? (
                  <View style={styles.emptyRow}>
                    <Text style={styles.emptyText}>{detail ? 'Nothing coming up' : 'Loading…'}</Text>
                  </View>
                ) : (
                  upcoming.map((d, i) => (
                    <DeadlineRow
                      key={d.id}
                      d={d}
                      first={i === 0}
                      by={d.ownerId === me ? 'you' : detail?.people[d.ownerId]?.name.split(' ')[0] ?? null}
                    />
                  ))
                )}
              </View>
            </View>
          </Rise>
        </View>
      </ScrollView>

      <Sheet visible={menuOpen} onClose={() => setMenuOpen(false)}>
        <View style={styles.menu}>
          {others.map((o) => (
            <MenuRow
              key={o.id}
              label={o.name}
              onPress={() => {
                setMenuOpen(false);
                onSwitch(o.id);
              }}
            />
          ))}
          <MenuRow
            label="Join another class"
            onPress={() => {
              setMenuOpen(false);
              setJoinOpen(true);
            }}
          />
          {isRep ? <MenuRow label="New link" onPress={newLink} /> : null}
          <MenuRow
            label="Leave class"
            danger
            onPress={() => {
              setMenuOpen(false);
              setLeaveOpen(true);
            }}
          />
        </View>
      </Sheet>

      <Sheet visible={joinOpen} onClose={() => setJoinOpen(false)}>
        <View style={styles.menu}>
          <JoinBox
            onJoined={(id) => {
              setJoinOpen(false);
              void reloadHome();
              onChanged(id);
            }}
          />
        </View>
      </Sheet>

      <ConfirmDialog
        visible={leaveOpen}
        title={`Leave ${space.name}?`}
        message="Its deadlines leave your Home."
        confirmLabel={busy ? 'Leaving…' : 'Leave'}
        destructive
        onConfirm={() => void leave()}
        onCancel={() => setLeaveOpen(false)}
      />
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function PlusMark() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path d="M12 5.5v13M5.5 12h13" fill="none" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" />
    </Svg>
  );
}

/** .f-row with an .a-dtile: coral when due within two days, otherwise mint / lavender in turn. */
function DeadlineRow({ d, first, by }: { d: SpaceDeadline; first: boolean; by: string | null }) {
  const n = daysUntil(d.dueOn);
  const date = fromYmd(d.dueOn);
  const tone = n <= 2 ? [colors.redSoft, colors.redText] : date.getDate() % 2 ? [look.mintPale, look.mintInk] : [look.lavender, look.lavenderInk];
  const top = n < 7 ? WEEK[date.getDay()] : MONTH[date.getMonth()];
  const sub = [d.details || d.course, by ? `by ${by}` : null].filter(Boolean).join(' · ');
  return (
    <View style={styles.row}>
      {first ? null : <View style={styles.divider} />}
      <View style={[styles.dtile, { backgroundColor: tone[0] }]}>
        <Text style={[styles.dtileTop, { color: tone[1] }]}>{top}</Text>
        <Text style={[styles.dtileDay, { color: tone[1] }]}>{date.getDate()}</Text>
      </View>
      <View style={styles.rowWords}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {d.title}
        </Text>
        {sub ? (
          <Text style={styles.rowSub} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      {d.dueTime ? <Text style={styles.rowEnd}>{formatClock(d.dueTime)}</Text> : null}
    </View>
  );
}

function MenuRow({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.menuRow, pressed && styles.menuPressed]}>
      <Text style={[styles.menuText, danger && styles.menuDanger]} numberOfLines={1}>
        {label}
      </Text>
      {danger ? null : <StartGlyph name="next" size={16} strokeWidth={2.2} color={look.soft} />}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// No class yet: make one, or join with a code
// ---------------------------------------------------------------------------

function ClassStart({
  loading,
  loadError,
  onClose,
  onReady,
}: {
  loading: boolean;
  loadError: string | null;
  onClose: () => void;
  onReady: (id: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const { reload: reloadHome } = useDeadlines();
  const [name, setName] = useState('');
  const [making, setMaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useHardwareBackHandler(onClose);

  // The class typed in setup ("CSE 3B, Govt. Engineering College") is the suggestion.
  useEffect(() => {
    const id = session?.user.id;
    if (!id) return;
    void loadAboutYou(id).then((a) => {
      const suggestion = a?.className ?? aboutChip(a);
      if (suggestion) setName((n) => n || suggestion);
    });
  }, [session?.user.id]);

  async function make() {
    if (!name.trim() || making) return;
    setMaking(true);
    setError(null);
    const out = await classSpaceApi.create(name);
    setMaking(false);
    if (out.error !== null) setError(out.error);
    else onReady(out.data.id);
  }

  return (
    <KeyboardAvoider style={styles.screen}>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        <Header title="Your class" onBack={onClose} />
        <View style={styles.body}>
          {loading ? (
            <Text style={styles.emptyText}>Loading…</Text>
          ) : (
            <Rise>
              {loadError ? <ErrorNote style={styles.errorBottom}>{loadError}</ErrorNote> : null}
              <View style={[styles.lab, styles.labFirst]}>
                <Text style={styles.labText} accessibilityRole="header">
                  Make a class
                </Text>
                <Text style={styles.labText}>you'll be the rep</Text>
              </View>
              <Field value={name} onChangeText={setName} placeholder="CSE 3B, Govt. Engineering College" label="Class name" onSubmit={make} />
              <ActionButton label="Make the class" onPress={make} loading={making} disabled={!name.trim()} style={styles.makeBtn} />
              {error ? <ErrorNote style={styles.errorGap}>{error}</ErrorNote> : null}

              <View style={styles.lab}>
                <Text style={styles.labText} accessibilityRole="header">
                  Have a code?
                </Text>
              </View>
              <JoinBox
                onJoined={(id) => {
                  void reloadHome();
                  onReady(id);
                }}
              />
            </Rise>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoider>
  );
}

function JoinBox({ onJoined }: { onJoined: (spaceId: string) => void }) {
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function join() {
    if (code.trim().length < 6 || joining) return;
    setJoining(true);
    setError(null);
    const out = await classSpaceApi.join(code);
    setJoining(false);
    if (out.error !== null) setError(out.error);
    else {
      forgetMyClass();
      onJoined(out.data);
    }
  }

  return (
    <View style={styles.joinBox}>
      <View style={styles.joinRow}>
        <View style={styles.flex}>
          <Field value={code} onChangeText={(t) => setCode(t.toUpperCase())} placeholder="Class code" label="Class code" code onSubmit={join} />
        </View>
        <PressScale
          onPress={join}
          disabled={code.trim().length < 6 || joining}
          accessibilityRole="button"
          accessibilityLabel="Join"
          accessibilityState={{ disabled: code.trim().length < 6 || joining }}
          style={[styles.joinBtn, code.trim().length < 6 && styles.joinBtnOff]}
        >
          <Text style={styles.softBtnText}>{joining ? 'Joining…' : 'Join'}</Text>
        </PressScale>
      </View>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
    </View>
  );
}

function Field({
  value,
  onChangeText,
  placeholder,
  label,
  code,
  onSubmit,
}: {
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
  label: string;
  code?: boolean;
  onSubmit: () => void;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.field, focused && styles.fieldFocused]}>
      {code ? null : <StartGlyph name="team" size={20} color={look.soft} />}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={look.soft}
        selectionColor={colors.purple}
        accessibilityLabel={label}
        autoCapitalize={code ? 'characters' : 'words'}
        autoCorrect={!code}
        maxLength={code ? 12 : 80}
        returnKeyType="go"
        onSubmitEditing={onSubmit}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.input, code && value ? styles.inputCode : null]}
      />
    </View>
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
  scrollPad: {
    paddingBottom: 40,
  },
  header: {
    backgroundColor: look.navy,
    paddingHorizontal: 20,
    paddingBottom: 60,
    overflow: 'hidden',
  },
  headerCircles: {
    position: 'absolute',
    right: -90,
    top: -90,
  },
  topBar: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  glassCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glassSpace: {
    width: 44,
  },
  // .a-chip on the sun.
  chip: {
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: look.sun,
    justifyContent: 'center',
  },
  chipText: {
    fontFamily: font.regular,
    fontSize: 12,
    lineHeight: 16,
    color: look.navy,
  },
  // The page title (owner's size rule, 5 Dec: 24-26 Cabinet Bold).
  h1: {
    marginTop: 14,
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: '#FFFFFF',
  },
  stats: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  stat: {
    flex: 1,
    height: 72,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingVertical: 11,
    paddingHorizontal: 13,
    justifyContent: 'space-between',
  },
  statValue: {
    fontFamily: font.semiBold,
    fontSize: 18,
    lineHeight: 22,
    color: '#FFFFFF',
  },
  statLabel: {
    fontFamily: font.regular,
    fontSize: 12,
    lineHeight: 16,
    color: 'rgba(255,255,255,0.8)',
  },
  faces: {
    flexDirection: 'row',
    minHeight: 26,
  },
  face: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceOverlap: {
    marginLeft: -7,
  },
  faceText: {
    fontFamily: font.medium,
    fontSize: 9,
    lineHeight: 12,
  },
  // .n-body: the cream sheet over the header's foot.
  body: {
    marginTop: -34,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 20,
    paddingHorizontal: 20,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  // Same height as the purple pill beside it (ActionButton is 56).
  softBtn: {
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.purpleSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  softBtnText: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.purple,
  },
  errorGap: {
    marginTop: 12,
  },
  focusGap: {
    marginTop: 22,
  },
  errorBottom: {
    marginBottom: 4,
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
  labFirst: {
    marginTop: 4,
  },
  labText: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  cardClip: {
    borderRadius: 24,
    overflow: 'hidden',
  },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 12,
    paddingRight: 14,
  },
  divider: {
    position: 'absolute',
    left: 66,
    right: 14,
    top: 0,
    height: 0.5,
    backgroundColor: look.hairline,
  },
  dtile: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dtileTop: {
    fontFamily: font.regular,
    fontSize: 12,
    lineHeight: 14,
    letterSpacing: 0.3,
  },
  dtileDay: {
    fontFamily: font.semiBold,
    fontSize: 15,
    lineHeight: 17,
  },
  rowWords: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  rowTitle: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  rowSub: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  rowEnd: {
    fontFamily: font.regular,
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
  },
  emptyRow: {
    minHeight: 64,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  emptyText: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors.muted,
  },
  menu: {
    paddingHorizontal: 8,
    paddingBottom: 12,
  },
  menuRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  menuPressed: {
    backgroundColor: 'rgba(21,21,26,0.04)',
  },
  menuText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  menuDanger: {
    color: colors.redText,
  },
  makeBtn: {
    marginTop: 12,
  },
  joinBox: {
    gap: 10,
  },
  joinRow: {
    flexDirection: 'row',
    gap: 10,
  },
  joinBtn: {
    height: 60,
    paddingHorizontal: 22,
    borderRadius: 20,
    backgroundColor: colors.purpleSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinBtnOff: {
    opacity: 0.5,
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
  inputCode: {
    letterSpacing: 1.5,
  },
});

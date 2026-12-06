import { useEffect, useMemo, useState } from 'react';
import { AppState, Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { ActionButton } from '../../start/parts';
import { ConfirmDialog } from '../../ConfirmDialog';
import { PressScale } from '../../home/homeMotion';
import { NightBackdrop } from '../parts';
import { AppBlock, BlockKind, INSTAGRAM, REELS_APPS, YOUTUBE } from '../../../modules/app-block';
import { AppInfo } from '../../../modules/screen-time';
import {
  appName,
  finishAccess,
  loadPickApps,
  openForTwoMinutes,
  passesLeft,
  PickApp,
  pickedPkgs,
  saveBlockPrefs,
  useAppInfo,
  useBlockPrefs,
} from '../../../state/appBlock';
import {
  abandonTimer,
  blockedPkgs,
  clockText,
  closeFocusRoute,
  phaseFraction,
  sessionEndsAt,
  showTimer,
  TimerSession,
  useTimerSession,
  wallClock,
} from '../../../state/focusTimer';
import { spanText } from '../../../state/screenTime';
import { colors, look } from '../../../theme';
import { Appear, DarkChip, font, fx, GlassCircle, Glyph, QuietText, Ring, SunAction } from './parts';

/**
 * App pausing (part 3), boards XApps (pick apps), XAccess (the Accessibility
 * disclosure, shown before the first paused session), XPaused (what a
 * paused app brings up) and XStrict (Strict mode while a focus phase runs).
 * The dark TTimer card for the paused apps is here too.
 *
 * Copy follows the boards, except Strict mode's exit: the board said "ends
 * your streak", which is not what happens. It ends the session without
 * saving it, so it reads "this session won't count".
 */

const C = {
  line: '#ECEAF0',
  ring: '#C9C4D6',
  hint: '#8E8A99',
  chip: '#F1EFF5',
  chipInk: '#4A4757',
  okBg: '#EAF8F2',
  okInk: '#147A52',
  noBg: '#FFF0EF',
  noInk: '#C4403B',
  amberBg: '#FFF7E5',
  amberIcon: '#9A6400',
  amberInk: '#6B5000',
} as const;

const CARD_SHADOW = '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)';

// ---------------------------------------------------------------------------
// App icons
// ---------------------------------------------------------------------------

/** An app's icon (`app()` on the boards), or its first letter. `lock`: the paused badge. */
export function AppTile({
  pkg,
  info,
  size,
  lock,
  dim,
  ring = look.night,
}: {
  pkg: string;
  info: AppInfo | undefined;
  size: number;
  lock?: boolean;
  dim?: boolean;
  ring?: string;
}) {
  const radius = Math.round(size * 0.3);
  const badge = Math.round(size * 0.46);
  const name = appName(pkg, info);
  return (
    <View style={{ width: size, height: size }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={[{ width: size, height: size, borderRadius: radius, overflow: 'hidden' }, dim && a.dim]}>
        {info?.icon ? (
          <Image source={{ uri: info.icon }} style={{ width: size, height: size }} accessibilityIgnoresInvertColors />
        ) : (
          <View style={[a.blank, { width: size, height: size }]}>
            <Text style={[a.blankText, { fontSize: Math.round(size * 0.42), lineHeight: Math.round(size * 0.52) }]}>{name.slice(0, 1).toUpperCase()}</Text>
          </View>
        )}
      </View>
      {lock ? (
        <View style={[a.badge, { width: badge, height: badge, borderRadius: badge / 2, borderColor: ring }]}>
          <Glyph name="lock" size={Math.round(size * 0.26)} color={look.sun} strokeWidth={2.4} />
        </View>
      ) : null}
    </View>
  );
}

/** Up to three icons overlapping (TStart's "Pause apps" row). */
export function AppStack({ pkgs, size, ring }: { pkgs: string[]; size: number; ring: string }) {
  const info = useAppInfo(pkgs, 66);
  return (
    <View style={a.stack}>
      {pkgs.slice(0, 3).map((p, i) => (
        <View key={p} style={[i > 0 && { marginLeft: -5 }, { zIndex: 5 - i, borderRadius: Math.round(size * 0.3) + 2, borderWidth: 2, borderColor: ring }]}>
          <AppTile pkg={p} info={info[p]} size={size} />
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------
// XApps: pick the apps to pause
// ---------------------------------------------------------------------------

export function AppsScreen({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const saved = useBlockPrefs();
  const [apps, setApps] = useState<Set<string>>(() => new Set(saved.apps));
  const [reels, setReels] = useState<Set<string>>(() => new Set(saved.reels));
  const [list, setList] = useState<PickApp[] | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    setApps(new Set(saved.apps));
    setReels(new Set(saved.reels));
  }, [saved]);

  useEffect(() => {
    let alive = true;
    void loadPickApps().then((rows) => alive && setList(rows));
    return () => {
      alive = false;
    };
  }, []);

  const q = query.trim().toLowerCase();
  const match = (x: PickApp) => !q || x.label.toLowerCase().includes(q);
  const reelRows = (list ?? []).filter((x) => x.pkg in REELS_APPS && match(x));
  const wholeRows = (list ?? []).filter((x) => !x.always && match(x));
  const always = (list ?? []).filter((x) => x.always).map((x) => x.label);
  const shownPkgs = useMemo(() => (list ?? []).filter((x) => !x.always).map((x) => x.pkg), [list]);
  const info = useAppInfo(shownPkgs, 96);
  const count = new Set([...apps, ...reels]).size;

  function flip(set: Set<string>, pkg: string, put: (s: Set<string>) => void) {
    const next = new Set(set);
    if (next.has(pkg)) next.delete(pkg);
    else next.add(pkg);
    put(next);
  }

  function save() {
    saveBlockPrefs({ apps: [...apps], reels: [...reels] });
    onClose();
  }

  return (
    <View style={[StyleSheet.absoluteFill, a.light]} accessibilityViewIsModal>
      <StatusBar style="dark" />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[a.pad, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 120 }]}
      >
        <View style={a.topb}>
          <GlassCircle tone="white" glyph="back" label="Back" onPress={onClose} />
        </View>
        <Text style={a.h1} accessibilityRole="header">
          Apps to pause
        </Text>
        <View style={a.search}>
          <Glyph name="search" size={18} color={C.hint} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search apps"
            placeholderTextColor={C.hint}
            accessibilityLabel="Search apps"
            autoCorrect={false}
            style={a.searchInput}
          />
        </View>

        {list === null ? (
          <View style={[a.card, a.note]}>
            <Text style={a.noteText}>Finding your apps…</Text>
          </View>
        ) : (
          <>
            {reelRows.length > 0 ? (
              <>
                <View style={a.lab}>
                  <Text style={a.labText}>Reels and Shorts only</Text>
                  <Text style={a.labText}>rest of the app stays open</Text>
                </View>
                <View style={[a.card, a.clip]}>
                  {reelRows.map((x, i) => (
                    <PickRow
                      key={x.pkg}
                      pkg={x.pkg}
                      info={info[x.pkg]}
                      title={REELS_APPS[x.pkg]}
                      meta={x.todayMs !== null && x.todayMs >= 60_000 ? `${spanText(x.todayMs)} today` : null}
                      on={reels.has(x.pkg)}
                      first={i === 0}
                      delay={150 + i * 50}
                      onPress={() => flip(reels, x.pkg, setReels)}
                    />
                  ))}
                </View>
              </>
            ) : null}

            <View style={a.lab}>
              <Text style={a.labText}>Whole app</Text>
            </View>
            <View style={[a.card, a.clip]}>
              {wholeRows.length === 0 ? (
                <View style={a.note}>
                  <Text style={a.noteText}>{q ? 'No app with that name' : 'No apps found'}</Text>
                </View>
              ) : (
                wholeRows.map((x, i) => (
                  <PickRow
                    key={x.pkg}
                    pkg={x.pkg}
                    info={info[x.pkg]}
                    title={x.label}
                    meta={x.todayMs !== null && x.todayMs >= 60_000 ? `${spanText(x.todayMs)} today` : null}
                    on={apps.has(x.pkg)}
                    first={i === 0}
                    delay={i < 8 ? 250 + i * 50 : 0}
                    onPress={() => flip(apps, x.pkg, setApps)}
                  />
                ))
              )}
            </View>

            {always.length > 0 && !q ? (
              <>
                <View style={a.lab}>
                  <Text style={a.labText}>Always open</Text>
                </View>
                <View style={a.chips}>
                  {always.slice(0, 8).map((t) => (
                    <View key={t} style={a.chip}>
                      <Text style={a.chipText} numberOfLines={1}>
                        {t}
                      </Text>
                    </View>
                  ))}
                </View>
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      <View style={[a.bottom, { bottom: insets.bottom + 24 }]}>
        <ActionButton label={count > 0 ? `Save · ${count} ${count === 1 ? 'app' : 'apps'}` : 'Save'} onPress={save} style={a.stretch} />
      </View>
    </View>
  );
}

function PickRow({
  pkg,
  info,
  title,
  meta,
  on,
  first,
  delay,
  onPress,
}: {
  pkg: string;
  info: AppInfo | undefined;
  title: string;
  meta: string | null;
  on: boolean;
  first: boolean;
  delay: number;
  onPress: () => void;
}) {
  const row = (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={`Pause ${title}${meta ? `, ${meta}` : ''}`}
      style={({ pressed }) => [a.row, pressed && a.rowPressed]}
    >
      {!first ? <View style={a.rowLine} /> : null}
      <AppTile pkg={pkg} info={info} size={40} />
      <View style={a.rowText}>
        <Text style={a.rowTitle} numberOfLines={1}>
          {title}
        </Text>
        {meta ? <Text style={a.rowMeta}>{meta}</Text> : null}
      </View>
      <View style={[a.check, on && a.checkOn]}>{on ? <Glyph name="check" size={13} color="#FFFFFF" strokeWidth={3} /> : null}</View>
    </Pressable>
  );
  return delay > 0 ? (
    <Appear from="right" delay={delay}>
      {row}
    </Appear>
  ) : (
    row
  );
}

// ---------------------------------------------------------------------------
// XAccess: the Accessibility disclosure
// ---------------------------------------------------------------------------

export function AccessScreen({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const prefs = useBlockPrefs();
  const picked = pickedPkgs(prefs);
  const hero = picked.includes(INSTAGRAM) ? INSTAGRAM : (picked[0] ?? INSTAGRAM);
  const info = useAppInfo([hero], 168);
  const [waiting, setWaiting] = useState(false);

  // Back from Android settings with it on: go on.
  useEffect(() => {
    if (AppBlock.isEnabled()) {
      finishAccess(true);
      return;
    }
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      setWaiting(false);
      if (AppBlock.isEnabled()) finishAccess(true);
    });
    return () => sub.remove();
  }, []);

  async function turnOn() {
    setWaiting(true);
    const opened = await AppBlock.openSettings();
    if (!opened) setWaiting(false);
    // The preview's stand-in turns on without leaving the app.
    if (AppBlock.isEnabled()) finishAccess(true);
  }

  const restricted = Platform.OS === 'android' && Number(Platform.Version) >= 33;

  return (
    <View style={[StyleSheet.absoluteFill, a.light]} accessibilityViewIsModal>
      <StatusBar style="dark" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[a.pad, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 170 }]}>
        <View style={a.topb}>
          <GlassCircle tone="white" glyph="back" label="Back" onPress={onBack} />
        </View>
        <Appear from="none" delay={100}>
          <View style={a.heroIcon}>
            <AppTile pkg={hero} info={info[hero]} size={56} />
            <View style={a.heroBadge}>
              <Glyph name="lock" size={15} color={look.sun} strokeWidth={2.4} />
            </View>
          </View>
        </Appear>
        <Text style={[a.h1, a.h1Access]} accessibilityRole="header">
          Pause apps while{'\n'}you study
        </Text>

        <View style={a.lab}>
          <Text style={a.labText}>Uses Android Accessibility to</Text>
        </View>
        <View style={[a.card, a.promise]}>
          <Promise ok delay={200} text="See which app is open, only in focus" />
          <Promise ok delay={270} text="Spot Reels and Shorts on screen" />
        </View>
        <View style={a.lab}>
          <Text style={a.labText}>It never</Text>
        </View>
        <View style={[a.card, a.promise]}>
          <Promise ok={false} delay={340} text="Reads messages, passwords or typing" />
          <Promise ok={false} delay={410} text="Sends any of it off this phone" />
        </View>

        {restricted ? (
          <PressScale
            to={0.99}
            onPress={() => void AppBlock.openAppInfo()}
            accessibilityRole="button"
            accessibilityLabel="Restricted setting? Open App info, then the three-dot menu, then Allow restricted settings"
            style={a.amber}
          >
            <Glyph name="shield" size={18} color={C.amberIcon} />
            <Text style={a.amberText}>“Restricted setting”? App info › ⋮ › Allow restricted settings</Text>
          </PressScale>
        ) : null}
      </ScrollView>

      <View style={[a.bottom, a.bottomGap, { bottom: insets.bottom + 24 }]}>
        <ActionButton label="Agree and turn on" loading={waiting} onPress={() => void turnOn()} style={a.stretch} />
        <PressScale onPress={() => finishAccess(false)} accessibilityRole="button" accessibilityLabel="Not now" style={a.textBtn}>
          <Text style={a.textBtnText}>Not now</Text>
        </PressScale>
      </View>
    </View>
  );
}

function Promise({ ok, text, delay }: { ok: boolean; text: string; delay: number }) {
  return (
    <Appear from="right" delay={delay}>
      <View style={a.promiseRow}>
        <View style={[a.promiseIcon, { backgroundColor: ok ? C.okBg : C.noBg }]}>
          {ok ? (
            <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
              <Path d="m6 12.5 4 4 8-8.5" stroke={C.okInk} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          ) : (
            <Glyph name="close" size={15} color={C.noInk} strokeWidth={2.6} />
          )}
        </View>
        <Text style={a.promiseText}>{text}</Text>
      </View>
    </Appear>
  );
}

// ---------------------------------------------------------------------------
// XPaused: what a paused app brings up
// ---------------------------------------------------------------------------

function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/** "18 min" left of the session, or null when it has no end (stopwatch, paused). */
function minutesLeft(s: TimerSession | null, now: number): number | null {
  if (!s) return null;
  const end = sessionEndsAt(s);
  return end === null ? null : Math.max(1, Math.ceil((end - now) / 60_000));
}

export function PausedScreen({ pkg, kind }: { pkg: string; kind: BlockKind }) {
  const insets = useSafeAreaInsets();
  const s = useTimerSession();
  const now = useNow();
  const info = useAppInfo([pkg], 216);
  const [left, setLeft] = useState<number | null>(null);
  const strict = !!s?.strict;
  const live = !!s && s.endedAt === null;

  useEffect(() => {
    let alive = true;
    void passesLeft().then((n) => alive && setLeft(n));
    return () => {
      alive = false;
    };
  }, []);

  const name = appName(pkg, info[pkg]);
  const title = kind === 'reels' ? (pkg === YOUTUBE ? 'Shorts are paused' : 'Reels are paused') : `${name} is paused`;
  const mins = minutesLeft(s, now);
  const subject = s?.plan.subject ?? null;

  function back() {
    closeFocusRoute();
    showTimer();
  }

  async function open() {
    const ok = await openForTwoMinutes(pkg);
    if (ok) closeFocusRoute();
    else setLeft(0);
  }

  return (
    <View style={[StyleSheet.absoluteFill, a.night]} accessibilityViewIsModal>
      <StatusBar style="light" />
      <NightBackdrop glow={fx.glowFocus} y={0.3} />
      <View style={[a.pausedBody, { paddingTop: insets.top + 110 }]}>
        <Appear from="none">
          <Ring size={168} stroke={8} fraction={s && live ? phaseFraction(s, now) : 1}>
            <Appear from="none" delay={200}>
              <AppTile pkg={pkg} info={info[pkg]} size={72} lock />
            </Appear>
          </Ring>
        </Appear>
        <Text style={a.pausedTitle} accessibilityRole="header">
          {title}
        </Text>
        {live ? (
          <View style={a.leftChip} accessible accessibilityLabel={mins !== null ? `${mins} minutes left${subject ? ` of ${subject}` : ''}` : 'Focus is on'}>
            {mins !== null ? (
              <Text style={a.leftText}>
                <Text style={a.leftNum}>{mins} min</Text>
                {subject ? ` left of ${subject}` : ' left'}
              </Text>
            ) : (
              <Text style={a.leftText}>Focus is on</Text>
            )}
          </View>
        ) : null}
      </View>

      <View style={[a.bottom, a.bottomGap, { bottom: insets.bottom + 24 }]}>
        <SunAction label="Back to GroupMate" arrow onPress={back} />
        {live && !strict && left !== null && left > 0 ? (
          <QuietText label={`Open for 2 min · ${left} left today`} onPress={() => void open()} />
        ) : null}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// TTimer's card: the paused apps
// ---------------------------------------------------------------------------

/** Re-reads whether "GroupMate focus" is on each time the app comes back. */
export function useAppBlockOn(): boolean {
  const [on, setOn] = useState(() => AppBlock.isEnabled());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setOn(AppBlock.isEnabled());
    });
    return () => sub.remove();
  }, []);
  return on;
}

export function PausedAppsCard({ s }: { s: TimerSession }) {
  const pkgs = blockedPkgs(s);
  const info = useAppInfo(pkgs.slice(0, 4), 96);
  const on = useAppBlockOn();
  const end = sessionEndsAt(s);
  if (!on) {
    return (
      <Appear delay={180}>
        <View style={a.pcard}>
          <View style={a.ptile}>
            <Glyph name="lock" size={20} color={look.sun} strokeWidth={1.9} />
          </View>
          <Text style={[a.pbig, a.flex]}>App pausing is off</Text>
          <PressScale onPress={() => void AppBlock.openSettings()} accessibilityRole="button" accessibilityLabel="Turn on app pausing" hitSlop={8} style={a.pbtn}>
            <Text style={a.pbtnText}>Turn on</Text>
          </PressScale>
        </View>
      </Appear>
    );
  }
  return (
    <Appear delay={180}>
      <View style={a.pcard} accessible accessibilityLabel={`${pkgs.length} apps paused${end !== null ? ` till ${wallClock(end)}` : ''}`}>
        <View style={a.picons}>
          {pkgs.slice(0, 4).map((p) => (
            <AppTile key={p} pkg={p} info={info[p]} size={34} lock dim ring={look.night} />
          ))}
        </View>
        <View style={a.pright}>
          <Text style={a.pbig}>{pkgs.length} paused</Text>
          <Text style={a.psmall}>{end !== null ? `till ${wallClock(end)}` : 'while you focus'}</Text>
        </View>
      </View>
    </Appear>
  );
}

// ---------------------------------------------------------------------------
// XStrict: a focus phase in Strict mode
// ---------------------------------------------------------------------------

export function StrictView({ s, now }: { s: TimerSession; now: number }) {
  const insets = useSafeAreaInsets();
  const [confirm, setConfirm] = useState(false);
  const end = sessionEndsAt(s);
  const left = end !== null ? Math.max(0, end - now) : 0;
  const total = end !== null ? Math.max(1, end - s.startedAt) : 1;
  const n = blockedPkgs(s).length;
  return (
    <View style={[StyleSheet.absoluteFill, a.night]} accessibilityViewIsModal>
      <StatusBar style="light" />
      <NightBackdrop glow={fx.glowFocus} y={0.34} />
      <View style={[a.pad, { paddingTop: insets.top + 16 }]}>
        <View style={a.strictTop}>
          <DarkChip height={36} leading={<Glyph name="lock" size={14} color={look.sun} strokeWidth={2.2} />}>
            Strict mode
          </DarkChip>
        </View>
        <Appear>
          <View style={a.lockWrap}>
            <StrictLock fraction={left / total} />
            <View style={a.lockText}>
              <Text style={a.lockSmall}>left</Text>
              <Text style={a.lockHero} accessibilityRole="timer" accessibilityLabel={`${Math.ceil(left / 60_000)} minutes left`}>
                {clockText(left)}
              </Text>
              {end !== null ? <Text style={a.lockSmall}>ends {wallClock(end)}</Text> : null}
            </View>
          </View>
        </Appear>
        <Text style={a.strictTitle} accessibilityRole="header">
          No ending early
        </Text>
        <Appear delay={150}>
          <View style={a.dcard}>
            <View style={a.dl}>
              <View style={a.di}>
                <Glyph name="phone" size={18} color={fx.mint} />
              </View>
              <Text style={a.dt}>Calls still ring</Text>
            </View>
            {n > 0 ? (
              <View style={a.dl}>
                <View style={a.ddivider} />
                <View style={a.di}>
                  <Glyph name="lock" size={18} color={look.sun} />
                </View>
                <Text style={a.dt}>
                  {n} {n === 1 ? 'app' : 'apps'} paused, no 2-min opens
                </Text>
              </View>
            ) : null}
          </View>
        </Appear>
      </View>

      <View style={[a.bottom, { bottom: insets.bottom + 24 }]}>
        <QuietText label="Emergency exit · this session won't count" onPress={() => setConfirm(true)} />
      </View>

      <ConfirmDialog
        visible={confirm}
        title="Leave this session?"
        message="It won't count: your minutes from it are not saved."
        confirmLabel="Leave"
        destructive
        onConfirm={() => {
          setConfirm(false);
          abandonTimer();
        }}
        onCancel={() => setConfirm(false)}
      />
    </View>
  );
}

/** The padlock: a sun shackle over a navy body with the time-left ring. */
function StrictLock({ fraction }: { fraction: number }) {
  const r = 86;
  const c = 2 * Math.PI * r;
  const f = Math.min(1, Math.max(0, fraction));
  return (
    <Svg width={240} height={300} viewBox="0 0 240 300">
      <Path d="M70 112V70a50 50 0 0 1 100 0v42" fill="none" stroke={look.sun} strokeWidth={18} strokeLinecap="round" />
      <Circle cx={120} cy={180} r={110} fill={look.navy} stroke="rgba(255,255,255,0.08)" strokeWidth={1.5} />
      <Circle cx={120} cy={180} r={r} fill="none" stroke={fx.glass08} strokeWidth={10} />
      {f > 0.001 ? (
        <Circle
          cx={120}
          cy={180}
          r={r}
          fill="none"
          stroke={look.sun}
          strokeWidth={10}
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={c * (1 - f)}
          transform="rotate(-90 120 180)"
        />
      ) : null}
    </Svg>
  );
}

const a = StyleSheet.create({
  flex: { flex: 1 },
  light: { backgroundColor: colors.bg, zIndex: 52, elevation: 52 },
  night: { backgroundColor: look.night, zIndex: 52, elevation: 52 },
  pad: { paddingHorizontal: 20 },
  topb: { height: 44, flexDirection: 'row', alignItems: 'center' },
  h1: { marginTop: 10, fontFamily: font.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.5, color: colors.ink },
  h1Access: { marginTop: 20 },
  search: {
    marginTop: 16,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1)',
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchInput: { flex: 1, height: 48, padding: 0, fontFamily: font.regular, fontSize: 15, color: colors.ink },
  lab: { marginTop: 20, marginBottom: 8, marginHorizontal: 2, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  labText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: colors.muted },
  card: { backgroundColor: '#FFFFFF', borderRadius: 24, boxShadow: CARD_SHADOW },
  clip: { overflow: 'hidden' },
  note: { minHeight: 62, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, marginTop: 14 },
  noteText: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted },
  row: { minHeight: 62, paddingLeft: 12, paddingRight: 14, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF' },
  rowPressed: { backgroundColor: '#F7F6FA' },
  rowLine: { position: 'absolute', left: 66, right: 14, top: 0, height: StyleSheet.hairlineWidth, backgroundColor: C.line },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  rowMeta: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: colors.muted },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.75, borderColor: C.ring, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: look.navy, borderColor: look.navy },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: C.chip, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: C.chipInk },
  bottom: { position: 'absolute', left: 20, right: 20, alignItems: 'center' },
  bottomGap: { gap: 2 },
  stretch: { alignSelf: 'stretch' },
  textBtn: { height: 46, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  textBtnText: { fontFamily: font.medium, fontSize: 14.5, lineHeight: 20, color: colors.muted },

  // App tiles
  dim: { opacity: 0.55 },
  blank: { backgroundColor: '#E9E6F0', alignItems: 'center', justifyContent: 'center' },
  blankText: { fontFamily: font.semiBold, color: '#6A6780' },
  badge: { position: 'absolute', right: -5, bottom: -5, backgroundColor: look.navy, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  stack: { flexDirection: 'row', alignItems: 'center' },

  // XAccess
  heroIcon: { marginTop: 18, width: 56, height: 56 },
  heroBadge: {
    position: 'absolute',
    right: -7,
    bottom: -7,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: look.navy,
    borderWidth: 3,
    borderColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promise: { paddingVertical: 6, paddingHorizontal: 16 },
  promiseRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 12 },
  promiseIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  promiseText: { flex: 1, fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  amber: { marginTop: 14, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, backgroundColor: C.amberBg, flexDirection: 'row', alignItems: 'center', gap: 10 },
  amberText: { flex: 1, fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: C.amberInk },

  // XPaused
  pausedBody: { alignItems: 'center', paddingHorizontal: 28 },
  pausedTitle: { marginTop: 30, textAlign: 'center', fontFamily: font.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.5, color: '#FFFFFF' },
  leftChip: { marginTop: 14, height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: fx.glass08, alignItems: 'center', justifyContent: 'center' },
  leftText: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
  leftNum: { fontFamily: font.semiBold, color: look.sun },

  // TTimer card
  pcard: {
    marginTop: 24,
    borderRadius: 24,
    backgroundColor: fx.glass07,
    paddingVertical: 12,
    paddingHorizontal: 14,
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  picons: { flexDirection: 'row', gap: 8 },
  pright: { flex: 1, alignItems: 'flex-end', gap: 1 },
  pbig: { fontFamily: font.semiBold, fontSize: 16, lineHeight: 21, color: '#FFFFFF' },
  psmall: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: fx.dim },
  ptile: { width: 40, height: 40, borderRadius: 13, backgroundColor: fx.glass08, alignItems: 'center', justifyContent: 'center' },
  pbtn: { height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: look.sun, alignItems: 'center', justifyContent: 'center' },
  pbtnText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: look.navy },

  // XStrict
  strictTop: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  lockWrap: { width: 240, height: 300, alignSelf: 'center', marginTop: 24 },
  lockText: { position: 'absolute', left: 0, right: 0, top: 136, alignItems: 'center' },
  lockSmall: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: fx.dim },
  lockHero: {
    marginTop: 6,
    marginBottom: 8,
    fontFamily: font.display,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -1,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  strictTitle: { marginTop: 20, textAlign: 'center', fontFamily: font.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.5, color: '#FFFFFF' },
  dcard: { marginTop: 22, borderRadius: 24, backgroundColor: fx.glass07, overflow: 'hidden' },
  dl: { minHeight: 60, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  ddivider: { position: 'absolute', top: 0, left: 62, right: 14, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.09)' },
  di: { width: 36, height: 36, borderRadius: 12, backgroundColor: fx.glass08, alignItems: 'center', justifyContent: 'center' },
  dt: { flex: 1, minWidth: 0, fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
});

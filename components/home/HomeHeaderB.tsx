import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Icon } from '../Icon';
import { PressScale } from './homeMotion';
import { SHEEN, Sheen } from './Sheen';
import { DAY_LETTER, DayTone, shortDate, spokenDate, weekRangeLabel } from './dayPlan';
import { colors, look } from '../../theme';

/**
 * Home B's periwinkle header (boards RHomeB / RHomeBLong): who you are and
 * the bell, the week's headline in Cabinet Grotesk, and the week strip.
 * Picking a day here changes the list on the sheet below.
 */

// Board values with no token (theme/colors.ts is not edited for these).
const BELL_DOT = '#FF6B66';
const BELL_DOT_RING = '#8D91F1';
const DOT: Record<DayTone, string> = {
  done: colors.green,
  late: colors.red,
  soon: colors.amber,
  later: '#B9B5C4',
};

const MANROPE = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semiBold: 'Manrope_600SemiBold',
};
const CABINET_XB = 'CabinetGrotesk-Bold';

type Props = {
  /** The status bar's height; 12px of air is added under it (the board, drawn without a status bar, has 24 from the top). */
  topInset: number;
  initials: string;
  firstName: string;
  today: Date;
  hasUnseen: boolean;
  onAvatar: () => void;
  /** The activity bell; left out with no group project (there is no team activity). */
  onBell?: () => void;
  /** The agent's ask button (board AHome); left out when not given. */
  onAsk?: () => void;
  /** The focus timer (TStart, or the timer already running); left out when not given. */
  onFocus?: () => void;
  /** Opens the calendar from the week's date range (not on the board: the calendar's one way in without a class today). */
  onWeek?: () => void;
  /** Line one of the headline ("4 things due" / "Nothing due"). */
  headline: string;
  /** Words after the yellow pill ("by tomorrow" / "this week"). */
  headlineTail: string;
  week: Date[];
  /** Per day, Monday-first, aligned with `week`. */
  tones: (DayTone | null)[];
  selected: number;
  todayIndex: number;
  onSelect: (index: number) => void;
};

export function HomeHeaderB({
  topInset,
  initials,
  firstName,
  today,
  hasUnseen,
  onAvatar,
  onBell,
  onAsk,
  onFocus,
  onWeek,
  headline,
  headlineTail,
  week,
  tones,
  selected,
  todayIndex,
  onSelect,
}: Props) {
  const padTop = topInset + 12;
  return (
    <View style={[styles.top, { paddingTop: padTop }]}>
      <Sheen fill={SHEEN.header} />
      <Svg width="100%" height="100%" style={[StyleSheet.absoluteFill, styles.under]} pointerEvents="none">
        <Defs>
          <RadialGradient id="hdrLight" cx="0" cy="0" rx="0.9" ry="0.6" fx="0" fy="0" gradientUnits="objectBoundingBox">
            <Stop offset="0" stopColor="#fff" stopOpacity={0.12} />
            <Stop offset="0.7" stopColor="#fff" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#hdrLight)" />
      </Svg>
      {/* Board offsets are from a 24px top padding; shifted by the real one. */}
      <View style={[styles.circles, { top: padTop - 24 - 70 }]} pointerEvents="none">
        <Svg width={220} height={220} viewBox="0 0 220 220">
          <Circle cx={110} cy={110} r={108} fill="#fff" opacity={0.07} />
          <Circle cx={110} cy={110} r={66} fill="#fff" opacity={0.06} />
        </Svg>
      </View>
      <View style={[styles.sparkle, { top: padTop - 24 + 104 }]} pointerEvents="none">
        <Svg width={40} height={40} viewBox="0 0 40 40">
          <Path d="M20 4q0 16 16 16q-16 0-16 16q0-16-16-16q16 0 16-16z" fill={look.sun} />
        </Svg>
      </View>

      <View style={styles.row}>
        <PressScale
          onPress={onAvatar}
          accessibilityRole="button"
          accessibilityLabel="Account settings"
          style={styles.circleBtn}
        >
          <Sheen fill={SHEEN.glassBtn} radius={22} />
          <Text style={styles.initials}>{initials}</Text>
        </PressScale>
        <View style={styles.hello}>
          <Text style={styles.helloText} numberOfLines={1}>
            Hello, {firstName}
          </Text>
          <Text style={styles.date}>{shortDate(today)}</Text>
        </View>
        {onFocus ? (
          <PressScale
            onPress={onFocus}
            accessibilityRole="button"
            accessibilityLabel="Focus timer"
            style={[styles.circleBtn, styles.askBtn]}
          >
            <Sheen fill={SHEEN.glassBtn} radius={22} />
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
              <Circle cx={12} cy={13.5} r={7.5} stroke="#fff" strokeWidth={1.8} />
              <Path d="M12 9.5v4l2.5 1.5M10 2.5h4M12 2.5V6" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </PressScale>
        ) : null}
        {onAsk ? (
          <PressScale
            onPress={onAsk}
            accessibilityRole="button"
            accessibilityLabel="Ask GroupMate"
            style={[styles.circleBtn, styles.askBtn]}
          >
            <Sheen fill={SHEEN.glassBtn} radius={22} />
            <Svg width={20} height={20} viewBox="0 0 24 24">
              <Path d="M12 1.5q0 10.5 10.5 10.5q-10.5 0-10.5 10.5q0-10.5-10.5-10.5q10.5 0 10.5-10.5z" fill={look.sun} />
            </Svg>
          </PressScale>
        ) : null}
        {onBell ? (
          <PressScale
            onPress={onBell}
            accessibilityRole="button"
            accessibilityLabel={hasUnseen ? 'Activity, new items' : 'Activity'}
            style={styles.circleBtn}
          >
            <Sheen fill={SHEEN.glassBtn} radius={22} />
            <Icon name="bell" size={20} color="#fff" strokeWidth={1.8} />
            {hasUnseen ? <View style={styles.bellDot} /> : null}
          </PressScale>
        ) : null}
      </View>

      <View style={styles.headline} accessible accessibilityRole="header" accessibilityLabel={`${headline} ${headlineTail}`}>
        <Text style={styles.h1}>{headline}</Text>
        <View style={styles.h1Row}>
          <View style={styles.ov}>
            <Sheen fill={SHEEN.sunMark} radius={12} />
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
              <Circle cx={12} cy={12} r={8.5} stroke={look.navy} strokeWidth={2.4} />
              <Path d="M12 7.5V12l3 2" stroke={look.navy} strokeWidth={2.4} strokeLinecap="round" />
            </Svg>
          </View>
          <Text style={styles.h1}>{headlineTail}</Text>
        </View>
      </View>

      <View style={styles.weekRow}>
        <Text style={styles.weekLabel}>This week</Text>
        {onWeek ? (
          <Pressable
            onPress={onWeek}
            accessibilityRole="button"
            accessibilityLabel={`${weekRangeLabel(week)}. Open calendar`}
            hitSlop={12}
            style={({ pressed }) => [styles.weekLink, pressed && styles.weekLinkPressed]}
          >
            <Text style={styles.weekRange}>{weekRangeLabel(week)}</Text>
            <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
              <Path d="m9.5 5.5 6.5 6.5-6.5 6.5" stroke="rgba(255,255,255,0.78)" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </Pressable>
        ) : (
          <Text style={styles.weekRange}>{weekRangeLabel(week)}</Text>
        )}
      </View>

      <View style={styles.wk} accessibilityRole="radiogroup" accessibilityLabel="Pick a day">
        {week.map((date, i) => {
          const on = i === selected;
          const isToday = i === todayIndex;
          const past = i < todayIndex;
          const tone = tones[i];
          return (
            <PressScale
              key={i}
              to={0.94}
              onPress={() => onSelect(i)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, checked: on }}
              accessibilityLabel={`${spokenDate(date)}${isToday ? ', today' : ''}${toneWords(tone)}`}
              hitSlop={{ top: 4, bottom: 4 }}
              style={[styles.dy, isToday && styles.dyToday, on && styles.dyOn]}
            >
              <Sheen fill={on ? SHEEN.dayOn : SHEEN.glassDay} radius={isToday && !on ? 20.5 : 22} />
              <Text style={[styles.dyLetter, on && styles.dyInkOn]}>{DAY_LETTER[date.getDay()]}</Text>
              <Text style={[styles.dyNum, past && styles.dyNumPast, on && styles.dyInkOn]}>{date.getDate()}</Text>
              <View
                style={[
                  styles.dyDot,
                  { backgroundColor: tone ? (on ? look.periwinkle : DOT[tone]) : 'transparent' },
                ]}
              />
            </PressScale>
          );
        })}
      </View>
    </View>
  );
}

function toneWords(tone: DayTone | null): string {
  if (tone === 'done') return ', all done';
  if (tone === 'late') return ', something due';
  if (tone === 'soon') return ', due soon';
  if (tone === 'later') return ', something due';
  return '';
}

const styles = StyleSheet.create({
  top: {
    backgroundColor: look.periwinkle,
    paddingHorizontal: 20,
    paddingBottom: 60,
    overflow: 'hidden',
  },
  under: {
    zIndex: -1,
  },
  circles: {
    position: 'absolute',
    right: -80,
  },
  sparkle: {
    position: 'absolute',
    right: 30,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // AHome: the ask button sits 8px from the bell (the row's 12 gap, less 4).
  askBtn: {
    marginRight: -4,
  },
  initials: {
    fontFamily: MANROPE.medium,
    fontSize: 15,
    lineHeight: 20,
    color: '#fff',
  },
  hello: {
    flex: 1,
    gap: 1,
  },
  helloText: {
    fontFamily: MANROPE.medium,
    fontSize: 15,
    lineHeight: 20,
    color: '#fff',
  },
  date: {
    fontFamily: MANROPE.regular,
    fontSize: 12,
    lineHeight: 16,
    color: 'rgba(255,255,255,0.78)',
  },
  bellDot: {
    position: 'absolute',
    top: 10,
    right: 11,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: BELL_DOT,
    borderWidth: 2,
    borderColor: BELL_DOT_RING,
  },
  headline: {
    marginTop: 18,
  },
  h1: {
    fontFamily: CABINET_XB,
    fontSize: 27,
    lineHeight: 31,
    letterSpacing: -0.6,
    color: '#fff',
  },
  h1Row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  // The board's `.ov`: 56×30 sun pill, raised 3px off the baseline.
  ov: {
    width: 44,
    height: 24,
    borderRadius: 12,
    backgroundColor: look.sun,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
    marginTop: -2,
  },
  weekRow: {
    marginTop: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  weekLabel: {
    fontFamily: MANROPE.semiBold,
    fontSize: 13,
    lineHeight: 18,
    color: '#fff',
  },
  weekLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginRight: -3,
  },
  weekLinkPressed: {
    opacity: 0.6,
  },
  weekRange: {
    fontFamily: MANROPE.medium,
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.78)',
  },
  wk: {
    marginTop: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dy: {
    width: 44,
    height: 70,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  dyToday: {
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.75)',
  },
  dyOn: {
    backgroundColor: '#fff',
    borderWidth: 0,
    shadowColor: look.navy,
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  dyLetter: {
    fontFamily: MANROPE.medium,
    fontSize: 11,
    lineHeight: 13,
    color: 'rgba(255,255,255,0.72)',
  },
  dyNum: {
    fontFamily: MANROPE.medium,
    fontSize: 16,
    lineHeight: 20,
    color: '#fff',
  },
  dyNumPast: {
    color: 'rgba(255,255,255,0.62)',
  },
  dyInkOn: {
    color: look.periwinkleInk,
  },
  dyDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});

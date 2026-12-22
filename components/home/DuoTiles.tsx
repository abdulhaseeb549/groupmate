import { ReactNode, useCallback, useEffect, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { PressScale } from './homeMotion';
import { Flame, LineIcon, MiniRoad, NotePage, TimetableArt } from './homeArt';
import { useAuth } from '../../state/AuthProvider';
import { useKnownCounts } from '../../state/knownCounts';
import { useNavigation } from '../../state/NavigationProvider';
import { prepShape } from '../../state/prep';
import { VIVA_DEFAULT } from '../../state/viva';
import { Pack, packApi } from '../../state/studyPack';
import type { StudyPath } from '../../state/studyStreak';
import { colors, look } from '../../theme';

/**
 * Board TToday3's two tall tiles: Today's prep (butter, the notebook page
 * with a camera; board PrepToday: its minutes and parts) and Streak
 * (lavender, the short road). Before there is a timetable, the prep's place
 * offers the timetable photo instead. The streak comes with the first study
 * day (22 Dec: no empty tiles); until then the first tile has the full width.
 */

const MANROPE = {
  regular: 'InclusiveSans_400Regular',
  medium: 'InclusiveSans_500Medium',
  semiBold: 'InclusiveSans_600SemiBold',
};
// askbuild tones BUTTER / LAV and homebuild3 values (no tokens).
const BUTTER: [string, string] = ['#FFF6DA', look.butter];
const LAV: [string, string] = ['#F0F0FF', look.lavender];
const TILE_SUB = '#4A4757';

type Props = {
  /** No subjects yet: the timetable photo tile replaces Today's pack. */
  noTimetable: boolean;
  onTimetable: () => void;
  studyPath: StudyPath | null;
  onStudyPath: () => void;
};

export function DuoTiles({ noTimetable, onTimetable, studyPath, onStudyPath }: Props) {
  const userId = useAuth().session?.user.id;
  // Any study day in the last weeks: a streak running, or one that broke.
  const known = useKnownCounts('streak', userId, { days: studyPath ? (studyPath.streak > 0 || studyPath.broken ? 1 : 0) : null });
  const wide = !known.days;
  return (
    <View style={styles.duo}>
      {noTimetable ? <TimetableTile onPress={onTimetable} wide={wide} /> : <PackTile wide={wide} />}
      {wide ? null : <StreakTile path={studyPath} onPress={onStudyPath} />}
    </View>
  );
}

/** A new student's first day (22 Dec): the two photos that fill the app in. */
export function FirstDayTiles({ onTimetable, syllabusSub, onSyllabus }: { onTimetable: () => void; syllabusSub: string; onSyllabus: () => void }) {
  return (
    <View style={[styles.duo, styles.duoFirst]}>
      <TimetableTile onPress={onTimetable} />
      <Tall
        tone={LAV}
        onPress={onSyllabus}
        accessibilityLabel={`Your syllabus. ${syllabusSub}`}
        art={<Road past={[false, false, false]} todayDone={false} />}
        title="Your syllabus"
        sub={syllabusSub}
        big={null}
      />
    </View>
  );
}

/** Today's prep: opens it, or the page that makes it before there is one. */
function PackTile({ wide }: { wide: boolean }) {
  const { openPack, packRoute } = useNavigation();
  const [pack, setPack] = useState<Pack | null | undefined>(undefined);
  const load = useCallback(async () => {
    const out = await packApi.today();
    setPack(out.ok ? out.data : null);
  }, []);
  // Read again whenever the pack screens close (a pack may have been made or finished).
  useEffect(() => {
    if (packRoute === null) void load();
  }, [packRoute, load]);

  const done = !!pack?.doneAt;
  // The prep's parts (PackView): Notes, Tricks when it has some, MCQs, and short answers and the viva call when it has them.
  const hasWritten = !!pack && (!!pack.writtenQuizId || (pack.writtenCount ?? 0) > 0);
  const vivaCount = pack ? (pack.vivaCount ?? (pack.vivaQuizId ? VIVA_DEFAULT : 0)) : 0;
  const shape = pack ? prepShape(pack, hasWritten, vivaCount) : null;
  const sub = pack && shape ? (done ? 'Done for today' : `${shape.minutes} min · ${shape.parts} parts`) : 'Snap your notes';

  return (
    <Tall
      tone={BUTTER}
      onPress={() => openPack(pack ? { name: 'pack', packId: pack.id, step: done ? 'done' : undefined } : { name: 'learned' })}
      wide={wide}
      accessibilityLabel={`Today's prep. ${sub}`}
      accessibilityHint={pack ? "Opens today's prep" : 'Snap your notebook or pick the topics'}
      art={
        <View style={wide ? styles.pageWrapWide : styles.pageWrap} pointerEvents="none">
          <View style={styles.page}>
            <NotePage />
            <View style={styles.cam}>
              <LineIcon name="camera" size={17} color={look.navy} strokeWidth={2.2} />
            </View>
          </View>
        </View>
      }
      title="Today's prep"
      sub={pack === undefined ? ' ' : sub}
      big={null}
    />
  );
}

function TimetableTile({ onPress, wide = false }: { onPress: () => void; wide?: boolean }) {
  return (
    <Tall
      tone={BUTTER}
      onPress={onPress}
      wide={wide}
      accessibilityLabel="Snap your timetable. One photo fills in every class for the term"
      art={
        <View style={wide ? styles.pageWrapWide : styles.pageWrap} pointerEvents="none">
          <View style={[styles.page, styles.timetable]}>
            <TimetableArt />
            <View style={styles.cam}>
              <LineIcon name="camera" size={17} color={look.navy} strokeWidth={2.2} />
            </View>
          </View>
        </View>
      }
      title="Your timetable"
      sub="Snap one photo"
      big={null}
    />
  );
}

/** The short road across a tile, as wide as the tile. */
function Road({ past, todayDone }: { past: boolean[]; todayDone: boolean }) {
  const [width, setWidth] = useState(0);
  return (
    <View style={styles.road} onLayout={(e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width))} pointerEvents="none">
      {width > 0 ? <MiniRoad width={width} past={past} todayDone={todayDone} /> : null}
    </View>
  );
}

/** The streak: the last three days, today and tomorrow, and the days in a row. */
function StreakTile({ path, onPress }: { path: StudyPath | null; onPress: () => void }) {
  const streak = path?.streak ?? null;
  const todayDone = path?.todayDone ?? false;
  const sub =
    streak === null ? ' ' : todayDone ? `Day ${Math.max(streak, 1)} done` : `Today is day ${streak + 1}`;
  const spokenStreak = streak === null ? '' : streak > 0 ? `${streak} day streak` : 'No streak yet';
  return (
    <Tall
      tone={LAV}
      onPress={onPress}
      accessibilityLabel={['Streak', sub.trim(), spokenStreak].filter(Boolean).join('. ')}
      accessibilityHint={path?.todayPack ? "Opens today's prep" : 'Opens Study'}
      art={<Road past={path ? path.past.map((d) => d.done) : [false, false, false]} todayDone={todayDone} />}
      title="Streak"
      sub={sub}
      big={streak === null ? null : { n: streak, word: streak === 1 ? 'day' : 'days', flame: true }}
    />
  );
}

function Tall({
  tone,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  art,
  title,
  sub,
  big,
  wide = false,
}: {
  tone: [string, string];
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  art: ReactNode;
  title: string;
  sub: string;
  big: { n: number; word: string; flame?: boolean } | null;
  /** Alone on its row: shorter, its picture on the right. */
  wide?: boolean;
}) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      containerStyle={styles.cell}
      style={[styles.tile, wide && styles.tileWide]}
    >
      <LinearGradient pointerEvents="none" colors={tone} style={[StyleSheet.absoluteFill, styles.fill]} />
      {art}
      <View style={styles.words}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <View style={styles.foot}>
        {big ? (
          <View style={styles.big}>
            {big.flame ? (
              <View style={styles.flame}>
                <Flame size={24} dim={big.n === 0} />
              </View>
            ) : null}
            <Text style={styles.bigN}>{big.n}</Text>
            <Text style={styles.bigWord}>{big.word}</Text>
          </View>
        ) : (
          <View />
        )}
        <View style={styles.arw}>
          <LineIcon name="upRight" size={18} color="#fff" strokeWidth={2.2} />
        </View>
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  duo: {
    marginTop: 22,
    flexDirection: 'row',
    gap: 12,
  },
  // Right under the yellow card, with no dots or number tiles between.
  duoFirst: {
    marginTop: 37,
  },
  cell: {
    flex: 1,
  },
  tile: {
    height: 208,
    borderRadius: 26,
    padding: 14,
  },
  tileWide: {
    height: 136,
  },
  fill: {
    borderRadius: 26,
    zIndex: -1,
  },
  // homebuild3 `.h-page`: left 16, top -14, turned -7°, with the camera badge.
  pageWrap: {
    position: 'absolute',
    left: 16,
    top: -14,
  },
  // Alone on its row: on the right, clear of the arrow in the corner.
  pageWrapWide: {
    position: 'absolute',
    right: 88,
    top: -14,
  },
  page: {
    borderRadius: 6,
    transform: [{ rotate: '-7deg' }],
    boxShadow: '0 12px 20px rgba(154,100,0,0.2)',
  },
  timetable: {
    width: 92,
    height: 92,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  cam: {
    position: 'absolute',
    right: -16,
    bottom: -10,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: look.sun,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 0 0 3px #FFF6DA, 0 6px 12px rgba(154,100,0,0.25)',
    transform: [{ rotate: '7deg' }],
  },
  road: {
    marginTop: 30,
    marginHorizontal: -14,
    height: 44,
  },
  words: {
    marginTop: 'auto',
    gap: 2,
  },
  title: {
    fontFamily: MANROPE.medium,
    fontSize: 16,
    lineHeight: 21,
    color: colors.ink,
  },
  sub: {
    fontFamily: MANROPE.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: TILE_SUB,
  },
  foot: {
    marginTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  big: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  flame: {
    alignSelf: 'center',
  },
  // Numbers in Inclusive Sans 600, not the heavy display face (owner, 6 Dec: "too bold and big").
  bigN: {
    fontFamily: MANROPE.semiBold,
    fontSize: 22,
    lineHeight: 27,
    letterSpacing: -0.3,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  bigWord: {
    fontFamily: MANROPE.medium,
    fontSize: 13,
    lineHeight: 17,
    color: TILE_SUB,
  },
  arw: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 8px 16px rgba(30,34,87,0.2)',
  },
});

import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { PressScale, Rise } from '../home/homeMotion';
import { colors, look } from '../../theme';
import { useNavigation } from '../../state/NavigationProvider';
import { fetchNextExam } from '../../state/exams';
import { PackCard } from '../pack/PackCard';
import { Glyph as TileGlyph, GlyphName as TileGlyphName } from '../calendar/parts';
import { Chapter, chapterBest, ChapterFilter, kindsLine, matchesFilter } from './chapters';
import { card as cardStyle, ErrorNote, font, Glyph, GlyphName, scoreTone, tint } from './ui';

/**
 * Board RStudy: "Your chapters", the filter chips, the purple "Make
 * questions" card and one colour card per chapter. Under the Make card,
 * not on the board: today's pack (PackCard, "What did you learn today?"
 * before one is made) and three tiles in RCalAdd's tile style for Books,
 * Syllabus and Exams, so the daily-study and exam screens have a way in.
 */

const FILTERS: { value: ChapterFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'mcq', label: 'MCQ' },
  { value: 'written', label: 'Written' },
  { value: 'notes', label: 'Notes' },
];

const EMPTY_FILTER: Record<ChapterFilter, string> = {
  all: '',
  mcq: 'No MCQ quizzes yet',
  written: 'No written answers yet',
  notes: 'No points to remember yet',
};

type Props = {
  topInset: number;
  bottomInset: number;
  /** Null while loading. */
  chapters: Chapter[] | null;
  error: string | null;
  onMake: () => void;
  onOpen: (chapter: Chapter) => void;
  onJoin: () => void;
  /** Questions due in the daily review (review_items); the row shows when above 0. */
  reviewDue?: number;
  onReview?: () => void;
};

export function StudyHome({ topInset, bottomInset, chapters, error, onMake, onOpen, onJoin, reviewDue = 0, onReview }: Props) {
  const [filter, setFilter] = useState<ChapterFilter>('all');
  const shown = chapters ? chapters.filter((c) => matchesFilter(c, filter)) : [];
  const { openPack, openAgent, agentRoutes } = useNavigation();
  // The soonest exam opens its page; with none, Exams adds one.
  const [nextExamId, setNextExamId] = useState<string | null>(null);
  useEffect(() => {
    if (agentRoutes.length > 0) return;
    let alive = true;
    fetchNextExam()
      .then((e) => alive && setNextExamId(e?.id ?? null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [agentRoutes.length]);

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingTop: topInset + 24, paddingBottom: 140 + bottomInset }]}
      showsVerticalScrollIndicator={false}
    >
      <Rise>
        <View style={styles.head}>
          <View style={styles.headText}>
            <Text style={styles.eyebrow}>Study</Text>
            <Text style={styles.h1} accessibilityRole="header">
              Your chapters
              {chapters && chapters.length > 0 ? <Text style={styles.count}> {chapters.length}</Text> : null}
            </Text>
          </View>
          {/* Not on the board: joining a friend's quiz by code keeps its place here, quiet. */}
          <Pressable
            onPress={onJoin}
            accessibilityRole="button"
            accessibilityLabel="Join a friend's quiz with a code"
            hitSlop={6}
            style={({ pressed }) => [styles.join, pressed && styles.joinPressed]}
          >
            <Glyph name="users" size={16} color={colors.purple} strokeWidth={2} />
            <Text style={styles.joinText}>Join a quiz</Text>
          </Pressable>
        </View>

        <View style={styles.chips} accessibilityRole="tablist" accessibilityLabel="Show">
          {FILTERS.map((f) => {
            const on = f.value === filter;
            return (
              <Pressable
                key={f.value}
                onPress={() => setFilter(f.value)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[styles.chip, on && styles.chipOn]}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{f.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </Rise>

      <Rise delay={40}>
        <PressScale
          onPress={onMake}
          accessibilityRole="button"
          accessibilityLabel="Make questions from a PDF"
          style={styles.makeShadow}
        >
          <LinearGradient colors={['#8468F0', '#5836D6']} start={{ x: 0.33, y: 0 }} end={{ x: 0.67, y: 1 }} style={styles.make}>
            <View style={styles.makeArt} pointerEvents="none">
              <MakeArt />
            </View>
            <Text style={styles.makeTitle}>{'Make\nquestions'}</Text>
            <Text style={styles.makeSub}>MCQs or written answers</Text>
            <View style={styles.upload}>
              <Glyph name="upload" size={16} color="#5836D6" strokeWidth={2.2} />
              <Text style={styles.uploadText}>Upload a PDF</Text>
            </View>
          </LinearGradient>
        </PressScale>
      </Rise>

      <Rise delay={60}>
        <PackCard style={styles.pack} />
        <View style={styles.tiles}>
          <Tile label="Books" glyph="book" bg={look.sky} ink="#2B5FB0" onPress={() => openPack({ name: 'books' })} />
          <Tile
            label="Syllabus"
            glyph="checkCircle"
            bg={look.mintPale}
            ink={look.mintInk}
            onPress={() => openPack({ name: 'syllabus' })}
          />
          <Tile
            label="Exams"
            glyph="examDoc"
            bg={colors.redSoft}
            ink={colors.red}
            onPress={() => openAgent(nextExamId ? { name: 'exam', examId: nextExamId } : { name: 'examAdd' })}
          />
        </View>
        {reviewDue > 0 && onReview ? <ReviewRow due={reviewDue} onPress={onReview} /> : null}
      </Rise>

      {error ? <ErrorNote text={error} style={styles.errorGap} /> : null}

      <View style={styles.list}>
        {chapters === null ? (
          <ActivityIndicator color={colors.purple} style={styles.loading} />
        ) : shown.length === 0 && filter !== 'all' ? (
          <Text style={styles.none}>{EMPTY_FILTER[filter]}</Text>
        ) : (
          shown.map((ch, i) => (
            <Rise key={ch.key} delay={80 + Math.min(i, 5) * 40}>
              <ChapterCard chapter={ch} onOpen={() => onOpen(ch)} />
            </Rise>
          ))
        )}
      </View>
    </ScrollView>
  );
}

/**
 * The daily review (migration 0024): questions made earlier come back on a
 * spaced schedule. One quiet row: what it is, how many are due, how long.
 */
function ReviewRow({ due, onPress }: { due: number; onPress: () => void }) {
  const shown = Math.min(due, 10);
  const meta = `${due} ${due === 1 ? 'question' : 'questions'} due · ${Math.max(1, Math.round(shown / 2))} min`;
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Daily review, ${meta}`}
      style={[cardStyle, styles.review]}
    >
      <View style={styles.reviewIcon}>
        <Glyph name="clock" size={20} color={colors.purple} strokeWidth={2} />
      </View>
      <View style={styles.reviewText}>
        <Text style={styles.reviewTitle} numberOfLines={1}>
          Daily review
        </Text>
        <Text style={styles.reviewMeta} numberOfLines={1}>
          {meta}
        </Text>
      </View>
      <Glyph name="chevronRight" size={18} color={tint.rank} strokeWidth={2.2} />
    </PressScale>
  );
}

/** RCalAdd's add tile: a soft colour card, a white icon box, one word. */
function Tile({ label, glyph, bg, ink, onPress }: { label: string; glyph: TileGlyphName; bg: string; ink: string; onPress: () => void }) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      containerStyle={styles.tileWrap}
      style={[styles.tile, { backgroundColor: bg }]}
    >
      <View style={styles.tileIcon}>
        <TileGlyph name={glyph} size={21} color={ink} />
      </View>
      <Text style={styles.tileLabel} numberOfLines={1}>
        {label}
      </Text>
    </PressScale>
  );
}

function chapterGlyph(ch: Chapter): GlyphName {
  if (ch.friends) return 'users';
  if (ch.mcq.length === 0) return 'pen';
  return 'book';
}

function ChapterCard({ chapter, onOpen }: { chapter: Chapter; onOpen: () => void }) {
  const best = chapterBest(chapter);
  const tone = best ? scoreTone(best.got, best.outOf) : null;
  const glyph = chapterGlyph(chapter);
  const kinds = kindsLine(chapter);
  return (
    <PressScale
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${chapter.title}, ${best ? `best ${best.label}` : 'new'}`}
      accessibilityHint="Opens the chapter"
      style={[styles.card, { backgroundColor: chapter.tint.card }]}
    >
      <View style={styles.deco} pointerEvents="none">
        <Svg width={130} height={130} viewBox="0 0 24 24">
          <Path
            d={DECO[glyph] ?? ''}
            stroke={chapter.tint.deco}
            strokeWidth={1.6}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </View>
      <View style={styles.cardTop}>
        <View style={styles.ic}>
          <Glyph name={glyph} size={22} color={chapter.tint.icon} strokeWidth={1.8} />
        </View>
        <View style={styles.score}>
          {tone ? <View style={[styles.dot, { backgroundColor: tone.dot }]} /> : null}
          <Text style={[styles.scoreText, !best && styles.scoreNew]}>{best ? best.label : 'New'}</Text>
        </View>
      </View>
      <View style={styles.cardBottom}>
        <View style={styles.cardText}>
          {kinds ? (
            <Text style={styles.kinds} numberOfLines={1}>
              {kinds}
            </Text>
          ) : null}
          <Text style={styles.title} numberOfLines={2}>
            {chapter.title}
          </Text>
        </View>
        <View style={styles.arr}>
          <Glyph name="arrowUpRight" size={18} color={colors.ink} strokeWidth={2} />
        </View>
      </View>
    </PressScale>
  );
}

// The big faded shape behind each card: the card's own icon, drawn large.
const DECO: Partial<Record<GlyphName, string>> = {
  book: 'M12 6.8C10.4 5.6 8.1 5 5.2 5a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1c2.9 0 5.2.6 6.8 1.8 1.6-1.2 3.9-1.8 6.8-1.8a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1c-2.9 0-5.2.6-6.8 1.8zM12 6.8v13',
  pen: 'M15.5 5.5l3 3L9 18H6v-3zM13.5 7.5l3 3',
  users:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 19.5c.6-3 3-4.8 6-4.8s5.4 1.8 6 4.8M16 4.6a3.4 3.4 0 0 1 0 6.3M18.2 14.9c1.5.7 2.5 2.4 2.8 4.6',
};

/** The books, the PDF sheet and the "?" from the board's Make questions card. */
function MakeArt() {
  return (
    <Svg width={150} height={140} viewBox="0 0 150 140">
      <Circle cx={84} cy={74} r={58} fill="#fff" opacity={0.08} />
      <Rect x={16} y={106} width={104} height={22} rx={5} fill="#FFC94A" />
      <Rect x={24} y={110} width={88} height={14} rx={2.5} fill="#FFF6DA" />
      <Rect x={26} y={86} width={92} height={20} rx={5} fill="#F7A1C4" />
      <Rect x={30} y={90} width={80} height={12} rx={2.5} fill="#fff" />
      <Rect x={108} y={86} width={6} height={20} fill="#E46A9A" />
      <Rect x={20} y={66} width={86} height={20} rx={5} fill="#1E2257" />
      <Rect x={28} y={70} width={72} height={12} rx={2.5} fill="#E9E8FF" />
      <G transform="rotate(-9 92 38)">
        <Rect x={68} y={8} width={46} height={58} rx={6} fill="#fff" />
        <Path d="M76 22h28M76 29h30M76 36h22" stroke="#D9D6EA" strokeWidth={2.4} strokeLinecap="round" />
        <Rect x={76} y={46} width={24} height={12} rx={3} fill="#FF6B6B" />
        <SvgText x={88} y={55} textAnchor="middle" fontFamily={font.semiBold} fontSize={7.5} fill="#fff">
          PDF
        </SvgText>
      </G>
      <Path d="M116 8h22a12 12 0 0 1 0 24h-12l-7 6v-6.4A12 12 0 0 1 116 8z" fill="#FFC94A" />
      <SvgText x={127} y={26.5} textAnchor="middle" fontFamily={font.semiBold} fontSize={15} fill="#1E2257">
        ?
      </SvgText>
      <Path d="M14 22q0 7 7 7q-7 0-7 7q0-7-7-7q7 0 7-7z" fill="#fff" />
      <Path d="M54 2q0 4 4 4q-4 0-4 4q0-4-4-4q4 0 4-4z" fill="#fff" opacity={0.8} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 20,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  headText: {
    flex: 1,
    minWidth: 0,
  },
  eyebrow: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.muted,
  },
  h1: {
    marginTop: 2,
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  count: {
    fontFamily: font.displayBold,
    color: tint.count,
  },
  join: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: 12,
    marginRight: -12,
    borderRadius: 22,
  },
  joinPressed: {
    backgroundColor: colors.purpleSoft,
  },
  joinText: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.purple,
  },
  chips: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 18,
  },
  chip: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 1px #ECEAF0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOn: {
    backgroundColor: colors.purple,
    boxShadow: '0 8px 18px rgba(108,76,232,0.28)',
  },
  chipText: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 19,
    color: '#3C3A47',
  },
  chipTextOn: {
    fontFamily: font.medium,
    color: '#FFFFFF',
  },
  makeShadow: {
    marginTop: 20,
    borderRadius: 28,
    boxShadow: '0 14px 28px rgba(88,54,214,0.25)',
  },
  make: {
    height: 168,
    borderRadius: 28,
    overflow: 'hidden',
    padding: 20,
  },
  makeArt: {
    position: 'absolute',
    right: 6,
    bottom: 6,
  },
  makeTitle: {
    fontFamily: font.semiBold,
    fontSize: 18,
    lineHeight: 22,
    letterSpacing: -0.2,
    color: '#FFFFFF',
  },
  makeSub: {
    marginTop: 6,
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.88)',
  },
  upload: {
    marginTop: 'auto',
    alignSelf: 'flex-start',
    height: 40,
    paddingLeft: 12,
    paddingRight: 16,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  uploadText: {
    fontFamily: font.semiBold,
    fontSize: 14,
    lineHeight: 19,
    color: '#5836D6',
  },
  pack: {
    marginTop: 12,
  },
  tiles: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  tileWrap: {
    flex: 1,
  },
  tile: {
    height: 100,
    borderRadius: 24,
    padding: 14,
    justifyContent: 'space-between',
  },
  tileIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLabel: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  review: {
    marginTop: 12,
    minHeight: 72,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  reviewIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: colors.purpleSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  reviewTitle: {
    fontFamily: font.semiBold,
    fontSize: 16,
    lineHeight: 21,
    color: colors.ink,
  },
  reviewMeta: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  errorGap: {
    marginTop: 20,
  },
  list: {
    marginTop: 20,
    gap: 12,
  },
  loading: {
    paddingVertical: 28,
  },
  none: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
    textAlign: 'center',
    paddingVertical: 24,
  },
  card: {
    minHeight: 148,
    borderRadius: 26,
    padding: 16,
    overflow: 'hidden',
    justifyContent: 'space-between',
  },
  deco: {
    position: 'absolute',
    right: -16,
    top: 10,
    opacity: 0.1,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ic: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  score: {
    height: 28,
    paddingHorizontal: 11,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  scoreText: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  scoreNew: {
    color: colors.muted,
  },
  cardBottom: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
  },
  cardText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  kinds: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  title: {
    fontFamily: font.medium,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.2,
    color: colors.ink,
  },
  arr: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 6px 14px rgba(28,22,51,0.08)',
  },
});


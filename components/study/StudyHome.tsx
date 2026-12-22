import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { NAV_HEIGHT, navBottom } from '../BottomNav';
import { PressScale, Rise } from '../home/homeMotion';
import { colors } from '../../theme';
import { Art } from '../books/bookArt';
import { Chapter, chapterBest, ChapterFilter, ChapterKind, chapterKinds, matchesFilter } from './chapters';
import { KIND_DECO, KIND_LOOK, KindTags, kindsSpoken } from './kindLook';
import { card as cardStyle, CircleButton, ErrorNote, font, Glyph, PrimaryButton, scoreTone, tint } from './ui';
import { StatusScrim } from '../StatusScrim';

/**
 * Two pages under the Study tab's first screen (StudyFront), each with a
 * back button (22 Dec: one tile, one page; they were one list before).
 * Questions (board RStudy): the kind chips, the purple "Make questions" card,
 * the questions due today and a card per chapter in its kind's colour and
 * icon (kindLook). Notes: the chapters that have notes, nothing else.
 */

const FILTERS: { value: ChapterFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'mcq', label: 'MCQ' },
  { value: 'written', label: 'Written' },
];

const EMPTY_FILTER: Record<ChapterFilter, string> = {
  all: '',
  mcq: 'No MCQs yet',
  written: 'No written questions yet',
  notes: 'No notes yet',
};

type Props = {
  topInset: number;
  bottomInset: number;
  /** Null while loading. */
  chapters: Chapter[] | null;
  error: string | null;
  /** 'notes' is the Notes page; anything else is Questions, on that chip. */
  initialFilter?: ChapterFilter;
  onBack: () => void;
  onMake: () => void;
  onOpen: (chapter: Chapter) => void;
  /** Questions made earlier that are due again today (review_items); the row shows when above 0. */
  reviewDue?: number;
  onReview?: () => void;
};

export function StudyHome({
  topInset,
  bottomInset,
  chapters,
  error,
  initialFilter = 'all',
  onBack,
  onMake,
  onOpen,
  reviewDue = 0,
  onReview,
}: Props) {
  const [filter, setFilter] = useState<ChapterFilter>(initialFilter);
  const notesPage = filter === 'notes';
  // Questions: every chapter with some (one with only notes belongs on Notes).
  const mine = chapters ? chapters.filter((c) => (notesPage ? matchesFilter(c, 'notes') : c.mcq.length > 0 || c.written.length > 0)) : null;
  const shown = mine ? mine.filter((c) => matchesFilter(c, filter)) : [];

  return (
    <>
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: topInset + 20, paddingBottom: navBottom(bottomInset) + NAV_HEIGHT + 24 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <StatusBar style="dark" />
      <Rise>
        <View style={styles.head}>
          <CircleButton onPress={onBack} label="Back to Study" glyph="back" />
          <Text style={styles.h1} accessibilityRole="header" numberOfLines={1}>
            {notesPage ? 'Notes' : 'Questions'}
            {mine && mine.length > 0 ? <Text style={styles.count}> {mine.length}</Text> : null}
          </Text>
        </View>

        {notesPage || !mine || mine.length === 0 ? null : (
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
        )}
      </Rise>

      {notesPage ? null : (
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
              <Text style={styles.makeSub}>MCQ or written</Text>
              <View style={styles.upload}>
                <Glyph name="upload" size={16} color="#5836D6" strokeWidth={2.2} />
                <Text style={styles.uploadText}>Upload a PDF</Text>
              </View>
            </LinearGradient>
          </PressScale>
        </Rise>
      )}

      {!notesPage && reviewDue > 0 && onReview ? (
        <Rise delay={60}>
          <ReviewRow due={reviewDue} onPress={onReview} />
        </Rise>
      ) : null}

      {error ? <ErrorNote text={error} style={styles.errorGap} /> : null}

      <View style={styles.list}>
        {chapters === null ? (
          <ActivityIndicator color={colors.purple} style={styles.loading} />
        ) : shown.length === 0 && filter !== 'all' ? (
          <>
            <Text style={styles.none}>{EMPTY_FILTER[filter]}</Text>
            {/* Notes come with questions made from a PDF. */}
            {notesPage && !error ? <PrimaryButton label="Make questions" onPress={onMake} /> : null}
          </>
        ) : (
          shown.map((ch, i) => (
            <Rise key={ch.key} delay={80 + Math.min(i, 5) * 40}>
              <ChapterCard chapter={ch} filter={filter} onOpen={() => onOpen(ch)} />
            </Rise>
          ))
        )}
      </View>
    </ScrollView>
    {/* Behind the clock: nothing scrolls under the battery and time. */}
    <StatusScrim />
    </>
  );
}

/**
 * The questions due today (migration 0024): ones made earlier come back on a
 * spaced schedule, right or wrong, so they are not "mistakes". One quiet row:
 * how many, how long.
 */
function ReviewRow({ due, onPress }: { due: number; onPress: () => void }) {
  const shown = Math.min(due, 10);
  const title = `${due} ${due === 1 ? 'question' : 'questions'} due`;
  const meta = `${Math.max(1, Math.round(shown / 2))} min`;
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${meta}`}
      style={[cardStyle, styles.review]}
    >
      <View style={styles.reviewIcon}>
        <Glyph name="clock" size={20} color={colors.purple} strokeWidth={2} />
      </View>
      <View style={styles.reviewText}>
        <Text style={styles.reviewTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.reviewMeta} numberOfLines={1}>
          {meta}
        </Text>
      </View>
      <Glyph name="chevronRight" size={18} color={tint.rank} strokeWidth={2.2} />
    </PressScale>
  );
}

/**
 * A chapter: the list's filter picks the colour and icon (MCQ, Written or
 * Notes); under All, the first kind it holds. Its tags name every kind in it.
 */
function ChapterCard({ chapter, filter, onOpen }: { chapter: Chapter; filter: ChapterFilter; onOpen: () => void }) {
  const kinds = chapterKinds(chapter);
  const main: ChapterKind | null = filter === 'all' ? (kinds[0] ?? null) : filter;
  const kind = main ? KIND_LOOK[main] : null;
  // Notes carry no score; MCQ and Written show their own.
  const scored = filter !== 'notes';
  const best = scored ? chapterBest(chapter, filter === 'mcq' || filter === 'written' ? filter : undefined) : null;
  const tone = best ? scoreTone(best.got, best.outOf) : null;
  const iconInk = kind ? kind.icon : chapter.tint.icon;
  const deco = chapter.friends ? DECO.users : main ? KIND_DECO[main] : DECO.book;
  const spoken = kindsSpoken(kinds);
  return (
    <PressScale
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${chapter.title}${spoken ? `, ${spoken}` : ''}${best ? `, best ${best.label}` : scored ? ', new' : ''}`}
      accessibilityHint="Opens the chapter"
      style={[styles.card, { backgroundColor: kind ? kind.card : chapter.tint.card }]}
    >
      <View style={styles.deco} pointerEvents="none">
        <Svg width={130} height={130} viewBox="0 0 24 24">
          <Path
            d={deco}
            stroke={kind ? kind.deco : chapter.tint.deco}
            strokeWidth={1.6}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </View>
      <View style={styles.cardTop}>
        <View style={styles.ic}>
          {chapter.friends || !kind ? (
            <Glyph name={chapter.friends ? 'users' : 'book'} size={22} color={iconInk} strokeWidth={1.8} />
          ) : (
            <Art name={kind.art} size={22} color={iconInk} strokeWidth={1.9} />
          )}
        </View>
        {scored ? (
          <View style={styles.score}>
            {tone ? <View style={[styles.dot, { backgroundColor: tone.dot }]} /> : null}
            <Text style={[styles.scoreText, !best && styles.scoreNew]}>{best ? best.label : 'New'}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.cardBottom}>
        <View style={styles.cardText}>
          <KindTags kinds={kinds} friends={chapter.friends} onColour />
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

// The big faded shape behind a card with no kind of its own: a book, or a friend's.
const DECO = {
  book: 'M12 6.8C10.4 5.6 8.1 5 5.2 5a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1c2.9 0 5.2.6 6.8 1.8 1.6-1.2 3.9-1.8 6.8-1.8a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1c-2.9 0-5.2.6-6.8 1.8zM12 6.8v13',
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
    alignItems: 'center',
    gap: 12,
  },
  h1: {
    flex: 1,
    minWidth: 0,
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
    gap: 8,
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


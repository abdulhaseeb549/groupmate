import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { Sheet } from '../Sheet';
import { PressScale, Rise } from '../home/homeMotion';
import { QuizSummary } from '../../state/studyQuiz';
import { WrittenSummary } from '../../state/writtenQuiz';
import { colors, look } from '../../theme';
import { Art } from '../books/bookArt';
import { Chapter, ChapterPart, chapterParts, nextPart, partDone, partKey, partText } from './chapters';
import { KIND_LOOK } from './kindLook';
import { BottomBar, CircleButton, ErrorNote, font, Glyph, GlyphName, PlayMark, PrimaryButton, tint } from './ui';

/**
 * Board RChapter: the chapter's coloured top with its drawing, one
 * Continue bar, then its parts in order (01, 02 …) with a tick for what
 * has been tried, and "Make more questions" in the thumb zone.
 */

type Props = {
  chapter: Chapter;
  topInset: number;
  bottomInset: number;
  error: string | null;
  /** The part being fetched (its key), so its row can show it is opening. */
  opening: string | null;
  onBack: () => void;
  onOpenPart: (part: ChapterPart) => void;
  onMakeMore: () => void;
  onBoard: (quiz: QuizSummary) => void;
  /** The Share button on an MCQ row (his 9 Dec ask): code, then the phone's share list. */
  onShare: (quiz: QuizSummary) => void;
  /** The quiz whose code is being made, so its Share button can show it. */
  sharing: string | null;
  onDeleteQuiz: (quiz: QuizSummary) => void;
  onDeleteWritten: (written: WrittenSummary) => void;
};

const HEADER = 336;

export function ChapterView({
  chapter,
  topInset,
  bottomInset,
  error,
  opening,
  onBack,
  onOpenPart,
  onMakeMore,
  onBoard,
  onShare,
  sharing,
  onDeleteQuiz,
  onDeleteWritten,
}: Props) {
  const [menu, setMenu] = useState(false);
  const parts = chapterParts(chapter);
  const next = nextPart(parts);
  const nextKey = next ? partKey(next) : null;
  const firstMcq = chapter.mcq[0] ?? null;

  return (
    <View style={styles.flex}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: 120 + bottomInset }} showsVerticalScrollIndicator={false}>
        <View style={[styles.header, { height: HEADER + topInset }]}>
          <View style={[styles.topRow, { top: topInset + 20 }]}>
            <CircleButton onPress={onBack} label="Back" glyph="back" tone="onColor" />
            <Text style={styles.headTitle} numberOfLines={1} accessibilityRole="header">
              {chapter.title}
            </Text>
            <CircleButton onPress={() => setMenu(true)} label="More options" glyph="more" tone="onColor" />
          </View>
          <View style={[styles.art, { top: topInset + 76 }]} pointerEvents="none">
            <ChapterArt />
          </View>
        </View>

        {next ? (
          <View style={styles.continueWrap}>
          <Rise>
            <PressScale
              onPress={() => onOpenPart(next)}
              accessibilityRole="button"
              accessibilityLabel={`Continue with ${partText(next, chapter).title}`}
              style={styles.continueBar}
            >
              <View style={styles.flexText}>
                <Text style={styles.continueTitle}>Continue</Text>
                <Text style={styles.continueSub} numberOfLines={1}>
                  Next: {partText(next, chapter).title}
                </Text>
              </View>
              <View style={styles.gold}>
                {opening === nextKey ? <ActivityIndicator color={look.navy} size="small" /> : <PlayMark size={16} />}
              </View>
            </PressScale>
          </Rise>
          </View>
        ) : null}

        <View style={styles.parts}>
        <Rise delay={60}>
          <View style={styles.leadRow}>
            <Text style={styles.lead} accessibilityRole="header">
              Inside this chapter
            </Text>
            {/* Not on the board: the friends' board for the chapter's quiz. */}
            {firstMcq ? (
              <Pressable
                onPress={() => onBoard(firstMcq)}
                accessibilityRole="button"
                accessibilityLabel="Friends' scores on this quiz"
                hitSlop={6}
                style={({ pressed }) => [styles.boardLink, pressed && styles.pressedLink]}
              >
                <Glyph name="trophy" size={15} color={colors.purple} strokeWidth={1.9} />
                <Text style={styles.boardText}>Friends' scores</Text>
              </Pressable>
            ) : null}
          </View>

          {parts.map((p, i) => {
            const key = partKey(p);
            const { title, sub } = partText(p, chapter);
            const isNext = key === nextKey;
            const done = partDone(p);
            return (
              <PressScale
                key={key}
                onPress={() => onOpenPart(p)}
                accessibilityRole="button"
                accessibilityLabel={`${title}, ${sub}${done ? ', done' : isNext ? ', next' : ''}`}
                style={[styles.part, isNext && styles.partNext]}
              >
                {/* No 01, 02 (his 7 Dec ask): the part's kind, in its colour */}
                <View style={styles.kindSlot}>
                  <View style={[styles.kindIcon, { backgroundColor: KIND_LOOK[p.kind].card }]}>
                    <Art name={KIND_LOOK[p.kind].art} size={21} color={KIND_LOOK[p.kind].icon} />
                  </View>
                </View>
                <View style={styles.flexText}>
                  <Text style={styles.ptitle} numberOfLines={1}>
                    {title}
                  </Text>
                  <Text style={styles.psub} numberOfLines={1}>
                    {sub}
                  </Text>
                </View>
                {p.kind === 'mcq' && !p.quiz.joined ? (
                  <Pressable
                    onPress={() => onShare(p.quiz)}
                    disabled={sharing !== null}
                    accessibilityRole="button"
                    accessibilityLabel={`Share ${title}`}
                    hitSlop={4}
                    style={({ pressed }) => [styles.go, pressed && styles.pressedLink]}
                  >
                    {sharing === p.quiz.id ? (
                      <ActivityIndicator color={colors.purple} size="small" />
                    ) : (
                      <View style={styles.shareDot}>
                        <Glyph name="share" size={17} color={colors.purple} strokeWidth={2} />
                      </View>
                    )}
                  </Pressable>
                ) : null}
                <View style={styles.go}>
                  {opening === key ? (
                    <ActivityIndicator color={colors.purple} size="small" />
                  ) : done && !isNext ? (
                    <View style={[styles.goDot, { backgroundColor: colors.green }]}>
                      <Glyph name="check" size={16} color="#FFFFFF" strokeWidth={3} />
                    </View>
                  ) : (
                    <View style={[styles.goDot, { backgroundColor: isNext ? colors.purple : 'rgba(21,21,26,0.06)' }]}>
                      <PlayMark size={13} color={isNext ? '#FFFFFF' : colors.muted} />
                    </View>
                  )}
                </View>
              </PressScale>
            );
          })}

          {error ? <ErrorNote text={error} style={styles.error} /> : null}
        </Rise>
        </View>
      </ScrollView>

      <BottomBar bottomInset={bottomInset}>
        <PrimaryButton
          label="Make more questions"
          onPress={onMakeMore}
          radius={18}
          leading={<Glyph name="sparkles" size={20} color="#FFFFFF" strokeWidth={2} />}
          style={styles.flex}
        />
      </BottomBar>

      <ChapterMenu
        visible={menu}
        chapter={chapter}
        bottomInset={bottomInset}
        onClose={() => setMenu(false)}
        onBoard={(q) => {
          setMenu(false);
          onBoard(q);
        }}
        onDeleteQuiz={(q) => {
          setMenu(false);
          onDeleteQuiz(q);
        }}
        onDeleteWritten={(w) => {
          setMenu(false);
          onDeleteWritten(w);
        }}
      />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* "…" — the board has the button; it holds what used to sit on each row */
/* ------------------------------------------------------------------ */

function ChapterMenu({
  visible,
  chapter,
  bottomInset,
  onClose,
  onBoard,
  onDeleteQuiz,
  onDeleteWritten,
}: {
  visible: boolean;
  chapter: Chapter;
  bottomInset: number;
  onClose: () => void;
  onBoard: (q: QuizSummary) => void;
  onDeleteQuiz: (q: QuizSummary) => void;
  onDeleteWritten: (w: WrittenSummary) => void;
}) {
  const many = chapter.mcq.length > 1;
  const level = (q: QuizSummary) => q.difficulty.charAt(0).toUpperCase() + q.difficulty.slice(1);
  const rows: { key: string; glyph: GlyphName; label: string; danger?: boolean; onPress: () => void }[] = [];
  for (const q of chapter.mcq) {
    const tail = many ? ` · ${level(q)}, ${q.questionCount}` : '';
    rows.push({ key: `b-${q.id}`, glyph: 'trophy', label: `Friends' scores${tail}`, onPress: () => onBoard(q) });
  }
  for (const q of chapter.mcq) {
    const tail = many ? ` · ${level(q)}, ${q.questionCount}` : '';
    rows.push({
      key: `d-${q.id}`,
      glyph: 'trash',
      label: q.joined ? `Leave friend's quiz${tail}` : `Delete MCQ quiz${tail}`,
      danger: true,
      onPress: () => onDeleteQuiz(q),
    });
  }
  for (const w of chapter.written) {
    const tail = chapter.written.length > 1 ? ` · ${w.questionCount} questions` : '';
    rows.push({
      key: `w-${w.id}`,
      glyph: 'trash',
      label: `Delete written answers${tail}`,
      danger: true,
      onPress: () => onDeleteWritten(w),
    });
  }

  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={[styles.menu, { paddingBottom: Math.max(bottomInset, 0) + 24 }]}>
        <Text style={styles.menuTitle} numberOfLines={2} accessibilityRole="header">
          {chapter.title}
        </Text>
        <View style={styles.menuCard}>
          {rows.map((r, i) => (
            <Pressable
              key={r.key}
              onPress={r.onPress}
              accessibilityRole="button"
              style={({ pressed }) => [styles.menuRow, i > 0 && styles.menuRule, pressed && styles.menuPressed]}
            >
              <View style={[styles.menuIcon, { backgroundColor: r.danger ? colors.redSoft : look.butter }]}>
                <Glyph name={r.glyph} size={19} color={r.danger ? colors.redText : look.butterInk} strokeWidth={1.9} />
              </View>
              <Text style={[styles.menuLabel, r.danger && { color: colors.redText }]} numberOfLines={1}>
                {r.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </Sheet>
  );
}

/**
 * The chapter's drawing. The board draws a plant for Photosynthesis; the
 * app can't know a chapter's subject, so every chapter gets this one: the
 * study desk with books, the quiz sheet and a question bubble.
 */
function ChapterArt() {
  return (
    <Svg width={320} height={220} viewBox="0 0 320 220">
      <Circle cx={160} cy={116} r={96} fill="#fff" opacity={0.08} />
      <Circle cx={160} cy={116} r={66} fill="#fff" opacity={0.09} />
      <G fill="#fff" opacity={0.35}>
        <Circle cx={22} cy={92} r={2.5} />
        <Circle cx={292} cy={160} r={2.5} />
        <Circle cx={196} cy={22} r={2} />
        <Circle cx={58} cy={150} r={2} />
      </G>
      {/* desk */}
      <Rect x={0} y={198} width={320} height={24} rx={12} fill="#5F65E0" />
      {/* books */}
      <Rect x={30} y={176} width={96} height={22} rx={5} fill="#1E2257" />
      <Rect x={36} y={180} width={84} height={14} rx={2.5} fill="#E9E8FF" />
      <Path d="M40 185h64M40 189h52" stroke="#C3C5F7" strokeWidth={1.4} strokeLinecap="round" />
      <Rect x={38} y={155} width={82} height={21} rx={5} fill="#F7A1C4" />
      <Rect x={42} y={159} width={70} height={13} rx={2.5} fill="#fff" />
      <Rect x={110} y={155} width={6} height={21} fill="#E46A9A" />
      <Rect x={34} y={134} width={88} height={21} rx={5} fill="#FFC94A" />
      <Rect x={40} y={138} width={76} height={13} rx={2.5} fill="#FFF6DA" />
      {/* the quiz sheet */}
      <G transform="rotate(-7 200 120)">
        <Rect x={150} y={48} width={104} height={136} rx={12} fill="#fff" />
        <Path d="M164 70h60M164 80h72M164 90h44" stroke="#D9D6EA" strokeWidth={3} strokeLinecap="round" />
        <Rect x={164} y={104} width={76} height={16} rx={8} fill="#F1EFF5" />
        <Rect x={164} y={126} width={76} height={16} rx={8} fill="#DDF3E8" />
        <Circle cx={232} cy={134} r={5} fill="#20A875" />
        <Rect x={164} y={148} width={76} height={16} rx={8} fill="#F1EFF5" />
      </G>
      {/* pencil */}
      <G transform="rotate(38 270 160)">
        <Rect x={262} y={118} width={14} height={64} rx={3} fill="#FFC94A" />
        <Rect x={262} y={118} width={14} height={10} rx={3} fill="#F7A1C4" />
        <Path d="M262 182h14l-7 14z" fill="#FFE7A3" />
        <Path d="M266.5 190h5l-2.5 6z" fill="#1E2257" />
      </G>
      {/* question bubble */}
      <Path d="M246 18h26a14 14 0 0 1 0 28h-14l-8 7v-7.4A14 14 0 0 1 246 18z" fill="#FFC94A" />
      <SvgText x={259} y={39} textAnchor="middle" fontFamily={font.semiBold} fontSize={18} fill="#1E2257">
        ?
      </SvgText>
      <Circle cx={116} cy={34} r={7} fill="none" stroke="#fff" strokeWidth={2} />
      <Circle cx={94} cy={70} r={4.5} fill="#fff" opacity={0.75} />
      {/* sparkles */}
      <Path d="M36 30q0 8 8 8q-8 0-8 8q0-8-8-8q8 0 8-8z" fill="#fff" />
      <Path d="M302 92q0 5 5 5q-5 0-5 5q0-5-5-5q5 0 5-5z" fill="#fff" />
      <Path d="M140 12q0 4 4 4q-4 0-4 4q0-4-4-4q4 0 4-4z" fill="#fff" opacity={0.85} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  flexText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  header: {
    backgroundColor: look.periwinkle,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    overflow: 'hidden',
  },
  topRow: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: font.semiBold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.2,
    color: '#FFFFFF',
  },
  art: {
    position: 'absolute',
    alignSelf: 'center',
    width: 320,
    height: 220,
  },
  continueWrap: {
    marginTop: -32,
    marginHorizontal: 24,
  },
  continueBar: {
    height: 64,
    paddingLeft: 20,
    paddingRight: 8,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 14px 30px rgba(36,34,90,0.16), 0 0 0 0.5px rgba(17,17,17,0.05)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  continueTitle: {
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
  },
  continueSub: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  gold: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: tint.gold,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 6px 14px rgba(255,170,30,0.35)',
  },
  parts: {
    marginTop: 24,
    marginHorizontal: 14,
  },
  leadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingBottom: 8,
    minHeight: 32,
  },
  lead: {
    fontFamily: font.semiBold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.2,
    color: colors.ink,
  },
  boardLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 36,
    paddingHorizontal: 8,
    marginRight: -8,
    borderRadius: 18,
  },
  pressedLink: {
    backgroundColor: colors.purpleSoft,
  },
  boardText: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.purple,
  },
  part: {
    height: 72,
    paddingLeft: 6,
    paddingRight: 10,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  partNext: {
    marginVertical: 4,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 1.5px #7479EE, 0 10px 22px rgba(116,121,238,0.14)',
  },
  kindSlot: {
    width: 52,
    alignItems: 'center',
  },
  kindIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ptitle: {
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
  },
  psub: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  go: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareDot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(116,121,238,0.12)',
  },
  goDot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: {
    marginTop: 12,
    marginHorizontal: 6,
  },
  menu: {
    paddingTop: 14,
    paddingHorizontal: 20,
    gap: 14,
  },
  menuTitle: {
    fontFamily: font.display,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: -0.4,
    color: colors.ink,
  },
  menuCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
    overflow: 'hidden',
  },
  menuRow: {
    minHeight: 62,
    paddingLeft: 12,
    paddingRight: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuRule: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: look.hairline,
  },
  menuPressed: {
    backgroundColor: '#F7F5FB',
  },
  menuIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
});

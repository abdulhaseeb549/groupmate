import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Sheet } from '../Sheet';
import { Difficulty, fetchLeaderboard, formatDuration, LeaderRow, shareQuiz } from '../../state/studyQuiz';
import { setShareMessage, sharedSetApi, setTitle } from '../../state/sharedSets';
import { colors, look } from '../../theme';
import { card, font, Glyph, PrimaryButton, tint } from './ui';

export type BoardQuiz = {
  id: string;
  title: string;
  joined: boolean;
  /** QuizSummary.origin: anything but 'study' is shared as one fixed copy. */
  origin?: string;
  difficulty?: Difficulty;
  questionCount?: number;
};

type Props = {
  /** Null = closed. */
  quiz: BoardQuiz | null;
  onClose: () => void;
};

/**
 * Friends leaderboard for one quiz. Everyone on the quiz (the owner and
 * whoever joined with the code) is ranked by their FIRST attempt: score,
 * then time. Retakes are practice and never move you up.
 */
export function LeaderboardSheet({ quiz, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [codeFailed, setCodeFailed] = useState(false);
  const [tries, setTries] = useState(0);
  // A chapter's MCQs (origin 'pack' / 'practice') can't get a code of their
  // own (share_quiz refuses them, and the sheet used to spin for ever): they
  // are shared as one fixed copy, whose code and ranking this sheet shows.
  const asSet = !!quiz && !quiz.joined && (quiz.origin ?? 'study') !== 'study';

  useEffect(() => {
    if (!quiz) return;
    let cancelled = false;
    setRows(null);
    setCode(null);
    setError(null);
    setCodeFailed(false);
    const loadBoard = (id: string) =>
      fetchLeaderboard(id)
        .then((r) => !cancelled && setRows(r))
        .catch(() => !cancelled && setError('Could not load the board. Try again.'));
    if (asSet) {
      void sharedSetApi.codeFor({ id: quiz.id, title: quiz.title, difficulty: quiz.difficulty ?? 'medium' }).then((out) => {
        if (cancelled) return;
        if (!out.ok) {
          setCodeFailed(true);
          void loadBoard(quiz.id);
          return;
        }
        setCode(out.data.code);
        void loadBoard(out.data.quizId);
      });
    } else {
      void loadBoard(quiz.id);
      if (!quiz.joined) {
        shareQuiz(quiz.id).then((r) => {
          if (cancelled) return;
          if (r.code) setCode(r.code);
          else setCodeFailed(true);
        });
      }
    }
    return () => {
      cancelled = true;
    };
  }, [quiz?.id, tries]);

  async function share() {
    if (!quiz) return;
    if (!code) {
      setTries((n) => n + 1);
      return;
    }
    const message = asSet
      ? setShareMessage(setTitle(quiz.title), quiz.questionCount ?? rows?.[0]?.total ?? 0, code)
      : `Can you beat me on "${quiz.title}"? Open CapBuddy → Study → Friend's code, and type ${code}.`;
    try {
      await Share.share({ message });
    } catch {
      // The share sheet was closed: nothing to do.
    }
  }

  return (
    <Sheet visible={quiz !== null} onClose={onClose}>
      {quiz ? (
        <View style={{ paddingBottom: Math.max(insets.bottom, 0) + 24 }}>
          <View style={styles.head}>
            <View style={styles.headText}>
              <Text style={styles.h2} numberOfLines={2} accessibilityRole="header">
                {quiz.title}
              </Text>
            </View>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={styles.circle} hitSlop={4}>
              <Glyph name="close" size={18} color={colors.ink} strokeWidth={2.2} />
            </Pressable>
          </View>

          {!quiz.joined ? (
            <View style={styles.codeCard}>
              <View style={styles.codeText}>
                <Text style={styles.lab}>Code for friends</Text>
                {code ? (
                  <Text style={styles.code} accessibilityLabel={`Code ${code.split('').join(' ')}`}>
                    {code}
                  </Text>
                ) : codeFailed ? (
                  <Text style={styles.codeFailed}>Couldn't make a code</Text>
                ) : (
                  <ActivityIndicator color={colors.purple} style={styles.codeLoading} />
                )}
              </View>
              <PrimaryButton
                label={!code && codeFailed ? 'Try again' : 'Challenge'}
                onPress={share}
                disabled={!code && !codeFailed}
                leading={<Glyph name="share" size={17} color="#FFFFFF" strokeWidth={2.1} />}
                style={styles.challenge}
              />
            </View>
          ) : null}

          <View style={styles.labRow}>
            <Text style={styles.lab}>Friends' scores</Text>
            {rows && rows.length > 0 ? <Text style={styles.lab}>{rows.length} played</Text> : null}
          </View>
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {error ? (
              <Text style={[styles.m, styles.error]}>{error}</Text>
            ) : rows === null ? (
              <ActivityIndicator color={colors.purple} style={styles.loading} />
            ) : rows.length === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.t}>No scores yet</Text>
              </View>
            ) : (
              <View style={styles.board}>
                {rows.map((r, i) => (
                  <View key={r.userId} style={[styles.row, i > 0 && styles.rule, r.isMe && styles.rowMe]}>
                    <Text style={[styles.rank, r.isMe && { color: colors.purple }]}>{r.rank}</Text>
                    <View style={[styles.face, { backgroundColor: r.avatarBg ?? colors.purpleSoft }]}>
                      <Text style={[styles.faceText, { color: r.avatarFg ?? colors.purple }]}>{r.initials}</Text>
                    </View>
                    <View style={styles.who}>
                      <Text style={[styles.t, r.isMe && styles.tMe]} numberOfLines={1}>
                        {r.isMe ? 'You' : r.name}
                      </Text>
                      <Text style={styles.m}>
                        {formatDuration(r.durationMs)}
                        {r.attempts > 1 ? ` · ${r.attempts} tries` : ''}
                      </Text>
                    </View>
                    <Text style={styles.score}>
                      {r.score}
                      <Text style={styles.scoreOf}>/{r.total}</Text>
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 14,
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  headText: {
    flex: 1,
  },
  h2: {
    fontFamily: font.display,
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  t: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  tMe: {
    fontFamily: font.medium,
  },
  m: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.muted,
  },
  lab: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  labRow: {
    marginTop: 18,
    marginBottom: 10,
    marginHorizontal: 22,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(21,21,26,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeCard: {
    marginHorizontal: 20,
    padding: 14,
    paddingLeft: 16,
    borderRadius: 24,
    backgroundColor: look.lavender,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  codeText: {
    flex: 1,
    gap: 2,
  },
  code: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: 2,
    color: colors.ink,
  },
  codeLoading: {
    alignSelf: 'flex-start',
    marginVertical: 8,
  },
  codeFailed: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 20,
    marginVertical: 5,
    color: colors.redText,
  },
  challenge: {
    width: 150,
  },
  list: {
    maxHeight: 420,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 6,
  },
  board: {
    ...card,
    overflow: 'hidden',
  },
  loading: {
    marginVertical: 28,
  },
  error: {
    color: colors.redText,
    paddingVertical: 16,
  },
  empty: {
    paddingVertical: 20,
    gap: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 14,
  },
  rule: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: look.hairline,
  },
  rowMe: {
    backgroundColor: colors.purpleSoft,
  },
  rank: {
    width: 22,
    textAlign: 'center',
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 20,
    color: tint.rank,
  },
  face: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceText: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 18,
  },
  who: {
    flex: 1,
    gap: 1,
  },
  score: {
    fontFamily: font.medium,
    fontSize: 18,
    lineHeight: 22,
    color: colors.ink,
  },
  scoreOf: {
    fontSize: 13,
    color: look.soft,
  }
});

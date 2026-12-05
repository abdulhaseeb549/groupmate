import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Sheet } from '../Sheet';
import { fetchLeaderboard, formatDuration, LeaderRow, shareQuiz } from '../../state/studyQuiz';
import { colors, look } from '../../theme';
import { card, font, Glyph, PrimaryButton, tint } from './ui';

type Props = {
  /** Null = closed. */
  quiz: { id: string; title: string; joined: boolean } | null;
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

  useEffect(() => {
    if (!quiz) return;
    let cancelled = false;
    setRows(null);
    setCode(null);
    setError(null);
    fetchLeaderboard(quiz.id)
      .then((r) => !cancelled && setRows(r))
      .catch(() => !cancelled && setError('Could not load the board. Try again.'));
    if (!quiz.joined) {
      shareQuiz(quiz.id).then((r) => !cancelled && setCode(r.code));
    }
    return () => {
      cancelled = true;
    };
  }, [quiz?.id]);

  async function share() {
    if (!quiz || !code) return;
    await Share.share({
      message: `Can you beat me on "${quiz.title}"? Open GroupMate → Study → Join a quiz, and type ${code}.`,
    });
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
                <Text style={styles.lab}>Quiz code</Text>
                {code ? (
                  <Text style={styles.code} accessibilityLabel={`Code ${code.split('').join(' ')}`}>
                    {code}
                  </Text>
                ) : (
                  <ActivityIndicator color={colors.purple} style={styles.codeLoading} />
                )}
              </View>
              <PrimaryButton
                label="Challenge"
                onPress={share}
                disabled={!code}
                leading={<Glyph name="share" size={17} color="#FFFFFF" strokeWidth={2.1} />}
                style={styles.challenge}
              />
            </View>
          ) : null}

          <View style={styles.labRow}>
            <Text style={styles.lab}>Friends on this quiz</Text>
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
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.7,
    color: colors.ink,
  },
  t: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  tMe: {
    fontFamily: font.semiBold,
  },
  m: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.muted,
  },
  lab: {
    fontFamily: font.semiBold,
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
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: 3,
    color: colors.ink,
  },
  codeLoading: {
    alignSelf: 'flex-start',
    marginVertical: 8,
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
    fontFamily: font.display,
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
    fontFamily: font.semiBold,
    fontSize: 14,
    lineHeight: 18,
  },
  who: {
    flex: 1,
    gap: 1,
  },
  score: {
    fontFamily: font.display,
    fontSize: 18,
    lineHeight: 22,
    color: colors.ink,
  },
  scoreOf: {
    fontSize: 13,
    color: look.soft,
  }
});

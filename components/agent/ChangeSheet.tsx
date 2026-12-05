import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LookSheet } from '../projects/LookSheet';
import { LookButton } from '../projects/LookButton';
import { AgentChange, moveRows } from '../../state/studyAgent';
import { colors } from '../../theme';
import { AgentMark, card, ErrorLine, F, FromTo, Glyph, SecondButton, UNIT_TONES } from './parts';
import { moveWords, useChange } from './useChange';

type Props = {
  change: AgentChange | null;
  onClose: () => void;
  onChanged?: (c: AgentChange) => void;
};

// The rows' tiles take the boards' order: blush, lavender, butter, then round again.
const ROW_TONES = [UNIT_TONES[3], UNIT_TONES[0], UNIT_TONES[2], UNIT_TONES[1], UNIT_TONES[4]];

/**
 * Board AChange: a re-plan as a sheet — what moved, struck-out old day to
 * the new one, and two buttons. Proposed: "Keep old" dismisses, "Use new
 * plan" applies. Already applied (the quiet re-plan): "Keep old" undoes it,
 * "Use new plan" keeps it.
 */
export function ChangeSheet({ change, onClose, onChanged }: Props) {
  return (
    <LookSheet visible={change !== null} onClose={onClose} accessibilityLabel="A new plan">
      {change ? <Body key={change.id} change={change} onClose={onClose} onChanged={onChanged} /> : null}
    </LookSheet>
  );
}

function Body({ change: initial, onClose, onChanged }: { change: AgentChange; onClose: () => void; onChanged?: (c: AgentChange) => void }) {
  const insets = useSafeAreaInsets();
  const { change, busy, error, apply, undo, dismiss } = useChange(initial, (c) => {
    onChanged?.(c);
    if (c.status !== 'proposed') onClose();
  });
  const p = change.preview;
  const rows = moveRows(p);
  const missed = p?.kind === 'replan' ? p.missed : [];
  const count = rows.length + missed.length;
  const eyebrow =
    p?.kind === 'replan' ? `${count} ${count === 1 ? 'session' : 'sessions'} missed` : change.summary;
  const onTrack = p?.kind === 'replan' && missed.length === 0;
  const applied = change.status === 'applied';

  return (
    <ScrollView
      bounces={false}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[styles.pad, { paddingBottom: Math.max(insets.bottom, 0) + 34 }]}
    >
      <View style={styles.eyebrowRow}>
        <AgentMark />
        <Text style={styles.eyebrow} numberOfLines={1}>
          {eyebrow}
        </Text>
      </View>
      <Text style={styles.h} accessibilityRole="header">
        {onTrack ? 'Still on track.\nHere’s a new plan' : 'Here’s a new plan'}
      </Text>

      <View style={[card, styles.list]}>
        {rows.map((r, i) => {
          const tone = ROW_TONES[i % ROW_TONES.length];
          const w = moveWords(r);
          return (
            <View key={r.id} style={styles.prow}>
              {i > 0 ? <View style={styles.line} /> : null}
              <View style={[styles.tile, { backgroundColor: tone.bg }]}>
                <Glyph name="book" size={18} color={tone.ink} strokeWidth={1.9} />
              </View>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {r.title}
              </Text>
              <FromTo from={w.from} to={w.to} />
            </View>
          );
        })}
        {missed.map((m, i) => (
          <View key={m.id} style={styles.prow}>
            {rows.length > 0 || i > 0 ? <View style={styles.line} /> : null}
            <View style={[styles.tile, { backgroundColor: colors.redSoft }]}>
              <Glyph name="book" size={18} color={colors.redText} strokeWidth={1.9} />
            </View>
            <Text style={styles.rowTitle} numberOfLines={1}>
              {m.title}
            </Text>
            <Text style={styles.missed}>Missed</Text>
          </View>
        ))}
      </View>

      {error ? <ErrorLine text={error} style={styles.error} /> : null}

      {change.status === 'proposed' || applied ? (
        <View style={styles.buttons}>
          <SecondButton label="Keep old" onPress={applied ? undo : dismiss} busy={busy === 'undo' || busy === 'dismiss'} />
          <LookButton
            label="Use new plan"
            onPress={applied ? onClose : apply}
            loading={busy === 'apply'}
            style={styles.grow}
          />
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pad: {
    paddingHorizontal: 20,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  eyebrow: {
    flex: 1,
    fontFamily: F.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  h: {
    fontFamily: F.display,
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.5,
    color: colors.ink,
    marginTop: 10,
  },
  list: {
    marginTop: 16,
    overflow: 'hidden',
  },
  prow: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 12,
    paddingRight: 14,
  },
  // .a-prow + .a-prow::before: a hairline from the text's left edge.
  line: {
    position: 'absolute',
    left: 66,
    right: 14,
    top: 0,
    height: 0.5,
    backgroundColor: '#ECEAF0',
  },
  tile: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: {
    flex: 1,
    fontFamily: F.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  missed: {
    fontFamily: F.medium,
    fontSize: 13.5,
    lineHeight: 18,
    color: colors.redText,
  },
  error: {
    marginTop: 12,
  },
  buttons: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  grow: {
    flex: 1,
  },
});

import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { PressScale } from './homeMotion';
import { SHEEN, Sheen } from './Sheen';
import { AgentMark } from '../agent/parts';
import { AgentChange, applyChange, moveRows, undoChange } from '../../state/studyAgent';
import { colors } from '../../theme';

const MANROPE = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
};

type Props = {
  change: AgentChange;
  /** After Undo (or a failed card) the card goes away. */
  onGone: () => void;
  /** Several moves: the whole list in the change sheet. */
  onOpen: (change: AgentChange) => void;
  /** Nothing above it on the sheet: no top margin. */
  first?: boolean;
};

/**
 * Board AHome's agent card: what the agent just changed on its own
 * ("Study moved to 9:15 PM", "Missed today at 8:00 PM"), with Undo. A
 * change that could not apply itself offers Apply instead.
 */
export function AgentCard({ change: initial, onGone, onOpen, first }: Props) {
  const [change, setChange] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => setChange(initial), [initial]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const applied = change.status === 'applied';
  const proposed = change.status === 'proposed';
  const several = moveRows(change.preview).length > 1;

  async function act() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const { change: next, error: err } = applied ? await undoChange(change) : await applyChange(change);
    setBusy(false);
    if (err || !next) {
      setError(err?.message ?? "Couldn't reach GroupMate. Try again.");
      return;
    }
    setChange(next);
    // "Undone" shows for a beat, then the card leaves.
    if (next.status === 'undone') timer.current = setTimeout(onGone, 1400);
  }

  const body = (
    <>
      <AgentMark size={40} radius={14} icon={20} />
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={1}>
          {change.summary}
        </Text>
        {error ? (
          <Text style={[styles.sub, styles.error]} numberOfLines={2}>
            {error}
          </Text>
        ) : change.reason ? (
          <Text style={styles.sub} numberOfLines={1}>
            {change.reason}
          </Text>
        ) : null}
      </View>
    </>
  );

  return (
    <View style={[styles.card, first && styles.first]}>
      <Sheen fill={SHEEN.card} radius={22} />
      {several ? (
        <PressScale
          onPress={() => onOpen(change)}
          accessibilityRole="button"
          accessibilityLabel={`${change.summary}. ${change.reason ?? ''}`}
          accessibilityHint="Shows what moved"
          containerStyle={styles.bodyWrap}
          style={styles.body}
        >
          {body}
        </PressScale>
      ) : (
        <View style={[styles.bodyWrap, styles.body]} accessible accessibilityLabel={`${change.summary}. ${change.reason ?? ''}`}>
          {body}
        </View>
      )}
      {applied || proposed ? (
        <Pressable
          onPress={() => void act()}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={applied ? `Undo: ${change.summary}` : `Apply: ${change.summary}`}
          accessibilityState={{ busy }}
          style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
        >
          {busy ? <ActivityIndicator size="small" color={colors.purple} /> : <Text style={styles.btnText}>{applied ? 'Undo' : 'Apply'}</Text>}
        </Pressable>
      ) : (
        <Text style={styles.done}>{change.status === 'undone' ? 'Undone' : ''}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 12,
    minHeight: 68,
    borderRadius: 22,
    backgroundColor: colors.surface,
    boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
    paddingRight: 8,
    gap: 12,
  },
  first: {
    marginTop: 0,
  },
  bodyWrap: {
    flex: 1,
    minWidth: 0,
  },
  body: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  title: {
    fontFamily: MANROPE.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.ink,
  },
  sub: {
    fontFamily: MANROPE.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.muted,
  },
  error: {
    color: colors.redText,
  },
  btn: {
    height: 44,
    minWidth: 56,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
  btnText: {
    fontFamily: MANROPE.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.purple,
  },
  done: {
    fontFamily: MANROPE.regular,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
    paddingHorizontal: 12,
  },
});

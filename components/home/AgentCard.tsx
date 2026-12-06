import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { PressScale } from './homeMotion';
import { AgentMark, Sparkle } from '../agent/parts';
import { AgentChange, applyChange, clock12, moveRows, undoChange, weekdayShort } from '../../state/studyAgent';
import { colors, gradients, look } from '../../theme';

const MANROPE = {
  regular: 'InclusiveSans_400Regular',
  medium: 'InclusiveSans_500Medium',
};
// Board TToday3 `.h-note` / `.h-undo` (no tokens).
const BAND_BG = 'rgba(255,255,255,0.55)';
const BAND_SUB = 'rgba(30,34,87,0.75)';
// redText is about 4.2:1 on the yellow band; this deeper red of the same hue is about 5.8:1.
const BAND_ERROR = '#A32F2A';
const UNDO_ON_SUN = gradients.purpleDeep[1];

type Props = {
  change: AgentChange;
  /** After Undo (or a failed card) the card goes away. */
  onGone: () => void;
  /** Several moves: the whole list in the change sheet. */
  onOpen: (change: AgentChange) => void;
  /**
   * `band`: inside the Up next card (board TToday3's `.h-note`).
   * `card`: on its own, a small white card at the top of the sheet.
   */
  variant: 'band' | 'card';
  /**
   * The Up next card's item (its day and HH:MM start). When the change moved
   * exactly that item, the band says where it moved from ("Moved from 8:00 PM")
   * instead of repeating the time the card already shows.
   */
  heroAt?: { date: string; time: string } | null;
};

/**
 * The agent's note on Home: what it just changed on its own ("Study moved to
 * 9:15 PM", "Missed today at 8:00 PM"), with Undo. A change that could not
 * apply itself offers Apply instead.
 */
export function AgentCard({ change: initial, onGone, onOpen, variant, heroAt }: Props) {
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
  const rows = moveRows(change.preview);
  const several = rows.length > 1;
  const band = variant === 'band';

  // "Moved from 8:00 PM" only when the one move is the hero's own item.
  const move = rows.length === 1 ? rows[0] : null;
  const movedHero =
    band && applied && heroAt && move?.to && move.to.date === heroAt.date && move.to.time === heroAt.time.slice(0, 5) && move.from.time;
  const headline = movedHero
    ? `Moved from ${move!.from.date !== move!.to!.date ? `${weekdayShort(move!.from.date)} ` : ''}${clock12(move!.from.time)}`
    : change.summary;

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

  const spoken = `${change.summary}. ${change.reason ?? ''}`;
  const body = (
    <>
      {/* inside the yellow card the navy button is the one dark thing: the mark is just the sparkle */}
      {band ? (
        <View style={styles.bandMark}>
          <Sparkle size={18} color={look.navy} />
        </View>
      ) : (
        <AgentMark size={32} radius={10} icon={16} />
      )}
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={1}>
          {headline}
        </Text>
        {error ? (
          <Text style={[styles.sub, band && styles.subOnSun, styles.error, band && styles.errorOnSun]} numberOfLines={2}>
            {error}
          </Text>
        ) : change.reason ? (
          <Text style={[styles.sub, band && styles.subOnSun]} numberOfLines={1}>
            {change.reason}
          </Text>
        ) : null}
      </View>
    </>
  );

  return (
    <View style={band ? styles.band : styles.card}>
      {several ? (
        <PressScale
          onPress={() => onOpen(change)}
          accessibilityRole="button"
          accessibilityLabel={spoken}
          accessibilityHint="Shows what moved"
          containerStyle={styles.bodyWrap}
          style={styles.body}
        >
          {body}
        </PressScale>
      ) : (
        <View style={[styles.bodyWrap, styles.body]} accessible accessibilityLabel={spoken}>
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
          {busy ? (
            <ActivityIndicator size="small" color={band ? UNDO_ON_SUN : colors.purple} />
          ) : (
            <Text style={[styles.btnText, band && styles.btnTextOnSun]}>{applied ? 'Undo' : 'Apply'}</Text>
          )}
        </Pressable>
      ) : (
        <Text style={[styles.done, band && styles.subOnSun]}>{change.status === 'undone' ? 'Undone' : ''}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  band: {
    marginTop: 16,
    minHeight: 52,
    // the card's 28 less its 16 inset, so the two corners nest
    borderRadius: 12,
    backgroundColor: BAND_BG,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 8,
    paddingRight: 4,
    gap: 10,
  },
  card: {
    minHeight: 64,
    borderRadius: 22,
    backgroundColor: colors.surface,
    boxShadow: '0 8px 20px rgba(28,22,51,0.05), 0 0 0 0.5px rgba(17,17,17,0.05)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
    paddingRight: 6,
    gap: 10,
  },
  bandMark: {
    width: 28,
    alignItems: 'center',
  },
  bodyWrap: {
    flex: 1,
    minWidth: 0,
  },
  body: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  text: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontFamily: MANROPE.medium,
    fontSize: 13.5,
    lineHeight: 18,
    color: look.navy,
  },
  sub: {
    fontFamily: MANROPE.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.muted,
  },
  subOnSun: {
    color: BAND_SUB,
  },
  error: {
    color: colors.redText,
  },
  errorOnSun: {
    color: BAND_ERROR,
  },
  btn: {
    height: 44,
    minWidth: 56,
    paddingHorizontal: 12,
    borderRadius: 22,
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
  btnTextOnSun: {
    color: UNDO_ON_SUN,
  },
  done: {
    fontFamily: MANROPE.regular,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
    paddingHorizontal: 12,
  },
});

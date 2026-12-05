import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useReduceMotion } from '../../home/homeMotion';
import { BoardRow, boardTime, gapText, gapToNext } from '../../../state/focusBoard';
import { colors, look } from '../../../theme';
import { Appear, EASE, Face, font, fx } from './parts';

/**
 * The board's rows (`lb_row()` on QClass and QBoard): rank (gold, silver,
 * bronze for the top three), face, name with a bar, time. Your own row is
 * lavender, with how far you are from the next place.
 */

const MEDAL = [
  { bg: look.sun, fg: look.butterInk },
  { bg: '#E4E1EC', fg: '#4A4757' },
  { bg: look.peach, fg: look.peachInk },
];

export function BoardRows({ rows, all }: { rows: BoardRow[]; all: BoardRow[] }) {
  const top = Math.max(1, ...all.map((r) => r.minutes));
  const gap = gapToNext(all);
  return (
    <View>
      {rows.map((r, i) => (
        <Appear key={r.userId} from="right" delay={100 + Math.min(i, 8) * 60}>
          <Row r={r} pct={r.minutes / top} first={i === 0} sub={r.isMe && gap ? `${gapText(gap.minutes)} to #${gap.rank}` : null} index={i} />
        </Appear>
      ))}
    </View>
  );
}

function Row({ r, pct, first, sub, index }: { r: BoardRow; pct: number; first: boolean; sub: string | null; index: number }) {
  const medal = r.minutes > 0 && r.rank >= 1 && r.rank <= 3 ? MEDAL[r.rank - 1] : null;
  const name = r.isMe ? 'You' : r.name.split(' ')[0];
  return (
    <View
      style={[st.row, r.isMe && st.me]}
      accessible
      accessibilityLabel={`${r.minutes > 0 ? `Rank ${r.rank}, ` : ''}${r.isMe ? 'you' : r.name}, ${boardTime(r.minutes)}${sub ? `, ${sub}` : ''}`}
    >
      {first || r.isMe ? null : <View style={st.divider} />}
      {medal ? (
        <View style={[st.medal, { backgroundColor: medal.bg }]}>
          <Text style={[st.medalText, { color: medal.fg }]}>{r.rank}</Text>
        </View>
      ) : (
        <Text style={st.rank}>{r.minutes > 0 ? r.rank : '–'}</Text>
      )}
      {r.isMe ? (
        <View style={st.youFace}>
          <Text style={st.youText}>You</Text>
        </View>
      ) : (
        <Face initials={r.initials} bg={r.bg} fg={r.fg} size={36} avatarUrl={r.avatarUrl} />
      )}
      <View style={st.mid}>
        <Text style={st.name} numberOfLines={1}>
          {name}
        </Text>
        {sub ? <Text style={st.sub}>{sub}</Text> : null}
        <Bar pct={pct} me={r.isMe} delay={250 + Math.min(index, 8) * 60} />
      </View>
      <Text style={[st.time, r.isMe && st.timeMe]}>{boardTime(r.minutes)}</Text>
    </View>
  );
}

function Bar({ pct, me, delay }: { pct: number; me: boolean; delay: number }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) {
      v.setValue(1);
      return;
    }
    Animated.timing(v, { toValue: 1, duration: 700, delay, easing: EASE, useNativeDriver: true }).start();
  }, [reduce, delay, v]);
  return (
    <View style={st.bar}>
      <Animated.View
        style={[
          st.barFill,
          { width: `${Math.max(2, Math.round(pct * 100))}%`, backgroundColor: me ? colors.purple : look.navy, transform: [{ scaleX: v }] },
        ]}
      />
    </View>
  );
}

/** Grey stand-ins while the board loads. */
export function BoardSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <View accessible accessibilityLabel="Loading the board">
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={st.row}>
          <View style={st.skelRank} />
          <View style={st.skelFace} />
          <View style={st.mid}>
            <View style={[st.skelLine, { width: `${60 - i * 8}%` }]} />
            <View style={st.bar} />
          </View>
          <View style={st.skelTime} />
        </View>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  row: { minHeight: 60, paddingLeft: 10, paddingRight: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  me: { backgroundColor: colors.purpleSoft, borderRadius: 20, marginHorizontal: 6, marginVertical: 4, paddingLeft: 4, paddingRight: 8 },
  divider: { position: 'absolute', top: 0, left: 96, right: 14, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  rank: { width: 28, textAlign: 'center', fontFamily: font.semiBold, fontSize: 14, lineHeight: 19, color: colors.muted, fontVariant: ['tabular-nums'] },
  medal: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  medalText: { fontFamily: font.semiBold, fontSize: 13, lineHeight: 17 },
  youFace: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.purple, alignItems: 'center', justifyContent: 'center' },
  youText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: '#FFFFFF' },
  mid: { flex: 1, minWidth: 0 },
  name: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  sub: { marginTop: 2, fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: colors.muted },
  bar: { height: 4, borderRadius: 2, backgroundColor: fx.barTrack, overflow: 'hidden', marginTop: 6 },
  barFill: { height: 4, borderRadius: 2, transformOrigin: 'left center' },
  time: { minWidth: 64, textAlign: 'right', fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.ink, fontVariant: ['tabular-nums'] },
  timeMe: { fontFamily: font.semiBold },
  skelRank: { width: 28, height: 14, borderRadius: 7, backgroundColor: fx.barTrack },
  skelFace: { width: 36, height: 36, borderRadius: 18, backgroundColor: fx.barTrack },
  skelLine: { height: 12, borderRadius: 6, backgroundColor: fx.barTrack },
  skelTime: { width: 50, height: 12, borderRadius: 6, backgroundColor: fx.barTrack },
});

import { StyleSheet, Text, View } from 'react-native';
import { Face as FaceData, firstName } from '../../state/sharedSets';
import { formatDuration, LeaderRow } from '../../state/studyQuiz';
import { colors, look } from '../../theme';
import { font, tint } from '../study/ui';

/**
 * The pieces the share screens have in common (boards ShareResult,
 * ShareStart, ShareRank, ShareBoard, 7 Dec): a classmate's face, three
 * faces in a row, and one row of the ranking.
 */

/** A face: initials on the person's own colours. `ring`: the white edge it has in a row of faces. */
export function Face({ face, size, ring = false }: { face: FaceData; size: number; ring?: boolean }) {
  return (
    <View
      style={[
        p.face,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: face.bg ?? colors.purpleSoft,
        },
        ring && p.faceRing,
      ]}
    >
      <Text style={[size >= 36 ? p.faceBig : p.faceSmall, { color: face.fg ?? colors.purple }]}>{face.initials}</Text>
    </View>
  );
}

/** Up to three faces, overlapping. */
export function FaceStack({ faces }: { faces: FaceData[] }) {
  return (
    <View style={p.stack} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {faces.slice(0, 3).map((f, i) => (
        <View key={i} style={i > 0 ? p.stackStep : null}>
          <Face face={f} size={32} ring />
        </View>
      ))}
    </View>
  );
}

export function rowFace(r: LeaderRow): FaceData {
  return { initials: r.initials, bg: r.isMe ? '#FFFFFF' : r.avatarBg, fg: r.isMe ? colors.purple : r.avatarFg };
}

/** One person on the ranking: place, face, name, time (and tries), score. Yours is tinted. */
export function RankRow({ row, first }: { row: LeaderRow; first: boolean }) {
  const tries = row.attempts > 1 ? ` · ${row.attempts} tries` : '';
  // First names, as classmates call each other (board ShareBoard).
  const name = row.isMe ? 'You' : firstName(row.name);
  return (
    <View
      style={[p.row, !first && p.rule, row.isMe && p.rowMe]}
      accessible
      accessibilityLabel={`${row.rank}, ${name}, ${row.score} of ${row.total}, ${formatDuration(row.durationMs)}${tries}`}
    >
      <Text style={[p.rank, row.isMe && { color: colors.purple }]}>{row.rank}</Text>
      <Face face={rowFace(row)} size={38} />
      <View style={p.rowText}>
        <Text style={p.name} numberOfLines={1}>
          {name}
        </Text>
        <Text style={p.meta}>
          {formatDuration(row.durationMs)}
          {tries}
        </Text>
      </View>
      <Text style={p.score}>
        {row.score}
        <Text style={p.of}>/{row.total}</Text>
      </Text>
    </View>
  );
}

/** The top three and you (when you're further down), as on the classmate's result. */
export function topAndMe(rows: LeaderRow[], shown = 3): LeaderRow[] {
  const top = rows.slice(0, shown);
  const me = rows.find((r) => r.isMe);
  return me && !top.some((r) => r.isMe) ? [...top, me] : top;
}

export const p = StyleSheet.create({
  face: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  faceRing: {
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  faceBig: { fontFamily: font.medium, fontSize: 14, lineHeight: 18 },
  faceSmall: { fontFamily: font.medium, fontSize: 11.5, lineHeight: 14 },
  stack: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  stackStep: { marginLeft: -9 },
  row: {
    minHeight: 64,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rule: { borderTopWidth: 0.5, borderTopColor: look.hairline },
  rowMe: { backgroundColor: colors.purpleSoft },
  rank: {
    width: 22,
    textAlign: 'center',
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 20,
    color: tint.rank,
    fontVariant: ['tabular-nums'],
  },
  rowText: { flex: 1, minWidth: 0, gap: 1 },
  name: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  meta: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 17, color: colors.muted, fontVariant: ['tabular-nums'] },
  score: { fontFamily: font.medium, fontSize: 18, lineHeight: 22, color: colors.ink, fontVariant: ['tabular-nums'] },
  of: { fontSize: 13, color: look.soft },
});

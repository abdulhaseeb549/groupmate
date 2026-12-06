import { StyleSheet, Text, View } from 'react-native';
import { PackNote } from '../../state/studyPack';
import { colors } from '../../theme';
import { font, Glyph } from '../study/ui';
import { Art } from './bookArt';
import { KeyTone, marked, mix, noteMeta } from './KeyPoints';

/**
 * The Notes tab: the chapter's notes as one page. Each note is a topic with
 * a numbered tile in the subject's colour, where it came from under its name,
 * and its points on a thread, the words to remember marked like a
 * highlighter (as on the Revise cards).
 */

export function NotesPage({ notes, tone }: { notes: PackNote[]; tone: KeyTone }) {
  const highlight = mix(tone.strong, '#FFFFFF', 0.64);
  const thread = mix(tone.strong, '#FFFFFF', 0.78);
  return (
    <View style={n.paper}>
      {notes.map((note, i) => {
        const meta = noteMeta(note);
        const points = note.points.map((p) => p.trim()).filter(Boolean);
        return (
          <View key={i} style={[n.topic, i > 0 && n.rule]}>
            <View style={n.head}>
              <View style={[n.no, { backgroundColor: tone.pale }]}>
                <Text style={[n.noText, { color: tone.ink }]}>{String(i + 1).padStart(2, '0')}</Text>
              </View>
              <View style={n.headText}>
                <Text style={n.title} accessibilityRole="header">
                  {meta.heading}
                </Text>
                {meta.source ? (
                  <View style={n.src}>
                    {meta.notebook ? (
                      <Art name="camera" size={13} color={colors.muted} strokeWidth={2} />
                    ) : (
                      <Glyph name="book" size={13} color={colors.muted} strokeWidth={2} />
                    )}
                    <Text style={n.srcText} numberOfLines={1}>
                      {meta.source}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>

            {note.formula ? (
              <View style={[n.formula, { backgroundColor: tone.pale }]}>
                <Text style={[n.formulaText, { color: tone.ink }]}>{note.formula}</Text>
              </View>
            ) : null}

            {points.length > 0 ? (
              <View style={n.points}>
                {points.length > 1 ? <View style={[n.thread, { backgroundColor: thread }]} /> : null}
                {points.map((p, j) => (
                  <View key={j} style={n.point}>
                    <View style={n.dotCol}>
                      <View style={[n.dot, { backgroundColor: tone.strong }]} />
                    </View>
                    <Text style={n.pointText}>
                      {marked(p, meta.heading).map((m, k) => (
                        <Text key={k} style={m.on ? { backgroundColor: highlight } : undefined}>
                          {m.t}
                        </Text>
                      ))}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** Board-only colour: a point's text, a touch softer than ink. */
const KP_INK = '#2A2836';
/** The number tile's width: the thread and the dots sit on its middle. */
const TILE = 40;

const n = StyleSheet.create({
  paper: {
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    paddingHorizontal: 16,
    boxShadow: '0 10px 26px rgba(28,22,51,0.07), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  topic: { paddingTop: 18, paddingBottom: 18 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  no: { width: TILE, height: TILE, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  noText: { fontFamily: font.semiBold, fontSize: 14, lineHeight: 18, fontVariant: ['tabular-nums'] },
  headText: { flex: 1, minWidth: 0, gap: 3 },
  title: { fontFamily: font.medium, fontSize: 16, lineHeight: 21, color: colors.ink },
  src: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  srcText: { flexShrink: 1, fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: colors.muted },
  formula: { marginTop: 12, marginLeft: TILE + 12, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12 },
  formulaText: { fontFamily: font.medium, fontSize: 14, lineHeight: 20 },
  points: { marginTop: 12, gap: 10 },
  thread: { position: 'absolute', left: TILE / 2 - 1, top: 9, bottom: 9, width: 2, borderRadius: 1 },
  point: { flexDirection: 'row', gap: 12 },
  dotCol: { width: TILE, alignItems: 'center', paddingTop: 7 },
  // A white ring sets the dot on the thread.
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2.5, borderColor: '#FFFFFF' },
  pointText: { flex: 1, fontFamily: font.medium, fontSize: 15, lineHeight: 22, color: KP_INK },
});

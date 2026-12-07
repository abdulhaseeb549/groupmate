import { StyleSheet, Text, View } from 'react-native';
import { look } from '../../theme';
import { Art, ArtName } from '../books/bookArt';
import { ChapterKind } from './chapters';
import { font, Glyph } from './ui';

/**
 * One colour and one icon for each kind, so a card says what it holds at a
 * glance (his 7 Dec ask): MCQ lavender with a checklist, Written blush with a
 * pen, Notes butter with a page. The same three as the pack's parts (PackView).
 */
export const KIND_LOOK: Record<ChapterKind, { label: string; art: ArtName; card: string; icon: string; deco: string; ink: string }> = {
  mcq: { label: 'MCQ', art: 'list', card: look.lavender, icon: '#5A5FD8', deco: '#3B3FB8', ink: look.lavenderInk },
  written: { label: 'Written', art: 'pen', card: look.blush, icon: '#C2457A', deco: '#A3305F', ink: look.blushInk },
  notes: { label: 'Notes', art: 'notes', card: look.butter, icon: '#9A6400', deco: '#9A6400', ink: look.butterInk },
};

/** The kind's icon drawn large: the faded shape behind a card. */
export const KIND_DECO: Record<ChapterKind, string> = {
  mcq: 'M4.4 7a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0zM4.4 12a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0zM4.4 17a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0zM10.5 7h9M10.5 12h9M10.5 17h9',
  written: 'M4.5 19.5l1-4L16 5a2.1 2.1 0 0 1 3 3L8.5 18.5zM14.5 6.5l3 3',
  notes: 'M6.5 3.5h11a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2zM8.5 8.5h7M8.5 12h7M8.5 15.5h4',
};

/** "MCQ, Written and Notes", for screen readers. */
export function kindsSpoken(kinds: ChapterKind[]): string {
  const names = kinds.map((k) => KIND_LOOK[k].label);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join('');
}

/**
 * What a chapter holds, as small tags with the kind's icon and colour: white
 * tags on a coloured card (`onColour`), each kind's own pale colour on a white one.
 */
export function KindTags({ kinds, friends = false, onColour = false }: { kinds: ChapterKind[]; friends?: boolean; onColour?: boolean }) {
  if (kinds.length === 0 && !friends) return null;
  const plain = onColour ? 'rgba(255,255,255,0.78)' : null;
  return (
    <View style={s.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {friends ? (
        <View style={[s.tag, { backgroundColor: plain ?? look.field }]}>
          <Glyph name="users" size={13} color={FRIEND_INK} strokeWidth={2.2} />
          <Text style={[s.text, { color: FRIEND_INK }]}>Friend's</Text>
        </View>
      ) : null}
      {kinds.map((k) => {
        const l = KIND_LOOK[k];
        return (
          <View key={k} style={[s.tag, { backgroundColor: plain ?? l.card }]}>
            <Art name={l.art} size={13} color={l.icon} strokeWidth={2.2} />
            <Text style={[s.text, { color: l.ink }]}>{l.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

const FRIEND_INK = '#4A4757';

const s = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tag: {
    height: 24,
    borderRadius: 12,
    paddingLeft: 7,
    paddingRight: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  text: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
  },
});

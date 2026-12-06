import { StyleSheet, Text, View } from 'react-native';
import { look } from '../../theme';
import { ChatFace } from './ChatFace';

/**
 * The bottom line of the periwinkle team card and the thread header:
 * up to three overlapping faces, then who's here (RChats / RTeamChat).
 * The mint dot only shows when someone really is here.
 */

// Board value with no token: the bright mint dot that reads on periwinkle.
const HERE_DOT = '#7FF0BC';

type Face = { id: string; initials: string; bg: string; fg: string; avatarUrl?: string | null };

export function TeamPresence({ faces, label, live }: { faces: Face[]; label: string; live: boolean }) {
  return (
    <View style={styles.row}>
      {faces.length > 0 ? (
        <View style={styles.faces}>
          {faces.map((m, i) => (
            <ChatFace
              key={m.id}
              initials={m.initials}
              bg={m.bg}
              fg={m.fg}
              avatarUrl={m.avatarUrl}
              size={30}
              fontSize={11}
              borderColor={look.periwinkle}
              style={i > 0 ? styles.overlap : undefined}
            />
          ))}
        </View>
      ) : null}
      <View style={styles.status}>
        {live ? <View style={styles.dot} /> : null}
        <Text style={[styles.text, !live && styles.quiet]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  faces: {
    flexDirection: 'row',
  },
  overlap: {
    marginLeft: -8,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: HERE_DOT,
  },
  text: {
    fontFamily: 'InclusiveSans_500Medium',
    fontSize: 13,
    lineHeight: 18,
    color: '#fff',
    flexShrink: 1,
  },
  quiet: {
    color: 'rgba(255,255,255,0.85)',
  },
});

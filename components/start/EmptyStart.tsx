import { ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Icon, IconName } from '../Icon';
import { PressScale } from '../home/homeMotion';
import { Decor, Float, Rise, Twinkle } from '../intro/motion';
import { font, startCard, StartGlyph } from './parts';
import { colors, look } from '../../theme';

/**
 * Board NEmpty: the floating brief card, "No project yet", and the two big
 * ways in (read a brief, join with a code).
 */

/** The 250-high art: a brief card over a lavender one, a navy sparkle badge, two twinkles. */
export function NoProjectArt({ sidePadding = 20 }: { sidePadding?: number }) {
  const { width } = useWindowDimensions();
  // The board places the twinkles in a 350-wide block (390 less 20 a side).
  const center = (width - sidePadding * 2) / 2;
  return (
    <Decor style={styles.art}>
      <Float style={[styles.artCard, { left: center - 80 }]}>
        <Svg width={160} height={190} viewBox="0 0 160 190">
          <Rect x={28} y={22} width={112} height={150} rx={14} fill={look.lavender} transform="rotate(8 84 97)" />
          <Rect x={20} y={16} width={112} height={150} rx={14} fill="#FFFFFF" stroke="#E4E1EC" />
          <Rect x={36} y={36} width={56} height={10} rx={5} fill={look.periwinkle} />
          <Rect x={36} y={60} width={80} height={7} rx={3.5} fill="#E4E1EC" />
          <Rect x={36} y={76} width={70} height={7} rx={3.5} fill="#E4E1EC" />
          <Rect x={36} y={92} width={80} height={7} rx={3.5} fill={look.sun} />
          <Rect x={36} y={108} width={52} height={7} rx={3.5} fill="#E4E1EC" />
          <Circle cx={118} cy={150} r={24} fill={look.navy} />
          <Path d="M118 138q0 12 12 12q-12 0-12 12q0-12-12-12q12 0 12-12z" fill={look.sun} />
        </Svg>
      </Float>
      <Twinkle x={center - 105} y={60} size={18} fill={look.periwinkle} />
      <Twinkle x={center + 115} y={170} size={14} fill={look.sun} delay={800} />
    </Decor>
  );
}

/** "No project yet" (Cabinet Grotesk 28, centred) — or another empty title. */
export function EmptyTitle({ children }: { children: string }) {
  return (
    <Text style={styles.emptyTitle} accessibilityRole="header">
      {children}
    </Text>
  );
}

/** The two big tiles: sun "Read a brief", lavender "Join with a code". */
export function StartTiles({ onCreate, onJoin }: { onCreate: () => void; onJoin: () => void }) {
  return (
    <View style={styles.tiles}>
      <Rise delay={120}>
        <BigTile
          bg={look.sun}
          ink={look.navy}
          title="Read a brief"
          sub="Get tasks for the whole team"
          icon={<StartGlyph name="file" size={24.96} color={look.navy} />}
          onPress={onCreate}
        />
      </Rise>
      <Rise delay={180}>
        <BigTile
          bg={look.lavender}
          ink={look.lavenderInk}
          title="Join with a code"
          sub="From your teammate"
          icon={<StartGlyph name="team" size={24.96} color={look.lavenderInk} />}
          onPress={onJoin}
        />
      </Rise>
    </View>
  );
}

function BigTile({
  bg,
  ink,
  title,
  sub,
  icon,
  onPress,
}: {
  bg: string;
  ink: string;
  title: string;
  sub: string;
  icon: ReactNode;
  onPress: () => void;
}) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      style={[styles.tile, { backgroundColor: bg }]}
    >
      <View style={styles.tileIcon}>{icon}</View>
      <View style={styles.tileText}>
        <Text style={[styles.tileTitle, { color: ink }]}>{title}</Text>
        <Text style={[styles.tileSub, { color: ink }]}>{sub}</Text>
      </View>
      <StartGlyph name="next" size={18} strokeWidth={2.2} color={ink} />
    </PressScale>
  );
}

/** A calm white row under the tiles (the practice quiz, which needs no project). */
export function QuietRow({
  icon,
  tileBg,
  tileInk,
  title,
  sub,
  onPress,
}: {
  icon: IconName;
  tileBg: string;
  tileInk: string;
  title: string;
  sub: string;
  onPress: () => void;
}) {
  return (
    <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}. ${sub}`} style={[startCard, styles.quiet]}>
      <View style={[styles.quietTile, { backgroundColor: tileBg }]}>
        <Icon name={icon} size={20} color={tileInk} strokeWidth={1.8} />
      </View>
      <View style={styles.quietText}>
        <Text style={styles.quietTitle}>{title}</Text>
        <Text style={styles.quietSub}>{sub}</Text>
      </View>
      <StartGlyph name="next" size={16} strokeWidth={2} color={colors.faint} />
    </PressScale>
  );
}

const styles = StyleSheet.create({
  art: {
    height: 250,
    marginTop: 10,
  },
  artCard: {
    position: 'absolute',
    top: 30,
  },
  emptyTitle: {
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.6,
    color: colors.ink,
    textAlign: 'center',
  },
  tiles: {
    gap: 12,
    marginTop: 22,
  },
  tile: {
    minHeight: 92,
    borderRadius: 26,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  tileIcon: {
    width: 52,
    height: 52,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  tileTitle: {
    fontFamily: font.display,
    fontSize: 21,
    lineHeight: 25,
    letterSpacing: -0.4,
  },
  tileSub: {
    fontFamily: font.semiBold,
    fontSize: 13,
    lineHeight: 18,
    opacity: 0.8,
  },
  quiet: {
    minHeight: 68,
    borderRadius: 22,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  quietTile: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quietText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  quietTitle: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  quietSub: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
});

import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

/**
 * Home's depth: a few coloured surfaces (header, project card, yellow bars,
 * navy buttons, Study path) get a soft gradient under their content. White
 * cards and see-through buttons stay flat. No new tokens.
 */
type Fill = {
  colors: readonly [string, string, ...string[]];
  locations?: readonly [number, number, ...number[]];
  /** CSS angle: 180 = top to bottom. */
  angle: number;
};

export const SHEEN = {
  // One light, from above. The token colour sits in the middle; the top leans
  // to its brighter neighbour hue and the bottom to its richer one, at the same
  // or higher strength. Never mixed with white (that is what washes colour out).
  // Hue travel modelled on the blue-indigo-violet ramps at gradients.app
  // (about 18 degrees end to end). Stops worked out in OKLCH (Web App\GroupMate design\motion\okramp.py).
  header: { colors: ['#6C80F6', '#7479EE', '#7A70E9'], locations: [0, 0.5, 1], angle: 180 },
  project: { colors: ['#6C80F6', '#7479EE', '#7A70E9'], locations: [0, 0.5, 1], angle: 180 },
  sun: { colors: ['#FDD348', '#FFCD4D', '#FFC23F'], locations: [0, 0.5, 1], angle: 180 },
  navy: { colors: ['#1C2860', '#1E2257', '#201D56'], locations: [0, 0.5, 1], angle: 180 },
  lavender: { colors: ['#EDEFFF', '#ECEBFF', '#EBE5FE'], locations: [0, 0.5, 1], angle: 180 },
} satisfies Record<string, Fill>;

const styles = StyleSheet.create({
  // Under the parent's content but over its own fill. Native draws children in
  // order anyway; on web an icon (a bare <svg>) would otherwise paint below it.
  under: {
    zIndex: -1,
  },
});

/** A gradient filling its parent, behind the parent's other children (put it first). */
export function Sheen({ fill, radius }: { fill: Fill; radius?: number }) {
  const a = (fill.angle * Math.PI) / 180;
  const dx = Math.sin(a) / 2;
  const dy = -Math.cos(a) / 2;
  return (
    <LinearGradient
      pointerEvents="none"
      colors={fill.colors}
      locations={fill.locations}
      start={{ x: 0.5 - dx, y: 0.5 - dy }}
      end={{ x: 0.5 + dx, y: 0.5 + dy }}
      style={[StyleSheet.absoluteFill, styles.under, radius != null && { borderRadius: radius }]}
    />
  );
}

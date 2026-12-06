import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

/**
 * Home's quiet depth: each surface keeps its colour, but a soft gradient
 * (two near hues, light at the top) sits under its content. Approved mockup:
 * Web App\GroupMate design\motion\home-subtle-before-after.png.
 * Values come from that mockup; no new tokens.
 */
type Fill = {
  colors: readonly [string, string, ...string[]];
  locations?: readonly [number, number, ...number[]];
  /** CSS angle: 180 = top to bottom. */
  angle: number;
};

export const SHEEN = {
  header: { colors: ['#8085F2', '#7479EE', '#6669E6'], locations: [0, 0.45, 1], angle: 165 },
  glassBtn: { colors: ['rgba(255,255,255,0.26)', 'rgba(255,255,255,0.15)'], angle: 180 },
  glassDay: { colors: ['rgba(255,255,255,0.21)', 'rgba(255,255,255,0.10)'], angle: 180 },
  dayOn: { colors: ['#FFFFFF', '#F3F2FF'], angle: 180 },
  sun: { colors: ['#FFD766', '#FFCD4D', '#FDBF36'], locations: [0, 0.45, 1], angle: 170 },
  sunMark: { colors: ['#FFD766', '#FDBF36'], angle: 180 },
  pad: { colors: ['rgba(255,255,255,0.78)', 'rgba(255,255,255,0.55)'], angle: 180 },
  navy: { colors: ['#2A2F74', '#1E2257', '#181B49'], locations: [0, 0.55, 1], angle: 160 },
  card: { colors: ['#FFFFFF', '#FAF9FF'], angle: 180 },
  project: { colors: ['#8388F3', '#7479EE', '#6467E5'], locations: [0, 0.45, 1], angle: 160 },
  lavender: { colors: ['#F3F2FF', '#ECEBFF', '#E3E1FF'], locations: [0, 0.45, 1], angle: 170 },
  chatPad: { colors: ['#F1F0FF', '#E4E2FF'], angle: 180 },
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

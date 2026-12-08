import Svg, { Path } from 'react-native-svg';
import { colors } from '../../theme';

/** The viva's glyphs: the study set's 24 grid and round strokes (boards VivaPrep … VivaReview). */
const VPATHS = {
  speaker: 'M4.5 9.5h3L12 5.5v13l-4.5-4h-3a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
  follow: 'M6.5 5v6.5a3 3 0 0 0 3 3h9M15 11l3.5 3.5L15 18',
  // the study set's `refresh`, turned the other way: "say it again"
  replay: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4',
  pause: 'M9 6.5v11M15 6.5v11',
  mic: 'M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3zM18.5 11.5a6.5 6.5 0 0 1-13 0M12 18v3',
  // Lucide's phone (ISC)
  phone:
    'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z',
} as const;

export type VGlyphName = keyof typeof VPATHS;

export function VGlyph({
  name,
  size = 20,
  color = colors.ink,
  strokeWidth = 2,
}: {
  name: VGlyphName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={VPATHS[name]} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** End the call: the handset put down (filled, as every phone draws it). */
export function HangUp({ size = 28, color = '#FFFFFF' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M3.2 14.6c-.5-.5-.6-1.3-.2-1.9C5.4 9.6 8.6 8 12 8s6.6 1.6 9 4.7c.4.6.3 1.4-.2 1.9l-1.6 1.6c-.5.5-1.3.5-1.8.1l-2-1.5c-.4-.3-.6-.7-.6-1.2v-1.8c-1.8-.6-3.8-.6-5.6 0v1.8c0 .5-.2.9-.6 1.2l-2 1.5c-.5.4-1.3.4-1.8-.1z"
        fill={color}
      />
    </Svg>
  );
}

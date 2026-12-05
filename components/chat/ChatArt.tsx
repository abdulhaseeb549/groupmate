import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { look } from '../../theme';

/**
 * The small drawings on the new-look chat boards, copied path for path from
 * RChats.dc.html and RTeamChat.dc.html. Decorative only.
 */

// Board values with no token (theme/colors.ts is not edited for these).
const MINT_BADGE = '#7FD9B0';
const BUBBLE_YELLOW = '#FFC94A';
const PLANE_SHADE = '#DCDDFB';
const PLANE_FOLD = '#B9BCF5';

/** The team chat card's corner: two speech bubbles, a heart and a tick (RChats). */
export function TeamCardArt() {
  return (
    <Svg width={160} height={160} viewBox="0 0 160 160">
      <Circle cx={92} cy={80} r={62} fill="#fff" opacity={0.08} />
      <Path d="M44 26h70a18 18 0 0 1 18 18v20a18 18 0 0 1-18 18H64l-16 12v-12.6A18 18 0 0 1 26 64V44a18 18 0 0 1 18-18z" fill="#fff" />
      <Circle cx={60} cy={54} r={5.5} fill={look.periwinkle} />
      <Circle cx={79} cy={54} r={5.5} fill={look.periwinkle} opacity={0.7} />
      <Circle cx={98} cy={54} r={5.5} fill={look.periwinkle} opacity={0.45} />
      <Path d="M86 92h46a14 14 0 0 1 14 14v12a14 14 0 0 1-14 14h-4v10l-13-10H86a14 14 0 0 1-14-14v-12a14 14 0 0 1 14-14z" fill={BUBBLE_YELLOW} />
      <Path d="M109 122.5c-6-4.3-10-7.8-10-11.6a5 5 0 0 1 10-1.4 5 5 0 0 1 10 1.4c0 3.8-4 7.3-10 11.6z" fill={look.navy} />
      <Circle cx={140} cy={30} r={14} fill={MINT_BADGE} />
      <Path d="M133.5 30.5l4.5 4.5 8.5-9" stroke="#fff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Path d="M22 110q0 6 6 6q-6 0-6 6q0-6-6-6q6 0 6-6z" fill="#fff" />
      <Path d="M150 70q0 4 4 4q-4 0-4 4q0-4-4-4q4 0 4-4z" fill="#fff" opacity={0.8} />
    </Svg>
  );
}

/** The thread header's corner: a paper plane on a dotted path and a heart bubble (RTeamChat). */
export function TeamHeaderArt() {
  return (
    <Svg width={176} height={176} viewBox="0 0 176 176">
      <Circle cx={104} cy={88} r={66} fill="#fff" opacity={0.08} />
      <Path d="M40 120c20-4 34-14 46-30" stroke="#fff" strokeWidth={3} strokeLinecap="round" strokeDasharray="2 9" fill="none" opacity={0.8} />
      <Path d="M150 36 70 70l30 12z" fill="#fff" />
      <Path d="M150 36 100 82l6 30z" fill={PLANE_SHADE} />
      <Path d="M100 82l6 30 12-22z" fill={PLANE_FOLD} />
      <Path d="M118 104h34a12 12 0 0 1 12 12v10a12 12 0 0 1-12 12h-4v9l-11-9h-19a12 12 0 0 1-12-12v-10a12 12 0 0 1 12-12z" fill={BUBBLE_YELLOW} />
      <Path d="M135 131.5c-5-3.6-8.5-6.5-8.5-9.7a4.2 4.2 0 0 1 8.5-1.2 4.2 4.2 0 0 1 8.5 1.2c0 3.2-3.5 6.1-8.5 9.7z" fill={look.navy} />
      <Path d="M58 24q0 6 6 6q-6 0-6 6q0-6-6-6q6 0 6-6z" fill="#fff" />
      <Path d="M24 70q0 4 4 4q-4 0-4 4q0-4-4-4q4 0 4-4z" fill="#fff" opacity={0.75} />
    </Svg>
  );
}

/** The pink PDF page inside a file bubble's tile. */
export function PdfGlyph() {
  return (
    <Svg width={26} height={30} viewBox="0 0 26 30">
      <Path d="M4 1h12l9 9v16a3 3 0 0 1-3 3H4a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3z" fill="#fff" />
      <Path d="M16 1v6a3 3 0 0 0 3 3h6" fill="#F7C6D9" />
      <Rect x={5} y={17} width={16} height={7} rx={2} fill="#D9487E" />
      <Path d="M6 13h9" stroke="#F0B3CB" strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

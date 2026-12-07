import Svg, { Circle, Path, Rect } from 'react-native-svg';

/**
 * The line icons drawn on the phase-1f boards (NSettings, NActivity,
 * NAddDeadline, NReviewDeadlines), path for path, so the screens match the
 * mockups exactly instead of borrowing the nearest shared Icon.
 */
export type GlyphName =
  | 'back'
  | 'close'
  | 'chevron'
  | 'person'
  | 'lock'
  | 'bell'
  | 'download'
  | 'logout'
  | 'mail'
  | 'taskCheck'
  | 'paste'
  | 'camera'
  | 'picture'
  | 'typeT'
  | 'arrow'
  | 'pencil'
  | 'plus'
  | 'calendar'
  | 'book'
  | 'team'
  | 'clock'
  | 'sun'
  | 'block';

type Props = {
  name: GlyphName;
  size?: number;
  color: string;
  strokeWidth?: number;
};

export function Glyph({ name, size = 20, color, strokeWidth = 1.9 }: Props) {
  const p = { stroke: color, strokeWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {name === 'back' ? <Path d="M14.5 5.5 8 12l6.5 6.5" {...p} /> : null}
      {name === 'close' ? <Path d="M6.5 6.5l11 11M17.5 6.5l-11 11" {...p} /> : null}
      {name === 'chevron' ? <Path d="m9.5 5.5 6.5 6.5-6.5 6.5" {...p} /> : null}
      {name === 'person' ? (
        <>
          <Circle cx={12} cy={8.5} r={3.6} {...p} />
          <Path d="M5 19.5c.8-3.4 3.5-5.2 7-5.2s6.2 1.8 7 5.2" {...p} />
        </>
      ) : null}
      {name === 'lock' ? (
        <>
          <Rect x={5} y={10.5} width={14} height={10} rx={3} {...p} />
          <Path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" {...p} />
        </>
      ) : null}
      {name === 'bell' ? (
        <Path d="M18 8.5a6 6 0 1 0-12 0c0 5-2.5 6.5-2.5 6.5h17S18 13.5 18 8.5zM13.7 19a2 2 0 0 1-3.4 0" {...p} />
      ) : null}
      {name === 'download' ? <Path d="M12 4.5V15M7.5 11 12 15.5 16.5 11M5.5 19.5h13" {...p} /> : null}
      {name === 'logout' ? (
        <Path d="M10 4.5H7a2.5 2.5 0 0 0-2.5 2.5v10A2.5 2.5 0 0 0 7 19.5h3M15 8l4 4-4 4M19 12H9.5" {...p} />
      ) : null}
      {name === 'mail' ? (
        <>
          <Rect x={3.5} y={5.5} width={17} height={13} rx={3} {...p} />
          <Path d="m4.5 7.5 7.5 5.5 7.5-5.5" {...p} />
        </>
      ) : null}
      {name === 'taskCheck' ? (
        <>
          <Rect x={4.5} y={4.5} width={15} height={15} rx={4} {...p} />
          <Path d="m8.5 12.3 2.4 2.4 4.6-4.9" {...p} />
        </>
      ) : null}
      {name === 'paste' ? (
        <>
          <Rect x={8.5} y={8.5} width={11} height={11} rx={2.5} {...p} />
          <Path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" {...p} />
        </>
      ) : null}
      {name === 'camera' ? (
        <>
          <Path
            d="M4.5 8.5A2 2 0 0 1 6.5 6.5h1.8l1.4-2h4.6l1.4 2h1.8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z"
            {...p}
          />
          <Circle cx={12} cy={13} r={3.4} {...p} />
        </>
      ) : null}
      {name === 'picture' ? (
        <>
          <Rect x={3.5} y={4.5} width={17} height={15} rx={3} {...p} />
          <Circle cx={9} cy={10} r={1.6} {...p} />
          <Path d="m5 17.5 4.5-4.5 3.5 3.5 2.5-2.5 3.5 3.5" {...p} />
        </>
      ) : null}
      {name === 'typeT' ? <Path d="M5.5 7V5.5h13V7M12 5.5v13M9.5 18.5h5" {...p} /> : null}
      {name === 'arrow' ? <Path d="M5.5 12h13M13 6.5l5.5 5.5-5.5 5.5" {...p} /> : null}
      {name === 'pencil' ? (
        <>
          <Path d="M4.5 19.5l1-4L16 5a2.1 2.1 0 0 1 3 3L8.5 18.5z" {...p} />
          <Path d="M14.5 6.5l3 3" {...p} />
        </>
      ) : null}
      {name === 'plus' ? <Path d="M12 5.5v13M5.5 12h13" {...p} /> : null}
      {name === 'calendar' ? (
        <>
          <Rect x={4} y={5.5} width={16} height={14.5} rx={3} {...p} />
          <Path d="M4 10h16M8.5 3.5v3.5M15.5 3.5v3.5" {...p} />
        </>
      ) : null}
      {name === 'team' ? (
        <>
          <Circle cx={9} cy={8.5} r={3.2} {...p} />
          <Path d="M3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" {...p} />
          <Circle cx={16.6} cy={9.6} r={2.6} {...p} />
          <Path d="M15.6 14.6c2.6-.3 4.6 1.3 5 4.4" {...p} />
        </>
      ) : null}
      {name === 'block' ? (
        <>
          <Circle cx={12} cy={12} r={8.5} {...p} />
          <Path d="M6 6l12 12" {...p} />
        </>
      ) : null}
      {name === 'clock' ? (
        <>
          <Circle cx={12} cy={12} r={8.5} {...p} />
          <Path d="M12 7.5V12l3 2" {...p} />
        </>
      ) : null}
      {name === 'sun' ? (
        <>
          <Circle cx={12} cy={12} r={4} {...p} />
          <Path d="M12 3.5v1.8M12 18.7v1.8M3.5 12h1.8M18.7 12h1.8M6 6l1.3 1.3M16.7 16.7 18 18M6 18l1.3-1.3M16.7 7.3 18 6" {...p} />
        </>
      ) : null}
      {name === 'book' ? (
        <Path
          d="M12 6.8C10.4 5.6 8.1 5 5.2 5a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1c2.9 0 5.2.6 6.8 1.8 1.6-1.2 3.9-1.8 6.8-1.8a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1c-2.9 0-5.2.6-6.8 1.8zM12 6.8v13"
          {...p}
        />
      ) : null}
    </Svg>
  );
}

/** The boards' four-point sparkle (filled). */
export function Sparkle({ size = 16, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 1.5q0 10.5 10.5 10.5q-10.5 0-10.5 10.5q0-10.5-10.5-10.5q10.5 0 10.5-10.5z" fill={color} />
    </Svg>
  );
}

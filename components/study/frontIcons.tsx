import Svg, { Circle, G, Path } from 'react-native-svg';

/**
 * The line icons of board TStudy2 (tabbuild2.py / calbuild.py / agentbuild*.py),
 * drawn on a 24 grid with round caps, as on the board.
 */

export type FrontIconName =
  | 'camera'
  | 'list'
  | 'team'
  | 'book'
  | 'note'
  | 'checkCircle'
  | 'paper'
  | 'chat'
  | 'calendar'
  | 'bone'
  | 'heart'
  | 'flask'
  | 'upRight'
  | 'chevron'
  | 'back'
  | 'plus'
  | 'userPlus'
  | 'key'
  | 'retry'
  | 'bulb';

export function FrontIcon({
  name,
  size = 20,
  color,
  strokeWidth = 2,
}: {
  name: FrontIconName;
  size?: number;
  color: string;
  strokeWidth?: number;
}) {
  const common: Common = {
    stroke: color,
    strokeWidth,
    fill: 'none',
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {shape(name, common)}
    </Svg>
  );
}

type Common = {
  stroke: string;
  strokeWidth: number;
  fill: 'none';
  strokeLinecap: 'round';
  strokeLinejoin: 'round';
};

function shape(name: FrontIconName, c: Common) {
  switch (name) {
    case 'camera':
      return (
        <>
          <Path {...c} d="M4.5 8.5A2 2 0 0 1 6.5 6.5h1.8l1.4-2h4.6l1.4 2h1.8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z" />
          <Circle {...c} cx={12} cy={13} r={3.4} />
        </>
      );
    case 'list':
      return (
        <>
          <Circle {...c} cx={6} cy={7} r={1.6} />
          <Circle {...c} cx={6} cy={12} r={1.6} />
          <Circle {...c} cx={6} cy={17} r={1.6} />
          <Path {...c} d="M10.5 7h9M10.5 12h9M10.5 17h9" />
        </>
      );
    case 'team':
      return (
        <>
          <Circle {...c} cx={9} cy={8.5} r={3.2} />
          <Path {...c} d="M3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" />
          <Circle {...c} cx={16.6} cy={9.6} r={2.6} />
          <Path {...c} d="M15.6 14.6c2.6-.3 4.6 1.3 5 4.4" />
        </>
      );
    case 'book':
      return (
        <Path
          {...c}
          d="M12 6.8C10.4 5.6 8.1 5 5.2 5a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1c2.9 0 5.2.6 6.8 1.8 1.6-1.2 3.9-1.8 6.8-1.8a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1c-2.9 0-5.2.6-6.8 1.8zM12 6.8v13"
        />
      );
    case 'note':
      return (
        <>
          <Path {...c} d="M6.5 3.5h11a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z" />
          <Path {...c} d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4" />
        </>
      );
    case 'checkCircle':
      return (
        <>
          <Circle {...c} cx={12} cy={12} r={8.5} />
          <Path {...c} d="m8.5 12.3 2.4 2.4 4.6-4.9" />
        </>
      );
    case 'paper':
      return (
        <>
          <Path {...c} d="M14.5 3.5H7A2.5 2.5 0 0 0 4.5 6v12A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5V8.5z" />
          <Path {...c} d="M14.5 3.5v5h5M8.5 13h7M8.5 16.5h4.5" />
        </>
      );
    case 'chat':
      return <Path {...c} d="M4.5 6A2.5 2.5 0 0 1 7 3.5h10A2.5 2.5 0 0 1 19.5 6v6a2.5 2.5 0 0 1-2.5 2.5h-6.5L7 18v-3.5a2.5 2.5 0 0 1-2.5-2.5z" />;
    case 'calendar':
      return (
        <>
          <Path {...c} d="M7 5.5h10a3 3 0 0 1 3 3v8.5a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8.5a3 3 0 0 1 3-3z" />
          <Path {...c} d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
        </>
      );
    case 'bone':
      // The board's bone: drawn level, then turned 45° and scaled up 1.22.
      return (
        <G transform="rotate(-45 12 12) translate(12 12) scale(1.22) translate(-12 -12)">
          <Path
            {...c}
            strokeWidth={c.strokeWidth / 1.22}
            d="M15.38 10.6A2.2 2.2 0 1 1 18.42 12A2.2 2.2 0 1 1 15.38 13.4H8.62A2.2 2.2 0 1 1 5.58 12A2.2 2.2 0 1 1 8.62 10.6Z"
          />
        </G>
      );
    case 'heart':
      return <Path {...c} d="M12 19.5s-7.5-4.5-7.5-10a4.2 4.2 0 0 1 7.5-2.6 4.2 4.2 0 0 1 7.5 2.6c0 5.5-7.5 10-7.5 10z" />;
    case 'flask':
      return <Path {...c} d="M9.5 3.5h5M10.5 3.5v5.2L5.2 18a2 2 0 0 0 1.8 3h10a2 2 0 0 0 1.8-3l-5.3-9.3V3.5M7.6 14h8.8" />;
    case 'upRight':
      return <Path {...c} d="M7 17 17 7M9 7h8v8" />;
    case 'chevron':
      return <Path {...c} d="m9.5 5.5 6.5 6.5-6.5 6.5" />;
    case 'back':
      return <Path {...c} d="M14.5 6 8.5 12l6 6" />;
    case 'plus':
      return <Path {...c} d="M12 5.5v13M5.5 12h13" />;
    case 'userPlus':
      return (
        <>
          <Circle {...c} cx={10} cy={8.5} r={3.4} />
          <Path {...c} d="M4 19.5c.6-3.3 3-5.2 6-5.2 1.4 0 2.7.4 3.7 1.2M18 13.5v6M15 16.5h6" />
        </>
      );
    case 'key':
      return (
        <>
          <Circle {...c} cx={8.5} cy={15.5} r={4} />
          <Path {...c} d="m11.4 12.6 8.1-8.1M16.5 7.5l2.5 2.5M14.5 9.5l2 2" />
        </>
      );
    case 'retry':
      return <Path {...c} d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4" />;
    case 'bulb':
      return (
        <Path
          {...c}
          d="M9.5 18h5M10.5 21h3M12 3.5a5.5 5.5 0 0 0-3.3 9.9c.6.5 1 1.2 1 2V16h4.6v-.6c0-.8.4-1.5 1-2A5.5 5.5 0 0 0 12 3.5z"
        />
      );
  }
}

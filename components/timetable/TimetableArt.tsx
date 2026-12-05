import Svg, { Path, Rect, Text as SvgText } from 'react-native-svg';

/**
 * The paper timetable drawn inside ASnap's frame and ARead's card: a
 * printed week with two-letter subjects, as on the boards. Pure decoration.
 */
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const TIMES = ['9:30', '11:00', '12:00', '1:00', '2:00', '3:00'];
// [day, row, code, room]
const CELLS: [number, number, string, string][] = [
  [0, 0, 'MA', '204'], [0, 1, 'DB', 'Lab 3'], [0, 3, 'PH', '112'], [0, 4, 'EN', '301'],
  [1, 0, 'PH', '112'], [1, 1, 'BI', 'Bio lab'], [1, 4, 'MA', '204'], [1, 5, 'EV', '210'],
  [2, 0, 'MA', '204'], [2, 1, 'DB', 'Lab 3'], [2, 3, 'EN', '301'], [2, 4, 'PH', '112'],
  [3, 0, 'MA', '204'], [3, 1, 'DB', 'Lab 3'], [3, 3, 'BI', 'Bio lab'],
  [4, 0, 'MA', '204'], [4, 1, 'DB', 'Lab 3'], [4, 4, 'EV', '210'],
  [5, 0, 'EN', '301'], [5, 1, 'BI', 'Bio lab'],
];

export function TimetableArt({ width = 280 }: { width?: number }) {
  const h = (width * 352) / 280;
  const col = (268 - 44) / 6;
  const row = (336 - 62) / 6;
  return (
    <Svg width={width} height={h} viewBox="0 0 280 352">
      <Rect width={280} height={352} rx={6} fill="#FBFAF4" />
      <Rect x={12} y={12} width={256} height={26} rx={3} fill="#E9E6DA" />
      <SvgText x={140} y={30} textAnchor="middle" fontFamily="Georgia, serif" fontSize={11} fontWeight="700" fill="#4A463C">
        TIME TABLE
      </SvgText>
      {DAYS.map((d, i) => (
        <SvgText key={d} x={44 + col * i + col / 2} y={54} textAnchor="middle" fontSize={8} fontWeight="700" fill="#6B665A">
          {d}
        </SvgText>
      ))}
      {TIMES.map((t, i) => (
        <SvgText key={t} x={14} y={62 + row * i + 25.8} fontSize={7.5} fill="#6B665A">
          {t}
        </SvgText>
      ))}
      {Array.from({ length: 7 }, (_, i) => (
        <Path key={`v${i}`} d={`M${44 + col * i} 62V336`} stroke="#C9C5B6" strokeWidth={0.8} />
      ))}
      {Array.from({ length: 7 }, (_, i) => (
        <Path key={`h${i}`} d={`M12 ${62 + row * i}H268`} stroke="#C9C5B6" strokeWidth={0.8} />
      ))}
      {CELLS.map(([d, r, code, room]) => (
        <SvgText key={`${d}-${r}-t`} x={44 + col * d + col / 2} y={62 + row * r + 23.8} textAnchor="middle" fontSize={9} fontWeight="700" fill="#3A372F">
          {code}
        </SvgText>
      ))}
      {CELLS.map(([d, r, , room]) => (
        <SvgText key={`${d}-${r}-r`} x={44 + col * d + col / 2} y={62 + row * r + 32.8} textAnchor="middle" fontSize={6} fill="#7B7668">
          {room}
        </SvgText>
      ))}
    </Svg>
  );
}

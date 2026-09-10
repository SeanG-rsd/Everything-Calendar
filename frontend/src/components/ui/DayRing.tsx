import type { HealthSection } from '@/lib/healthHistory';
import { colors } from '@/theme/colors';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

interface DayRingProps {
  diet: boolean;
  water: boolean;
  workout: boolean;
  /** Fills the middle of the ring — the Daily Goals dot. Omit to leave it hollow. */
  centerColor?: string | null;
  size?: number;
  stroke?: number;
}

const SECTIONS: { key: HealthSection; color: string; turn: number }[] = [
  { key: 'diet', color: colors.progress.red, turn: 0 },
  { key: 'water', color: colors.water.default, turn: 1 },
  { key: 'workout', color: colors.progress.orange, turn: 2 },
];

/**
 * A day's health sections as three equal arcs of one ring — each section keeps
 * its own third whether or not its goal was met, so only the colour changes
 * (grey for missed) and the shape reads the same on every day. `centerColor`
 * puts the Daily Goals dot inside it, which is what lets one circle in the
 * month grid carry what both weekly bars show separately.
 */
export function DayRing({ diet, water, workout, centerColor, size = 24, stroke = 6 }: DayRingProps) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const third = circumference / 3;
  const gap = third * 0.1;
  const met: Record<HealthSection, boolean> = { diet, water, workout };

  return (
    // Sized by the wrapper rather than Svg's own width/height props, so a row of
    // these lays out identically to a row of plain <View> dots.
    <View style={{ width: size, height: size }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${size} ${size}`}>
        {SECTIONS.map((section) => (
          <Circle
            key={section.key}
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={met[section.key] ? section.color : colors.progress.gray}
            strokeWidth={stroke}
            fill="none"
            strokeDasharray={`${third - gap} ${circumference - (third - gap)}`}
            rotation={-90 + section.turn * 120}
            origin={`${size / 2}, ${size / 2}`}
          />
        ))}
        {centerColor && (
          <Circle cx={size / 2} cy={size / 2} r={radius - stroke / 2 - 1} fill={centerColor} />
        )}
      </Svg>
    </View>
  );
}

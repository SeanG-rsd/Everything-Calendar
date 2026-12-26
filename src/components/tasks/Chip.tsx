import { colors } from '@/theme/colors';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, Text } from 'react-native';

interface ChipProps {
  label: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
  /** Tints the chip; without one it reads as unset. */
  color?: string;
  selected?: boolean;
  onPress: () => void;
}

export function Chip({ label, icon, color, selected = false, onPress }: ChipProps) {
  const tint = color ?? (selected ? colors.ink : colors.inkMuted);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className="flex-row items-center gap-1.5 rounded-md border px-2.5 py-1.5"
      style={{
        borderColor: selected ? tint : colors.border,
        backgroundColor: selected ? `${tint}22` : 'transparent',
      }}>
      {icon && <Ionicons name={icon} size={14} color={tint} />}
      <Text className="text-[13px]" style={{ color: tint }}>
        {label}
      </Text>
    </Pressable>
  );
}

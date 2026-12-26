import { colors } from '@/theme/colors';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, Text } from 'react-native';

interface SheetRowProps {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  danger?: boolean;
  checked?: boolean;
  onPress: () => void;
}

/** One line of a long-press or column menu. */
export function SheetRow({ icon, label, danger = false, checked = false, onPress }: SheetRowProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="h-12 flex-row items-center gap-3 rounded-md px-2 active:bg-surface">
      <Ionicons name={icon} size={20} color={danger ? colors.danger.default : colors.inkMuted} />
      <Text className={`flex-1 text-[15px] ${danger ? 'text-danger' : 'text-ink'}`} numberOfLines={1}>
        {label}
      </Text>
      {checked && <Ionicons name="checkmark" size={18} color={colors.inkMuted} />}
    </Pressable>
  );
}

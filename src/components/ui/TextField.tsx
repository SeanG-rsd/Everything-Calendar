import { Text, TextInput, View, type TextInputProps } from 'react-native';

/**
 * Shared look for every text input, including the standalone <TextInput>s that
 * can't use <TextField> because they sit inline in a row.
 *
 * Deliberately sized with `text-[14px]` rather than `text-sm`: Tailwind's
 * `text-sm` also emits a 20px line-height, and iOS applies a TextInput's
 * lineHeight through NSParagraphStyle, which shifts the baseline within the
 * line box and leaves the text visibly off-centre. Sizing alone lets the
 * platform centre on the font's own metrics.
 *
 * Padding/width/alignment stay at the call site — NativeWind resolves
 * conflicting utilities by stylesheet order, not by className order, so
 * per-site overrides of a base padding wouldn't reliably win.
 */
export const inputBaseClassName = 'rounded-md border border-border bg-surface text-[14px] text-ink';

interface TextFieldProps extends TextInputProps {
  label: string;
  className?: string;
}

export function TextField({ label, className = '', ...props }: TextFieldProps) {
  return (
    <View className="flex flex-col gap-1">
      <Text className="text-sm font-medium text-ink-muted">{label}</Text>
      <TextInput
        className={`${inputBaseClassName} px-3 py-2 ${className}`}
        placeholderTextColor="#626B7A"
        {...props}
      />
    </View>
  );
}

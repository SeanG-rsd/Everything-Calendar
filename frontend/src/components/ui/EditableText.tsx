import { colors } from '@/theme/colors';
import { useState } from 'react';
import { Pressable, Text, TextInput } from 'react-native';

interface EditableTextProps {
  value: string;
  /** Given the trimmed text, and only when it actually changed. */
  onSubmit: (next: string) => void;
  /** Type styling, applied to the resting label and the input alike. */
  className?: string;
  placeholder?: string;
  /** Clamps the resting label only — the input always wraps to fit what's being typed. */
  numberOfLines?: number;
}

/**
 * A name you rename by tapping it. At rest it renders as plain text with no
 * border or fill, so a screen full of these reads as a list rather than as a
 * form, and it only becomes a real input once tapped. Blur commits (the
 * return key blurs too, via submitBehavior); clearing it out reverts instead,
 * since a nameless task or section has nothing left to render.
 *
 * The two states are separate elements rather than one always-mounted
 * TextInput so the resting text keeps everything a <Text> gives it that a
 * TextInput doesn't reliably match across platforms — strikethrough on a
 * finished task, ellipsized truncation, exact line metrics.
 */
export function EditableText({
  value,
  onSubmit,
  className = '',
  placeholder,
  numberOfLines,
}: EditableTextProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  function handleCommit() {
    setEditing(false);
    const next = draft.trim();
    if (!next || next === value) return;
    onSubmit(next);
  }

  if (editing) {
    return (
      <TextInput
        value={draft}
        onChangeText={setDraft}
        onBlur={handleCommit}
        autoFocus
        multiline
        submitBehavior="blurAndSubmit"
        placeholder={placeholder}
        placeholderTextColor={colors.inkFaint}
        className={`border-b border-border p-0 ${className}`}
      />
    );
  }

  return (
    <Pressable
      onPress={() => {
        setDraft(value);
        setEditing(true);
      }}
      className="border-b border-transparent">
      <Text className={className} numberOfLines={numberOfLines}>
        {value}
      </Text>
    </Pressable>
  );
}

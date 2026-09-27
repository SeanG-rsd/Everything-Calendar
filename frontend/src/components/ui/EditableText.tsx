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
  /**
   * Hands opening the input to the caller, so a tap on the resting label no
   * longer renames — for names too easy to rename by brushing them, which the
   * caller opens from a control of its own instead. Closing is still this
   * component's call, reported through onEditingChange.
   */
  editing?: boolean;
  onEditingChange?: (editing: boolean) => void;
  /** What a tap on the resting label does instead, once the caller owns `editing`. */
  onPressLabel?: () => void;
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
  editing: editingProp,
  onEditingChange,
  onPressLabel,
}: EditableTextProps) {
  const [editingState, setEditingState] = useState(false);
  const controlled = editingProp !== undefined;
  const editing = controlled ? editingProp : editingState;

  function setEditing(next: boolean) {
    if (controlled) onEditingChange?.(next);
    else setEditingState(next);
  }

  function handleCommit(draft: string) {
    setEditing(false);
    const next = draft.trim();
    if (!next || next === value) return;
    onSubmit(next);
  }

  if (editing) {
    return (
      <EditingInput
        initial={value}
        onCommit={handleCommit}
        className={className}
        placeholder={placeholder}
      />
    );
  }

  return (
    <Pressable
      onPress={controlled ? onPressLabel : () => setEditing(true)}
      className="border-b border-transparent">
      <Text className={className} numberOfLines={numberOfLines}>
        {value}
      </Text>
    </Pressable>
  );
}

interface EditingInputProps {
  initial: string;
  onCommit: (draft: string) => void;
  className: string;
  placeholder?: string;
}

/** Its own component so the draft starts over from the current name each time it opens. */
function EditingInput({ initial, onCommit, className, placeholder }: EditingInputProps) {
  const [draft, setDraft] = useState(initial);

  return (
    <TextInput
      value={draft}
      onChangeText={setDraft}
      onBlur={() => onCommit(draft)}
      autoFocus
      multiline
      submitBehavior="blurAndSubmit"
      placeholder={placeholder}
      placeholderTextColor={colors.inkFaint}
      className={`border-b border-border p-0 ${className}`}
    />
  );
}

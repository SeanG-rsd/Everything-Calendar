import type { ModuleAccentKey } from '@/theme/colors';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal as RNModal, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from './Button';

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * The dimmed backdrop and centred card, without the RN Modal around it — so a
 * confirmation can be laid over a FullScreenModal, which iOS won't present a
 * second RN Modal on top of.
 */
export function DialogCard({ title, onClose, children }: ModalProps) {
  return (
    /*
      The card is centred in the available space rather than pinned, so
      shrinking that space by the keyboard's height re-centres it above the
      keyboard instead of leaving the focused field hidden underneath.
      `max-h-full` keeps the card inside whatever height is left over —
      without it a tall card overflows once the keyboard takes roughly half
      the screen, clipping its footer buttons.
    */
    <View className="flex-1 items-center justify-center bg-black/60 p-4">
      <View className="max-h-full w-full max-w-md rounded-lg bg-surface-raised p-6">
        <View className="mb-4 flex-row items-center justify-between">
          <Text className="text-lg font-semibold text-ink">{title}</Text>
          <Pressable onPress={onClose} hitSlop={8}>
            <Text className="text-ink-faint">✕</Text>
          </Pressable>
        </View>
        {children}
      </View>
    </View>
  );
}

export function Modal({ title, onClose, children }: ModalProps) {
  return (
    <RNModal visible animationType="fade" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <DialogCard title={title} onClose={onClose}>
          {children}
        </DialogCard>
      </KeyboardAvoidingView>
    </RNModal>
  );
}

interface FullScreenModalProps {
  title: string;
  onClose: () => void;
  /** Tints the header's Done button. */
  accent?: ModuleAccentKey;
  /**
   * Laid over the whole screen, header included — for a confirmation raised
   * from inside, which can't be a Modal of its own. See DialogCard.
   */
  overlay?: ReactNode;
  /** Fills the space under the header; scrolling is the caller's to add. */
  children: ReactNode;
}

/**
 * A page that slides up over everything, tab bar included, for editing that
 * needs more room than a card — closed from its header rather than a footer,
 * so the button stays put however long the page gets.
 */
export function FullScreenModal({ title, onClose, accent, overlay, children }: FullScreenModalProps) {
  const insets = useSafeAreaInsets();
  return (
    // Translucent bars on Android so the insets below apply the same way they
    // do on iOS, rather than the page starting under the status bar already.
    <RNModal
      visible
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View className="flex-1 bg-background" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
          <View className="flex-row items-center justify-between gap-3 border-b border-border-subtle px-4 py-3">
            <Text className="shrink text-xl font-semibold text-ink" numberOfLines={1}>
              {title}
            </Text>
            <Button accent={accent} onPress={onClose}>
              Done
            </Button>
          </View>
          <View className="flex-1">{children}</View>
        </View>
        {overlay != null && <View className="absolute inset-0">{overlay}</View>}
      </KeyboardAvoidingView>
    </RNModal>
  );
}

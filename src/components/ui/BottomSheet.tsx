import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal as RNModal, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** A card pinned to the bottom edge, riding up on the keyboard when there is one. */
export function BottomSheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <RNModal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable className="flex-1 bg-black/50" onPress={onClose} accessibilityLabel="Close" />
        <View
          className="max-h-[80%] rounded-t-2xl bg-surface-raised px-4 pt-4"
          style={{ paddingBottom: Math.max(insets.bottom, 16) }}>
          {children}
        </View>
      </KeyboardAvoidingView>
    </RNModal>
  );
}

/**
 * iOS won't present one modal while another is still sliding away — the second
 * silently never appears. Anything that swaps one for the other waits this out.
 */
export function afterModalCloses(open: () => void) {
  setTimeout(open, 400);
}

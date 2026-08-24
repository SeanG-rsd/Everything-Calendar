import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal as RNModal, Platform, Pressable, Text, View } from 'react-native';

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export function Modal({ title, onClose, children }: ModalProps) {
  return (
    <RNModal visible animationType="fade" transparent onRequestClose={onClose}>
      {/*
        The card is centred in the available space rather than pinned, so
        shrinking that space by the keyboard's height re-centres it above the
        keyboard instead of leaving the focused field hidden underneath.
        `max-h-full` keeps the card inside whatever height is left over —
        without it a tall card (the workout editor) overflows once the keyboard
        takes roughly half the screen, clipping its footer buttons.
      */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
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
      </KeyboardAvoidingView>
    </RNModal>
  );
}

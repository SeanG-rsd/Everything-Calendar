import { Text, View } from 'react-native';
import { Button } from './Button';
import { ErrorBanner } from './ErrorBanner';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  title: string;
  message: string;
  confirmLabel?: string;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * The dialog's contents without a <Modal> of its own — for confirmations raised
 * from inside an already-open Modal, since iOS refuses to present a second RN
 * Modal on top of one that's already showing (the nested one silently no-ops).
 */
export function ConfirmDialogBody({
  message,
  confirmLabel = 'Confirm',
  error,
  onConfirm,
  onCancel,
}: Omit<ConfirmDialogProps, 'title'>) {
  return (
    <>
      <Text className="mb-4 text-sm text-ink-muted">{message}</Text>
      {error && (
        <View className="mb-4">
          <ErrorBanner message={error} />
        </View>
      )}
      <View className="flex-row justify-end gap-2">
        <Button variant="secondary" onPress={onCancel}>
          Cancel
        </Button>
        <Button variant="danger" onPress={onConfirm}>
          {confirmLabel}
        </Button>
      </View>
    </>
  );
}

export function ConfirmDialog({ title, onCancel, ...body }: ConfirmDialogProps) {
  return (
    <Modal title={title} onClose={onCancel}>
      <ConfirmDialogBody onCancel={onCancel} {...body} />
    </Modal>
  );
}

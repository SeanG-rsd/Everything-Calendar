// What became of a push, going by Expo's receipt for it.

/** Expo's advice is to wait this long before asking. */
export const RECEIPT_READY_MS = 15 * 60_000;
/** Expo throws receipts away after a day, so past this there's nothing to wait for. */
export const RECEIPT_GONE_MS = 24 * 60 * 60_000;

export interface Receipt {
  status: 'ok' | 'error';
  message?: string;
  details?: { error?: string; apns?: { reason?: string } };
}

export interface Delivery {
  delivery: 'accepted' | 'failed' | 'unknown';
  error: string | null;
  /** The app is gone from the phone, or notifications are off: stop sending there. */
  unregistered: boolean;
}

/** Short enough to scan in a table: Apple's own reason first, as it's the most specific. */
export function describeError({ details, message }: Pick<Receipt, 'details' | 'message'>): string {
  const codes = [details?.apns?.reason, details?.error].filter(Boolean).join(' / ');
  return [codes, message].filter(Boolean).join(': ') || 'No reason given';
}

/** Null while there's still a chance of a receipt turning up. */
export function readReceipt(receipt: Receipt | undefined, sentAt: Date, now: Date): Delivery | null {
  if (!receipt) {
    if (now.getTime() - sentAt.getTime() < RECEIPT_GONE_MS) return null;
    return { delivery: 'unknown', error: 'Expo never gave a receipt', unregistered: false };
  }
  if (receipt.status === 'ok') return { delivery: 'accepted', error: null, unregistered: false };
  return {
    delivery: 'failed',
    error: describeError(receipt),
    unregistered: receipt.details?.error === 'DeviceNotRegistered',
  };
}

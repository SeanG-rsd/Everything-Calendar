import { describeError, readReceipt } from '../receipts';

const sentAt = new Date('2026-12-26T12:00:00Z');
const later = (hours: number) => new Date(sentAt.getTime() + hours * 3_600_000);

describe('readReceipt', () => {
  it('records a push Apple took', () => {
    expect(readReceipt({ status: 'ok' }, sentAt, later(1))).toEqual({ delivery: 'accepted', error: null, unregistered: false });
  });

  it("records Apple's reason when the push key is wrong, and keeps the phone", () => {
    const result = readReceipt(
      {
        status: 'error',
        message: 'APNs failed to send the notification',
        details: { error: 'DeveloperError', apns: { reason: 'TopicDisallowed' } },
      },
      sentAt,
      later(1),
    );
    expect(result).toEqual({
      delivery: 'failed',
      error: 'TopicDisallowed / DeveloperError: APNs failed to send the notification',
      unregistered: false,
    });
  });

  it('flags a phone that no longer has the app', () => {
    const result = readReceipt({ status: 'error', details: { error: 'DeviceNotRegistered' } }, sentAt, later(1));
    expect(result).toMatchObject({ delivery: 'failed', unregistered: true });
  });

  it('keeps waiting for a missing receipt, but not past the day Expo keeps them', () => {
    expect(readReceipt(undefined, sentAt, later(23))).toBeNull();
    expect(readReceipt(undefined, sentAt, later(24))).toMatchObject({ delivery: 'unknown', unregistered: false });
  });
});

it('always has something to say about an error', () => {
  expect(describeError({})).toBe('No reason given');
});

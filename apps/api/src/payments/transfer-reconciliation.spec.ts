import { canTransitionTransferStatus } from './transfer-reconciliation.service';

describe('canTransitionTransferStatus (non-regression)', () => {
  it('allows pending/retrying transitions to terminal outcomes', () => {
    expect(canTransitionTransferStatus('pending', 'success')).toBe(true);
    expect(canTransitionTransferStatus('pending', 'failed')).toBe(true);
    expect(canTransitionTransferStatus('pending', 'retrying')).toBe(true);
    expect(canTransitionTransferStatus('retrying', 'success')).toBe(true);
    expect(canTransitionTransferStatus('retrying', 'failed')).toBe(true);
  });

  it('prevents regression once finalized and restricts success -> reversed only', () => {
    expect(canTransitionTransferStatus('success', 'pending')).toBe(false);
    expect(canTransitionTransferStatus('success', 'failed')).toBe(false);
    expect(canTransitionTransferStatus('success', 'retrying')).toBe(false);
    expect(canTransitionTransferStatus('success', 'reversed')).toBe(true);

    expect(canTransitionTransferStatus('failed', 'success')).toBe(false);
    expect(canTransitionTransferStatus('failed', 'pending')).toBe(false);
    expect(canTransitionTransferStatus('reversed', 'success')).toBe(false);
  });
});

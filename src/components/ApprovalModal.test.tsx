import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApprovalModal } from './ApprovalModal';
import type { PendingApproval } from '../types/codex';

afterEach(() => cleanup());

const SAMPLE_APPROVAL: PendingApproval = {
  id: 'req-42',
  method: 'item/commandExecution/requestApproval',
  title: 'Command Execution Approval',
  detail: 'head -n 5 data/bea.csv',
  rawParams: {},
};

describe('ApprovalModal (DOM)', () => {
  it('stays hidden when approval is null and dispatches all three decision buttons when open', () => {
    const onDecision = vi.fn();
    const empty = render(() => (
      <ApprovalModal approval={null} onDecision={onDecision} />
    ));
    expect(empty.queryByText('Approval Required')).toBeNull();
    cleanup();

    const { getByText } = render(() => (
      <ApprovalModal approval={SAMPLE_APPROVAL} onDecision={onDecision} />
    ));
    expect(getByText('Command Execution Approval')).toBeTruthy();
    expect(getByText('head -n 5 data/bea.csv')).toBeTruthy();

    fireEvent.click(getByText('Decline'));
    fireEvent.click(getByText('Approve for Session'));
    fireEvent.click(getByText('Approve Once'));

    expect(onDecision.mock.calls.map((c) => c[0])).toEqual([
      'decline',
      'acceptForSession',
      'accept',
    ]);
  });
});

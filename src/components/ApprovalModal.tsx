/**
 * Modal dialog presenting server-initiated Codex command, file-change, and permission
 * approval requests for explicit user review.
 *
 * @module
 */
import { Show, type Component } from 'solid-js';
import type { ApprovalDecision, PendingApproval } from '../types/codex';

/** Props accepted by {@link ApprovalModal}. */
export interface ApprovalModalProps {
  /** Active approval request at the front of the queue, or `null` when hidden. */
  approval: PendingApproval | null;
  /** Invoked when the user declines, approves once, or approves for the session. */
  onDecision: (decision: ApprovalDecision) => void;
}

/** DaisyUI modal dialog for reviewing Codex App-Server approval requests. */
export const ApprovalModal: Component<ApprovalModalProps> = (props) => {
  return (
    <Show when={props.approval}>
      {(req) => (
        <div class="modal modal-open">
          <div class="modal-box border border-warning/40 max-w-xl">
            <div class="flex items-center gap-2 mb-2">
              <span class="badge badge-warning badge-sm font-mono">Approval Required</span>
              <span class="text-xs font-mono opacity-60">{req().method}</span>
            </div>
            <h3 class="font-bold text-base">{req().title}</h3>
            <pre class="mt-3 p-3 bg-base-300 rounded-lg text-xs font-mono overflow-x-auto max-h-60 whitespace-pre-wrap">
              {req().detail}
            </pre>
            <div class="modal-action">
              <button
                type="button"
                class="btn btn-error btn-sm btn-outline"
                onClick={() => props.onDecision('decline')}
              >
                Decline
              </button>
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                onClick={() => props.onDecision('acceptForSession')}
              >
                Approve for Session
              </button>
              <button
                type="button"
                class="btn btn-primary btn-sm"
                onClick={() => props.onDecision('accept')}
              >
                Approve Once
              </button>
            </div>
          </div>
          <div class="modal-backdrop bg-black/50" />
        </div>
      )}
    </Show>
  );
};

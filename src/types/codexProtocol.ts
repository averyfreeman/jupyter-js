/**
 * Strictly-typed subset of the `codex app-server` v2 and legacy wire protocol used by
 * `CodexRpcClient`. Verified against locally generated bindings in `vendor/openai/codex/current/`
 * when available via `src/lib/codexProtocolConformance.test.ts` without creating a hard
 * build dependency on untracked `vendor/` files.
 *
 * @module
 */

/** Client identification block transmitted during the `initialize` RPC handshake. */
export interface CodexClientInfo {
  /** Machine-readable client identifier (`'jupyter-js'`). */
  name: string;
  /** Human-readable client display name. */
  title: string | null;
  /** Semantic client version string injected from `package.json`. */
  version: string;
}

/** Parameters sent with the `initialize` JSON-RPC request. */
export interface CodexInitializeParams {
  /** Client name, title, and version metadata. */
  clientInfo: CodexClientInfo;
  /** Optional capability negotiation object (currently `null`). */
  capabilities: null;
}

/** Sandbox isolation policy requested on `thread/start`. */
export type CodexSandboxMode = 'read-only' | 'workspace-write' | 'danger-full-access';

/** Server approval policy requested on `thread/start`. */
export type CodexApprovalPolicy = 'untrusted' | 'on-request' | 'never';

/** Parameters sent with the `thread/start` JSON-RPC request. */
export interface CodexThreadStartParams {
  /** System-level notebook instructions injected into the thread. */
  developerInstructions?: string | null;
  /** Sandbox mode (always `'read-only'` for notebook sessions). */
  sandbox?: CodexSandboxMode | null;
  /** Approval policy (always `'on-request'` for notebook sessions). */
  approvalPolicy?: CodexApprovalPolicy | null;
  /** Whether the thread is ephemeral (`true` for browser sessions). */
  ephemeral?: boolean | null;
}

/** Reasoning summary verbosity mode requested on `turn/start`. */
export type CodexReasoningSummaryMode = 'auto' | 'concise' | 'detailed' | 'none';

/** Single text user-input item passed in `turn/start.input`. */
export interface CodexTextInputItem {
  /** Input item discriminator (always `'text'`). */
  type: 'text';
  /** Prompt body text. */
  text: string;
  /** Optional structured text element spans (empty array for plain text prompts). */
  text_elements: [];
}

/** Parameters sent with the `turn/start` JSON-RPC request. */
export interface CodexTurnStartParams {
  /** Active thread identifier returned by `thread/start`. */
  threadId: string;
  /** Ordered prompt input items. */
  input: CodexTextInputItem[];
  /** Optional reasoning summary verbosity level. */
  summary?: CodexReasoningSummaryMode | null;
  /** Optional model identifier override from `model/list`. */
  model?: string | null;
  /** Optional reasoning effort level override. */
  effort?: string | null;
}

/** Allowed v2 command execution approval decision strings. */
export type CodexCommandExecutionApprovalDecision =
  | 'accept'
  | 'acceptForSession'
  | 'decline'
  | 'cancel';

/** Wire response payload for `item/commandExecution/requestApproval`. */
export interface CodexCommandExecutionRequestApprovalResponse {
  /** User decision for the requested command execution. */
  decision: CodexCommandExecutionApprovalDecision;
}

/** Allowed v2 file-change approval decision strings. */
export type CodexFileChangeApprovalDecision =
  | 'accept'
  | 'acceptForSession'
  | 'decline'
  | 'cancel';

/** Wire response payload for `item/fileChange/requestApproval`. */
export interface CodexFileChangeRequestApprovalResponse {
  /** User decision for the requested file change. */
  decision: CodexFileChangeApprovalDecision;
}

/** Scope over which additional requested permissions are granted. */
export type CodexPermissionGrantScope = 'turn' | 'session';

/** Subset of requested additional permissions granted by the user. */
export interface CodexGrantedPermissionProfile {
  /** Optional additional network permission descriptor echoed from the request. */
  network?: {
    /** Whether additional network access is enabled (`null` leaves default). */
    enabled: boolean | null;
  };
  /** Optional additional filesystem permission descriptor echoed from the request. */
  fileSystem?: {
    /** Additional readable filesystem paths, or `null`. */
    read: string[] | null;
    /** Additional writable filesystem paths, or `null`. */
    write: string[] | null;
  };
}

/** Wire response payload for `item/permissions/requestApproval`. */
export interface CodexPermissionsRequestApprovalResponse {
  /** Granted permissions (empty object `{}` when declined/cancelled). */
  permissions: CodexGrantedPermissionProfile;
  /** Grant lifetime (`'turn'` or `'session'`). */
  scope: CodexPermissionGrantScope;
}

/** Legacy `ReviewDecision` union expected by `execCommandApproval` and `applyPatchApproval`. */
export type CodexReviewDecision =
  | 'approved'
  | 'approved_for_session'
  | 'abort'
  | {
      /** Denial payload containing a human-readable rejection reason. */
      denied: {
        /** Reason shown back to the Codex agent. */
        rejection: string;
      };
    };

/** Wire response payload for legacy `execCommandApproval`. */
export interface CodexExecCommandApprovalResponse {
  /** Legacy review decision. */
  decision: CodexReviewDecision;
}

/** Wire response payload for legacy `applyPatchApproval`. */
export interface CodexApplyPatchApprovalResponse {
  /** Legacy review decision. */
  decision: CodexReviewDecision;
}

/** Union of all protocol-valid JSON-RPC `result` payloads returned by `buildApprovalResponse()`. */
export type CodexApprovalResponsePayload =
  | CodexCommandExecutionRequestApprovalResponse
  | CodexFileChangeRequestApprovalResponse
  | CodexPermissionsRequestApprovalResponse
  | CodexExecCommandApprovalResponse
  | CodexApplyPatchApprovalResponse;

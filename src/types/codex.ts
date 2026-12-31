/**
 * JSON-RPC 2.0 and Codex App-Server v2 protocol type definitions used by
 * `CodexRpcClient` and `createCodexSession`.
 *
 * @module
 */

/** JSON-RPC 2.0 request/response correlation identifier. */
export type JsonRpcId = string | number;

/** Outbound or inbound JSON-RPC 2.0 request message expecting a response. */
export interface JsonRpcRequest {
  /** Protocol version marker (always `'2.0'`). */
  jsonrpc: '2.0';
  /** Correlation identifier echoed in the matching response. */
  id: JsonRpcId;
  /** RPC method name (e.g. `'initialize'`, `'thread/start'`, `'turn/start'`). */
  method: string;
  /** Optional structured parameters for the RPC method. */
  params?: unknown;
}

/** One-way JSON-RPC 2.0 notification message without an `id`. */
export interface JsonRpcNotification {
  /** Protocol version marker (always `'2.0'`). */
  jsonrpc: '2.0';
  /** Notification method name (e.g. `'initialized'`, `'item/agentMessage/delta'`). */
  method: string;
  /** Optional notification payload. */
  params?: unknown;
}

/** Successful JSON-RPC 2.0 response envelope. */
export interface JsonRpcSuccessResponse {
  /** Protocol version marker (always `'2.0'`). */
  jsonrpc: '2.0';
  /** Correlation identifier matching the originating request. */
  id: JsonRpcId;
  /** Method-specific response result payload. */
  result: unknown;
}

/** Error JSON-RPC 2.0 response envelope. */
export interface JsonRpcErrorResponse {
  /** Protocol version marker (always `'2.0'`). */
  jsonrpc: '2.0';
  /** Correlation identifier matching the originating request. */
  id: JsonRpcId;
  /** Standard JSON-RPC error descriptor. */
  error: {
    /** Numeric JSON-RPC error code. */
    code: number;
    /** Human-readable error message. */
    message: string;
    /** Optional structured error metadata. */
    data?: unknown;
  };
}

/** User approval decision selected in `ApprovalModal` before protocol adaptation. */
export type ApprovalDecision =
  | 'accept'
  | 'acceptForSession'
  | 'decline'
  | 'cancel';

/** Server-initiated Codex approval request methods supported by `CodexRpcClient`. */
export type ApprovalMethod =
  | 'item/commandExecution/requestApproval'
  | 'item/fileChange/requestApproval'
  | 'item/permissions/requestApproval'
  | 'execCommandApproval'
  | 'applyPatchApproval';

/** Normalized approval prompt queued for user review in `ApprovalModal`. */
export interface PendingApproval {
  /** Server-assigned JSON-RPC request ID to echo in the approval reply. */
  id: JsonRpcId;
  /** Originating approval method, used by `buildApprovalResponse()` to format the reply. */
  method: ApprovalMethod;
  /** Short modal heading describing the approval category. */
  title: string;
  /** Formatted command, path, or permission detail shown to the user. */
  detail: string;
  /** Unmodified server `params` payload preserved for permission profile adaptation. */
  rawParams: unknown;
}

/** WebSocket and Codex thread handshake lifecycle state. */
export type ConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error';

/** Single reasoning effort option advertised by `model/list` for a Codex model. */
export interface ReasoningEffortOption {
  /** Effort identifier sent in `turn/start` (e.g. `'low'`, `'medium'`, `'high'`). */
  reasoningEffort: string;
  /** Human-readable description displayed as a tooltip in the Reasoning selector. */
  description: string;
}

/** Model catalog entry returned by `CodexRpcClient.listModels()`. */
export interface CodexModelInfo {
  /** Unique server catalog identifier. */
  id: string;
  /** Model identifier passed to `turn/start`. */
  model: string;
  /** Human-friendly label rendered in the Model dropdown. */
  displayName: string;
  /** Optional model summary displayed on hover. */
  description: string;
  /** Whether the server marks this model as the default selection. */
  isDefault: boolean;
  /** Server-recommended reasoning effort for this model. */
  defaultReasoningEffort: string;
  /** Per-model list of supported reasoning effort levels. */
  supportedReasoningEfforts: ReasoningEffortOption[];
}

/** Configuration options accepted by `CodexRpcClient.sendPrompt()`. */
export interface SendPromptOptions {
  /** Active Notebook Cell TypeScript source attached when `includeCode` is enabled. */
  currentCode?: string;
  /** Whether to attach `currentCode` (disabled when Context & Cache reuses thread state). */
  includeCode?: boolean;
  /** Compact dataset schema summary produced by `formatDatasetsForPrompt()`. */
  datasetsContext?: string;
  /** Selected Codex model identifier. */
  model?: string;
  /** Selected reasoning effort identifier. */
  effort?: string;
  /** Reasoning summary verbosity requested from `codex app-server`. */
  summary?: 'auto' | 'concise' | 'detailed' | 'none';
}

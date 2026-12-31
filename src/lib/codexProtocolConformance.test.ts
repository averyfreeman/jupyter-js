import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { buildApprovalResponse } from './codexRpc';
import type { ApprovalDecision, ApprovalMethod, PendingApproval } from '../types/codex';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
const VENDOR_TS_DIR = path.join(REPO_ROOT, 'vendor', 'openai', 'codex', 'current', 'ts');
const VENDOR_SCHEMA_DIR = path.join(
  REPO_ROOT,
  'vendor',
  'openai',
  'codex',
  'current',
  'json-schema',
);

const HAS_VENDOR_TS = fs.existsSync(path.join(VENDOR_TS_DIR, 'InitializeParams.ts'));
const HAS_VENDOR_SCHEMA = fs.existsSync(
  path.join(VENDOR_SCHEMA_DIR, 'CommandExecutionRequestApprovalResponse.json'),
);

interface JsonSchemaNode {
  type?: string | string[];
  enum?: unknown[];
  const?: unknown;
  required?: string[];
  properties?: Record<string, JsonSchemaNode>;
  additionalProperties?: boolean | JsonSchemaNode;
  oneOf?: JsonSchemaNode[];
  anyOf?: JsonSchemaNode[];
  $ref?: string;
  definitions?: Record<string, JsonSchemaNode>;
}

function validateAgainstSchema(
  value: unknown,
  node: JsonSchemaNode,
  rootDefs: Record<string, JsonSchemaNode>,
): boolean {
  if (node.$ref) {
    const refName = node.$ref.replace(/^#\/definitions\//, '');
    const target = rootDefs[refName];
    if (!target) return false;
    return validateAgainstSchema(value, target, rootDefs);
  }
  if (node.oneOf) {
    return node.oneOf.some((sub) => validateAgainstSchema(value, sub, rootDefs));
  }
  if (node.anyOf) {
    return node.anyOf.some((sub) => validateAgainstSchema(value, sub, rootDefs));
  }
  if (node.enum) {
    return node.enum.includes(value);
  }
  if (node.const !== undefined) {
    return value === node.const;
  }
  const types = Array.isArray(node.type) ? node.type : node.type ? [node.type] : [];
  if (types.length > 0) {
    const okType = types.some((t) => {
      if (t === 'null') return value === null;
      if (t === 'array') return Array.isArray(value);
      if (t === 'object') return typeof value === 'object' && value !== null && !Array.isArray(value);
      return typeof value === t;
    });
    if (!okType) return false;
  }
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const rec = value as Record<string, unknown>;
    if (node.required) {
      for (const reqKey of node.required) {
        if (!(reqKey in rec)) return false;
      }
    }
    if (node.properties) {
      for (const [k, v] of Object.entries(rec)) {
        const propSchema = node.properties[k];
        if (propSchema) {
          if (!validateAgainstSchema(v, propSchema, rootDefs)) return false;
        } else if (node.additionalProperties === false) {
          return false;
        }
      }
    }
  }
  return true;
}

describe('Codex protocol wire conformance (A7)', () => {
  const methods: ApprovalMethod[] = [
    'item/commandExecution/requestApproval',
    'item/fileChange/requestApproval',
    'item/permissions/requestApproval',
    'execCommandApproval',
    'applyPatchApproval',
  ];
  const decisions: ApprovalDecision[] = ['accept', 'acceptForSession', 'decline', 'cancel'];

  it('produces well-formed wire payloads across all 5 approval methods and 4 decisions', () => {
    for (const method of methods) {
      for (const decision of decisions) {
        const approval: PendingApproval = {
          id: 'req-1',
          method,
          title: 'Test',
          detail: 'Detail',
          rawParams: { permissions: { network: { enabled: true } } },
        };
        const payload = buildApprovalResponse(approval, decision);
        expect(payload).toBeTypeOf('object');
        if (method === 'item/permissions/requestApproval') {
          expect(payload).toHaveProperty('permissions');
          expect(payload).toHaveProperty('scope');
        } else {
          expect(payload).toHaveProperty('decision');
        }
      }
    }
  });

  it.skipIf(!HAS_VENDOR_TS)(
    'typechecks src/types/codexProtocol.ts assignability against locally generated vendor TS bindings',
    () => {
      const checkFile = path.join(REPO_ROOT, 'src', '__virtual_codex_conformance__.ts');
      const virtualSource = `
        import type {
          CodexApplyPatchApprovalResponse,
          CodexCommandExecutionRequestApprovalResponse,
          CodexExecCommandApprovalResponse,
          CodexFileChangeRequestApprovalResponse,
          CodexInitializeParams,
          CodexPermissionsRequestApprovalResponse,
          CodexThreadStartParams,
        } from './types/codexProtocol';
        import type { InitializeParams as VendorInitializeParams } from '../vendor/openai/codex/current/ts/InitializeParams';
        import type { ThreadStartParams as VendorThreadStartParams } from '../vendor/openai/codex/current/ts/v2/ThreadStartParams';
        import type { CommandExecutionRequestApprovalResponse as VendorCmdResp } from '../vendor/openai/codex/current/ts/v2/CommandExecutionRequestApprovalResponse';
        import type { FileChangeRequestApprovalResponse as VendorFileResp } from '../vendor/openai/codex/current/ts/v2/FileChangeRequestApprovalResponse';
        import type { PermissionsRequestApprovalResponse as VendorPermResp } from '../vendor/openai/codex/current/ts/v2/PermissionsRequestApprovalResponse';
        import type { ExecCommandApprovalResponse as VendorLegacyExecResp } from '../vendor/openai/codex/current/ts/ExecCommandApprovalResponse';
        import type { ApplyPatchApprovalResponse as VendorLegacyPatchResp } from '../vendor/openai/codex/current/ts/ApplyPatchApprovalResponse';

        declare const initParams: CodexInitializeParams;
        declare const threadParams: CodexThreadStartParams;
        declare const cmdResp: CodexCommandExecutionRequestApprovalResponse;
        declare const fileResp: CodexFileChangeRequestApprovalResponse;
        declare const permResp: CodexPermissionsRequestApprovalResponse;
        declare const legacyExecResp: CodexExecCommandApprovalResponse;
        declare const legacyPatchResp: CodexApplyPatchApprovalResponse;

        export const checkInit: VendorInitializeParams = initParams;
        export const checkThread: VendorThreadStartParams = threadParams;
        export const checkCmd: VendorCmdResp = cmdResp;
        export const checkFile: VendorFileResp = fileResp;
        export const checkPerm: VendorPermResp = permResp;
        export const checkLegacyExec: VendorLegacyExecResp = legacyExecResp;
        export const checkLegacyPatch: VendorLegacyPatchResp = legacyPatchResp;
      `;

      const options: ts.CompilerOptions = {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        strict: true,
        noEmit: true,
        skipLibCheck: true,
      };
      const defaultHost = ts.createCompilerHost(options);
      const customHost: ts.CompilerHost = {
        ...defaultHost,
        fileExists: (fileName) =>
          path.resolve(fileName) === checkFile || defaultHost.fileExists(fileName),
        readFile: (fileName) =>
          path.resolve(fileName) === checkFile ? virtualSource : defaultHost.readFile(fileName),
        getSourceFile: (fileName, languageVersion) => {
          if (path.resolve(fileName) === checkFile) {
            return ts.createSourceFile(fileName, virtualSource, languageVersion, true);
          }
          return defaultHost.getSourceFile(fileName, languageVersion);
        },
      };

      const program = ts.createProgram([checkFile], options, customHost);
      const diagnostics = ts.getPreEmitDiagnostics(program);
      const formatted = diagnostics.map((d) =>
        ts.flattenDiagnosticMessageText(d.messageText, '\n'),
      );
      expect(formatted).toEqual([]);
    },
  );

  it.skipIf(!HAS_VENDOR_SCHEMA)(
    'validates buildApprovalResponse() outputs against locally generated vendor JSON schemas',
    () => {
      const schemaByMethod: Record<ApprovalMethod, string> = {
        'item/commandExecution/requestApproval': 'CommandExecutionRequestApprovalResponse.json',
        'item/fileChange/requestApproval': 'FileChangeRequestApprovalResponse.json',
        'item/permissions/requestApproval': 'PermissionsRequestApprovalResponse.json',
        execCommandApproval: 'ExecCommandApprovalResponse.json',
        applyPatchApproval: 'ApplyPatchApprovalResponse.json',
      };

      for (const method of methods) {
        const schemaPath = path.join(VENDOR_SCHEMA_DIR, schemaByMethod[method]);
        const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8')) as JsonSchemaNode;
        const defs = schema.definitions ?? {};
        for (const decision of decisions) {
          const approval: PendingApproval = {
            id: 'req-schema',
            method,
            title: 'Schema Check',
            detail: 'Detail',
            rawParams: { permissions: { network: { enabled: true } } },
          };
          const payload = buildApprovalResponse(approval, decision);
          expect(
            validateAgainstSchema(payload, schema, defs),
            `Payload for ${method} (${decision}) failed schema ${schemaByMethod[method]}: ${JSON.stringify(payload)}`,
          ).toBe(true);
        }
      }
    },
  );
});

import { describe, expect, it } from 'vitest';
import { extractCodeBlock, mergeParamValues, parseParamSpecs } from './paramParser';
import { QuickJSSandboxCore } from './sandboxCore';
import { AgentPromptBar } from '../components/AgentPromptBar';
import { ApprovalModal } from '../components/ApprovalModal';

describe('Agent prompt -> code extraction -> sandbox execution flow', () => {
  it('exports AgentPromptBar and ApprovalModal components', () => {
    expect(typeof AgentPromptBar).toBe('function');
    expect(typeof ApprovalModal).toBe('function');
  });

  it('extracts streamed TypeScript code, parses @param specs, and executes in QuickJS', async () => {
    const streamedChunks = [
      'I will build a parametric quadratic chart:\n\n```ts\n',
      '// @param scale: number = 2 [1..10, step=1]\n',
      'export function render(params: Record<string, any>) {\n',
      '  const xs = linspace(-3, 3, 7);\n',
      '  return {\n',
      '    title: { text: "Quadratic x" + params.scale },\n',
      '    xAxis: { type: "category", data: xs },\n',
      '    yAxis: { type: "value" },\n',
      '    series: [{ type: "line", data: xs.map((x: number) => x * x * params.scale) }],\n',
      '  };\n',
      '}\n```\nDone!',
    ];

    const markdown = streamedChunks.join('');
    const extracted = extractCodeBlock(markdown);
    expect(extracted).not.toBeNull();
    if (!extracted) return;

    const specs = parseParamSpecs(extracted);
    expect(specs).toHaveLength(1);
    expect(specs[0]?.name).toBe('scale');

    const params = mergeParamValues(specs, {});
    const core = await QuickJSSandboxCore.create();
    const result = core.execute({ code: extracted, params });
    expect(result.ok).toBe(true);
    if (result.ok && result.payload.kind === 'single') {
      expect(result.payload.option.title).toEqual({ text: 'Quadratic x2' });
    }
  });
});

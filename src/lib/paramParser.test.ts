import { describe, expect, it } from 'vitest';
import {
  extractCodeBlock,
  mergeParamValues,
  parseParamSpecs,
  splitAgentResponse,
} from './paramParser';

describe('parseParamSpecs', () => {
  it('parses number, boolean, and select @param comments', () => {
    const code = `
      // @param frequency: number = 2.5 [0.5..10, step=0.5] "Signal Frequency (Hz)"
      // @param amplitude: number = 1 [0..5]
      // @param showEnvelope: boolean = true
      // @param metric: select = "energy" ["energy", "throughput", "latency"] "Primary Metric"
      export function render(params: Record<string, any>) { return {}; }
    `;

    const specs = parseParamSpecs(code);
    expect(specs).toEqual([
      {
        name: 'frequency',
        label: 'Signal Frequency (Hz)',
        type: 'number',
        defaultValue: 2.5,
        min: 0.5,
        max: 10,
        step: 0.5,
      },
      {
        name: 'amplitude',
        label: 'Amplitude',
        type: 'number',
        defaultValue: 1,
        min: 0,
        max: 5,
        step: 0.1,
      },
      {
        name: 'showEnvelope',
        label: 'Show Envelope',
        type: 'boolean',
        defaultValue: true,
      },
      {
        name: 'metric',
        label: 'Primary Metric',
        type: 'select',
        defaultValue: 'energy',
        options: ['energy', 'throughput', 'latency'],
      },
    ]);
  });

  it('deduplicates repeated param names keeping the last declaration', () => {
    const code = `
      // @param x: number = 1 [0..10]
      // @param x: number = 4 [0..10, step=1]
    `;
    const specs = parseParamSpecs(code);
    expect(specs).toHaveLength(1);
    expect(specs[0]).toMatchObject({ name: 'x', defaultValue: 4, step: 1 });
  });
});

describe('mergeParamValues', () => {
  it('preserves valid values, clamps numbers, and resets invalid select options', () => {
    const specs = parseParamSpecs(`
      // @param freq: number = 2 [1..5, step=0.5]
      // @param enabled: boolean = false
      // @param mode: select = "a" ["a", "b"]
    `);

    const merged = mergeParamValues(specs, {
      freq: 99,
      enabled: true,
      mode: 'removed-option',
      staleKey: 123,
    });

    expect(merged).toEqual({
      freq: 5,
      enabled: true,
      mode: 'a',
    });
  });
});

describe('extractCodeBlock', () => {
  it('extracts the primary ts/typescript code block preferring one containing render', () => {
    const md = [
      'Here is an overview:',
      '```bash',
      'pnpm dev',
      '```',
      'And here is the notebook cell:',
      '```typescript',
      '// @param n: number = 10 [1..100, step=1]',
      'export function render(params: Record<string, any>) {',
      '  return { series: [] };',
      '}',
      '```',
    ].join('\n');

    const extracted = extractCodeBlock(md);
    expect(extracted).toContain('export function render');
    expect(extracted).toContain('// @param n: number = 10');
  });

  it('returns null when no code block is present', () => {
    expect(extractCodeBlock('Just plain text without fences.')).toBeNull();
  });

  it('prefers the longest render block and splits conversational agent prose from code', () => {
    const md = [
      'I replaced unemployment rate with BEA per-capita income (1988–2003).',
      '',
      '```ts',
      'const render = () => ({});',
      '```',
      '',
      '```ts',
      '// @param startYear: number = 1988 [1988..2003, step=1]',
      'export function render(params: Record<string, any>) {',
      '  return { title: { text: "Per-Capita Income " + params.startYear } };',
      '}',
      '```',
    ].join('\n');

    const { message, code } = splitAgentResponse(md);
    expect(message).toBe('I replaced unemployment rate with BEA per-capita income (1988–2003).');
    expect(code).toContain('Per-Capita Income');
  });

  it('extracts code fences with trailing whitespace, info strings, and 4-backtick delimiters', () => {
    const trailingSpace = 'Summary.\n```ts   \nexport function render() { return { title: { text: "A" } }; }\n```';
    expect(extractCodeBlock(trailingSpace)).toContain('title: { text: "A" }');

    const infoString = 'Summary.\n```typescript title="bea.ts"\nexport function render() { return { title: { text: "B" } }; }\n```';
    expect(extractCodeBlock(infoString)).toContain('title: { text: "B" }');

    const fourTicks = 'Summary.\n````ts\nexport function render() { return { title: { text: "C" } }; }\n````';
    expect(extractCodeBlock(fourTicks)).toContain('title: { text: "C" }');
    expect(splitAgentResponse(fourTicks).message).toBe('Summary.');
  });
});

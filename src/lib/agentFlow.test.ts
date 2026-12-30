import { describe, expect, it } from 'vitest';
import * as echarts from 'echarts';
import { extractCodeBlock, mergeParamValues, parseParamSpecs } from './paramParser';
import { parseDatasetFile, toSandboxDatasetsMap } from './datasetParser';
import { QuickJSSandboxCore } from './sandboxCore';
import { AgentPromptBar } from '../components/AgentPromptBar';
import { ApprovalModal } from '../components/ApprovalModal';
import {
  applyChartThemeDefaults,
  ensureBuiltInMapsRegistered,
  shouldUseNotMerge,
} from '../components/EChartCanvas';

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

  it('replaces a prior timeline chart cleanly with a BEA dataset timeline generated in a multi-item Codex turn', async () => {
    const csv = [
      'SAINC4 Personal income',
      'GeoFIPS,GeoName,1988,1989',
      '06000,California,19500,20600',
      '48000,Texas,15400,16300',
      '',
      'Legend/Footnotes',
      'Source: BEA',
    ].join('\n');
    const ds = parseDatasetFile(csv, '1988-2003_BEA-income-per-capita-50-states.csv');
    const datasets = toSandboxDatasetsMap([ds]);

    const codexResponse = [
      'I inspected the BEA CSV in data/.',
      '',
      'Updated the US geospatial time series to show BEA per-capita income.',
      '```ts title="bea-income.ts"  ',
      '// @param startYear: number = 1988 [1988..1989, step=1] "Start Year"',
      'export function render(params: Record<string, any>, datasets: Record<string, any>) {',
      '  const rows = datasets?.ds_1988_2003_bea_income_per_capita_50_states?.rows ?? [];',
      '  const years = ["1988", "1989"];',
      '  const coords: Record<string, [number, number]> = { California: [-119.5, 36.8], Texas: [-99.9, 31.5] };',
      '  return {',
      '    baseOption: {',
      '      timeline: { axisType: "category", data: years, currentIndex: 0 },',
      '      geo: { map: "USA" },',
      '      series: [{ type: "effectScatter", coordinateSystem: "geo", data: [] }],',
      '    },',
      '    options: years.map((yr) => ({',
      '      title: { text: "BEA Income " + yr },',
      '      series: [{ data: rows.map((r: any) => ({ name: r.GeoName, value: [coords[r.GeoName][0], coords[r.GeoName][1], r[yr]] })) }],',
      '    })),',
      '  };',
      '}',
      '```',
    ].join('\n');

    const extracted = extractCodeBlock(codexResponse);
    expect(extracted).not.toBeNull();
    if (!extracted) return;

    const core = await QuickJSSandboxCore.create();
    const res = core.execute({ code: extracted, params: { startYear: 1988 }, datasets });
    expect(res.ok).toBe(true);
    if (!res.ok || res.payload.kind !== 'single') return;

    ensureBuiltInMapsRegistered();
    const chart = echarts.init(null, null, { renderer: 'svg', ssr: true, width: 640, height: 360 });
    // First render an old timeline chart with the same map topology
    chart.setOption(
      {
        baseOption: {
          timeline: { axisType: 'category', data: ['1989', '1990'] },
          geo: { map: 'USA' },
          series: [{ type: 'effectScatter', coordinateSystem: 'geo', data: [] }],
        },
        options: [
          { title: { text: 'Old Unemployment 1989' }, series: [{ data: [] }] },
          { title: { text: 'Old Unemployment 1990' }, series: [{ data: [] }] },
        ],
      } as echarts.EChartsOption,
      { notMerge: true },
    );

    // Replace with new code revision -> must use notMerge: true and render BEA Income cleanly
    const useNotMerge = shouldUseNotMerge({
      topologyChanged: false,
      themeChanged: false,
      codeRevisionChanged: true,
    });
    expect(useNotMerge).toBe(true);
    chart.setOption(
      applyChartThemeDefaults(res.payload.option, 'dark') as echarts.EChartsOption,
      {
        notMerge: useNotMerge,
      },
    );
    const svg = chart.renderToSVGString();
    expect(svg).toContain('BEA Income 1988');
    expect(svg).not.toContain('Old Unemployment');
    chart.dispose();
  });
});

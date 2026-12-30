import { describe, expect, it } from 'vitest';
import { CodeCell } from './CodeCell';
import { ParamControls } from './ParamControls';
import { EChartCanvas, getChartTopologyKey } from './EChartCanvas';

describe('Notebook UI components', () => {
  it('exports CodeCell, ParamControls, and EChartCanvas components', () => {
    expect(typeof CodeCell).toBe('function');
    expect(typeof ParamControls).toBe('function');
    expect(typeof EChartCanvas).toBe('function');
  });

  it('computes stable topology keys so data ticks reuse ECharts instances', () => {
    const singleA = getChartTopologyKey({ kind: 'single', option: { series: [{ type: 'line' }] } });
    const singleB = getChartTopologyKey({ kind: 'single', option: { series: [{ type: 'line' }] } });
    const timeline = getChartTopologyKey({
      kind: 'single',
      option: { baseOption: { timeline: {} }, options: [] },
    });
    const multi2 = getChartTopologyKey({
      kind: 'multi',
      connect: true,
      charts: [{}, {}],
    });

    expect(singleA).toBe(singleB);
    expect(singleA).not.toBe(timeline);
    expect(singleA).not.toBe(multi2);
  });
});

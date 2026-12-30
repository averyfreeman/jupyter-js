import { describe, expect, it } from 'vitest';
import { AccordionSection } from './AccordionSection';
import { CodeCell } from './CodeCell';
import { ParamControls } from './ParamControls';
import {
  EChartCanvas,
  applyChartThemeDefaults,
  getChartTopologyKey,
} from './EChartCanvas';

describe('Notebook UI components', () => {
  it('exports AccordionSection, CodeCell, ParamControls, and EChartCanvas components', () => {
    expect(typeof AccordionSection).toBe('function');
    expect(typeof CodeCell).toBe('function');
    expect(typeof ParamControls).toBe('function');
    expect(typeof EChartCanvas).toBe('function');
  });

  it('computes stable topology keys including geo map name changes', () => {
    const singleA = getChartTopologyKey({ kind: 'single', option: { series: [{ type: 'line' }] } });
    const singleB = getChartTopologyKey({ kind: 'single', option: { series: [{ type: 'line' }] } });
    const worldMap = getChartTopologyKey({
      kind: 'single',
      option: { baseOption: { timeline: {}, geo: { map: 'world-regions' } }, options: [] },
    });
    const usaMap = getChartTopologyKey({
      kind: 'single',
      option: { baseOption: { timeline: {}, geo: { map: 'usa' } }, options: [] },
    });

    expect(singleA).toBe(singleB);
    expect(worldMap).not.toBe(usaMap);
  });

  it('applies legible dark and light theme text colors to ECharts options', () => {
    const darkOpt = applyChartThemeDefaults({ title: { text: 'Test' } }, 'dark');
    const lightOpt = applyChartThemeDefaults({ title: { text: 'Test' } }, 'light');
    expect((darkOpt.title as { textStyle?: { color?: string } }).textStyle?.color).toBe('#f5ecd8');
    expect((lightOpt.title as { textStyle?: { color?: string } }).textStyle?.color).toBe('#062840');
  });
});

import { describe, expect, it } from 'vitest';
import { AccordionSection } from './AccordionSection';
import { CodeCell } from './CodeCell';
import { DatasetsPanel } from './DatasetsPanel';
import { ExportBar } from './ExportBar';
import { ParamControls } from './ParamControls';
import {
  EChartCanvas,
  applyChartThemeDefaults,
  getChartTopologyKey,
} from './EChartCanvas';

describe('Notebook UI components', () => {
  it('exports AccordionSection, CodeCell, DatasetsPanel, ExportBar, ParamControls, and EChartCanvas components', () => {
    expect(typeof AccordionSection).toBe('function');
    expect(typeof CodeCell).toBe('function');
    expect(typeof DatasetsPanel).toBe('function');
    expect(typeof ExportBar).toBe('function');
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

  it('applies legible dark and light theme text colors to titles and pie labels', () => {
    const darkOpt = applyChartThemeDefaults(
      {
        title: { text: 'Energy Distribution' },
        series: [{ type: 'pie', label: { formatter: '{b}' } }],
      },
      'dark',
    );
    const lightOpt = applyChartThemeDefaults(
      {
        title: { text: 'Energy Distribution' },
        series: [{ type: 'pie', label: { formatter: '{b}' } }],
      },
      'light',
    );
    expect((darkOpt.title as { textStyle?: { color?: string } }).textStyle?.color).toBe('#f5ecd8');
    expect((lightOpt.title as { textStyle?: { color?: string } }).textStyle?.color).toBe('#062840');

    const darkPie = (darkOpt.series as Array<{ label?: { color?: string; textBorderColor?: string } }>)[0];
    expect(darkPie?.label?.color).toBe('#f5ecd8');
    expect(darkPie?.label?.textBorderColor).toBe('#04111d');

    const lightPie = (lightOpt.series as Array<{ label?: { color?: string; textBorderWidth?: number } }>)[0];
    expect(lightPie?.label?.color).toBe('#062840');
    expect(lightPie?.label?.textBorderWidth).toBe(0);
  });
});

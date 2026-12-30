import { describe, expect, it } from 'vitest';
import * as echarts from 'echarts';
import { AccordionSection } from './AccordionSection';
import { CodeCell } from './CodeCell';
import { DatasetsPanel } from './DatasetsPanel';
import { ExportBar } from './ExportBar';
import { ParamControls } from './ParamControls';
import {
  EChartCanvas,
  applyChartThemeDefaults,
  ensureBuiltInMapsRegistered,
  getChartTopologyKey,
  isValidGeoJson,
  registerDynamicMaps,
  shouldUseNotMerge,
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

  it('validates GeoJSON structures and re-registers updated dynamic maps cleanly', () => {
    expect(isValidGeoJson(null)).toBe(false);
    expect(isValidGeoJson({ foo: 'bar' })).toBe(false);
    expect(isValidGeoJson({ type: 'FeatureCollection', features: [] })).toBe(false);

    const validMapV1 = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { name: 'Alpha' },
          geometry: {
            type: 'Polygon',
            coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]],
          },
        },
      ],
    };
    const validMapV2 = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { name: 'Beta' },
          geometry: {
            type: 'Polygon',
            coordinates: [[[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]],
          },
        },
      ],
    };
    expect(isValidGeoJson(validMapV1)).toBe(true);

    expect(() => registerDynamicMaps({ broken: { foo: 'bar' } })).toThrow(/Invalid GeoJSON/);

    registerDynamicMaps({ 'custom-test-map': validMapV1 });
    expect(echarts.getMap('custom-test-map')).toBeTruthy();

    registerDynamicMaps({ 'custom-test-map': validMapV2 });
    const updated = echarts.getMap('custom-test-map') as {
      geoJSON?: { features?: Array<{ properties?: { name?: string } }> };
    };
    expect(updated?.geoJSON?.features?.[0]?.properties?.name).toBe('Beta');
  });

  it('registers case-insensitive USA and US aliases and inspects series[].map in topology keys', () => {
    ensureBuiltInMapsRegistered();
    expect(echarts.getMap('usa')).toBeTruthy();
    expect(echarts.getMap('USA')).toBeTruthy();
    expect(echarts.getMap('US')).toBeTruthy();

    const mapSeriesKey = getChartTopologyKey({
      kind: 'single',
      option: {
        baseOption: {
          timeline: { data: ['1988', '1989'] },
          series: [{ type: 'map', map: 'us-states' }],
        },
        options: [],
      },
    });
    expect(mapSeriesKey).toContain('us-states');
  });

  it('uses notMerge=true on code revision, topology, or theme changes and false only on same-code param ticks', () => {
    expect(
      shouldUseNotMerge({
        topologyChanged: false,
        themeChanged: false,
        codeRevisionChanged: true,
      }),
    ).toBe(true);
    expect(
      shouldUseNotMerge({
        topologyChanged: false,
        themeChanged: false,
        codeRevisionChanged: false,
      }),
    ).toBe(false);
    expect(
      shouldUseNotMerge({
        topologyChanged: true,
        themeChanged: false,
        codeRevisionChanged: false,
      }),
    ).toBe(true);
  });
});

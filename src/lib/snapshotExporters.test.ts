import { describe, expect, it } from 'vitest';
import { collapseTimelineFrame, freezeSnapshot } from './snapshotFreeze';
import { generateTextExport } from './snapshotExporters';

describe('snapshotFreeze', () => {
  it('collapses timeline baseOption + options[activeIndex] into a single static frame', () => {
    const timelineOption = {
      baseOption: {
        timeline: { data: ['2021', '2022', '2023'] },
        geo: { map: 'usa' },
        series: [{ type: 'effectScatter', coordinateSystem: 'geo', data: [] }],
      },
      options: [
        { title: { text: 'Year 2021' }, series: [{ data: [1] }] },
        { title: { text: 'Year 2022' }, series: [{ data: [2] }] },
        { title: { text: 'Year 2023' }, series: [{ data: [3] }] },
      ],
    };

    const collapsed = collapseTimelineFrame(timelineOption, 1);
    expect(collapsed.timeline).toBeUndefined();
    expect(collapsed.title).toEqual({ text: 'Year 2022' });
    expect((collapsed.series as Array<{ type?: string; data?: number[] }>)[0]).toEqual({
      type: 'effectScatter',
      coordinateSystem: 'geo',
      data: [2],
    });
  });

  it('bundles only referenced GeoJSON maps (usa, world-regions, or custom)', () => {
    const snap = freezeSnapshot({
      payload: {
        kind: 'single',
        option: {
          baseOption: { timeline: { data: ['2024'] }, geo: { map: 'usa' } },
          options: [{ title: { text: 'US Clean Compute' }, series: [] }],
        },
      },
      themeMode: 'dark',
      params: { growthRate: 1.2 },
      code: 'export function render() { return {}; }',
      activeTimelineIndex: 0,
      exportedAt: '2026-12-30T12:00:00.000Z',
    });

    expect(Object.keys(snap.maps)).toEqual(['usa']);
    expect(snap.title).toBe('US Clean Compute');
    expect(snap.slug).toBe('us-clean-compute');
  });

  it('respects baseOption.timeline.currentIndex and array title options when freezing', () => {
    const snap = freezeSnapshot({
      payload: {
        kind: 'single',
        option: {
          baseOption: {
            timeline: { data: ['1988', '1989', '1990'], currentIndex: 2 },
            series: [{ type: 'map', data: [] }],
          },
          options: [
            { title: [{ text: 'NAFTA Unemployment 1988' }], series: [{ data: [{ name: 'AL', value: 7.3 }] }] },
            { title: [{ text: 'NAFTA Unemployment 1989' }], series: [{ data: [{ name: 'AL', value: 7.0 }] }] },
            { title: [{ text: 'NAFTA Unemployment 1990' }], series: [{ data: [{ name: 'AL', value: 6.8 }] }] },
          ],
        },
      },
      themeMode: 'dark',
      params: { startYear: 1990 },
      code: 'export function render() { return {}; }',
    });

    expect(snap.title).toBe('NAFTA Unemployment 1990');
    expect(snap.slug).toBe('nafta-unemployment-1990');
    const series0 = (snap.charts[0]?.series as Array<{ data?: Array<{ value: number }> }>)[0];
    expect(series0?.data?.[0]?.value).toBe(6.8);
  });

  it('preserves all timeline periods and enables autoPlay when preserveTimeline is true', () => {
    const snap = freezeSnapshot({
      payload: {
        kind: 'single',
        option: {
          baseOption: {
            timeline: { data: ['1988', '1989', '1990'], autoPlay: false },
            geo: { map: 'usa' },
            series: [{ type: 'effectScatter', coordinateSystem: 'geo', data: [] }],
          },
          options: [
            { title: { text: 'NAFTA 1988' }, series: [{ data: [1] }] },
            { title: { text: 'NAFTA 1989' }, series: [{ data: [2] }] },
            { title: { text: 'NAFTA 1990' }, series: [{ data: [3] }] },
          ],
        },
      },
      themeMode: 'dark',
      params: { startYear: 1988 },
      code: 'export function render() { return {}; }',
      preserveTimeline: true,
    });

    expect(snap.animated).toBe(true);
    expect(Object.keys(snap.maps)).toEqual(['usa']);
    const chart0 = snap.charts[0] as {
      baseOption?: { timeline?: { autoPlay?: boolean; data?: string[] } };
      options?: unknown[];
    };
    expect(chart0.baseOption?.timeline?.autoPlay).toBe(true);
    expect(chart0.options).toHaveLength(3);

    const html = generateTextExport(snap, 'html-animated');
    expect(html.filename).toBe('nafta-1988.animated.html');
    expect(html.content).toContain('"autoPlay": true');

    const json = generateTextExport(snap, 'json-timeseries');
    expect(json.filename).toBe('nafta-1988.timeseries.json');
    expect(json.content).toContain('NAFTA 1990');
  });
});

describe('generateTextExport', () => {
  const sampleSnapshot = freezeSnapshot({
    payload: {
      kind: 'multi',
      connect: true,
      charts: [
        { title: { text: 'Signal Wave' }, series: [{ type: 'line', data: [1, 2, 3] }] },
        { title: { text: 'Energy Split' }, series: [{ type: 'pie', data: [{ name: 'A', value: 10 }] }] },
      ],
    },
    themeMode: 'dark',
    params: { frequency: 2.2 },
    code: 'export function render(p: Record<string, any>) { return p; }',
    exportedAt: '2026-12-30T12:00:00.000Z',
  });

  it('generates JSON snapshot with full frozen provenance', () => {
    const out = generateTextExport(sampleSnapshot, 'json');
    expect(out.filename).toBe('signal-wave.snapshot.json');
    const parsed = JSON.parse(out.content) as { schemaVersion: number; charts: unknown[]; params: { frequency: number } };
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.charts).toHaveLength(2);
    expect(parsed.params.frequency).toBe(2.2);
  });

  it('generates standalone HTML5 with ECharts CDN script and baked charts', () => {
    const out = generateTextExport(sampleSnapshot, 'html');
    expect(out.filename).toBe('signal-wave.html');
    expect(out.content).toContain('<!doctype html>');
    expect(out.content).toContain('echarts.min.js');
    expect(out.content).toContain('FROZEN_CHARTS');
    expect(out.content).toContain("echarts.connect('snapshot')");
  });

  it('generates SolidJS, React/Preact, Astro, and Next.js client components', () => {
    const solid = generateTextExport(sampleSnapshot, 'solid');
    expect(solid.filename).toBe('signal-wave.solid.tsx');
    expect(solid.content).toContain("from 'solid-js'");
    expect(solid.content).toContain('onMount');

    const react = generateTextExport(sampleSnapshot, 'react');
    expect(react.filename).toBe('signal-wave.react.tsx');
    expect(react.content).toContain("from 'react'");
    expect(react.content).toContain('useEffect');

    const astro = generateTextExport(sampleSnapshot, 'astro');
    expect(astro.filename).toBe('signal-wave.astro');
    expect(astro.content).toContain('---');
    expect(astro.content).toContain("import * as echarts from 'echarts'");

    const next = generateTextExport(sampleSnapshot, 'nextjs');
    expect(next.filename).toBe('signal-wave.next.tsx');
    expect(next.content.startsWith("'use client';")).toBe(true);
    expect(next.content).toContain("import('echarts')");
  });

  it('escapes inline script breakouts (</script>, <!--, U+2028, U+2029) in HTML exports (B7)', () => {
    const hostile = freezeSnapshot({
      payload: {
        kind: 'single',
        option: {
          title: { text: 'Test <!-- </script><script>alert(1)</script>\u2028\u2029' },
          series: [],
        },
      },
      themeMode: 'dark',
      params: {},
      code: 'export function render() { return {}; }',
      exportedAt: '2026-12-30T12:00:00.000Z',
    });
    const html = generateTextExport(hostile, 'html').content;
    const scriptMatches = html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) ?? [];
    expect(scriptMatches).toHaveLength(2); // 1 CDN echarts script + 1 inline render script
    expect(scriptMatches[1]).not.toContain('<!--');
    expect(scriptMatches[1]).not.toContain('\u2028');
    expect(scriptMatches[1]).not.toContain('\u2029');
    expect(scriptMatches[1]).toContain('\\u003c/script>');
  });
});

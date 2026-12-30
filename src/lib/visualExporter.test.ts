import { describe, expect, it } from 'vitest';
import { EXPORT_FORMATS } from '../types/export';
import { composeSvgStrings, renderSnapshotToSvg } from './visualExporter';
import { freezeSnapshot } from './snapshotFreeze';

describe('visualExporter', () => {
  it('exposes all 12 supported export formats across animated, standalone, and framework groups', () => {
    const ids = EXPORT_FORMATS.map((f) => f.id);
    expect(ids).toEqual([
      'html-animated',
      'webm',
      'json-timeseries',
      'png',
      'webp',
      'svg',
      'html',
      'json',
      'solid',
      'react',
      'astro',
      'nextjs',
    ]);
  });

  it('composes multiple SVG strings side-by-side with background fill', () => {
    const combined = composeSvgStrings(
      [
        '<svg width="100" height="100"><circle cx="50" cy="50" r="10"/></svg>',
        '<svg width="100" height="100"><rect width="20" height="20"/></svg>',
      ],
      '#0a2236',
      300,
      200,
      20,
    );

    expect(combined).toContain('width="660"');
    expect(combined).toContain('height="240"');
    expect(combined).toContain('fill="#0a2236"');
    expect(combined).toContain('<circle cx="50" cy="50" r="10"/>');
    expect(combined).toContain('<rect width="20" height="20"/>');
  });

  it('renders a frozen snapshot to a valid SVG document via ECharts SSR SVG renderer', () => {
    const snapshot = freezeSnapshot({
      payload: {
        kind: 'single',
        option: {
          title: { text: 'Vector Test' },
          xAxis: { type: 'category', data: ['A', 'B'] },
          yAxis: { type: 'value' },
          series: [{ type: 'bar', data: [10, 25] }],
        },
      },
      themeMode: 'dark',
      params: {},
      code: '',
    });

    const svg = renderSnapshotToSvg(snapshot, 400, 300);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('Vector Test');
    expect(svg).toContain('fill="#0a2236"');
  });
});

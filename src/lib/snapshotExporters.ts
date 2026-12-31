/**
 * Client-side text and framework component snapshot generators (JSON, HTML5, SolidJS,
 * React/Preact, Astro, and Next.js) with XSS-safe inline script serialization (ADR 0003).
 *
 * @module
 */
import type {
  FrozenSnapshot,
  TextExportArtifact,
  TextExportFormat,
} from '../types/export';

function safeInlineJson(value: unknown): string {
  return JSON.stringify(value, null, 2)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sanitizeScriptComment(text: string): string {
  return text
    .replace(/\*\//g, '* /')
    .replace(/<\/script/gi, '<\\/script')
    .replace(/<!--/g, '<\\!--')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function buildProvenanceComment(snapshot: FrozenSnapshot): string {
  const safeCode = sanitizeScriptComment(snapshot.code);
  const safeTitle = sanitizeScriptComment(snapshot.title);
  const safeParams = sanitizeScriptComment(JSON.stringify(snapshot.params));
  return [
    '/*',
    ` * Exported from jupyter-js (${snapshot.exportedAt})`,
    ` * Title: ${safeTitle}`,
    ` * Theme: ${snapshot.themeMode}`,
    ` * Frozen Params: ${safeParams}`,
    ' *',
    ' * Original Notebook Cell Source (for manual reference/editing):',
    ...safeCode.split('\n').map((line) => ` * ${line}`),
    ' */',
  ].join('\n');
}

function buildJsonExport(snapshot: FrozenSnapshot): TextExportArtifact {
  const suffix = snapshot.animated ? 'timeseries.json' : 'snapshot.json';
  return {
    filename: `${snapshot.slug}.${suffix}`,
    mimeType: 'application/json;charset=utf-8',
    content: JSON.stringify(snapshot, null, 2),
  };
}

function buildHtmlExport(snapshot: FrozenSnapshot): TextExportArtifact {
  const textColor = snapshot.themeMode === 'dark' ? '#f5ecd8' : '#062840';
  const gridCols = snapshot.charts.length > 1 ? 'repeat(auto-fit, minmax(360px, 1fr))' : '1fr';
  const chartDivs = snapshot.charts
    .map((_, idx) => `      <div id="chart-${idx}" class="chart-slot"></div>`)
    .join('\n');

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(snapshot.title)}</title>
    <style>
      html, body {
        margin: 0;
        min-height: 100%;
        background: ${snapshot.backgroundColor};
        color: ${textColor};
        font-family: system-ui, -apple-system, sans-serif;
      }
      .snapshot-grid {
        display: grid;
        grid-template-columns: ${gridCols};
        gap: 16px;
        padding: 20px;
        box-sizing: border-box;
      }
      .chart-slot {
        width: 100%;
        height: 440px;
      }
    </style>
    <script src="https://cdn.jsdelivr.net/npm/echarts@6/dist/echarts.min.js"></script>
  </head>
  <body>
    <div class="snapshot-grid">
${chartDivs}
    </div>
    <script>
${buildProvenanceComment(snapshot)}
      const FROZEN_CHARTS = ${safeInlineJson(snapshot.charts)};
      const FROZEN_MAPS = ${safeInlineJson(snapshot.maps)};
      const SHOULD_CONNECT = ${JSON.stringify(snapshot.connect)};

      for (const [name, geoJson] of Object.entries(FROZEN_MAPS)) {
        echarts.registerMap(name, geoJson);
      }

      const instances = FROZEN_CHARTS.map((opt, idx) => {
        const el = document.getElementById('chart-' + idx);
        const chart = echarts.init(el, undefined, { renderer: 'canvas' });
        chart.setOption(opt);
        if (SHOULD_CONNECT && FROZEN_CHARTS.length > 1) chart.group = 'snapshot';
        return chart;
      });

      if (SHOULD_CONNECT && instances.length > 1) {
        echarts.connect('snapshot');
      }

      window.addEventListener('resize', () => {
        for (const inst of instances) inst.resize();
      });
    </script>
  </body>
</html>
`;

  return {
    filename: snapshot.animated
      ? `${snapshot.slug}.animated.html`
      : `${snapshot.slug}.html`,
    mimeType: 'text/html;charset=utf-8',
    content: html,
  };
}

function buildSolidExport(snapshot: FrozenSnapshot): TextExportArtifact {
  const code = `${buildProvenanceComment(snapshot)}
import { onCleanup, onMount, type Component } from 'solid-js';
import * as echarts from 'echarts';

const FROZEN_CHARTS: echarts.EChartsOption[] = ${JSON.stringify(snapshot.charts, null, 2)} as echarts.EChartsOption[];
const FROZEN_MAPS: Record<string, unknown> = ${JSON.stringify(snapshot.maps, null, 2)};
const SHOULD_CONNECT = ${JSON.stringify(snapshot.connect)};

export const SnapshotChart: Component = () => {
  let hostRef: HTMLDivElement | undefined;

  onMount(() => {
    if (!hostRef) return;
    for (const [name, geoJson] of Object.entries(FROZEN_MAPS)) {
      echarts.registerMap(name, geoJson as Parameters<typeof echarts.registerMap>[1]);
    }

    const slots: HTMLDivElement[] = [];
    const instances = FROZEN_CHARTS.map((opt) => {
      const slot = document.createElement('div');
      slot.style.width = '100%';
      slot.style.height = '400px';
      hostRef!.appendChild(slot);
      slots.push(slot);

      const chart = echarts.init(slot, undefined, { renderer: 'canvas' });
      chart.setOption(opt);
      if (SHOULD_CONNECT && FROZEN_CHARTS.length > 1) chart.group = 'snapshot';
      return chart;
    });

    if (SHOULD_CONNECT && instances.length > 1) {
      echarts.connect('snapshot');
    }

    const ro = new ResizeObserver(() => {
      for (const inst of instances) inst.resize();
    });
    ro.observe(hostRef);

    onCleanup(() => {
      ro.disconnect();
      if (SHOULD_CONNECT && instances.length > 1) echarts.disconnect('snapshot');
      for (const inst of instances) inst.dispose();
      for (const slot of slots) slot.remove();
    });
  });

  return (
    <div
      ref={hostRef}
      style={{
        display: 'grid',
        'grid-template-columns': FROZEN_CHARTS.length > 1 ? 'repeat(auto-fit, minmax(340px, 1fr))' : '1fr',
        gap: '16px',
        background: '${snapshot.backgroundColor}',
        padding: '16px',
        'border-radius': '12px',
      }}
    />
  );
};

export default SnapshotChart;
`;

  return {
    filename: `${snapshot.slug}.solid.tsx`,
    mimeType: 'text/typescript;charset=utf-8',
    content: code,
  };
}

function buildReactExport(snapshot: FrozenSnapshot): TextExportArtifact {
  const code = `${buildProvenanceComment(snapshot)}
import { useEffect, useRef } from 'react';
import * as echarts from 'echarts';

const FROZEN_CHARTS: echarts.EChartsOption[] = ${JSON.stringify(snapshot.charts, null, 2)} as echarts.EChartsOption[];
const FROZEN_MAPS: Record<string, unknown> = ${JSON.stringify(snapshot.maps, null, 2)};
const SHOULD_CONNECT = ${JSON.stringify(snapshot.connect)};

export function SnapshotChart() {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    for (const [name, geoJson] of Object.entries(FROZEN_MAPS)) {
      echarts.registerMap(name, geoJson as Parameters<typeof echarts.registerMap>[1]);
    }

    const slots: HTMLDivElement[] = [];
    const instances = FROZEN_CHARTS.map((opt) => {
      const slot = document.createElement('div');
      slot.style.width = '100%';
      slot.style.height = '400px';
      host.appendChild(slot);
      slots.push(slot);

      const chart = echarts.init(slot, undefined, { renderer: 'canvas' });
      chart.setOption(opt);
      if (SHOULD_CONNECT && FROZEN_CHARTS.length > 1) chart.group = 'snapshot';
      return chart;
    });

    if (SHOULD_CONNECT && instances.length > 1) {
      echarts.connect('snapshot');
    }

    const ro = new ResizeObserver(() => {
      for (const inst of instances) inst.resize();
    });
    ro.observe(host);

    return () => {
      ro.disconnect();
      if (SHOULD_CONNECT && instances.length > 1) echarts.disconnect('snapshot');
      for (const inst of instances) inst.dispose();
      for (const slot of slots) slot.remove();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      style={{
        display: 'grid',
        gridTemplateColumns: FROZEN_CHARTS.length > 1 ? 'repeat(auto-fit, minmax(340px, 1fr))' : '1fr',
        gap: '16px',
        background: '${snapshot.backgroundColor}',
        padding: '16px',
        borderRadius: '12px',
      }}
    />
  );
}

export default SnapshotChart;
`;

  return {
    filename: `${snapshot.slug}.react.tsx`,
    mimeType: 'text/typescript;charset=utf-8',
    content: code,
  };
}

function buildNextJsExport(snapshot: FrozenSnapshot): TextExportArtifact {
  const code = `'use client';

${buildProvenanceComment(snapshot)}
import { useEffect, useRef } from 'react';
/**
 * Client-side text and framework component snapshot generators (JSON, HTML5, SolidJS,
 * React/Preact, Astro, and Next.js) with XSS-safe inline script serialization (ADR 0003).
 *
 * @module
 */
import type { ECharts, EChartsOption } from 'echarts';

const FROZEN_CHARTS: EChartsOption[] = ${JSON.stringify(snapshot.charts, null, 2)} as EChartsOption[];
const FROZEN_MAPS: Record<string, unknown> = ${JSON.stringify(snapshot.maps, null, 2)};
const SHOULD_CONNECT = ${JSON.stringify(snapshot.connect)};

export function SnapshotChart() {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    let ro: ResizeObserver | undefined;
    const slots: HTMLDivElement[] = [];
    const instances: ECharts[] = [];

    void import('echarts').then((echarts) => {
      if (cancelled) return;
      for (const [name, geoJson] of Object.entries(FROZEN_MAPS)) {
        echarts.registerMap(name, geoJson as Parameters<typeof echarts.registerMap>[1]);
      }

      for (const opt of FROZEN_CHARTS) {
        const slot = document.createElement('div');
        slot.style.width = '100%';
        slot.style.height = '400px';
        host.appendChild(slot);
        slots.push(slot);

        const chart = echarts.init(slot, undefined, { renderer: 'canvas' });
        chart.setOption(opt);
        if (SHOULD_CONNECT && FROZEN_CHARTS.length > 1) chart.group = 'snapshot';
        instances.push(chart);
      }

      if (SHOULD_CONNECT && instances.length > 1) {
        echarts.connect('snapshot');
      }

      ro = new ResizeObserver(() => {
        for (const inst of instances) inst.resize();
      });
      ro.observe(host);
    });

    return () => {
      cancelled = true;
      ro?.disconnect();
      for (const inst of instances) inst.dispose();
      for (const slot of slots) slot.remove();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      style={{
        display: 'grid',
        gridTemplateColumns: FROZEN_CHARTS.length > 1 ? 'repeat(auto-fit, minmax(340px, 1fr))' : '1fr',
        gap: '16px',
        background: '${snapshot.backgroundColor}',
        padding: '16px',
        borderRadius: '12px',
      }}
    />
  );
}

export default SnapshotChart;
`;

  return {
    filename: `${snapshot.slug}.next.tsx`,
    mimeType: 'text/typescript;charset=utf-8',
    content: code,
  };
}

function buildAstroExport(snapshot: FrozenSnapshot): TextExportArtifact {
  const id = `jupyter-snapshot-${snapshot.slug.slice(0, 24)}`;
  const gridCols = snapshot.charts.length > 1 ? 'repeat(auto-fit, minmax(340px, 1fr))' : '1fr';
  const code = `---
// Static single-frame snapshot exported from jupyter-js (${snapshot.exportedAt})
// Requires \`echarts\` installed in your Astro project.
const containerId = ${JSON.stringify(id)};
---

<div
  id={containerId}
  style="display:grid;grid-template-columns:${gridCols};gap:16px;background:${snapshot.backgroundColor};padding:16px;border-radius:12px;"
></div>

<script>
${buildProvenanceComment(snapshot)}
  import * as echarts from 'echarts';

  const FROZEN_CHARTS = ${safeInlineJson(snapshot.charts)};
  const FROZEN_MAPS = ${safeInlineJson(snapshot.maps)};
  const SHOULD_CONNECT = ${JSON.stringify(snapshot.connect)};
  const host = document.getElementById(${JSON.stringify(id)});

  if (host) {
    for (const [name, geoJson] of Object.entries(FROZEN_MAPS)) {
      echarts.registerMap(name, geoJson as Parameters<typeof echarts.registerMap>[1]);
    }

    const instances = FROZEN_CHARTS.map((opt) => {
      const slot = document.createElement('div');
      slot.style.width = '100%';
      slot.style.height = '400px';
      host.appendChild(slot);
      const chart = echarts.init(slot, undefined, { renderer: 'canvas' });
      chart.setOption(opt as echarts.EChartsOption);
      if (SHOULD_CONNECT && FROZEN_CHARTS.length > 1) chart.group = 'snapshot';
      return chart;
    });

    if (SHOULD_CONNECT && instances.length > 1) {
      echarts.connect('snapshot');
    }

    const ro = new ResizeObserver(() => {
      for (const inst of instances) inst.resize();
    });
    ro.observe(host);
  }
</script>
`;

  return {
    filename: `${snapshot.slug}.astro`,
    mimeType: 'text/plain;charset=utf-8',
    content: code,
  };
}

/**
 * Generates a self-contained text or framework component export artifact from a {@link FrozenSnapshot}.
 *
 * @param snapshot - Frozen single-frame or multi-period snapshot.
 * @param format - Target text export format (`json`, `json-timeseries`, `html`, `html-animated`, `solid`, `react`, `astro`, `nextjs`).
 * @returns Downloadable / copyable {@link TextExportArtifact}.
 */
export function generateTextExport(
  snapshot: FrozenSnapshot,
  format: TextExportFormat,
): TextExportArtifact {
  switch (format) {
    case 'json':
    case 'json-timeseries':
      return buildJsonExport(snapshot);
    case 'html':
    case 'html-animated':
      return buildHtmlExport(snapshot);
    case 'solid':
      return buildSolidExport(snapshot);
    case 'react':
      return buildReactExport(snapshot);
    case 'astro':
      return buildAstroExport(snapshot);
    case 'nextjs':
      return buildNextJsExport(snapshot);
  }
}

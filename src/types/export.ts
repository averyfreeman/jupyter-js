/**
 * Type contracts and format catalog for client-side static and animated snapshot exports.
 *
 * @module
 */
import type { ParamValues } from './params';
import type { ChartPayload, EChartsOptionRecord } from './sandbox';
import type { ThemeMode } from '../lib/theme';

/** Text- and code-based snapshot export target identifiers. */
export type TextExportFormat =
  | 'json'
  | 'json-timeseries'
  | 'html'
  | 'html-animated'
  | 'solid'
  | 'react'
  | 'astro'
  | 'nextjs';

/** Image, vector, and video snapshot export target identifiers. */
export type VisualExportFormat = 'png' | 'webp' | 'svg' | 'webm';

/** Union of all supported client-side export formats. */
export type ExportFormat = TextExportFormat | VisualExportFormat;

/** Descriptor describing a single export format option in `ExportBar`. */
export interface ExportFormatMeta {
  /** Format identifier. */
  id: ExportFormat;
  /** Display label shown in the Export Snapshot dropdown. */
  label: string;
  /** UI optgroup category (`'animated'`, `'standalone'`, or `'framework'`). */
  group: 'animated' | 'standalone' | 'framework';
  /** Default file extension without leading dot. */
  extension: string;
  /** MIME type used when constructing downloadable `Blob`s. */
  mimeType: string;
  /** Whether the generated artifact can be copied to the clipboard as text. */
  copyable: boolean;
  /** When `true`, only shown for visualizations containing a multi-period `timeline`. */
  requiresTimeline?: boolean;
}

/** Ordered catalog of all static and animated export targets offered in `ExportBar`. */
export const EXPORT_FORMATS: ExportFormatMeta[] = [
  {
    id: 'html-animated',
    label: 'Animated HTML5 (.html)',
    group: 'animated',
    extension: 'html',
    mimeType: 'text/html;charset=utf-8',
    copyable: true,
    requiresTimeline: true,
  },
  {
    id: 'webm',
    label: 'Animated WebM Video (.webm)',
    group: 'animated',
    extension: 'webm',
    mimeType: 'video/webm',
    copyable: false,
    requiresTimeline: true,
  },
  {
    id: 'json-timeseries',
    label: 'Multi-Period JSON (.json)',
    group: 'animated',
    extension: 'json',
    mimeType: 'application/json;charset=utf-8',
    copyable: true,
    requiresTimeline: true,
  },
  {
    id: 'png',
    label: 'PNG Image (2x)',
    group: 'standalone',
    extension: 'png',
    mimeType: 'image/png',
    copyable: false,
  },
  {
    id: 'webp',
    label: 'WebP Image',
    group: 'standalone',
    extension: 'webp',
    mimeType: 'image/webp',
    copyable: false,
  },
  {
    id: 'svg',
    label: 'SVG Vector',
    group: 'standalone',
    extension: 'svg',
    mimeType: 'image/svg+xml',
    copyable: true,
  },
  {
    id: 'html',
    label: 'Standalone HTML5 (.html)',
    group: 'standalone',
    extension: 'html',
    mimeType: 'text/html;charset=utf-8',
    copyable: true,
  },
  {
    id: 'json',
    label: 'JSON Snapshot (.json)',
    group: 'framework',
    extension: 'json',
    mimeType: 'application/json;charset=utf-8',
    copyable: true,
  },
  {
    id: 'solid',
    label: 'SolidJS Component (.tsx)',
    group: 'framework',
    extension: 'tsx',
    mimeType: 'text/typescript;charset=utf-8',
    copyable: true,
  },
  {
    id: 'react',
    label: 'React / Preact Component (.tsx)',
    group: 'framework',
    extension: 'tsx',
    mimeType: 'text/typescript;charset=utf-8',
    copyable: true,
  },
  {
    id: 'astro',
    label: 'Astro Component (.astro)',
    group: 'framework',
    extension: 'astro',
    mimeType: 'text/plain;charset=utf-8',
    copyable: true,
  },
  {
    id: 'nextjs',
    label: 'Next.js Client Component (.tsx)',
    group: 'framework',
    extension: 'tsx',
    mimeType: 'text/typescript;charset=utf-8',
    copyable: true,
  },
];

/** Self-contained, deterministic snapshot representation consumed by all exporters. */
export interface FrozenSnapshot {
  /** Snapshot JSON schema version (currently `1`). */
  schemaVersion: 1;
  /** ISO-8601 UTC timestamp recording when the snapshot was frozen. */
  exportedAt: string;
  /** Human-readable chart title extracted from the active option or fallback. */
  title: string;
  /** Filename-safe slug derived from `title`. */
  slug: string;
  /** Active Ocean Sunset theme mode (`'dark'` or `'light'`) baked into the snapshot. */
  themeMode: ThemeMode;
  /** Canvas background hex color matching `themeMode`. */
  backgroundColor: string;
  /** Snapshot of `ParamValues` active when the frame was frozen. */
  params: ParamValues;
  /** Original Notebook Cell TypeScript source preserved for reproducibility and re-import. */
  code: string;
  /** One or more theme-decorated ECharts option objects ready to render. */
  charts: EChartsOptionRecord[];
  /** Whether multi-chart snapshots should link panels via `echarts.connect()`. */
  connect: boolean;
  /** Referenced GeoJSON maps (built-in or custom) bundled alongside `charts`. */
  maps: Record<string, unknown>;
  /** `true` when multi-period `timeline` frames were preserved rather than collapsed. */
  animated: boolean;
}

/** Input parameters accepted by `freezeSnapshot()`. */
export interface FreezeInput {
  /** Active chart payload from the sandbox runtime. */
  payload: ChartPayload;
  /** Current theme mode used to bake legible text/axis defaults. */
  themeMode: ThemeMode;
  /** Current parameter values stored as provenance. */
  params: ParamValues;
  /** Active Notebook Cell source stored as provenance. */
  code: string;
  /** Optional explicit title override. */
  title?: string;
  /** Active `timeline` frame index to freeze when `preserveTimeline` is `false`. */
  activeTimelineIndex?: number;
  /** When `true`, keeps `baseOption.timeline` + all `options[]` periods with `autoPlay: true`. */
  preserveTimeline?: boolean;
  /** Optional deterministic ISO-8601 timestamp override (used in tests). */
  exportedAt?: string;
}

/** Textual export artifact ready for file download or clipboard copy. */
export interface TextExportArtifact {
  /** Suggested download filename including extension. */
  filename: string;
  /** Content MIME type. */
  mimeType: string;
  /** Serialized UTF-8 text content. */
  content: string;
}

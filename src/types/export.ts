import type { ParamValues } from './params';
import type { ChartPayload, EChartsOptionRecord } from './sandbox';
import type { ThemeMode } from '../lib/theme';

export type TextExportFormat =
  | 'json'
  | 'json-timeseries'
  | 'html'
  | 'html-animated'
  | 'solid'
  | 'react'
  | 'astro'
  | 'nextjs';

export type VisualExportFormat = 'png' | 'webp' | 'svg' | 'webm';

export type ExportFormat = TextExportFormat | VisualExportFormat;

export interface ExportFormatMeta {
  id: ExportFormat;
  label: string;
  group: 'animated' | 'standalone' | 'framework';
  extension: string;
  mimeType: string;
  copyable: boolean;
  requiresTimeline?: boolean;
}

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

export interface FrozenSnapshot {
  schemaVersion: 1;
  exportedAt: string;
  title: string;
  slug: string;
  themeMode: ThemeMode;
  backgroundColor: string;
  params: ParamValues;
  code: string;
  charts: EChartsOptionRecord[];
  connect: boolean;
  maps: Record<string, unknown>;
  animated: boolean;
}

export interface FreezeInput {
  payload: ChartPayload;
  themeMode: ThemeMode;
  params: ParamValues;
  code: string;
  title?: string;
  activeTimelineIndex?: number;
  preserveTimeline?: boolean;
  exportedAt?: string;
}

export interface TextExportArtifact {
  filename: string;
  mimeType: string;
  content: string;
}

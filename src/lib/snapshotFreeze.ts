import type { EChartsOptionRecord } from '../types/sandbox';
import type { FreezeInput, FrozenSnapshot } from '../types/export';
import { applyChartThemeDefaults } from '../components/EChartCanvas';
import {
  WORLD_REGIONS_GEOJSON,
  WORLD_REGIONS_MAP_NAME,
} from '../data/worldRegionsGeoJson';
import { USA_GEOJSON, USA_MAP_NAME } from '../data/usaRegionsGeoJson';

export function slugifyFilename(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'jupyter-js-snapshot';
}

export function readTimelineCurrentIndex(option: EChartsOptionRecord): number {
  const base = option.baseOption;
  if (!base || typeof base !== 'object' || Array.isArray(base)) return 0;
  const tl = (base as Record<string, unknown>).timeline;
  if (tl && typeof tl === 'object' && !Array.isArray(tl)) {
    const idx = (tl as { currentIndex?: unknown }).currentIndex;
    if (typeof idx === 'number' && Number.isFinite(idx) && idx >= 0) {
      return Math.floor(idx);
    }
  }
  return 0;
}

export function collapseTimelineFrame(
  option: EChartsOptionRecord,
  activeIndex?: number,
): EChartsOptionRecord {
  const base = option.baseOption;
  const frames = option.options;
  if (
    !base ||
    typeof base !== 'object' ||
    Array.isArray(base) ||
    !Array.isArray(frames) ||
    frames.length === 0
  ) {
    return option;
  }

  const resolvedIndex = activeIndex ?? readTimelineCurrentIndex(option);
  const clampedIndex = Math.max(0, Math.min(frames.length - 1, Math.floor(resolvedIndex)));
  const frame = frames[clampedIndex];
  const baseRecord = { ...(base as EChartsOptionRecord) };
  delete baseRecord.timeline;

  if (!frame || typeof frame !== 'object' || Array.isArray(frame)) {
    return baseRecord;
  }

  const frameRecord = frame as EChartsOptionRecord;
  const merged: EChartsOptionRecord = {
    ...baseRecord,
    ...frameRecord,
  };

  if (Array.isArray(baseRecord.series) && Array.isArray(frameRecord.series)) {
    merged.series = frameRecord.series.map((frameSeries, idx) => {
      const baseSeries = (baseRecord.series as unknown[])[idx];
      if (
        baseSeries &&
        typeof baseSeries === 'object' &&
        frameSeries &&
        typeof frameSeries === 'object'
      ) {
        return {
          ...(baseSeries as Record<string, unknown>),
          ...(frameSeries as Record<string, unknown>),
        };
      }
      return frameSeries;
    });
  }

  return merged;
}

function collectReferencedMapNames(options: EChartsOptionRecord[]): Set<string> {
  const names = new Set<string>();
  const inspect = (obj: unknown): void => {
    if (!obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) {
      for (const item of obj) inspect(item);
      return;
    }
    const rec = obj as Record<string, unknown>;
    if (rec.geo && typeof rec.geo === 'object') {
      const geos = Array.isArray(rec.geo) ? rec.geo : [rec.geo];
      for (const g of geos) {
        if (g && typeof g === 'object' && typeof (g as { map?: unknown }).map === 'string') {
          names.add((g as { map: string }).map);
        }
      }
    }
    if (typeof rec.map === 'string' && rec.type === 'map') {
      names.add(rec.map);
    }
  };

  for (const opt of options) inspect(opt);
  return names;
}

function extractTitle(charts: EChartsOptionRecord[], fallback?: string): string {
  for (const chart of charts) {
    const t = chart.title;
    if (Array.isArray(t)) {
      for (const item of t) {
        if (
          item &&
          typeof item === 'object' &&
          typeof (item as { text?: unknown }).text === 'string' &&
          (item as { text: string }).text.trim()
        ) {
          return (item as { text: string }).text.trim();
        }
      }
    } else if (
      t &&
      typeof t === 'object' &&
      typeof (t as { text?: unknown }).text === 'string' &&
      (t as { text: string }).text.trim()
    ) {
      return (t as { text: string }).text.trim();
    }
  }
  return fallback || 'jupyter-js Snapshot';
}

export function freezeSnapshot(input: FreezeInput): FrozenSnapshot {
  const rawCharts =
    input.payload.kind === 'multi'
      ? input.payload.charts
      : [input.payload.option];

  const charts = rawCharts.map((opt) => {
    const collapsed = collapseTimelineFrame(opt, input.activeTimelineIndex);
    return applyChartThemeDefaults(collapsed, input.themeMode);
  });

  const referencedMaps = collectReferencedMapNames(charts);
  const maps: Record<string, unknown> = {};

  for (const mapName of referencedMaps) {
    if (input.payload.maps && mapName in input.payload.maps) {
      maps[mapName] = input.payload.maps[mapName];
    } else if (mapName === WORLD_REGIONS_MAP_NAME) {
      maps[mapName] = WORLD_REGIONS_GEOJSON;
    } else if (mapName === USA_MAP_NAME) {
      maps[mapName] = USA_GEOJSON;
    }
  }

  const title = extractTitle(charts, input.title);

  return {
    schemaVersion: 1,
    exportedAt: input.exportedAt ?? new Date().toISOString(),
    title,
    slug: slugifyFilename(title),
    themeMode: input.themeMode,
    backgroundColor: input.themeMode === 'dark' ? '#0a2236' : '#fdfaf2',
    params: { ...input.params },
    code: input.code,
    charts,
    connect: input.payload.kind === 'multi' && input.payload.connect,
    maps,
  };
}

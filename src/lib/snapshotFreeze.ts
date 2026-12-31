/**
 * Deterministic snapshot freezing utilities that collapse (or preserve) `timeline` charts,
 * apply theme defaults, and bundle only referenced GeoJSON maps (ADR 0003).
 *
 * @module
 */
import type { EChartsOptionRecord } from '../types/sandbox';
import type { FreezeInput, FrozenSnapshot } from '../types/export';
import { applyChartThemeDefaults } from '../components/EChartCanvas';
import {
  WORLD_REGIONS_GEOJSON,
  WORLD_REGIONS_MAP_NAME,
} from '../data/worldRegionsGeoJson';
import { USA_GEOJSON, USA_MAP_NAME } from '../data/usaRegionsGeoJson';

/**
 * Converts a chart title into a lowercase ASCII filename slug.
 *
 * @param raw - Raw chart title string.
 * @returns Hyphenated filename slug, or `'jupyter-js-snapshot'` if empty.
 */
export function slugifyFilename(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'jupyter-js-snapshot';
}

/**
 * Reads `baseOption.timeline.currentIndex` from an ECharts option object, defaulting to `0`.
 *
 * @param option - Raw ECharts option object.
 * @returns Non-negative integer frame index.
 */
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

/**
 * Collapses an ECharts `baseOption` + `options[]` timeline specification into a single static
 * frame option at `activeIndex`, merging matching series entries and removing `timeline`.
 *
 * @param option - Raw ECharts option object.
 * @param activeIndex - Optional frame index override; defaults to `baseOption.timeline.currentIndex`.
 * @returns Single-frame ECharts option object.
 */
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
    if (rec.baseOption && typeof rec.baseOption === 'object') {
      inspect(rec.baseOption);
    }
    if (Array.isArray(rec.options)) {
      for (const frame of rec.options) inspect(frame);
    }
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
  const fromObj = (obj: Record<string, unknown>): string | null => {
    const t = obj.title;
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
    return null;
  };

  for (const chart of charts) {
    const direct = fromObj(chart);
    if (direct) return direct;
    if (Array.isArray(chart.options) && chart.options[0] && typeof chart.options[0] === 'object') {
      const frameTitle = fromObj(chart.options[0] as Record<string, unknown>);
      if (frameTitle) return frameTitle;
    }
    if (chart.baseOption && typeof chart.baseOption === 'object') {
      const baseTitle = fromObj(chart.baseOption as Record<string, unknown>);
      if (baseTitle) return baseTitle;
    }
  }
  return fallback || 'jupyter-js Snapshot';
}

function enableTimelineAutoPlay(option: EChartsOptionRecord): EChartsOptionRecord {
  const base = option.baseOption;
  if (!base || typeof base !== 'object' || Array.isArray(base)) return option;
  const baseRec = base as Record<string, unknown>;
  const tl = baseRec.timeline;
  if (!tl || typeof tl !== 'object' || Array.isArray(tl)) return option;
  return {
    ...option,
    baseOption: {
      ...baseRec,
      timeline: {
        ...(tl as Record<string, unknown>),
        autoPlay: true,
      },
    },
  };
}

/**
 * Produces a self-contained {@link FrozenSnapshot} from the active chart payload, theme mode,
 * parameter values, and Notebook Cell source, bundling only referenced GeoJSON maps.
 *
 * @param input - Snapshot freezing options (`preserveTimeline: true` retains all periods with `autoPlay: true`).
 * @returns Deterministic {@link FrozenSnapshot} consumed by text and visual exporters.
 */
export function freezeSnapshot(input: FreezeInput): FrozenSnapshot {
  const rawCharts =
    input.payload.kind === 'multi'
      ? input.payload.charts
      : [input.payload.option];

  const preserveTimeline = Boolean(input.preserveTimeline);

  const charts = rawCharts.map((opt) => {
    const prepared = preserveTimeline
      ? enableTimelineAutoPlay(opt)
      : collapseTimelineFrame(opt, input.activeTimelineIndex);
    return applyChartThemeDefaults(prepared, input.themeMode);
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
    animated: preserveTimeline,
  };
}

/**
 * Persistent Apache ECharts 6 canvas host with built-in and dynamic GeoJSON map
 * registration, `renderKey`-driven `notMerge` policy, timeline playback, and render error capture.
 *
 * @module
 */
import { createEffect, onCleanup, onMount, Show, type Component } from 'solid-js';
import * as echarts from 'echarts';
import type {
  ChartPayload,
  EChartsOptionRecord,
  SandboxErrorKind,
} from '../types/sandbox';
import type { ThemeMode } from '../lib/theme';
import type { ChartCaptureHandle } from '../lib/visualExporter';
import {
  WORLD_REGIONS_GEOJSON,
  WORLD_REGIONS_MAP_NAME,
} from '../data/worldRegionsGeoJson';
import { USA_GEOJSON, USA_MAP_NAME } from '../data/usaRegionsGeoJson';

let builtInMapsRegistered = false;

/**
 * Registers the bundled offline GeoJSON maps (`'world-regions'`, `'usa'`, `'USA'`, `'US'`)
 * with Apache ECharts once per process.
 */
export function ensureBuiltInMapsRegistered(): void {
  if (builtInMapsRegistered) return;
  echarts.registerMap(
    WORLD_REGIONS_MAP_NAME,
    WORLD_REGIONS_GEOJSON as unknown as Parameters<typeof echarts.registerMap>[1],
  );
  const usaGeo = USA_GEOJSON as unknown as Parameters<typeof echarts.registerMap>[1];
  echarts.registerMap(USA_MAP_NAME, usaGeo);
  echarts.registerMap('USA', usaGeo);
  echarts.registerMap('US', usaGeo);
  builtInMapsRegistered = true;
}

/**
 * Checks whether an arbitrary payload value is a valid GeoJSON `FeatureCollection`
 * (with non-empty `features`) or inline `<svg>` string accepted by `echarts.registerMap()`.
 *
 * @param input - Candidate map payload from a Notebook Cell's `maps` object.
 * @returns `true` if `input` is structurally valid for ECharts map registration.
 */
export function isValidGeoJson(input: unknown): boolean {
  if (typeof input === 'string') {
    return input.trim().startsWith('<svg');
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return false;
  }
  const rec = input as Record<string, unknown>;
  if (rec.type === 'FeatureCollection') {
    return Array.isArray(rec.features) && rec.features.length > 0;
  }
  return Array.isArray(rec.features) && rec.features.length > 0;
}

/**
 * Validates and registers (or re-registers) custom GeoJSON maps returned on `payload.maps`.
 *
 * @param maps - Record mapping custom ECharts map names to GeoJSON `FeatureCollection`s.
 * @throws Error if any entry fails {@link isValidGeoJson} validation.
 */
export function registerDynamicMaps(maps?: Record<string, unknown>): void {
  if (!maps) return;
  for (const [name, geoJson] of Object.entries(maps)) {
    if (!name.trim()) continue;
    if (!isValidGeoJson(geoJson)) {
      throw new Error(
        `Invalid GeoJSON provided for dynamic map "${name}". Expected a FeatureCollection with non-empty features.`,
      );
    }
    echarts.registerMap(
      name,
      geoJson as Parameters<typeof echarts.registerMap>[1],
    );
  }
}

function collectReferencedMapNames(option: EChartsOptionRecord): string[] {
  const names = new Set<string>();
  const inspect = (obj: unknown): void => {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return;
    const rec = obj as Record<string, unknown>;
    const geoList = Array.isArray(rec.geo) ? rec.geo : rec.geo ? [rec.geo] : [];
    for (const g of geoList) {
      if (g && typeof g === 'object' && 'map' in g && typeof (g as { map?: unknown }).map === 'string') {
        const m = (g as { map: string }).map.trim();
        if (m) names.add(m);
      }
    }
    const seriesList = Array.isArray(rec.series) ? rec.series : rec.series ? [rec.series] : [];
    for (const s of seriesList) {
      if (s && typeof s === 'object' && 'map' in s && typeof (s as { map?: unknown }).map === 'string') {
        const m = (s as { map: string }).map.trim();
        if (m) names.add(m);
      }
    }
  };
  inspect(option);
  inspect(option.baseOption);
  if (Array.isArray(option.options)) {
    for (const frame of option.options) inspect(frame);
  }
  return Array.from(names);
}

function assertRegisteredMaps(option: EChartsOptionRecord): void {
  for (const name of collectReferencedMapNames(option)) {
    if (!echarts.getMap(name)) {
      throw new Error(
        `Map "${name}" is not registered. Use built-in 'world-regions' or 'usa', or return { option, maps: { '${name}': geoJsonFeatureCollection } }.`,
      );
    }
  }
}

/**
 * Determines whether `chart.setOption()` must pass `notMerge: true` (clean slate) versus
 * `notMerge: false` (incremental 60fps parameter update on unchanged code and topology).
 *
 * @param opts - Flags indicating topology, theme, or `renderKey` transitions.
 * @returns `true` if ECharts should replace prior option state cleanly.
 */
export function shouldUseNotMerge(opts: {
  /** Chart structure, chart count, or referenced map names changed. */
  topologyChanged: boolean;
  /** Light/dark Ocean Sunset theme changed. */
  themeChanged: boolean;
  /** Cell source, loaded dataset signature, or explicit Run reset nonce changed. */
  renderKeyChanged: boolean;
}): boolean {
  return opts.topologyChanged || opts.themeChanged || opts.renderKeyChanged;
}

/**
 * Decorates an ECharts option (recursively across `baseOption` and `options[]`) with
 * legible Ocean Sunset light/dark text, axis, gridline, and pie-label defaults without
 * overriding explicit author styles.
 *
 * @param option - Raw ECharts option object.
 * @param themeMode - Active `'dark'` or `'light'` mode.
 * @returns Theme-decorated ECharts option object.
 */
export function applyChartThemeDefaults(
  option: EChartsOptionRecord,
  themeMode: ThemeMode,
): EChartsOptionRecord {
  const isDark = themeMode === 'dark';
  const primaryText = isDark ? '#f5ecd8' : '#062840';
  const mutedText = isDark ? '#c5d3de' : '#355670';
  const gridLine = isDark ? 'rgba(239, 210, 141, 0.14)' : 'rgba(0, 71, 119, 0.14)';
  const surfaceBg = isDark ? '#0a2236' : '#fdfaf2';
  const textOutline = isDark ? '#04111d' : 'transparent';
  const textOutlineWidth = isDark ? 1.5 : 0;

  const decorateSeries = (series: unknown): unknown => {
    if (!series) return series;
    const list = Array.isArray(series) ? series : [series];
    const mapped = list.map((item) => {
      if (!item || typeof item !== 'object') return item;
      const rec = item as Record<string, unknown>;
      const existingLabel =
        rec.label && typeof rec.label === 'object'
          ? (rec.label as Record<string, unknown>)
          : undefined;
      const existingItemStyle =
        rec.itemStyle && typeof rec.itemStyle === 'object'
          ? (rec.itemStyle as Record<string, unknown>)
          : undefined;

      const nextSeries: Record<string, unknown> = {
        ...rec,
        ...(existingLabel || rec.type === 'pie'
          ? {
              label: {
                color: primaryText,
                fontFamily: 'system-ui, -apple-system, sans-serif',
                textBorderColor: textOutline,
                textBorderWidth: textOutlineWidth,
                ...existingLabel,
              },
            }
          : {}),
      };

      if (rec.type === 'pie') {
        nextSeries.itemStyle = {
          borderColor: surfaceBg,
          ...existingItemStyle,
        };
      }

      return nextSeries;
    });
    return Array.isArray(series) ? mapped : mapped[0];
  };

  const decorateAxis = (axis: unknown): unknown => {
    if (!axis || typeof axis !== 'object') return axis;
    if (Array.isArray(axis)) return axis.map(decorateAxis);
    const rec = axis as Record<string, unknown>;
    return {
      ...rec,
      axisLabel: { color: mutedText, ...(rec.axisLabel as Record<string, unknown> | undefined) },
      axisLine: {
        lineStyle: { color: gridLine },
        ...(rec.axisLine as Record<string, unknown> | undefined),
      },
      splitLine: {
        lineStyle: { color: gridLine },
        ...(rec.splitLine as Record<string, unknown> | undefined),
      },
    };
  };

  const next: EChartsOptionRecord = {
    textStyle: {
      color: primaryText,
      fontFamily: 'system-ui, -apple-system, sans-serif',
    },
    ...option,
  };

  if (next.title && typeof next.title === 'object' && !Array.isArray(next.title)) {
    const t = next.title as Record<string, unknown>;
    next.title = {
      ...t,
      textStyle: {
        color: primaryText,
        fontSize: 14,
        textBorderColor: textOutline,
        textBorderWidth: textOutlineWidth,
        ...(t.textStyle as Record<string, unknown> | undefined),
      },
      subtextStyle: { color: mutedText, fontSize: 11, ...(t.subtextStyle as Record<string, unknown> | undefined) },
    };
  }

  if (next.legend && typeof next.legend === 'object' && !Array.isArray(next.legend)) {
    const l = next.legend as Record<string, unknown>;
    next.legend = {
      ...l,
      textStyle: { color: mutedText, fontSize: 11, ...(l.textStyle as Record<string, unknown> | undefined) },
    };
  }

  if (next.xAxis) next.xAxis = decorateAxis(next.xAxis);
  if (next.yAxis) next.yAxis = decorateAxis(next.yAxis);
  if (next.series) next.series = decorateSeries(next.series);

  if (next.baseOption && typeof next.baseOption === 'object') {
    next.baseOption = applyChartThemeDefaults(
      next.baseOption as EChartsOptionRecord,
      themeMode,
    );
  }
  if (Array.isArray(next.options)) {
    next.options = next.options.map((sub) =>
      sub && typeof sub === 'object'
        ? applyChartThemeDefaults(sub as EChartsOptionRecord, themeMode)
        : sub,
    );
  }

  return next;
}

/**
 * Computes a topology key describing single vs. multi-chart count, timeline presence,
 * and referenced map names to detect structural chart transitions.
 *
 * @param payload - Normalized {@link ChartPayload}.
 * @returns Stable topology string key.
 */
export function getChartTopologyKey(payload: ChartPayload): string {
  if (payload.kind === 'multi') {
    return `multi:${payload.charts.length}:${payload.connect ? 'linked' : 'free'}`;
  }
  const hasTimeline =
    typeof payload.option.baseOption === 'object' &&
    payload.option.baseOption !== null;
  const mapNames = collectReferencedMapNames(payload.option);
  return `single:${hasTimeline ? 'timeline' : 'std'}:${mapNames.join(',') || 'xy'}`;
}

/** Synchronized ECharts `timeline` playback status reported to the Visualization header. */
export interface TimelineStatus {
  /** `true` when the active chart contains a multi-frame `baseOption.timeline`. */
  hasTimeline: boolean;
  /** `true` while timeline auto-playback is actively advancing. */
  playing: boolean;
  /** Zero-based index of the currently displayed period. */
  index: number;
  /** Total number of periods in the timeline. */
  total: number;
  /** Formatted label for the current period (e.g. `'1994'`). */
  label: string;
}

/**
 * Inspects a {@link ChartPayload} for an ECharts `baseOption.timeline` + `options[]` definition
 * and extracts its period labels, initial index, and `autoPlay` flag.
 *
 * @param payload - Active chart payload, or `null`.
 * @returns Timeline metadata summary.
 */
export function extractTimelineInfo(payload: ChartPayload | null): {
  hasTimeline: boolean;
  labels: string[];
  initialIndex: number;
  autoPlay: boolean;
} {
  if (!payload) return { hasTimeline: false, labels: [], initialIndex: 0, autoPlay: false };
  const opts = payload.kind === 'multi' ? payload.charts : [payload.option];
  for (const opt of opts) {
    const base = opt.baseOption;
    const frames = opt.options;
    if (base && typeof base === 'object' && !Array.isArray(base) && Array.isArray(frames) && frames.length > 1) {
      const tl = (base as Record<string, unknown>).timeline;
      if (tl && typeof tl === 'object' && !Array.isArray(tl)) {
        const tlRec = tl as { data?: unknown[]; currentIndex?: unknown; autoPlay?: unknown };
        const labels = Array.isArray(tlRec.data)
          ? tlRec.data.map((d) =>
              typeof d === 'object' && d !== null && 'value' in d
                ? String((d as { value: unknown }).value)
                : String(d),
            )
          : frames.map((_, i) => String(i + 1));
        const rawIdx = typeof tlRec.currentIndex === 'number' && Number.isFinite(tlRec.currentIndex)
          ? Math.floor(tlRec.currentIndex)
          : 0;
        return {
          hasTimeline: true,
          labels,
          initialIndex: Math.max(0, Math.min(frames.length - 1, rawIdx)),
          autoPlay: Boolean(tlRec.autoPlay),
        };
      }
    }
  }
  return { hasTimeline: false, labels: [], initialIndex: 0, autoPlay: false };
}

/** Props accepted by {@link EChartCanvas}. */
export interface EChartCanvasProps {
  /** Normalized chart payload to render, or `null` for Blank Canvas. */
  payload: ChartPayload | null;
  /** Active Ocean Sunset color mode. */
  themeMode: ThemeMode;
  /** Canonical render identity key from `executionController` driving `notMerge`. */
  renderKey?: string;
  /** Active sandbox or render error banner to show above the canvas. */
  error?: { kind: SandboxErrorKind; message: string } | null;
  /** Registers the imperative {@link ChartCaptureHandle} on mount. */
  onCaptureReady?: (handle: ChartCaptureHandle) => void;
  /** Reports synchronized timeline playback and frame index updates. */
  onTimelineStatusChange?: (status: TimelineStatus) => void;
  /** Reports ECharts map registration or `setOption()` exceptions (or `null` when healthy). */
  onRenderError?: (message: string | null) => void;
}

/** SolidJS host component managing persistent Apache ECharts 6 canvas instances. */
export const EChartCanvas: Component<EChartCanvasProps> = (props) => {
  let containerRef: HTMLDivElement | undefined;
  let instances: echarts.ECharts[] = [];
  let slotElements: HTMLDivElement[] = [];
  let resizeObserver: ResizeObserver | undefined;
  let lastTopologyKey: string | null = null;
  let lastThemeMode: ThemeMode | null = null;
  let lastRenderKey: string | null = null;
  let activeTimelineIndex = 0;
  let timelinePlaying = false;
  let timelineLabels: string[] = [];
  let hasTimeline = false;
  const groupId = `nb-group-${Math.random().toString(36).slice(2, 8)}`;

  function emitTimelineStatus(): void {
    props.onTimelineStatusChange?.({
      hasTimeline,
      playing: timelinePlaying,
      index: activeTimelineIndex,
      total: timelineLabels.length,
      label: timelineLabels[activeTimelineIndex] ?? '',
    });
  }

  function disposeInstances(): void {
    try {
      echarts.disconnect(groupId);
    } catch {
      // ignore
    }
    for (const inst of instances) {
      inst.dispose();
    }
    instances = [];
    for (const el of slotElements) {
      el.remove();
    }
    slotElements = [];
  }

  function ensureChartCount(count: number, connect: boolean): void {
    if (!containerRef) return;
    if (instances.length === count) {
      if (connect && count > 1) {
        for (const inst of instances) inst.group = groupId;
        echarts.connect(groupId);
      } else {
        echarts.disconnect(groupId);
      }
      return;
    }

    disposeInstances();
    ensureBuiltInMapsRegistered();

    containerRef.className =
      count > 1
        ? 'grid grid-cols-1 lg:grid-cols-2 gap-4 w-full min-w-[320px]'
        : 'w-full min-w-[320px]';

    for (let i = 0; i < count; i++) {
      const slot = document.createElement('div');
      slot.className = 'w-full h-[380px] min-w-[300px]';
      containerRef.appendChild(slot);
      slotElements.push(slot);

      const chart = echarts.init(slot, undefined, { renderer: 'canvas' });
      chart.on('timelinechanged', (params: unknown) => {
        if (
          params &&
          typeof params === 'object' &&
          'currentIndex' in params &&
          typeof (params as { currentIndex?: unknown }).currentIndex === 'number'
        ) {
          activeTimelineIndex = (params as { currentIndex: number }).currentIndex;
          emitTimelineStatus();
        }
      });
      chart.on('timelineplaychanged', (params: unknown) => {
        if (
          params &&
          typeof params === 'object' &&
          'playState' in params &&
          typeof (params as { playState?: unknown }).playState === 'boolean'
        ) {
          timelinePlaying = (params as { playState: boolean }).playState;
          emitTimelineStatus();
        }
      });
      if (connect && count > 1) {
        chart.group = groupId;
      }
      instances.push(chart);
    }

    if (connect && count > 1) {
      echarts.connect(groupId);
    }
  }

  onMount(() => {
    ensureBuiltInMapsRegistered();
    props.onCaptureReady?.({
      getActiveTimelineIndex: () => activeTimelineIndex,
      getChartDataUrls: (backgroundColor: string) =>
        instances.map((inst) =>
          inst.getDataURL({
            type: 'png',
            pixelRatio: 2,
            backgroundColor,
          }),
        ),
      toggleTimelinePlay: () => {
        if (!hasTimeline) return;
        const nextPlay = !timelinePlaying;
        timelinePlaying = nextPlay;
        for (const inst of instances) {
          inst.dispatchAction({
            type: 'timelinePlayChange',
            playState: nextPlay,
          });
        }
        emitTimelineStatus();
      },
      captureTimelineFrames: async (backgroundColor: string) => {
        if (!hasTimeline || timelineLabels.length === 0) {
          return [
            instances.map((inst) =>
              inst.getDataURL({ type: 'png', pixelRatio: 1.5, backgroundColor }),
            ),
          ];
        }

        const wasPlaying = timelinePlaying;
        const originalIndex = activeTimelineIndex;
        if (wasPlaying) {
          timelinePlaying = false;
          for (const inst of instances) {
            inst.dispatchAction({ type: 'timelinePlayChange', playState: false });
          }
        }

        const waitPaint = () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          );

        const captured: string[][] = [];
        for (let i = 0; i < timelineLabels.length; i++) {
          for (const inst of instances) {
            inst.dispatchAction({ type: 'timelineChange', currentIndex: i });
          }
          await waitPaint();
          captured.push(
            instances.map((inst) =>
              inst.getDataURL({ type: 'png', pixelRatio: 1.5, backgroundColor }),
            ),
          );
        }

        for (const inst of instances) {
          inst.dispatchAction({ type: 'timelineChange', currentIndex: originalIndex });
        }
        activeTimelineIndex = originalIndex;
        if (wasPlaying) {
          timelinePlaying = true;
          for (const inst of instances) {
            inst.dispatchAction({ type: 'timelinePlayChange', playState: true });
          }
        }
        emitTimelineStatus();
        return captured;
      },
    });
    if (containerRef && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        for (const inst of instances) {
          inst.resize();
        }
      });
      resizeObserver.observe(containerRef);
    }
  });

  createEffect(() => {
    const payload = props.payload;
    const mode = props.themeMode;
    const renderKey = props.renderKey ?? '';
    if (!containerRef) return;

    if (!payload) {
      disposeInstances();
      lastTopologyKey = null;
      lastRenderKey = null;
      hasTimeline = false;
      timelinePlaying = false;
      timelineLabels = [];
      activeTimelineIndex = 0;
      emitTimelineStatus();
      props.onRenderError?.(null);
      return;
    }

    try {
      ensureBuiltInMapsRegistered();
      registerDynamicMaps(payload.maps);

      const tlInfo = extractTimelineInfo(payload);
      hasTimeline = tlInfo.hasTimeline;
      timelineLabels = tlInfo.labels;
      activeTimelineIndex = tlInfo.initialIndex;
      timelinePlaying = tlInfo.autoPlay;
      emitTimelineStatus();

      const topologyKey = getChartTopologyKey(payload);
      const useNotMerge = shouldUseNotMerge({
        topologyChanged: topologyKey !== lastTopologyKey,
        themeChanged: mode !== lastThemeMode,
        renderKeyChanged: renderKey !== lastRenderKey,
      });

      const options: EChartsOptionRecord[] =
        payload.kind === 'multi' ? payload.charts : [payload.option];
      const shouldConnect = payload.kind === 'multi' && payload.connect;

      for (const opt of options) {
        assertRegisteredMaps(opt);
      }

      ensureChartCount(options.length, shouldConnect);

      for (let i = 0; i < options.length; i++) {
        const inst = instances[i];
        const opt = options[i];
        if (!inst || !opt) continue;
        const themed = applyChartThemeDefaults(opt, mode);
        inst.setOption(themed as echarts.EChartsOption, {
          notMerge: useNotMerge,
          lazyUpdate: true,
        });
      }

      lastTopologyKey = topologyKey;
      lastThemeMode = mode;
      lastRenderKey = renderKey;
      props.onRenderError?.(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      props.onRenderError?.(msg);
    }
  });

  onCleanup(() => {
    resizeObserver?.disconnect();
    disposeInstances();
  });

  return (
    <div class="p-3 overflow-x-auto overflow-y-auto">
      <Show when={props.error}>
        {(err) => (
          <div class="alert alert-warning text-xs py-2 px-3 mb-3">
            <span class="badge badge-neutral badge-xs uppercase font-mono">
              {err().kind}
            </span>
            <span class="font-mono break-all">{err().message}</span>
          </div>
        )}
      </Show>

      <Show when={!props.payload && !props.error}>
        <div class="h-64 flex flex-col items-center justify-center text-center gap-1.5 opacity-60">
          <p class="text-sm font-medium">Blank Canvas — No Visualization Calculated Yet</p>
          <p class="text-xs max-w-md">
            Expand the Code Cell to author TypeScript, pick a preset above, or prompt Codex below to generate any ECharts visualization.
          </p>
        </div>
      </Show>

      <div ref={containerRef} class={props.payload ? 'w-full' : 'hidden'} />
    </div>
  );
};

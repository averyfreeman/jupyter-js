import { createEffect, onCleanup, onMount, Show, type Component } from 'solid-js';
import * as echarts from 'echarts';
import type { ChartPayload, EChartsOptionRecord } from '../types/sandbox';
import {
  WORLD_REGIONS_GEOJSON,
  WORLD_REGIONS_MAP_NAME,
} from '../data/worldRegionsGeoJson';

let mapRegistered = false;

function ensureMapsRegistered(): void {
  if (mapRegistered) return;
  echarts.registerMap(
    WORLD_REGIONS_MAP_NAME,
    WORLD_REGIONS_GEOJSON as unknown as Parameters<typeof echarts.registerMap>[1],
  );
  mapRegistered = true;
}

export function getChartTopologyKey(payload: ChartPayload): string {
  if (payload.kind === 'multi') {
    return `multi:${payload.charts.length}:${payload.connect ? 'linked' : 'free'}`;
  }
  const hasTimeline =
    typeof payload.option.baseOption === 'object' &&
    payload.option.baseOption !== null;
  const hasGeo =
    'geo' in payload.option ||
    (hasTimeline &&
      'geo' in (payload.option.baseOption as Record<string, unknown>));
  return `single:${hasTimeline ? 'timeline' : 'std'}:${hasGeo ? 'geo' : 'xy'}`;
}

export interface EChartCanvasProps {
  payload: ChartPayload | null;
}

export const EChartCanvas: Component<EChartCanvasProps> = (props) => {
  let containerRef: HTMLDivElement | undefined;
  let instances: echarts.ECharts[] = [];
  let slotElements: HTMLDivElement[] = [];
  let resizeObserver: ResizeObserver | undefined;
  let lastTopologyKey: string | null = null;
  const groupId = `nb-group-${Math.random().toString(36).slice(2, 8)}`;

  function disposeInstances(): void {
    try {
      echarts.disconnect(groupId);
    } catch {
      // ignore if group was not connected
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
    ensureMapsRegistered();

    containerRef.className =
      count > 1
        ? 'grid grid-cols-1 xl:grid-cols-2 gap-3 w-full h-full min-h-[380px]'
        : 'w-full h-full min-h-[380px]';

    for (let i = 0; i < count; i++) {
      const slot = document.createElement('div');
      slot.className = 'w-full h-full min-h-[320px]';
      containerRef.appendChild(slot);
      slotElements.push(slot);

      const chart = echarts.init(slot, undefined, { renderer: 'canvas' });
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
    ensureMapsRegistered();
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
    if (!payload || !containerRef) return;

    const topologyKey = getChartTopologyKey(payload);
    const topologyChanged = topologyKey !== lastTopologyKey;
    lastTopologyKey = topologyKey;

    const options: EChartsOptionRecord[] =
      payload.kind === 'multi' ? payload.charts : [payload.option];
    const shouldConnect = payload.kind === 'multi' && payload.connect;

    ensureChartCount(options.length, shouldConnect);

    for (let i = 0; i < options.length; i++) {
      const inst = instances[i];
      const opt = options[i];
      if (!inst || !opt) continue;
      inst.setOption(opt as echarts.EChartsOption, {
        notMerge: topologyChanged,
        lazyUpdate: true,
      });
    }
  });

  onCleanup(() => {
    resizeObserver?.disconnect();
    disposeInstances();
  });

  return (
    <div class="relative flex flex-col h-full min-h-0 bg-base-100 rounded-box border border-base-content/10 overflow-hidden">
      <div class="flex items-center justify-between px-3 py-2 bg-base-200 border-b border-base-content/10">
        <div class="flex items-center gap-2">
          <span class="badge badge-accent badge-sm font-mono">ECharts 6</span>
          <span class="text-xs font-semibold uppercase tracking-wide opacity-80">
            Visualization Canvas
          </span>
        </div>
        <Show when={props.payload?.kind === 'multi' && props.payload.connect}>
          <span class="badge badge-info badge-outline badge-xs font-mono">
            echarts.connect() linked
          </span>
        </Show>
      </div>

      <div class="flex-1 min-h-0 p-3 relative">
        <Show when={!props.payload}>
          <div class="absolute inset-0 flex items-center justify-center text-sm opacity-50">
            Run a cell (⇧↵) to render visualization output
          </div>
        </Show>
        <div ref={containerRef} class="w-full h-full min-h-[380px]" />
      </div>
    </div>
  );
};

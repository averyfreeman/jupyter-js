/**
 * Client-side snapshot export toolbar supporting single-frame and animated time-series
 * downloads and clipboard copies (JSON, PNG 2x, WebP, SVG, HTML5, WebM, Solid, React, Astro, Next.js).
 *
 * @module
 */
import { createEffect, createSignal, For, Show, type Component } from 'solid-js';
import {
  EXPORT_FORMATS,
  type ExportFormat,
  type TextExportFormat,
} from '../types/export';
import type { ParamValues } from '../types/params';
import type { ChartPayload } from '../types/sandbox';
import type { ThemeMode } from '../lib/theme';
import type { ChartCaptureHandle } from '../lib/visualExporter';

/** Props accepted by {@link ExportBar}. */
export interface ExportBarProps {
  /** Active chart payload to freeze and export, or `null` when canvas is blank. */
  payload: ChartPayload | null;
  /** Active Ocean Sunset color mode baked into the export. */
  themeMode: ThemeMode;
  /** Current parameter values stored as provenance. */
  params: ParamValues;
  /** Active Notebook Cell source stored as provenance. */
  code: string;
  /** `true` when the active chart has a `timeline`, unlocking and defaulting to animated exports. */
  hasTimeline: boolean;
  /** Accessor returning the live {@link ChartCaptureHandle} from `EChartCanvas`. */
  captureHandle: () => ChartCaptureHandle | undefined;
}

const ANIMATED_FORMATS = EXPORT_FORMATS.filter((f) => f.group === 'animated');
const STANDALONE_FORMATS = EXPORT_FORMATS.filter((f) => f.group === 'standalone');
const FRAMEWORK_FORMATS = EXPORT_FORMATS.filter((f) => f.group === 'framework');

/** Export dropdown and Download/Copy action strip for static and animated snapshots. */
export const ExportBar: Component<ExportBarProps> = (props) => {
  const [selected, setSelected] = createSignal<ExportFormat>(
    props.hasTimeline ? 'html-animated' : 'png',
  );
  const [busy, setBusy] = createSignal(false);
  const [status, setStatus] = createSignal<string>('');
  let prevHasTimeline = props.hasTimeline;

  createEffect(() => {
    const tl = props.hasTimeline;
    if (tl !== prevHasTimeline) {
      prevHasTimeline = tl;
      if (tl) {
        setSelected('html-animated');
      } else {
        const meta = EXPORT_FORMATS.find((f) => f.id === selected());
        if (meta?.requiresTimeline) {
          setSelected('png');
        }
      }
      setStatus('');
    }
  });

  const selectedMeta = () =>
    EXPORT_FORMATS.find((f) => f.id === selected()) ?? EXPORT_FORMATS[0]!;

  async function buildFrozen(preserveTimeline = false) {
    if (!props.payload) return null;
    const { freezeSnapshot } = await import('../lib/snapshotFreeze');
    const handle = props.captureHandle();
    return freezeSnapshot({
      payload: props.payload,
      themeMode: props.themeMode,
      params: props.params,
      code: props.code,
      activeTimelineIndex: handle?.getActiveTimelineIndex() ?? 0,
      preserveTimeline,
    });
  }

  async function handleDownload(): Promise<void> {
    const fmt = selected();
    const isMultiPeriod = fmt === 'html-animated' || fmt === 'json-timeseries';
    if (!props.payload) return;
    setBusy(true);
    setStatus(fmt === 'webm' ? 'Recording timeline frames...' : '');

    try {
      const snapshot = await buildFrozen(isMultiPeriod);
      if (!snapshot) return;

      const visualMod = await import('../lib/visualExporter');
      if (fmt === 'webm') {
        const handle = props.captureHandle();
        if (!handle) throw new Error('Chart canvas not ready for recording.');
        const frames = await handle.captureTimelineFrames(snapshot.backgroundColor);
        const speed =
          typeof props.params.playSpeed === 'number'
            ? props.params.playSpeed
            : 800;
        const blob = await visualMod.renderFramesToWebmBlob(
          frames,
          snapshot.backgroundColor,
          Math.min(1200, Math.max(300, speed * 0.6)),
        );
        const filename = `${snapshot.slug}.webm`;
        visualMod.triggerBlobDownload(blob, filename);
        setStatus(`Saved ${filename} (${frames.length} frames)`);
      } else if (fmt === 'png' || fmt === 'webp') {
        const handle = props.captureHandle();
        const dataUrls = handle?.getChartDataUrls(snapshot.backgroundColor) ?? [];
        const blob = await visualMod.renderSnapshotToRasterBlob(
          dataUrls,
          snapshot.backgroundColor,
          fmt,
        );
        const filename = `${snapshot.slug}.${fmt}`;
        visualMod.triggerBlobDownload(blob, filename);
        setStatus(`Saved ${filename}`);
      } else if (fmt === 'svg') {
        const svg = visualMod.renderSnapshotToSvg(snapshot);
        const filename = `${snapshot.slug}.svg`;
        visualMod.triggerBlobDownload(
          new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
          filename,
        );
        setStatus(`Saved ${filename}`);
      } else {
        const { generateTextExport } = await import('../lib/snapshotExporters');
        const artifact = generateTextExport(snapshot, fmt as TextExportFormat);
        visualMod.triggerBlobDownload(
          new Blob([artifact.content], { type: artifact.mimeType }),
          artifact.filename,
        );
        setStatus(`Saved ${artifact.filename}`);
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy(): Promise<void> {
    const fmt = selected();
    const isMultiPeriod = fmt === 'html-animated' || fmt === 'json-timeseries';
    if (!props.payload || !selectedMeta().copyable) return;
    setBusy(true);
    setStatus('');

    try {
      const snapshot = await buildFrozen(isMultiPeriod);
      if (!snapshot) return;
      const text =
        fmt === 'svg'
          ? (await import('../lib/visualExporter')).renderSnapshotToSvg(snapshot)
          : (await import('../lib/snapshotExporters')).generateTextExport(
              snapshot,
              fmt as TextExportFormat,
            ).content;
      await navigator.clipboard.writeText(text);
      setStatus(`Copied ${selectedMeta().label} to clipboard`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Clipboard copy failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div class="bg-base-200/40 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-xs font-medium opacity-75">Format</span>

        <select
          class="select select-bordered select-xs font-mono"
          aria-label="Export snapshot format"
          value={selected()}
          disabled={!props.payload || busy()}
          onChange={(e) => {
            setSelected(e.currentTarget.value as ExportFormat);
            setStatus('');
          }}
        >
          <Show when={props.hasTimeline}>
            <optgroup label="Animated / Multi-Period Time Series">
              <For each={ANIMATED_FORMATS}>
                {(fmt) => <option value={fmt.id}>{fmt.label}</option>}
              </For>
            </optgroup>
          </Show>
          <optgroup label="Standalone Display (Single Frame)">
            <For each={STANDALONE_FORMATS}>
              {(fmt) => <option value={fmt.id}>{fmt.label}</option>}
            </For>
          </optgroup>
          <optgroup label="Code / Framework Import (Single Frame)">
            <For each={FRAMEWORK_FORMATS}>
              {(fmt) => <option value={fmt.id}>{fmt.label}</option>}
            </For>
          </optgroup>
        </select>

        <button
          type="button"
          class="btn btn-secondary btn-xs"
          disabled={!props.payload || busy()}
          onClick={() => void handleDownload()}
        >
          <Show when={busy()} fallback={<span>Download</span>}>
            <span class="loading loading-spinner loading-xs" />
          </Show>
        </button>

        <Show when={selectedMeta().copyable}>
          <button
            type="button"
            class="btn btn-outline btn-xs"
            disabled={!props.payload || busy()}
            onClick={() => void handleCopy()}
          >
            Copy
          </button>
        </Show>
      </div>

      <Show when={status()}>
        <span class="text-[11px] font-mono opacity-75">{status()}</span>
      </Show>
    </div>
  );
};

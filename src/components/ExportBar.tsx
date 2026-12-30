import { createSignal, For, Show, type Component } from 'solid-js';
import {
  EXPORT_FORMATS,
  type ExportFormat,
  type TextExportFormat,
} from '../types/export';
import type { ParamValues } from '../types/params';
import type { ChartPayload } from '../types/sandbox';
import type { ThemeMode } from '../lib/theme';
import { freezeSnapshot } from '../lib/snapshotFreeze';
import { generateTextExport } from '../lib/snapshotExporters';
import {
  renderSnapshotToRasterBlob,
  renderSnapshotToSvg,
  triggerBlobDownload,
  type ChartCaptureHandle,
} from '../lib/visualExporter';

export interface ExportBarProps {
  payload: ChartPayload | null;
  themeMode: ThemeMode;
  params: ParamValues;
  code: string;
  captureHandle: () => ChartCaptureHandle | undefined;
}

const STANDALONE_FORMATS = EXPORT_FORMATS.filter((f) => f.group === 'standalone');
const FRAMEWORK_FORMATS = EXPORT_FORMATS.filter((f) => f.group === 'framework');

export const ExportBar: Component<ExportBarProps> = (props) => {
  const [selected, setSelected] = createSignal<ExportFormat>('png');
  const [busy, setBusy] = createSignal(false);
  const [status, setStatus] = createSignal<string>('');

  const selectedMeta = () =>
    EXPORT_FORMATS.find((f) => f.id === selected()) ?? EXPORT_FORMATS[0]!;

  function buildFrozen() {
    if (!props.payload) return null;
    const handle = props.captureHandle();
    return freezeSnapshot({
      payload: props.payload,
      themeMode: props.themeMode,
      params: props.params,
      code: props.code,
      activeTimelineIndex: handle?.getActiveTimelineIndex() ?? 0,
    });
  }

  async function handleDownload(): Promise<void> {
    const snapshot = buildFrozen();
    if (!snapshot) return;
    setBusy(true);
    setStatus('');

    try {
      const fmt = selected();
      if (fmt === 'png' || fmt === 'webp') {
        const handle = props.captureHandle();
        const dataUrls = handle?.getChartDataUrls(snapshot.backgroundColor) ?? [];
        const blob = await renderSnapshotToRasterBlob(
          dataUrls,
          snapshot.backgroundColor,
          fmt,
        );
        const filename = `${snapshot.slug}.${fmt}`;
        triggerBlobDownload(blob, filename);
        setStatus(`Saved ${filename}`);
      } else if (fmt === 'svg') {
        const svg = renderSnapshotToSvg(snapshot);
        const filename = `${snapshot.slug}.svg`;
        triggerBlobDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), filename);
        setStatus(`Saved ${filename}`);
      } else {
        const artifact = generateTextExport(snapshot, fmt as TextExportFormat);
        triggerBlobDownload(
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
    const snapshot = buildFrozen();
    if (!snapshot || !selectedMeta().copyable) return;
    setBusy(true);
    setStatus('');

    try {
      const fmt = selected();
      const text =
        fmt === 'svg'
          ? renderSnapshotToSvg(snapshot)
          : generateTextExport(snapshot, fmt as TextExportFormat).content;
      await navigator.clipboard.writeText(text);
      setStatus(`Copied ${selectedMeta().label} to clipboard`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Clipboard copy failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div class="border-t border-base-content/10 bg-base-200/60 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-xs font-semibold uppercase tracking-wide opacity-75">
          Export Snapshot
        </span>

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
          <optgroup label="Standalone Display">
            <For each={STANDALONE_FORMATS}>
              {(fmt) => <option value={fmt.id}>{fmt.label}</option>}
            </For>
          </optgroup>
          <optgroup label="Code / Framework Import">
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

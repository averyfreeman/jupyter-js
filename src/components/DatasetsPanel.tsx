/**
 * Local Datasets management panel for uploading browser CSV/TSV/JSON files, scanning
 * the project `data/` folder, and inspecting loaded `datasets.<key>` schemas.
 *
 * @module
 */
import { For, Show, type Component } from 'solid-js';
import type { DataFileEntry, LoadedDataset } from '../types/dataset';

/** Props accepted by {@link DatasetsPanel}. */
export interface DatasetsPanelProps {
  /** Datasets currently loaded into QuickJS and Codex prompt context. */
  datasets: LoadedDataset[];
  /** Files discovered inside the local `data/` directory via `/__data/list`. */
  availableFiles: DataFileEntry[];
  /** `true` while fetching or parsing dataset files. */
  loading: boolean;
  /** Short status notice displayed alongside toolbar actions. */
  notice: string;
  /** Re-scans `data/` for newly added files. */
  onRefreshAvailable: () => void;
  /** Loads a discovered file from `data/` by basename. */
  onLoadFromDataDir: (filename: string) => void;
  /** Parses and loads a browser-selected `File`. */
  onUploadFile: (file: File) => void;
  /** Removes a loaded dataset by its normalized `key`. */
  onRemoveDataset: (key: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Panel displaying `data/` quick-load buttons, file upload, and loaded dataset summaries. */
export const DatasetsPanel: Component<DatasetsPanelProps> = (props) => {
  let fileInputRef: HTMLInputElement | undefined;

  const loadedFilenames = () => new Set(props.datasets.map((d) => d.filename));

  return (
    <div class="p-3 bg-base-200/40 flex flex-col gap-3 text-xs">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="btn btn-secondary btn-xs"
            disabled={props.loading}
            onClick={() => fileInputRef?.click()}
          >
            + Upload CSV / TSV / JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.tsv,.json,.geojson,text/csv,application/json"
            class="hidden"
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              if (file) props.onUploadFile(file);
              e.currentTarget.value = '';
            }}
          />

          <button
            type="button"
            class="btn btn-ghost btn-xs border border-base-content/15"
            disabled={props.loading}
            onClick={() => props.onRefreshAvailable()}
          >
            ↻ Scan data/
          </button>
        </div>

        <Show when={props.notice}>
          <span class="font-mono text-[11px] opacity-75">{props.notice}</span>
        </Show>
      </div>

      {/* Auto-discovered files in local data/ folder */}
      <Show when={props.availableFiles.length > 0}>
        <div class="space-y-1.5">
          <div class="text-[10px] uppercase tracking-wider opacity-60 font-semibold">
            Available in <code class="font-mono">data/</code>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <For each={props.availableFiles}>
              {(file) => {
                const isLoaded = () => loadedFilenames().has(file.name);
                return (
                  <button
                    type="button"
                    class={`btn btn-xs font-mono ${
                      isLoaded() ? 'btn-success btn-outline' : 'btn-outline'
                    }`}
                    disabled={props.loading}
                    onClick={() => props.onLoadFromDataDir(file.name)}
                    title={`Load ${file.name} (${formatBytes(file.size)}) into sandbox datasets`}
                  >
                    <span>{isLoaded() ? '✓' : '+'}</span>
                    <span class="truncate max-w-xs">{file.name}</span>
                    <span class="opacity-60">({formatBytes(file.size)})</span>
                  </button>
                );
              }}
            </For>
          </div>
        </div>
      </Show>

      {/* Loaded Datasets currently available to QuickJS and Codex */}
      <Show
        when={props.datasets.length > 0}
        fallback={
          <p class="opacity-65 font-mono text-[11px]">
            No datasets loaded yet. Files in <code class="text-primary">data/</code> (up to 5 MB) auto-load on startup unless removed, or upload CSV/TSV/JSON above — they become available as <code class="text-primary">datasets.&lt;key&gt;.rows</code> in QuickJS and their compact schema is shared with Codex automatically.
          </p>
        }
      >
        <div class="space-y-2">
          <div class="text-[10px] uppercase tracking-wider opacity-60 font-semibold">
            Loaded in Sandbox &amp; Codex Context
          </div>
          <For each={props.datasets}>
            {(ds) => (
              <div class="bg-base-100/80 border border-base-content/10 rounded-lg p-2.5 flex flex-col gap-1">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex flex-wrap items-center gap-2">
                    <code class="badge badge-neutral badge-xs font-mono">
                      datasets.{ds.key}
                    </code>
                    <span class="font-medium">{ds.filename}</span>
                    <span class="opacity-65 font-mono">
                      {ds.rowCount} rows · {ds.columns.length} cols
                    </span>
                  </div>
                  <button
                    type="button"
                    class="btn btn-ghost btn-xs text-error"
                    onClick={() => props.onRemoveDataset(ds.key)}
                  >
                    Remove
                  </button>
                </div>
                <div class="text-[11px] font-mono opacity-70 truncate">
                  Columns: {ds.columns.join(', ')}
                </div>
              </div>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
};

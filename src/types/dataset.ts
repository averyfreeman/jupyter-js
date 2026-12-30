export type DatasetCellValue = string | number | boolean | null;
export type DatasetRow = Record<string, DatasetCellValue>;

export interface LoadedDataset {
  key: string;
  filename: string;
  format: 'csv' | 'tsv' | 'json';
  columns: string[];
  rows: DatasetRow[];
  rowCount: number;
  preamble: string[];
  rawJson?: unknown;
}

export interface DataFileEntry {
  name: string;
  size: number;
}

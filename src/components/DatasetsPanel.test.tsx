import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DatasetsPanel } from './DatasetsPanel';
import type { LoadedDataset } from '../types/dataset';

afterEach(() => cleanup());

const SAMPLE_DS: LoadedDataset = {
  key: 'bea_income',
  filename: 'bea-income.csv',
  format: 'csv',
  columns: ['GeoName', '1988', '1989'],
  rows: [{ GeoName: 'California', '1988': 19500, '1989': 20600 }],
  rowCount: 1,
  preamble: [],
};

describe('DatasetsPanel (DOM)', () => {
  it('renders available data/ files, triggers quick-load, scan, upload, and remove callbacks', () => {
    const onRefreshAvailable = vi.fn();
    const onLoadFromDataDir = vi.fn();
    const onUploadFile = vi.fn();
    const onRemoveDataset = vi.fn();

    const { getByText, container } = render(() => (
      <DatasetsPanel
        datasets={[SAMPLE_DS]}
        availableFiles={[
          { name: 'bea-income.csv', size: 2048 },
          { name: 'new-file.csv', size: 512 },
        ]}
        loading={false}
        notice="Loaded datasets.bea_income"
        onRefreshAvailable={onRefreshAvailable}
        onLoadFromDataDir={onLoadFromDataDir}
        onUploadFile={onUploadFile}
        onRemoveDataset={onRemoveDataset}
      />
    ));

    expect(getByText('datasets.bea_income')).toBeTruthy();
    expect(getByText('Loaded datasets.bea_income')).toBeTruthy();

    fireEvent.click(getByText('↻ Scan data/'));
    expect(onRefreshAvailable).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText('new-file.csv'));
    expect(onLoadFromDataDir).toHaveBeenCalledWith('new-file.csv');

    fireEvent.click(getByText('Remove'));
    expect(onRemoveDataset).toHaveBeenCalledWith('bea_income');

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['a,b\n1,2\n'], 'upload.csv', { type: 'text/csv' });
    Object.defineProperty(input, 'files', { value: [file] });
    fireEvent.change(input);
    expect(onUploadFile).toHaveBeenCalledWith(file);
  });
});

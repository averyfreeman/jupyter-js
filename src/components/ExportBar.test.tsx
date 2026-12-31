import { cleanup, render } from '@solidjs/testing-library';
import { afterEach, describe, expect, it } from 'vitest';
import { ExportBar } from './ExportBar';

afterEach(() => cleanup());

describe('ExportBar (DOM)', () => {
  it('defaults to html-animated for timeline charts and png for single-frame charts', () => {
    const tl = render(() => (
      <ExportBar
        payload={{ kind: 'single', option: { baseOption: { timeline: {} }, options: [{}] } }}
        themeMode="dark"
        params={{}}
        code="export function render() { return {}; }"
        hasTimeline={true}
        captureHandle={() => undefined}
      />
    ));
    const tlSelect = tl.getByLabelText('Export snapshot format') as HTMLSelectElement;
    expect(tlSelect.value).toBe('html-animated');
    expect(
      tl.container.querySelector('optgroup[label="Animated / Multi-Period Time Series"]'),
    ).toBeTruthy();
    cleanup();

    const single = render(() => (
      <ExportBar
        payload={null}
        themeMode="light"
        params={{}}
        code=""
        hasTimeline={false}
        captureHandle={() => undefined}
      />
    ));
    const singleSelect = single.getByLabelText('Export snapshot format') as HTMLSelectElement;
    expect(singleSelect.value).toBe('png');
    expect(single.getByText('Download').closest('button')?.disabled).toBe(true);
  });
});

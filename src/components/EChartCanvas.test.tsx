import { cleanup, render } from '@solidjs/testing-library';
import { batch, createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChartPayload } from '../types/sandbox';

const setOptionSpy = vi.fn();
const disposeSpy = vi.fn();
const registeredMaps = new Map<string, unknown>();

vi.mock('echarts', () => ({
  registerMap: vi.fn((name: string, geo: unknown) => {
    registeredMaps.set(name, geo);
  }),
  getMap: vi.fn((name: string) => registeredMaps.get(name)),
  init: vi.fn(() => ({
    setOption: setOptionSpy,
    dispose: disposeSpy,
    resize: vi.fn(),
    on: vi.fn(),
    dispatchAction: vi.fn(),
    getDataURL: vi.fn(() => 'data:image/png;base64,AAA'),
    group: '',
  })),
  connect: vi.fn(),
  disconnect: vi.fn(),
}));

import { EChartCanvas } from './EChartCanvas';

beforeEach(() => {
  setOptionSpy.mockClear();
  disposeSpy.mockClear();
});

afterEach(() => cleanup());

describe('EChartCanvas (DOM)', () => {
  it('renders Blank Canvas fallback when payload is null and displays error banners', () => {
    const { getByText } = render(() => (
      <EChartCanvas payload={null} themeMode="dark" />
    ));
    expect(getByText(/Blank Canvas/i)).toBeTruthy();

    cleanup();
    const res = render(() => (
      <EChartCanvas
        payload={null}
        themeMode="dark"
        error={{ kind: 'runtime', message: 'Boom in sandbox' }}
      />
    ));
    expect(res.getByText('Boom in sandbox')).toBeTruthy();
  });

  it('uses notMerge=false for same-renderKey param ticks and notMerge=true when renderKey changes', () => {
    const [payload, setPayload] = createSignal<ChartPayload>({
      kind: 'single',
      option: { series: [{ type: 'line', data: [1, 2] }] },
    });
    const [renderKey, setRenderKey] = createSignal('rev-1');

    render(() => (
      <EChartCanvas
        payload={payload()}
        themeMode="dark"
        renderKey={renderKey()}
      />
    ));
    expect(setOptionSpy).toHaveBeenCalledTimes(1);
    expect(setOptionSpy.mock.calls[0]?.[1]).toMatchObject({ notMerge: true });

    // Same renderKey (slider drag) -> notMerge: false
    setPayload({
      kind: 'single',
      option: { series: [{ type: 'line', data: [3, 4] }] },
    });
    expect(setOptionSpy).toHaveBeenCalledTimes(2);
    expect(setOptionSpy.mock.calls[1]?.[1]).toMatchObject({ notMerge: false });

    // New renderKey (code edit / dataset change) batched atomically -> single render with notMerge: true
    batch(() => {
      setRenderKey('rev-2');
      setPayload({
        kind: 'single',
        option: { series: [{ type: 'bar', data: [5, 6] }] },
      });
    });
    expect(setOptionSpy).toHaveBeenCalledTimes(3);
    expect(setOptionSpy.mock.calls[2]?.[1]).toMatchObject({ notMerge: true });
  });

  it('reports unregistered map errors through onRenderError instead of throwing silently', () => {
    const onRenderError = vi.fn();
    render(() => (
      <EChartCanvas
        payload={{
          kind: 'single',
          option: { geo: { map: 'nonexistent-map' }, series: [] },
        }}
        themeMode="dark"
        renderKey="bad-map"
        onRenderError={onRenderError}
      />
    ));
    expect(onRenderError).toHaveBeenCalledWith(
      expect.stringContaining('Map "nonexistent-map" is not registered'),
    );
  });
});

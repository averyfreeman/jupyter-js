import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ParamControls } from './ParamControls';
import type { ParamSpec } from '../types/params';

afterEach(() => cleanup());

const SPECS: ParamSpec[] = [
  {
    name: 'frequency',
    label: 'Signal Frequency (Hz)',
    type: 'number',
    defaultValue: 2,
    min: 1,
    max: 10,
    step: 0.5,
  },
  {
    name: 'showEnvelope',
    label: 'Show Decay Envelope',
    type: 'boolean',
    defaultValue: true,
  },
  {
    name: 'metric',
    label: 'Primary Metric',
    type: 'select',
    defaultValue: 'income',
    options: ['income', 'unemployment'],
  },
];

describe('ParamControls (DOM)', () => {
  it('renders slider, toggle, and select controls and dispatches onChange and Reset Defaults', () => {
    const onChange = vi.fn();
    const onReset = vi.fn();

    const { getByText, container } = render(() => (
      <ParamControls
        specs={SPECS}
        values={{ frequency: 2, showEnvelope: true, metric: 'income' }}
        onChange={onChange}
        onReset={onReset}
      />
    ));

    expect(getByText('Signal Frequency (Hz)')).toBeTruthy();
    expect(getByText('Show Decay Envelope')).toBeTruthy();
    expect(getByText('Primary Metric')).toBeTruthy();

    const range = container.querySelector('input[type="range"]') as HTMLInputElement;
    fireEvent.input(range, { target: { value: '5.5' } });
    expect(onChange).toHaveBeenCalledWith('frequency', 5.5);

    const toggle = container.querySelector('input[type="checkbox"]') as HTMLInputElement;
    toggle.checked = false;
    fireEvent.change(toggle);
    expect(onChange).toHaveBeenCalledWith('showEnvelope', false);

    const select = container.querySelector('select') as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'unemployment' } });
    expect(onChange).toHaveBeenCalledWith('metric', 'unemployment');

    fireEvent.click(getByText('Reset Defaults'));
    expect(onReset).toHaveBeenCalledTimes(1);
  });
});

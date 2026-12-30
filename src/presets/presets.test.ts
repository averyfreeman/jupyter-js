import { describe, expect, it } from 'vitest';
import { mergeParamValues, parseParamSpecs } from '../lib/paramParser';
import { QuickJSSandboxCore } from '../lib/sandboxCore';
import { NOTEBOOK_PRESETS } from './index';
import { WORLD_REGIONS_GEOJSON, WORLD_REGIONS_MAP_NAME } from '../data/worldRegionsGeoJson';

describe('Starter presets and offline GeoJSON', () => {
  it('bundles a valid FeatureCollection for world-regions', () => {
    expect(WORLD_REGIONS_MAP_NAME).toBe('world-regions');
    expect(WORLD_REGIONS_GEOJSON.type).toBe('FeatureCollection');
    expect(WORLD_REGIONS_GEOJSON.features.length).toBeGreaterThanOrEqual(6);
  });

  it('executes Preset 1 (Parametric Signal & Pie Distribution) as linked multi-chart', async () => {
    const preset = NOTEBOOK_PRESETS[0];
    expect(preset).toBeDefined();
    if (!preset) return;

    const specs = parseParamSpecs(preset.code);
    expect(specs.length).toBeGreaterThanOrEqual(4);
    const params = mergeParamValues(specs, {});

    const core = await QuickJSSandboxCore.create();
    const res = core.execute({ code: preset.code, params });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.payload.kind).toBe('multi');
      if (res.payload.kind === 'multi') {
        expect(res.payload.connect).toBe(true);
        expect(res.payload.charts).toHaveLength(2);
      }
    }
  });

  it('executes Preset 2 (Geospatial Time Series) with geo and timeline', async () => {
    const preset = NOTEBOOK_PRESETS[1];
    expect(preset).toBeDefined();
    if (!preset) return;

    const specs = parseParamSpecs(preset.code);
    expect(specs.length).toBeGreaterThanOrEqual(2);
    const params = mergeParamValues(specs, {});

    const core = await QuickJSSandboxCore.create();
    const res = core.execute({ code: preset.code, params });
    expect(res.ok).toBe(true);
    if (res.ok && res.payload.kind === 'single') {
      const opt = res.payload.option as {
        baseOption?: { timeline?: unknown; geo?: { map?: string } };
        options?: unknown[];
      };
      expect(opt.baseOption?.timeline).toBeDefined();
      expect(opt.baseOption?.geo?.map).toBe('world-regions');
      expect(Array.isArray(opt.options)).toBe(true);
      expect((opt.options ?? []).length).toBeGreaterThanOrEqual(5);
    }
  });

  it('executes Preset 3 (Infinite Loop Safety Test) and recovers cleanly', async () => {
    const preset = NOTEBOOK_PRESETS[2];
    expect(preset).toBeDefined();
    if (!preset) return;

    const specs = parseParamSpecs(preset.code);
    const defaultParams = mergeParamValues(specs, {});

    const core = await QuickJSSandboxCore.create({ interruptTimeoutMs: 120 });
    const hangRes = core.execute({ code: preset.code, params: defaultParams });
    expect(hangRes.ok).toBe(false);
    if (!hangRes.ok) {
      expect(hangRes.kind).toBe('interrupt');
    }

    const safeRes = core.execute({
      code: preset.code,
      params: { ...defaultParams, triggerHang: false },
    });
    expect(safeRes.ok).toBe(true);
  });
});

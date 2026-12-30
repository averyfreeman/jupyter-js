import { describe, expect, it } from 'vitest';
import { mergeParamValues, parseParamSpecs } from '../lib/paramParser';
import { QuickJSSandboxCore } from '../lib/sandboxCore';
import { NOTEBOOK_PRESETS } from './index';
import { WORLD_REGIONS_GEOJSON, WORLD_REGIONS_MAP_NAME } from '../data/worldRegionsGeoJson';
import { USA_GEOJSON, USA_MAP_NAME } from '../data/usaRegionsGeoJson';

describe('Starter presets and offline GeoJSON', () => {
  it('bundles valid FeatureCollections for world-regions and usa', () => {
    expect(WORLD_REGIONS_MAP_NAME).toBe('world-regions');
    expect(WORLD_REGIONS_GEOJSON.type).toBe('FeatureCollection');
    expect(WORLD_REGIONS_GEOJSON.features.length).toBeGreaterThanOrEqual(6);

    expect(USA_MAP_NAME).toBe('usa');
    expect(USA_GEOJSON.type).toBe('FeatureCollection');
    expect(USA_GEOJSON.features.length).toBeGreaterThanOrEqual(6);
  });

  it('provides 4 presets including a 4th Blank Canvas preset', () => {
    expect(NOTEBOOK_PRESETS).toHaveLength(4);
    const blank = NOTEBOOK_PRESETS[3];
    expect(blank?.id).toBe('blank');
    expect(blank?.blank).toBe(true);
    expect(blank?.code).toBe('');
  });

  it('executes Preset 1 (Parametric Signal & Pie Distribution) with custom labels', async () => {
    const preset = NOTEBOOK_PRESETS[0]!;
    const specs = parseParamSpecs(preset.code);
    expect(specs[0]?.label).toBe('Signal Frequency (Hz)');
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

  it('executes Preset 2 (Geospatial Time Series) for both World and United States scopes', async () => {
    const preset = NOTEBOOK_PRESETS[1]!;
    const specs = parseParamSpecs(preset.code);
    const params = mergeParamValues(specs, {});

    const core = await QuickJSSandboxCore.create();
    const worldRes = core.execute({ code: preset.code, params });
    expect(worldRes.ok).toBe(true);
    if (worldRes.ok && worldRes.payload.kind === 'single') {
      const opt = worldRes.payload.option as {
        baseOption?: { geo?: { map?: string } };
      };
      expect(opt.baseOption?.geo?.map).toBe('world-regions');
    }

    const usaRes = core.execute({
      code: preset.code,
      params: { ...params, regionScope: 'United States' },
    });
    expect(usaRes.ok).toBe(true);
    if (usaRes.ok && usaRes.payload.kind === 'single') {
      const opt = usaRes.payload.option as {
        baseOption?: { geo?: { map?: string } };
      };
      expect(opt.baseOption?.geo?.map).toBe('usa');
    }
  });

  it('loads Preset 3 safely by default and interrupts cleanly when triggerHang is enabled', async () => {
    const preset = NOTEBOOK_PRESETS[2]!;
    const specs = parseParamSpecs(preset.code);
    const defaultParams = mergeParamValues(specs, {});
    expect(defaultParams.triggerHang).toBe(false);

    const core = await QuickJSSandboxCore.create({ interruptTimeoutMs: 120 });
    const safeRes = core.execute({ code: preset.code, params: defaultParams });
    expect(safeRes.ok).toBe(true);

    const hangRes = core.execute({
      code: preset.code,
      params: { ...defaultParams, triggerHang: true },
    });
    expect(hangRes.ok).toBe(false);
    if (!hangRes.ok) {
      expect(hangRes.kind).toBe('interrupt');
    }
  });
});

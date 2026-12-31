---
title: Params, Presets & Cell Contract
description: Authoring TypeScript Notebook Cells, reactive // @param declarations, pure helpers, and dynamic GeoJSON maps.
---

## The Cell Contract

Every Notebook Cell exports a **synchronous** `render(params, datasets)` function returning a JSON-serializable Apache ECharts 6 option:

```ts
// @param frequency: number = 2.2 [0.5..8, step=0.1] "Signal Frequency (Hz)"
// @param showEnvelope: boolean = true "Show Decay Envelope"
// @param mode: select = "line" ["line", "bar"] "Series Type"

export function render(
  params: Record<string, any>,
  datasets?: Record<string, any>,
) {
  const xs = linspace(0, 10, 80);
  const ys = xs.map((x) => Math.sin(x * Number(params.frequency)));
  return {
    title: { text: 'Parametric Wave' },
    xAxis: { type: 'category', data: xs.map((x) => x.toFixed(1)) },
    yAxis: { type: 'value' },
    series: [{ type: params.mode, data: ys }],
  };
}
```

### Supported Return Shapes

1. **Single chart:** plain `EChartsOption` object (including `baseOption` + `options[]` timelines).
2. **Linked multi-chart:** `{ connect: true, charts: [optionA, optionB] }` (linked via `echarts.connect()`).
3. **Custom GeoJSON maps:** `{ option, maps: { 'my-map': geoJsonFeatureCollection } }` (validated with `isValidGeoJson()` and re-registered cleanly whenever updated).

## Reactive `// @param` Grammar

| Type | Syntax | Rendered Control |
| :--- | :--- | :--- |
| `number` | `// @param name: number = 2 [0.5..10, step=0.1] "Label"` | DaisyUI range slider + numeric badge |
| `boolean` | `// @param name: boolean = true "Label"` | DaisyUI toggle switch |
| `select` | `// @param name: select = "a" ["a", "b"] "Label"` | DaisyUI dropdown select |

If you omit the quoted `"Label"`, `formatParamLabel()` turns `camelCase` or `snake_case` names into Title Case automatically.

## Pure Sandbox Helpers

Inside QuickJS WASM, `window`, `document`, `fetch`, and `localStorage` are intentionally undefined. Four deterministic helpers are pre-injected globally:

- `linspace(start, end, count)` — evenly spaced numeric array
- `clamp(value, min, max)` — range clamping
- `lerp(a, b, t)` — linear interpolation
- `seededRandom(seed)` — deterministic LCG PRNG returning values in `[0, 1)`

## Built-In Offline GeoJSON Maps

- `'world-regions'` — 6 continental macro-regions
- `'usa'` (aliased as `'USA'` and `'US'`) — 7 US macro-regions

For 50-state visualizations, plot `[lon, lat, value]` coordinates with `scatter`/`effectScatter` on `geo: { map: 'usa' }` or return a custom 50-state GeoJSON via `maps`.

/**
 * Bundled offline starter Notebook Presets (Parametric Signal & Pie, Geospatial Time Series,
 * Infinite Loop Safety, and Blank Canvas).
 *
 * @module
 */

/** Metadata and TypeScript source for a built-in starter Notebook Preset. */
export interface NotebookPreset {
  /** Stable preset identifier stored in active drafts (`preset:<id>`). */
  id: string;
  /** Display title shown in the navbar Presets dropdown. */
  title: string;
  /** Short one-line summary of the preset. */
  subtitle: string;
  /** Self-contained QuickJS-compatible TypeScript cell source. */
  code: string;
  /** When `true`, represents an empty canvas prior to calculation. */
  blank?: boolean;
}

const PRESET_PARAMETRIC_SIGNAL = `// @param frequency: number = 2.2 [0.5..8, step=0.1] "Signal Frequency (Hz)"
// @param amplitude: number = 1.6 [0.2..4, step=0.1] "Wave Amplitude"
// @param noise: number = 0.25 [0..1.5, step=0.05] "Noise Floor"
// @param phase: number = 0 [0..6.28, step=0.1] "Phase Shift (rad)"
// @param showEnvelope: boolean = true "Show Decay Envelope"

export function render(params: Record<string, any>) {
  const freq = Number(params.frequency ?? 2.2);
  const amp = Number(params.amplitude ?? 1.6);
  const noise = Number(params.noise ?? 0.25);
  const phase = Number(params.phase ?? 0);
  const showEnvelope = Boolean(params.showEnvelope ?? true);

  const rand = seededRandom(42);
  const xs = linspace(0, 10, 120);
  const signal: number[] = [];
  const upperEnv: number[] = [];
  const lowerEnv: number[] = [];

  let positiveEnergy = 0;
  let negativeEnergy = 0;
  let noiseEnergy = 0;

  for (let i = 0; i < xs.length; i++) {
    const t = xs[i]!;
    const decay = Math.exp(-0.14 * t);
    const pure = amp * decay * Math.sin(freq * t + phase);
    const n = (rand() - 0.5) * 2 * noise;
    const val = Number((pure + n).toFixed(3));
    signal.push(val);
    upperEnv.push(Number((amp * decay).toFixed(3)));
    lowerEnv.push(Number((-amp * decay).toFixed(3)));

    if (pure >= 0) positiveEnergy += pure * pure;
    else negativeEnergy += pure * pure;
    noiseEnergy += n * n;
  }

  const timeSeriesOption = {
    backgroundColor: 'transparent',
    title: {
      text: 'Damped Parametric Signal',
      subtext: 'f=' + freq.toFixed(1) + 'Hz  A=' + amp.toFixed(1) + '  noise=' + noise.toFixed(2),
      left: 12,
      top: 8,
    },
    tooltip: { trigger: 'axis' },
    legend: { top: 10, right: 12 },
    grid: { left: 46, right: 20, top: 60, bottom: 38 },
    dataZoom: [{ type: 'inside' }],
    xAxis: {
      type: 'category',
      data: xs.map((x: number) => x.toFixed(2)),
    },
    yAxis: {
      type: 'value',
      min: -5,
      max: 5,
    },
    series: [
      {
        name: 'Signal',
        type: 'line',
        smooth: true,
        showSymbol: false,
        lineStyle: { width: 2.5, color: '#ff7700' },
        areaStyle: { color: 'rgba(255, 119, 0, 0.16)' },
        data: signal,
      },
      ...(showEnvelope
        ? [
            {
              name: '+Envelope',
              type: 'line',
              showSymbol: false,
              lineStyle: { width: 1.5, type: 'dashed', color: '#00afb5' },
              data: upperEnv,
            },
            {
              name: '-Envelope',
              type: 'line',
              showSymbol: false,
              lineStyle: { width: 1.5, type: 'dashed', color: '#00afb5' },
              data: lowerEnv,
            },
          ]
        : []),
    ],
  };

  const pieOption = {
    backgroundColor: 'transparent',
    title: {
      text: 'Energy Distribution (Linked)',
      left: 'center',
      top: 8,
    },
    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    legend: { bottom: 8 },
    series: [
      {
        name: 'Energy',
        type: 'pie',
        radius: ['42%', '70%'],
        center: ['50%', '52%'],
        itemStyle: { borderRadius: 6, borderWidth: 2 },
        label: { formatter: '{b}\\n{d}%' },
        data: [
          { value: Number(positiveEnergy.toFixed(2)), name: 'Positive Half-Wave', itemStyle: { color: '#ff7700' } },
          { value: Number(negativeEnergy.toFixed(2)), name: 'Negative Half-Wave', itemStyle: { color: '#00afb5' } },
          { value: Number(noiseEnergy.toFixed(2)), name: 'Noise Floor', itemStyle: { color: '#a30000' } },
        ],
      },
    ],
  };

  return {
    connect: true,
    charts: [timeSeriesOption, pieOption],
  };
}
`;

const PRESET_GEOSPATIAL_TIMELINE = `// @param regionScope: select = "World" ["World", "United States"] "Map Region"
// @param growthRate: number = 1.18 [0.8..1.6, step=0.02] "Annual Growth Rate"
// @param playSpeed: number = 1400 [400..3000, step=100] "Timeline Speed (ms)"
// @param metric: select = "Clean Compute (GW)" ["Clean Compute (GW)", "Grid Storage (TWh)", "Fiber Capacity (Tbps)"] "Regional Metric"

export function render(params: Record<string, any>) {
  const scope = String(params.regionScope ?? 'World');
  const growth = Number(params.growthRate ?? 1.18);
  const playSpeed = Number(params.playSpeed ?? 1400);
  const metric = String(params.metric ?? 'Clean Compute (GW)');

  const isUsa = scope === 'United States';
  const mapName = isUsa ? 'usa' : 'world-regions';
  const years = ['2021', '2022', '2023', '2024', '2025', '2026'];

  const hubs = isUsa
    ? [
        { name: 'Pacific NW', coord: [-120.5, 45.5], base: 24 },
        { name: 'California & SW', coord: [-115.5, 35.5], base: 48 },
        { name: 'Mountain West', coord: [-108.5, 42.5], base: 19 },
        { name: 'Plains & Texas', coord: [-98.5, 34.5], base: 44 },
        { name: 'Midwest', coord: [-87.5, 42.5], base: 34 },
        { name: 'Southeast', coord: [-84.0, 32.5], base: 36 },
        { name: 'Northeast', coord: [-74.5, 41.8], base: 46 },
      ]
    : [
        { name: 'North America', coord: [-100, 44], base: 42 },
        { name: 'South America', coord: [-60, -16], base: 18 },
        { name: 'Europe', coord: [15, 52], base: 38 },
        { name: 'Africa', coord: [20, 4], base: 14 },
        { name: 'Asia', coord: [96, 38], base: 52 },
        { name: 'Oceania', coord: [136, -24], base: 16 },
      ];

  const metricMultiplier =
    metric === 'Grid Storage (TWh)' ? 1.35 : metric === 'Fiber Capacity (Tbps)' ? 2.1 : 1.0;

  const options = years.map((year, yi) => {
    const scatterData = hubs.map((hub, hi) => {
      const seasonal = 1 + 0.08 * Math.sin(yi + hi);
      const val = Number((hub.base * metricMultiplier * Math.pow(growth, yi) * seasonal).toFixed(1));
      return {
        name: hub.name,
        value: [hub.coord[0], hub.coord[1], val],
        symbolSize: clamp(val * 0.28, 12, 46),
      };
    });

    return {
      title: {
        text: metric + ' (' + scope + ') — ' + year,
        subtext: 'Offline GeoJSON + ECharts native timeline',
        left: 16,
        top: 10,
      },
      series: [
        {
          name: metric,
          type: 'effectScatter',
          coordinateSystem: 'geo',
          rippleEffect: { brushType: 'stroke', scale: 3 },
          label: {
            show: true,
            position: 'right',
            formatter: '{b}',
            fontSize: 11,
          },
          itemStyle: { color: '#ff7700', shadowBlur: 10, shadowColor: '#efd28d' },
          data: scatterData,
        },
      ],
    };
  });

  return {
    baseOption: {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        formatter: '{b}: {c}',
      },
      timeline: {
        axisType: 'category',
        autoPlay: false,
        playInterval: playSpeed,
        bottom: 10,
        left: '10%',
        right: '10%',
        data: years,
        lineStyle: { color: '#00afb5' },
        controlStyle: { color: '#ff7700', borderColor: '#ff7700' },
        checkpointStyle: { color: '#ff7700', borderColor: '#efd28d' },
      },
      geo: {
        map: mapName,
        roam: true,
        zoom: 1.15,
        center: isUsa ? [-96, 38] : [12, 16],
        itemStyle: {
          areaColor: '#004777',
          borderColor: '#00afb5',
          borderWidth: 1,
        },
        emphasis: {
          itemStyle: { areaColor: '#0a5e96' },
        },
      },
      series: [{ type: 'effectScatter', coordinateSystem: 'geo', data: [] }],
    },
    options,
  };
}
`;

const PRESET_INFINITE_LOOP = `// @param triggerHang: boolean = false "Trigger Infinite Loop"
// @param safeBars: number = 6 [3..12, step=1] "Healthy Node Count"

export function render(params: Record<string, any>) {
  const triggerHang = Boolean(params.triggerHang ?? false);
  const safeBars = Math.floor(Number(params.safeBars ?? 6));

  if (triggerHang) {
    console.log('Entering intentional infinite loop inside QuickJS WASM...');
    while (true) {
      // QuickJS interrupt handler (1500ms) + main-thread watchdog (2500ms)
      // will terminate this cleanly without freezing the browser UI.
    }
  }

  const labels = Array.from({ length: safeBars }, (_, i) => 'Node ' + (i + 1));
  const values = labels.map((_, i) => Math.round(40 + 55 * Math.abs(Math.sin(i + 1))));

  return {
    backgroundColor: 'transparent',
    title: {
      text: 'Sandbox Healthy — Ready to Test Recovery',
      subtext: 'Flip "Trigger Infinite Loop" on to test the 1500ms QuickJS interrupt & watchdog',
      left: 14,
      top: 10,
    },
    tooltip: { trigger: 'axis' },
    grid: { left: 48, right: 24, top: 68, bottom: 36 },
    xAxis: {
      type: 'category',
      data: labels,
    },
    yAxis: {
      type: 'value',
    },
    series: [
      {
        name: 'Health Score',
        type: 'bar',
        data: values,
        itemStyle: { color: '#00afb5', borderRadius: [6, 6, 0, 0] },
      },
    ],
  };
}
`;

/** Ordered catalog of all 4 offline starter presets bundled with `jupyter-js`. */
export const NOTEBOOK_PRESETS: NotebookPreset[] = [
  {
    id: 'parametric-signal',
    title: 'Parametric Signal & Pie',
    subtitle: '60fps sliders + linked ECharts',
    code: PRESET_PARAMETRIC_SIGNAL,
  },
  {
    id: 'geo-timeline',
    title: 'Geospatial Time Series',
    subtitle: 'World & US GeoJSON + timeline',
    code: PRESET_GEOSPATIAL_TIMELINE,
  },
  {
    id: 'infinite-loop-test',
    title: 'Infinite Loop Safety',
    subtitle: 'WASM interrupt + watchdog',
    code: PRESET_INFINITE_LOOP,
  },
  {
    id: 'blank',
    title: 'Blank Canvas',
    subtitle: 'Empty notebook before calculation',
    code: '',
    blank: true,
  },
];

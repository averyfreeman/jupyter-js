export interface NotebookPreset {
  id: string;
  title: string;
  subtitle: string;
  code: string;
}

const PRESET_PARAMETRIC_SIGNAL = `// @param frequency: number = 2.2 [0.5..8, step=0.1]
// @param amplitude: number = 1.6 [0.2..4, step=0.1]
// @param noise: number = 0.25 [0..1.5, step=0.05]
// @param phase: number = 0 [0..6.28, step=0.1]
// @param showEnvelope: boolean = true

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
      textStyle: { color: '#e2e8f0', fontSize: 14 },
      subtextStyle: { color: '#94a3b8', fontSize: 11 },
    },
    tooltip: { trigger: 'axis' },
    legend: {
      top: 10,
      right: 12,
      textStyle: { color: '#cbd5e1', fontSize: 11 },
    },
    grid: { left: 46, right: 20, top: 60, bottom: 38 },
    dataZoom: [{ type: 'inside' }],
    xAxis: {
      type: 'category',
      data: xs.map((x: number) => x.toFixed(2)),
      axisLabel: { color: '#94a3b8' },
      axisLine: { lineStyle: { color: '#334155' } },
    },
    yAxis: {
      type: 'value',
      min: -5,
      max: 5,
      axisLabel: { color: '#94a3b8' },
      splitLine: { lineStyle: { color: '#1e293b' } },
    },
    series: [
      {
        name: 'Signal',
        type: 'line',
        smooth: true,
        showSymbol: false,
        lineStyle: { width: 2.5, color: '#38bdf8' },
        areaStyle: { color: 'rgba(56, 189, 248, 0.14)' },
        data: signal,
      },
      ...(showEnvelope
        ? [
            {
              name: '+Envelope',
              type: 'line',
              showSymbol: false,
              lineStyle: { width: 1.5, type: 'dashed', color: '#f59e0b' },
              data: upperEnv,
            },
            {
              name: '-Envelope',
              type: 'line',
              showSymbol: false,
              lineStyle: { width: 1.5, type: 'dashed', color: '#f59e0b' },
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
      textStyle: { color: '#e2e8f0', fontSize: 14 },
    },
    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    legend: {
      bottom: 8,
      textStyle: { color: '#cbd5e1', fontSize: 11 },
    },
    series: [
      {
        name: 'Energy',
        type: 'pie',
        radius: ['42%', '70%'],
        center: ['50%', '52%'],
        itemStyle: { borderRadius: 6, borderColor: '#0f172a', borderWidth: 2 },
        label: { color: '#e2e8f0', formatter: '{b}\\n{d}%' },
        data: [
          { value: Number(positiveEnergy.toFixed(2)), name: 'Positive Half-Wave', itemStyle: { color: '#38bdf8' } },
          { value: Number(negativeEnergy.toFixed(2)), name: 'Negative Half-Wave', itemStyle: { color: '#818cf8' } },
          { value: Number(noiseEnergy.toFixed(2)), name: 'Noise Floor', itemStyle: { color: '#f43f5e' } },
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

const PRESET_GEOSPATIAL_TIMELINE = `// @param growthRate: number = 1.18 [0.8..1.6, step=0.02]
// @param playSpeed: number = 1400 [400..3000, step=100]
// @param metric: select = "Clean Compute (GW)" ["Clean Compute (GW)", "Grid Storage (TWh)", "Fiber Capacity (Tbps)"]

export function render(params: Record<string, any>) {
  const growth = Number(params.growthRate ?? 1.18);
  const playSpeed = Number(params.playSpeed ?? 1400);
  const metric = String(params.metric ?? 'Clean Compute (GW)');

  const years = ['2021', '2022', '2023', '2024', '2025', '2026'];
  const hubs = [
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
        text: metric + ' — ' + year,
        subtext: 'Offline GeoJSON + ECharts native timeline',
        left: 16,
        top: 10,
        textStyle: { color: '#e2e8f0', fontSize: 15 },
        subtextStyle: { color: '#94a3b8', fontSize: 11 },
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
            color: '#e2e8f0',
            fontSize: 11,
          },
          itemStyle: { color: '#22d3ee', shadowBlur: 10, shadowColor: '#06b6d4' },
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
        label: { color: '#cbd5e1' },
        lineStyle: { color: '#475569' },
        controlStyle: { color: '#38bdf8', borderColor: '#38bdf8' },
        checkpointStyle: { color: '#22d3ee', borderColor: '#0e7490' },
      },
      geo: {
        map: 'world-regions',
        roam: true,
        zoom: 1.15,
        center: [12, 16],
        itemStyle: {
          areaColor: '#1e293b',
          borderColor: '#475569',
          borderWidth: 1,
        },
        emphasis: {
          itemStyle: { areaColor: '#334155' },
          label: { color: '#f8fafc' },
        },
      },
      series: [{ type: 'effectScatter', coordinateSystem: 'geo', data: [] }],
    },
    options,
  };
}
`;

const PRESET_INFINITE_LOOP = `// @param triggerHang: boolean = true
// @param safeBars: number = 6 [3..12, step=1]

export function render(params: Record<string, any>) {
  const triggerHang = Boolean(params.triggerHang ?? true);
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
      text: 'Sandbox Recovered — Safe Execution Mode',
      subtext: 'Toggle triggerHang back on to re-test interrupt/watchdog safety',
      left: 14,
      top: 10,
      textStyle: { color: '#34d399', fontSize: 15 },
      subtextStyle: { color: '#94a3b8', fontSize: 11 },
    },
    tooltip: { trigger: 'axis' },
    grid: { left: 48, right: 24, top: 68, bottom: 36 },
    xAxis: {
      type: 'category',
      data: labels,
      axisLabel: { color: '#cbd5e1' },
    },
    yAxis: {
      type: 'value',
      axisLabel: { color: '#94a3b8' },
      splitLine: { lineStyle: { color: '#1e293b' } },
    },
    series: [
      {
        name: 'Health Score',
        type: 'bar',
        data: values,
        itemStyle: { color: '#34d399', borderRadius: [6, 6, 0, 0] },
      },
    ],
  };
}
`;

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
    subtitle: 'Offline GeoJSON + timeline',
    code: PRESET_GEOSPATIAL_TIMELINE,
  },
  {
    id: 'infinite-loop-test',
    title: 'Infinite Loop Safety',
    subtitle: 'WASM interrupt + watchdog',
    code: PRESET_INFINITE_LOOP,
  },
];

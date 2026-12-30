export const WORLD_REGIONS_MAP_NAME = 'world-regions';

export interface GeoJsonFeature {
  type: 'Feature';
  properties: {
    name: string;
    cp: [number, number];
  };
  geometry: {
    type: 'Polygon';
    coordinates: number[][][];
  };
}

export interface GeoJsonFeatureCollection {
  type: 'FeatureCollection';
  features: GeoJsonFeature[];
}

export const WORLD_REGIONS_GEOJSON: GeoJsonFeatureCollection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { name: 'North America', cp: [-100, 44] },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-165, 65],
            [-135, 70],
            [-95, 68],
            [-62, 52],
            [-68, 42],
            [-80, 26],
            [-90, 16],
            [-106, 20],
            [-118, 32],
            [-126, 48],
            [-148, 60],
            [-165, 65],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'South America', cp: [-60, -16] },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-80, 10],
            [-62, 10],
            [-35, -6],
            [-40, -22],
            [-54, -36],
            [-68, -54],
            [-74, -46],
            [-72, -18],
            [-81, -4],
            [-80, 10],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Europe', cp: [15, 52] },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-10, 36],
            [4, 38],
            [18, 40],
            [30, 42],
            [42, 48],
            [46, 62],
            [28, 70],
            [8, 68],
            [-4, 58],
            [-10, 44],
            [-10, 36],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Africa', cp: [20, 4] },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-16, 16],
            [-6, 35],
            [12, 36],
            [32, 31],
            [44, 12],
            [50, 10],
            [40, -12],
            [32, -26],
            [20, -35],
            [12, -18],
            [8, 4],
            [-8, 6],
            [-16, 16],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Asia', cp: [96, 38] },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [44, 42],
            [50, 62],
            [88, 72],
            [138, 68],
            [162, 60],
            [142, 44],
            [126, 36],
            [120, 22],
            [106, 10],
            [96, 16],
            [80, 8],
            [68, 24],
            [56, 26],
            [42, 32],
            [44, 42],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Oceania', cp: [136, -24] },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [114, -22],
            [128, -14],
            [144, -12],
            [154, -26],
            [148, -38],
            [134, -34],
            [116, -34],
            [114, -22],
          ],
        ],
      },
    },
  ],
};

/**
 * Offline simplified world macro-regions GeoJSON map (`world-regions`, 6 continents)
 * pre-registered with Apache ECharts for offline geospatial visualizations.
 *
 * @module
 */

/** Built-in ECharts map name for the 6-continent world regions GeoJSON. */
export const WORLD_REGIONS_MAP_NAME = 'world-regions';

/** Minimal GeoJSON polygon feature compatible with `echarts.registerMap()`. */
export interface GeoJsonFeature {
  /** GeoJSON feature discriminator. */
  type: 'Feature';
  /** Region display name and `[lon, lat]` centroid label point (`cp`). */
  properties: {
    /** Region name matched by ECharts map series data items. */
    name: string;
    /** Label center coordinate `[longitude, latitude]`. */
    cp: [number, number];
  };
  /** Polygon ring coordinates in WGS84 `[lon, lat]` degrees. */
  geometry: {
    /** GeoJSON polygon geometry type. */
    type: 'Polygon';
    /** Closed outer (and optional inner) coordinate rings. */
    coordinates: number[][][];
  };
}

/** Minimal GeoJSON FeatureCollection accepted by `echarts.registerMap()`. */
export interface GeoJsonFeatureCollection {
  /** GeoJSON collection discriminator. */
  type: 'FeatureCollection';
  /** Non-empty list of polygon features. */
  features: GeoJsonFeature[];
}

/** Bundled offline 6-continent GeoJSON FeatureCollection registered under `'world-regions'`. */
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

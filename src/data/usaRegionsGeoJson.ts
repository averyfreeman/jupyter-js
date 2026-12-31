/**
 * Offline simplified United States macro-regions GeoJSON map (`usa`, 7 regions;
 * aliased as `'USA'` and `'US'`) pre-registered with Apache ECharts.
 *
 * @module
 */
import type { GeoJsonFeatureCollection } from './worldRegionsGeoJson';

/** Built-in ECharts map name for the 7-region United States GeoJSON. */
export const USA_MAP_NAME = 'usa';

/** Bundled offline 7-region US GeoJSON FeatureCollection registered under `'usa'`, `'USA'`, and `'US'`. */
export const USA_GEOJSON: GeoJsonFeatureCollection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { name: 'Pacific Northwest', cp: [-120.5, 45.5] },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-124.7, 48.4],
            [-116.9, 49.0],
            [-116.5, 42.0],
            [-124.2, 42.0],
            [-124.7, 48.4],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'California & Southwest', cp: [-115.5, 35.5] },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-124.2, 42.0],
            [-109.0, 42.0],
            [-109.0, 31.3],
            [-114.8, 32.5],
            [-117.2, 32.6],
            [-120.6, 34.6],
            [-122.5, 37.8],
            [-124.2, 42.0],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Mountain West', cp: [-108.5, 42.5] },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-116.9, 49.0],
            [-104.0, 49.0],
            [-102.0, 37.0],
            [-109.0, 37.0],
            [-109.0, 42.0],
            [-116.5, 42.0],
            [-116.9, 49.0],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Great Plains & Texas', cp: [-98.5, 34.5] },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-104.0, 49.0],
            [-94.5, 49.0],
            [-94.0, 29.5],
            [-97.2, 26.0],
            [-103.5, 29.0],
            [-106.5, 31.8],
            [-109.0, 31.3],
            [-109.0, 37.0],
            [-102.0, 37.0],
            [-104.0, 49.0],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Midwest & Great Lakes', cp: [-87.5, 42.5] },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-94.5, 49.0],
            [-82.5, 46.5],
            [-80.5, 41.5],
            [-84.5, 37.0],
            [-94.2, 36.5],
            [-94.5, 49.0],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Southeast', cp: [-84.0, 32.5] },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-94.2, 36.5],
            [-75.5, 36.5],
            [-80.2, 25.2],
            [-82.8, 27.5],
            [-85.5, 30.0],
            [-89.5, 29.2],
            [-94.0, 29.5],
            [-94.2, 36.5],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Northeast & Mid-Atlantic', cp: [-74.5, 41.8] },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-80.5, 41.5],
            [-75.0, 45.0],
            [-67.0, 47.2],
            [-67.0, 44.5],
            [-70.0, 41.6],
            [-74.0, 40.5],
            [-75.5, 36.5],
            [-84.5, 37.0],
            [-80.5, 41.5],
          ],
        ],
      },
    },
  ],
};

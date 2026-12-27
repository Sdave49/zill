import type { StyleSpecification } from 'maplibre-gl';

export type BasemapMode = 'map' | 'satellite';

export const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

export const SATELLITE_TILE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

export const SATELLITE_ATTRIBUTION = '© Esri, Maxar, Earthstar Geographics';

export const FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [
    {
      id: 'zill-fallback-bg',
      type: 'background',
      paint: {
        'background-color': '#F7F5F0',
      },
    },
  ],
};

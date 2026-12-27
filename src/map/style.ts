import type { StyleSpecification } from 'maplibre-gl';

export const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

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

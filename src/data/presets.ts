import type { RoutePreset } from '../types/geo';

export interface PresetEntry extends RoutePreset {
  readonly needsIndoor?: boolean;
}

/** Approximate starting coordinates from SPEC §8; owner verifies real entrances on openstreetmap.org. */
export const PRESETS: readonly PresetEntry[] = [
  {
    id: 'm1',
    zone: 'marina',
    label: 'Metro to Marina Mall',
    fromName: 'DMCC Metro',
    toName: 'Marina Mall',
    from: [55.1386, 25.071],
    to: [55.1404, 25.07645],
  },
  {
    id: 'm2',
    zone: 'marina',
    label: 'Metro to The Walk',
    fromName: 'DMCC Metro',
    toName: 'The Walk, JBR',
    from: [55.1386, 25.071],
    to: [55.134, 25.0785],
  },
  {
    id: 'm3',
    zone: 'marina',
    label: 'Sobha Metro to the water',
    fromName: 'Sobha Realty',
    toName: 'Marina Walk',
    from: [55.14759, 25.07995],
    to: [55.1425, 25.0802],
  },
  {
    id: 'm4',
    zone: 'marina',
    label: 'Mall to the beach side',
    fromName: 'Marina Mall',
    toName: 'JBR',
    from: [55.1404, 25.07645],
    to: [55.1325, 25.0778],
  },
  {
    id: 'd1',
    zone: 'downtown',
    label: 'Metro to Dubai Mall',
    fromName: 'Burj Khalifa Metro',
    toName: 'Metro Link entrance',
    from: [55.2696, 25.2014],
    to: [55.279, 25.1985],
  },
  {
    id: 'd2',
    zone: 'downtown',
    label: 'Metro to the Boulevard',
    fromName: 'Burj Khalifa Metro',
    toName: 'Boulevard',
    from: [55.2696, 25.2014],
    to: [55.279, 25.1938],
  },
  {
    id: 'd3',
    zone: 'downtown',
    label: 'Fountain side to Souk',
    fromName: 'Mall waterfront',
    toName: 'Souk Al Bahar',
    from: [55.278, 25.1962],
    to: [55.2768, 25.1945],
  },
  {
    id: 'd4',
    zone: 'downtown',
    label: 'Opera to Dubai Mall',
    fromName: 'Dubai Opera',
    toName: 'Fashion Avenue',
    from: [55.2722, 25.1952],
    to: [55.2776, 25.1978],
  },
];

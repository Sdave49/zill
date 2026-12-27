import type { BBox, LngLat, ZoneId } from '../types/geo';

export interface ZoneConfig {
  readonly id: ZoneId;
  readonly label: string;
  readonly bbox: BBox;
  readonly center: LngLat;
  readonly zoom: number;
  readonly pitch: number;
  readonly bearing: number;
  readonly dataUrl: string;
}

export const ZONES: Readonly<Record<ZoneId, ZoneConfig>> = {
  marina: {
    id: 'marina',
    label: 'Dubai Marina',
    bbox: [55.128, 25.067, 55.15, 25.085],
    center: [55.1392, 25.0765],
    zoom: 15.2,
    pitch: 50,
    bearing: -20,
    dataUrl: '/data/marina.json',
  },
  downtown: {
    id: 'downtown',
    label: 'Downtown',
    bbox: [55.266, 25.19, 55.283, 25.204],
    center: [55.2747, 25.1975],
    zoom: 15.4,
    pitch: 50,
    bearing: 0,
    dataUrl: '/data/downtown.json',
  },
};

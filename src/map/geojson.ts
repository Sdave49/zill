import type { Feature, FeatureCollection, LineString, Point, Polygon } from 'geojson';
import type {
  Building,
  CoolingHub,
  ExposureKind,
  HubAccess,
  LngLat,
  PathRun,
} from '../types/geo';

export type BuildingProps = {
  readonly h: number;
};

export type RouteRunProps = {
  readonly kind: ExposureKind;
};

export type HubProps = {
  readonly id: string;
  readonly name: string;
  readonly access: HubAccess;
};

export type EmptyProps = Readonly<Record<string, never>>;

export function emptyFC<G extends Polygon | LineString | Point, P = EmptyProps>(): FeatureCollection<G, P> {
  return { type: 'FeatureCollection', features: [] };
}

function closeRing(ring: readonly LngLat[]): [number, number][] {
  const closed: [number, number][] = ring.map(([lng, lat]) => [lng, lat]);
  const first = closed[0];
  const last = closed[closed.length - 1];
  if (first && last && (first[0] !== last[0] || first[1] !== last[1])) {
    closed.push([first[0], first[1]]);
  }
  return closed;
}

export function buildingsFC(buildings: readonly Building[]): FeatureCollection<Polygon, BuildingProps> {
  const features: Feature<Polygon, BuildingProps>[] = [];
  for (let i = 0; i < buildings.length; i++) {
    const building = buildings[i]!;
    if (building.ring.length < 3) continue;
    features.push({
      type: 'Feature',
      properties: { h: building.heightM },
      geometry: {
        type: 'Polygon',
        coordinates: [closeRing(building.ring)],
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

export function shadowsFC(
  polygons: readonly (readonly LngLat[])[],
): FeatureCollection<Polygon, EmptyProps> {
  const features: Feature<Polygon, EmptyProps>[] = [];
  for (let i = 0; i < polygons.length; i++) {
    const ring = polygons[i]!;
    if (ring.length < 3) continue;
    features.push({
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'Polygon',
        coordinates: [closeRing(ring)],
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

export function routeFC(runs: readonly PathRun[]): FeatureCollection<LineString, RouteRunProps> {
  const features: Feature<LineString, RouteRunProps>[] = [];
  for (let i = 0; i < runs.length; i++) {
    const run = runs[i]!;
    if (run.coords.length < 2) continue;
    features.push({
      type: 'Feature',
      properties: { kind: run.kind },
      geometry: {
        type: 'LineString',
        coordinates: run.coords.map(([lng, lat]) => [lng, lat]),
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

export function shortestFC(coords: readonly LngLat[]): FeatureCollection<LineString, EmptyProps> {
  if (coords.length < 2) return emptyFC<LineString>();
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: coords.map(([lng, lat]) => [lng, lat]),
        },
      },
    ],
  };
}

export function gapFC(
  segments: readonly (readonly [LngLat, LngLat])[],
): FeatureCollection<LineString, EmptyProps> {
  const features: Feature<LineString, EmptyProps>[] = segments.map(([a, b]) => ({
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'LineString',
      coordinates: [
        [a[0], a[1]],
        [b[0], b[1]],
      ],
    },
  }));
  return { type: 'FeatureCollection', features };
}

export function hubsFC(hubs: readonly CoolingHub[]): FeatureCollection<Point, HubProps> {
  const features: Feature<Point, HubProps>[] = hubs.map((hub) => ({
    type: 'Feature',
    properties: {
      id: hub.id,
      name: hub.name,
      access: hub.access,
    },
    geometry: {
      type: 'Point',
      coordinates: [hub.location[0], hub.location[1]],
    },
  }));
  return { type: 'FeatureCollection', features };
}

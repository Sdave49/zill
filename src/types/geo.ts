/**
 * Zill data contracts. Single source of truth; docs/SPEC.md embeds this file.
 * Do not edit without an explicit instruction from the project owner.
 *
 * Units: metres, seconds, degrees. "minutes" means minutes after midnight, Dubai time (UTC+4, no DST).
 */

export type LngLat = readonly [lng: number, lat: number];
/** Local tangent-plane point in metres: x = east, y = north. */
export type LocalPoint = readonly [x: number, y: number];
export type BBox = readonly [west: number, south: number, east: number, north: number];

export type ZoneId = 'marina' | 'downtown';
export type SeasonId = 'winter' | 'summer';
export type RoutingMode = 'commuter' | 'rider' | 'heat';
/** 'covered' is roofed but not air-conditioned. */
export type CoverType = 'open' | 'covered' | 'indoor-ac';
export type ExposureKind = 'sun' | 'shade' | 'ac';
export type HeightSource = 'override' | 'height' | 'levels' | 'default';

export interface OpeningHours {
  openMin: number;
  closeMin: number;
}

export interface Building {
  id: string;
  /** Outer ring, not repeated at the end. */
  ring: readonly LngLat[];
  heightM: number;
  heightSource: HeightSource;
}

export interface WalkEdge {
  /** Index into ZoneDataset.nodes. */
  a: number;
  b: number;
  lengthM: number;
  cover: CoverType;
  stairs: boolean;
  /** null means always open. */
  hours: OpeningHours | null;
  name: string | null;
}

export interface ZoneMeta {
  id: ZoneId;
  label: string;
  bbox: BBox;
  center: LngLat;
  extractedAt: string;
  source: 'OpenStreetMap';
  buildingCount: number;
  nodeCount: number;
  edgeCount: number;
  /** 0..1 share of buildings whose height is the 14 m default. */
  defaultHeightShare: number;
}

export interface ZoneDataset {
  version: 1;
  meta: ZoneMeta;
  nodes: readonly LngLat[];
  edges: readonly WalkEdge[];
  buildings: readonly Building[];
}

export type HubKind = 'rider-rest' | 'metro-station' | 'mall';
export type HubAccess = 'public' | 'riders';
export type HubAmenity = 'ac' | 'water' | 'charging' | 'bike-parking';

export interface CoolingHub {
  id: string;
  zone: ZoneId;
  name: string;
  kind: HubKind;
  access: HubAccess;
  location: LngLat;
  amenities: readonly HubAmenity[];
  /** 1..12, or null for year-round. */
  seasonalMonths: readonly number[] | null;
  hours: OpeningHours | null;
  sourceUrl: string;
  /** ISO date on which a human checked the entry. */
  checkedOn: string;
}

export interface RoutePreset {
  id: string;
  zone: ZoneId;
  label: string;
  fromName: string;
  toName: string;
  from: LngLat;
  to: LngLat;
}

export interface SunPosition {
  /** Clockwise from north: 0 = N, 90 = E (suncalc 2.x convention). */
  azimuthDeg: number;
  altitudeDeg: number;
}

export interface SunState extends SunPosition {
  season: SeasonId;
  minutes: number;
  isDay: boolean;
}

export interface ModeWeights {
  /** Extra cost per metre in full sun, before the irradiance factor. */
  sunPenalty: number;
  /** Cost multiplier on indoor-ac edges, <= 1. */
  acMultiplier: number;
  /** Cost multiplier on edges near a cooling hub, <= 1. */
  hubMultiplier: number;
  /** Caps on unbroken direct sun, tried in order. Infinity means no cap. */
  streakCapsSec: readonly number[];
}

/** Direct-sun summary of one edge in one direction of travel. */
export interface EdgeExposure {
  sunSec: number;
  /** Sun seconds before the first shaded sample. */
  leadSunSec: number;
  /** Sun seconds after the last shaded sample. */
  trailSunSec: number;
  maxSunRunSec: number;
  /** True when no sample is shaded. */
  allSun: boolean;
}

/** A contiguous stretch of one exposure kind, ready to draw. */
export interface PathRun {
  kind: ExposureKind;
  lengthM: number;
  coords: readonly LngLat[];
}

export interface RouteResult {
  nodeIds: readonly number[];
  coords: readonly LngLat[];
  runs: readonly PathRun[];
  lengthM: number;
  durationSec: number;
  sunSec: number;
  shadeSec: number;
  acSec: number;
  longestSunSec: number;
}

export interface RouteComparison {
  shortest: RouteResult;
  cool: RouteResult;
  extraSec: number;
  /** null when the shortest path has under 10 s of sun. Negative means more sun. */
  sunReductionPct: number | null;
  identical: boolean;
  /** The streak cap that was met, or null when none applied. */
  streakCapSec: number | null;
}

export type RouteFailure = 'no-path' | 'same-point';

export type ComparisonOutcome =
  | { ok: true; value: RouteComparison }
  | { ok: false; reason: RouteFailure };

export interface HubRoute {
  hub: CoolingHub;
  route: RouteResult;
}

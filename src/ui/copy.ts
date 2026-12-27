import type { HubAmenity, RoutingMode, SeasonId, ZoneId } from '../types/geo';
import { formatMetres } from './format';

export type Notice =
  | { readonly kind: 'data-error'; readonly zone: ZoneId }
  | { readonly kind: 'tiles-down' }
  | { readonly kind: 'loading'; readonly zone: ZoneId }
  | { readonly kind: 'no-start' }
  | { readonly kind: 'no-end' }
  | { readonly kind: 'snap-error' }
  | { readonly kind: 'no-path' }
  | { readonly kind: 'same-point' }
  | { readonly kind: 'night' }
  | { readonly kind: 'link-closed'; readonly afterClosing: boolean }
  | { readonly kind: 'noon-overhead' }
  | { readonly kind: 'snap-offset'; readonly startGapM: number | null; readonly endGapM: number | null }
  | { readonly kind: 'identical' };

export const COPY = {
  wordmark: 'Zill',
  subtitle: 'Walk Dubai with less sun.',
  zones: {
    marina: 'Dubai Marina',
    downtown: 'Downtown',
  } satisfies Readonly<Record<ZoneId, string>>,
  zonesAriaLabel: 'District',
  presetsHeading: 'Try a walk',
  mapHint: 'Or click the map to set your own start and end.',
  modes: {
    commuter: 'Commuter',
    rider: 'Rider on foot',
    heat: 'Heat-sensitive',
  } satisfies Readonly<Record<RoutingMode, string>>,
  modeHelp: {
    commuter: 'Balances distance and shade.',
    rider: 'Favours shade and passes near cooling hubs.',
    heat: 'Tries to limit each stretch in direct sun.',
  } satisfies Readonly<Record<RoutingMode, string>>,
  seasons: {
    summer: 'July 15',
    winter: 'December 29',
  } satisfies Readonly<Record<SeasonId, string>>,
  seasonsAriaLabel: 'Date',
  sliderLabel: 'Time of day',
  hubButton: 'Find a cooling hub',
  methodLink: 'How this is calculated',
  headline: {
    longer: (extra: string) => `${extra} longer walk`,
    same: 'No extra walking',
    shorter: (extra: string) => `${extra} shorter walk`,
  },
  subHeadline: {
    lessSun: (pct: number) => `${pct}% less direct sun`,
    moreSun: (pct: number) => `${pct}% more direct sun`,
    littleSun: 'Little sun on either route',
  },
  tableRows: {
    walkingTime: 'Walking time',
    distance: 'Distance',
    sunTime: 'Time in direct sun',
    longestSun: 'Longest stretch in sun',
  },
  tableColumns: {
    shortest: 'Shortest',
    cool: 'Zill',
  },
  barLegend: {
    sun: 'Sun',
    shade: 'Shade',
    ac: 'Air-conditioned',
  },
  capMet: (cap: string) => `No sun stretch longer than ${cap}.`,
  capNotMet: 'No route here keeps every sun stretch under 5 min.',
  estimateNote: 'Estimated from building shadows. Not a safety guarantee.',
  legend: {
    shortest: 'Shortest path',
    cool: 'Zill path',
    ac: 'Indoor, air-conditioned',
    shadow: 'Building shadow',
    hub: 'Cooling hub',
    riderHub: 'Riders-only hub',
  },
  loading: (zoneLabel: string) => `Loading ${zoneLabel} streets and buildings…`,
  dataError: {
    message: (zoneLabel: string) =>
      `Couldn’t load ${zoneLabel}. Check your connection and try again.`,
    retry: 'Try again',
  },
  tilesDown: 'Background map unavailable. Routes and shadows still work.',
  noPath: 'No walkable path between these points. Try another spot or a preset.',
  samePoint: 'Start and end are the same spot. Pick a different end.',
  snapError: 'No walkway within 150 m of that spot. Click nearer a street.',
  noStartYet: 'Click the map to set your start.',
  noEndYet: 'Now click your destination.',
  night: 'The sun is down at this time, so there is no sun to avoid.',
  identical: 'The shortest way is already the best at this time.',
  linkClosed: {
    beforeOpen: 'Dubai Mall Metro Link is closed until 10:00.',
    afterClose: 'Dubai Mall Metro Link is closed for the night.',
  },
  noonOverhead: 'The sun is nearly overhead, so buildings give little shade.',
  snapOffset: {
    start: (gapM: number) =>
      `Route starts at the nearest open point (${formatMetres(gapM)} from pin).`,
    end: (gapM: number) =>
      `Route ends at the nearest open point (${formatMetres(gapM)} from pin).`,
    both: (startGapM: number, endGapM: number) =>
      `Route starts and ends at the nearest open points (${formatMetres(startGapM)} and ${formatMetres(endGapM)} from pins).`,
  },
  hub: {
    result: (name: string, duration: string) => `${name}, ${duration} away`,
    none: 'No open cooling hub reachable from here at this time.',
    needsStart: 'Set a start point first.',
    ridersOnly: 'Delivery riders only',
    openToEveryone: 'Open to everyone',
    dmccSummer2026: 'Listed for summer 2026',
    source: 'Source',
    amenities: {
      ac: 'Air-conditioned',
      water: 'Drinking water',
      charging: 'Phone charging',
      'bike-parking': 'Bike parking',
    } satisfies Readonly<Record<HubAmenity, string>>,
  },
  sheet: {
    moreOptions: 'More options',
    fewerOptions: 'Fewer options',
  },
  panels: {
    controls: 'Controls',
    collapseControls: 'Collapse route controls',
    expandControls: 'Expand route controls',
    collapseComparison: 'Collapse route comparison',
    expandComparison: 'Expand route comparison',
    toggleShortcutHint: 'H',
    hub: 'Cooling hub',
    noHub: 'No hub',
    route: 'Route',
    samePoint: 'Same point',
    noPath: 'No path',
    littleSun: 'Little sun',
  },
  basemapAriaLabel: 'Base map style',
  basemap: {
    map: 'Map',
    satellite: 'Satellite',
  },
  methodClose: 'Close',
  markers: {
    start: 'A',
    end: 'B',
  },
  method: {
    paragraphs: [
      'Zill works out where the sun is for the date and time you pick, throws a shadow from each building in OpenStreetMap, and checks every few metres of each walkway.',
      'It does not know about trees, awnings, construction, humidity or air temperature. Buildings with no recorded height are assumed to be 14 m. Indoor opening hours are partly assumed and may change. Treat results as estimates.',
      'Map data © OpenStreetMap contributors. Tiles: OpenFreeMap.',
    ],
  },
} as const;

export function getNoticeText(notice: Notice): string {
  switch (notice.kind) {
    case 'data-error':
      return COPY.dataError.message(COPY.zones[notice.zone]);
    case 'tiles-down':
      return COPY.tilesDown;
    case 'loading':
      return COPY.loading(COPY.zones[notice.zone]);
    case 'no-start':
      return COPY.noStartYet;
    case 'no-end':
      return COPY.noEndYet;
    case 'snap-error':
      return COPY.snapError;
    case 'no-path':
      return COPY.noPath;
    case 'same-point':
      return COPY.samePoint;
    case 'night':
      return COPY.night;
    case 'link-closed':
      return notice.afterClosing ? COPY.linkClosed.afterClose : COPY.linkClosed.beforeOpen;
    case 'noon-overhead':
      return COPY.noonOverhead;
    case 'snap-offset':
      if (notice.startGapM !== null && notice.endGapM !== null) {
        return COPY.snapOffset.both(notice.startGapM, notice.endGapM);
      }
      if (notice.startGapM !== null) {
        return COPY.snapOffset.start(notice.startGapM);
      }
      return COPY.snapOffset.end(notice.endGapM ?? 0);
    case 'identical':
      return COPY.identical;
  }
}

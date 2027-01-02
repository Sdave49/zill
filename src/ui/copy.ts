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
  tabs: {
    shadegap: 'Shade Gap',
    route: 'Route',
  },
  tabsAriaLabel: 'View mode',
  zones: {
    marina: 'Dubai Marina',
    downtown: 'Downtown',
  } satisfies Readonly<Record<ZoneId, string>>,
  zonesShort: {
    marina: 'Marina',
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
  methodLink: 'Method',
  methodHeading: 'How this is calculated',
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
  shadeGap: {
    updating: 'Updating',
    rankingRunnerUps: (checked: number, total: number) => `Ranking runner-ups ${checked}/${total}`,
    retry: 'Retry',
    sunLimitLabel: 'Sun limit',
    sunLimitAriaLabel: 'Unbroken sun limit in seconds',
    captionDistance: 'by distance',
    captionSeason: (season: SeasonId) => (season === 'summer' ? 'in July sun' : 'in December sun'),
    captionCanopies: (count: number) =>
      count === 1 ? 'with 1 canopy' : `with ${count} canopies`,
    furtherOptions: 'Further options',
    runnerUpsLabel: 'Runner-ups',
    runnerUpsFewerNote: (count: number) =>
      count === 0 ? 'No further runner-ups found.' : `Only ${count} of 5 runner-ups found.`,
    blockedLegend: 'Blocked',
    blockPauseHint: 'Pause Play day to block corridors',
    stressChartAriaLabel: 'Six-hour canopy stress test',
    stressChartSweeping: (done: number, total: number) => `Sweeping ${done}/${total}`,
    stressAssumedFlag: 'Assumed hours',
    copyLink: 'Copy link',
    copiedLink: 'Copied',
    copyFailed: 'Copy failed',
    exportGeoJson: 'GeoJSON',
    exportCsv: 'CSV',
    exportBrief: 'Brief',
    noCanopyGain: 'No single walkway adds buildings at this hour.',
    fixedCaption: (clock: string) => `Canopies chosen at ${clock}, held fixed`,
    selectHint: 'Click any building for its walk.',
    closeWitness: 'Back',
    beforeLabel: 'Before (shortest)',
    afterLabel: 'After (with canopies)',
    lostWitnessNote: 'No walk meets the sun limit within 10 minutes.',
    tooFarWitnessNote: 'Outside the 10-minute walk radius from metro stations.',
    notCountedWitnessNote: 'More than 60 m from the mapped walkway graph.',
    longestSun: 'longest sun',
    distance: 'distance',
    categories: {
      reachable: 'Reachable',
      lostToSun: 'Lost to sun',
      reconnected: 'Won back by canopy',
      tooFar: 'Over 10 min',
      notCounted: 'Not counted',
    },
    categoriesShort: {
      reachable: 'reach',
      lostToSun: 'lost',
      reconnected: 'back',
      tooFar: 'far',
      notCounted: 'unmapped',
    },
  },
  playDay: {
    play: 'Play day',
    pause: 'Pause',
    step: 'Step day',
    ariaPlay: 'Play day from 06:30 to 18:30',
    ariaPause: 'Pause day playback',
    ariaStep: 'Step forward 15 minutes',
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
    routeHeading: 'Route finder',
    paragraphs: [
      'Zill works out where the sun is for the date and time you pick, throws a shadow from each building in OpenStreetMap, and checks every few metres of each walkway.',
      'It does not know about trees, awnings, construction, humidity or air temperature. Buildings with no recorded height are assumed to be 14 m. Indoor opening hours are partly assumed and may change. Results show estimated direct sun, not temperature or safety.',
      'Map data © OpenStreetMap contributors. Tiles: OpenFreeMap.',
    ],
    shadeGapHeading: 'Shade Gap',
    shadeGapParagraphs: [
      'Buildings stand in for destinations, not people. Reachability is measured up to 810 m (10 minutes at 1.35 m/s) from metro station points in OpenStreetMap, not surveyed entrances.',
      'The search forbids doubling back, which is a conservative heuristic and can miss a longer path that resets sun exposure. Canopy placement is greedy (one whole 20–60 m open walkway at a time by gain per metre), not globally optimal.',
      'Drawn canopies are schematic 4 m slabs. The model assumes the entire segment is shaded at every hour, not the shadow cast by the drawn shape. No check of utilities or land ownership has been made. Results are estimated direct sun, not temperature or safety.',
      'Three canopies add 24 to 59 buildings across tested building-height assumptions. Removing default-height buildings moved the height test most (Marina baseline 70 to 29 and gain +59 vs +24 at 0.5×–1.5×; Downtown baseline 55 to 48 and gain +19 vs +13 at 0.5×–1.5×), while changing the time of day or sun limit (90 s / 300 s) replaced all 3 chosen edges in both zones (0/3 overlap; Marina +11 to +43, Downtown +0 at 08:00 to +28 at 90 s). SHADOW_CAP_M 500 vs 2000 gave identical counts across every height variant at 13:00.',
      'The sensitivity sweep tests how much results depend on assumptions. It does not test accuracy. The photo check scored 4 of 8, below the 6 of 8 from always guessing shade.',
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

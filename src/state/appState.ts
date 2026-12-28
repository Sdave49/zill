import { PRESETS } from '../data/presets';
import type { ShadeGapCapSec } from '../engine/shadeGap/types';
import type { LngLat, RoutePreset, RoutingMode, SeasonId, ZoneId } from '../types/geo';

export const MIN_SLIDER_MINUTES = 390;
export const MAX_SLIDER_MINUTES = 1110;
export const SLIDER_STEP_MINUTES = 5;

export type AppTab = 'shadegap' | 'route';

export interface RouteTabState {
  readonly zone: ZoneId;
  readonly season: SeasonId;
  readonly minutes: number;
  readonly mode: RoutingMode;
  readonly from: LngLat | null;
  readonly to: LngLat | null;
  readonly presetId: string | null;
  readonly hubTarget: boolean;
}

export interface ShadeGapTabState {
  readonly zone: ZoneId;
  readonly season: SeasonId;
  readonly minutes: number;
  readonly capSec: ShadeGapCapSec;
  readonly selectedBuildingId: string | null;
}

export interface AppState {
  readonly activeTab: AppTab;
  readonly route: RouteTabState;
  readonly shadeGap: ShadeGapTabState;
  readonly sheetOpen: boolean;
  readonly methodOpen: boolean;
  readonly chromeHidden: boolean;
}

export type Action =
  | { readonly type: 'SET_TAB'; readonly tab: AppTab }
  | { readonly type: 'SET_ZONE'; readonly zone: ZoneId }
  | { readonly type: 'SET_SEASON'; readonly season: SeasonId }
  | { readonly type: 'SET_MINUTES'; readonly minutes: number }
  | { readonly type: 'SET_CAP'; readonly capSec: ShadeGapCapSec }
  | { readonly type: 'SELECT_BUILDING'; readonly buildingId: string | null }
  | { readonly type: 'SET_MODE'; readonly mode: RoutingMode }
  | { readonly type: 'SELECT_PRESET'; readonly presetId: string }
  | { readonly type: 'MAP_CLICK'; readonly point: LngLat }
  | { readonly type: 'MOVE_FROM'; readonly point: LngLat }
  | { readonly type: 'MOVE_TO'; readonly point: LngLat }
  | { readonly type: 'SET_HUB_TARGET'; readonly active: boolean }
  | { readonly type: 'SET_SHEET_OPEN'; readonly open: boolean }
  | { readonly type: 'TOGGLE_SHEET' }
  | { readonly type: 'SET_METHOD_OPEN'; readonly open: boolean }
  | { readonly type: 'TOGGLE_CHROME_HIDDEN' };

function firstPresetForZone(zone: ZoneId): RoutePreset {
  const preset = PRESETS.find((entry) => entry.zone === zone);
  if (!preset) {
    throw new Error(`No presets configured for zone "${zone}".`);
  }
  return preset;
}

function clampMinutes(minutes: number): number {
  return Math.min(MAX_SLIDER_MINUTES, Math.max(MIN_SLIDER_MINUTES, Math.round(minutes)));
}

const initialRoutePreset = firstPresetForZone('downtown');

export const initialState: AppState = {
  activeTab: 'shadegap',
  route: {
    zone: 'downtown',
    season: 'summer',
    minutes: 960,
    mode: 'heat',
    from: initialRoutePreset.from,
    to: initialRoutePreset.to,
    presetId: initialRoutePreset.id,
    hubTarget: false,
  },
  shadeGap: {
    zone: 'marina',
    season: 'summer',
    minutes: 780, // 13:00
    capSec: 180,
    selectedBuildingId: null,
  },
  sheetOpen: false,
  methodOpen: false,
  chromeHidden: false,
};

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'SET_TAB':
      if (action.tab === state.activeTab) return state;
      return { ...state, activeTab: action.tab };
    case 'SET_ZONE': {
      if (state.activeTab === 'shadegap') {
        if (action.zone === state.shadeGap.zone) return state;
        return {
          ...state,
          shadeGap: {
            ...state.shadeGap,
            zone: action.zone,
            selectedBuildingId: null,
          },
        };
      }
      if (action.zone === state.route.zone) return state;
      const preset = firstPresetForZone(action.zone);
      return {
        ...state,
        route: {
          ...state.route,
          zone: action.zone,
          from: preset.from,
          to: preset.to,
          presetId: preset.id,
          hubTarget: false,
        },
      };
    }
    case 'SET_SEASON':
      if (state.activeTab === 'shadegap') {
        if (action.season === state.shadeGap.season) return state;
        return {
          ...state,
          shadeGap: {
            ...state.shadeGap,
            season: action.season,
            selectedBuildingId: null,
          },
        };
      }
      if (action.season === state.route.season) return state;
      return {
        ...state,
        route: { ...state.route, season: action.season },
      };
    case 'SET_MINUTES': {
      const minutes = clampMinutes(action.minutes);
      if (state.activeTab === 'shadegap') {
        if (minutes === state.shadeGap.minutes) return state;
        return {
          ...state,
          shadeGap: { ...state.shadeGap, minutes },
        };
      }
      if (minutes === state.route.minutes) return state;
      return {
        ...state,
        route: { ...state.route, minutes },
      };
    }
    case 'SET_CAP':
      if (action.capSec === state.shadeGap.capSec) return state;
      return {
        ...state,
        shadeGap: {
          ...state.shadeGap,
          capSec: action.capSec,
          selectedBuildingId: null,
        },
      };
    case 'SELECT_BUILDING':
      if (action.buildingId === state.shadeGap.selectedBuildingId) return state;
      return {
        ...state,
        shadeGap: { ...state.shadeGap, selectedBuildingId: action.buildingId },
      };
    case 'SET_MODE':
      if (action.mode === state.route.mode) return state;
      return {
        ...state,
        route: { ...state.route, mode: action.mode },
      };
    case 'SELECT_PRESET': {
      const preset = PRESETS.find((entry) => entry.id === action.presetId);
      if (!preset) return state;
      return {
        ...state,
        route: {
          ...state.route,
          zone: preset.zone,
          from: preset.from,
          to: preset.to,
          presetId: preset.id,
          hubTarget: false,
        },
      };
    }
    case 'MAP_CLICK':
      if (state.route.from === null || state.route.to !== null) {
        return {
          ...state,
          route: {
            ...state.route,
            from: action.point,
            to: null,
            presetId: null,
            hubTarget: false,
          },
        };
      }
      return {
        ...state,
        route: {
          ...state.route,
          to: action.point,
          presetId: null,
          hubTarget: false,
        },
      };
    case 'MOVE_FROM':
      return {
        ...state,
        route: {
          ...state.route,
          from: action.point,
          presetId: null,
          hubTarget: false,
        },
      };
    case 'MOVE_TO':
      return {
        ...state,
        route: {
          ...state.route,
          to: action.point,
          presetId: null,
          hubTarget: false,
        },
      };
    case 'SET_HUB_TARGET':
      if (action.active === state.route.hubTarget) return state;
      return {
        ...state,
        route: { ...state.route, hubTarget: action.active },
      };
    case 'SET_SHEET_OPEN':
      if (action.open === state.sheetOpen) return state;
      return { ...state, sheetOpen: action.open };
    case 'TOGGLE_SHEET':
      return { ...state, sheetOpen: !state.sheetOpen };
    case 'SET_METHOD_OPEN':
      if (action.open === state.methodOpen) return state;
      return { ...state, methodOpen: action.open };
    case 'TOGGLE_CHROME_HIDDEN':
      return { ...state, chromeHidden: !state.chromeHidden };
  }
}

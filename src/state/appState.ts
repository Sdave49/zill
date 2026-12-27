import { PRESETS } from '../data/presets';
import type { LngLat, RoutePreset, RoutingMode, SeasonId, ZoneId } from '../types/geo';

export const MIN_SLIDER_MINUTES = 390;
export const MAX_SLIDER_MINUTES = 1110;
export const SLIDER_STEP_MINUTES = 5;

export interface AppState {
  readonly zone: ZoneId;
  readonly season: SeasonId;
  readonly minutes: number;
  readonly mode: RoutingMode;
  readonly from: LngLat | null;
  readonly to: LngLat | null;
  readonly presetId: string | null;
  readonly hubTarget: boolean;
  readonly sheetOpen: boolean;
  readonly methodOpen: boolean;
}

export type Action =
  | { readonly type: 'SET_ZONE'; readonly zone: ZoneId }
  | { readonly type: 'SET_SEASON'; readonly season: SeasonId }
  | { readonly type: 'SET_MINUTES'; readonly minutes: number }
  | { readonly type: 'SET_MODE'; readonly mode: RoutingMode }
  | { readonly type: 'SELECT_PRESET'; readonly presetId: string }
  | { readonly type: 'MAP_CLICK'; readonly point: LngLat }
  | { readonly type: 'MOVE_FROM'; readonly point: LngLat }
  | { readonly type: 'MOVE_TO'; readonly point: LngLat }
  | { readonly type: 'SET_HUB_TARGET'; readonly active: boolean }
  | { readonly type: 'SET_SHEET_OPEN'; readonly open: boolean }
  | { readonly type: 'TOGGLE_SHEET' }
  | { readonly type: 'SET_METHOD_OPEN'; readonly open: boolean };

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

const initialPreset = firstPresetForZone('downtown');

export const initialState: AppState = {
  zone: 'downtown',
  season: 'summer',
  minutes: 960,
  mode: 'heat',
  from: initialPreset.from,
  to: initialPreset.to,
  presetId: initialPreset.id,
  hubTarget: false,
  sheetOpen: false,
  methodOpen: false,
};

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'SET_ZONE': {
      if (action.zone === state.zone) return state;
      const preset = firstPresetForZone(action.zone);
      return {
        ...state,
        zone: action.zone,
        from: preset.from,
        to: preset.to,
        presetId: preset.id,
        hubTarget: false,
      };
    }
    case 'SET_SEASON':
      if (action.season === state.season) return state;
      return { ...state, season: action.season };
    case 'SET_MINUTES': {
      const minutes = clampMinutes(action.minutes);
      if (minutes === state.minutes) return state;
      return { ...state, minutes };
    }
    case 'SET_MODE':
      if (action.mode === state.mode) return state;
      return { ...state, mode: action.mode };
    case 'SELECT_PRESET': {
      const preset = PRESETS.find((entry) => entry.id === action.presetId);
      if (!preset) return state;
      return {
        ...state,
        zone: preset.zone,
        from: preset.from,
        to: preset.to,
        presetId: preset.id,
        hubTarget: false,
      };
    }
    case 'MAP_CLICK':
      if (state.from === null || state.to !== null) {
        return {
          ...state,
          from: action.point,
          to: null,
          presetId: null,
          hubTarget: false,
        };
      }
      return {
        ...state,
        to: action.point,
        presetId: null,
        hubTarget: false,
      };
    case 'MOVE_FROM':
      return {
        ...state,
        from: action.point,
        presetId: null,
        hubTarget: false,
      };
    case 'MOVE_TO':
      return {
        ...state,
        to: action.point,
        presetId: null,
        hubTarget: false,
      };
    case 'SET_HUB_TARGET':
      if (action.active === state.hubTarget) return state;
      return { ...state, hubTarget: action.active };
    case 'SET_SHEET_OPEN':
      if (action.open === state.sheetOpen) return state;
      return { ...state, sheetOpen: action.open };
    case 'TOGGLE_SHEET':
      return { ...state, sheetOpen: !state.sheetOpen };
    case 'SET_METHOD_OPEN':
      if (action.open === state.methodOpen) return state;
      return { ...state, methodOpen: action.open };
  }
}

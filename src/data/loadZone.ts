import type { CoolingHub, ZoneDataset, ZoneId } from '../types/geo';
import { ZONES } from './zones';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isZoneDataset(value: unknown, expectedId: ZoneId): value is ZoneDataset {
  if (!isRecord(value)) return false;
  if (value.version !== 1) return false;
  if (!isRecord(value.meta) || value.meta.id !== expectedId) return false;
  return Array.isArray(value.nodes) && Array.isArray(value.edges) && Array.isArray(value.buildings);
}

export async function loadZone(id: ZoneId, signal?: AbortSignal): Promise<ZoneDataset> {
  const zone = ZONES[id];
  const res = await fetch(zone.dataUrl, { signal });
  if (!res.ok) {
    throw new Error(`Failed to load ${zone.label} data (HTTP ${res.status}).`);
  }
  const data: unknown = await res.json();
  if (!isZoneDataset(data, id)) {
    throw new Error(`Invalid dataset format or version for ${zone.label}.`);
  }
  return data;
}

export async function loadHubs(signal?: AbortSignal): Promise<CoolingHub[]> {
  const res = await fetch('/data/hubs.json', { signal });
  if (!res.ok) {
    throw new Error(`Failed to load cooling hubs (HTTP ${res.status}).`);
  }
  const data: unknown = await res.json();
  if (!Array.isArray(data)) {
    throw new Error('Invalid cooling hubs payload: expected an array.');
  }
  return data as CoolingHub[];
}

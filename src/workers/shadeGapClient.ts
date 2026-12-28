import type { SeasonId, ZoneId } from '../types/geo';
import type { ShadeGapCapSec } from '../engine/shadeGap/types';
import type { ShadeGapRequest, ShadeGapResponse } from './shadeGap.protocol';

export interface ShadeGapRunParams {
  readonly minutes: number;
  readonly season: SeasonId;
  readonly capSec: ShadeGapCapSec;
  readonly minCanopyM: number;
  readonly maxCanopies: number;
  readonly allowRevisit?: boolean;
}

export type ShadeGapListener = (message: ShadeGapResponse) => void;

export interface ShadeGapClient {
  init: (zone: ZoneId) => number;
  run: (params: ShadeGapRunParams) => number;
  cancel: (requestId: number) => void;
  witness: (buildingId: string) => number;
  onMessage: (listener: ShadeGapListener) => () => void;
  terminate: () => void;
}

/**
 * Typed wrapper around shadeGap.worker.ts.
 * Not yet imported by the app UI (Step 1 ships engine, diagnostics, and worker only);
 * in-browser worker execution will be verified in Step 2.
 */
export function createShadeGapClient(): ShadeGapClient {
  const worker = new Worker(new URL('./shadeGap.worker.ts', import.meta.url), {
    type: 'module',
  });
  const listeners = new Set<ShadeGapListener>();
  let nextRequestId = 1;

  const onWorkerMessage = (event: MessageEvent<ShadeGapResponse>): void => {
    for (const listener of listeners) {
      listener(event.data);
    }
  };

  worker.addEventListener('message', onWorkerMessage);

  const send = (message: ShadeGapRequest): void => {
    worker.postMessage(message);
  };

  return {
    init(zone: ZoneId): number {
      const requestId = nextRequestId++;
      send({ type: 'init', requestId, zone });
      return requestId;
    },
    run(params: ShadeGapRunParams): number {
      const requestId = nextRequestId++;
      send({
        type: 'run',
        requestId,
        minutes: params.minutes,
        season: params.season,
        capSec: params.capSec,
        minCanopyM: params.minCanopyM,
        maxCanopies: params.maxCanopies,
        allowRevisit: params.allowRevisit,
      });
      return requestId;
    },
    cancel(requestId: number): void {
      send({ type: 'cancel', requestId });
    },
    witness(buildingId: string): number {
      const requestId = nextRequestId++;
      send({ type: 'witness', requestId, buildingId });
      return requestId;
    },
    onMessage(listener: ShadeGapListener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    terminate(): void {
      worker.removeEventListener('message', onWorkerMessage);
      listeners.clear();
      worker.terminate();
    },
  };
}

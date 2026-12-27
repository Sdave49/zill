import { useCallback, useEffect, useRef, useState } from 'react';
import { loadHubs, loadZone } from '../data/loadZone';
import { createRuntime, type ZoneRuntime } from '../engine/runtime';
import type { CoolingHub, ZoneId } from '../types/geo';

export type ZoneDataState =
  | { readonly status: 'loading'; readonly zone: ZoneId }
  | { readonly status: 'error'; readonly zone: ZoneId; readonly message: string }
  | { readonly status: 'ready'; readonly zone: ZoneId; readonly runtime: ZoneRuntime };

export interface UseZoneDataResult {
  readonly state: ZoneDataState;
  readonly retry: () => void;
}

export function useZoneData(zone: ZoneId): UseZoneDataResult {
  const runtimesRef = useRef<Partial<Record<ZoneId, ZoneRuntime>>>({});
  const hubsRef = useRef<readonly CoolingHub[] | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const [state, setState] = useState<ZoneDataState>(() => {
    const cached = runtimesRef.current[zone];
    return cached ? { status: 'ready', zone, runtime: cached } : { status: 'loading', zone };
  });

  const retry = useCallback(() => {
    setRetryToken((prev) => prev + 1);
  }, []);

  useEffect(() => {
    const cached = runtimesRef.current[zone];
    if (cached) {
      setState({ status: 'ready', zone, runtime: cached });
      return;
    }

    const controller = new AbortController();
    setState({ status: 'loading', zone });

    const load = async () => {
      try {
        const [dataset, hubs] = await Promise.all([
          loadZone(zone, controller.signal),
          hubsRef.current ? Promise.resolve(hubsRef.current) : loadHubs(controller.signal),
        ]);
        if (controller.signal.aborted) return;
        hubsRef.current = hubs;
        const runtime = createRuntime(dataset, hubs);
        runtimesRef.current[zone] = runtime;
        setState({ status: 'ready', zone, runtime });
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        const message = err instanceof Error ? err.message : 'Unable to load map data.';
        setState({ status: 'error', zone, message });
      }
    };

    void load();
    return () => {
      controller.abort();
    };
  }, [zone, retryToken]);

  return { state, retry };
}

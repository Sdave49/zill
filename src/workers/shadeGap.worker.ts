import { loadHubs, loadZone } from '../data/loadZone';
import type { CoolingHub, ZoneId } from '../types/geo';
import type { ShadeGapRequest, ShadeGapResponse } from './shadeGap.protocol';
import { createShadeGapSession } from './shadeGap.session';

interface WorkerScope {
  postMessage: (message: ShadeGapResponse) => void;
  addEventListener: (
    type: 'message',
    listener: (event: MessageEvent<ShadeGapRequest>) => void,
  ) => void;
}

const workerScope = globalThis as unknown as WorkerScope;

let hubsPromise: Promise<CoolingHub[]> | null = null;

const session = createShadeGapSession({
  post(message) {
    workerScope.postMessage(message);
  },
  schedule(callback) {
    const timer = setTimeout(callback, 0);
    return () => clearTimeout(timer);
  },
  async loadZoneData(zone: ZoneId) {
    hubsPromise ??= loadHubs();
    const [dataset, hubs] = await Promise.all([loadZone(zone), hubsPromise]);
    return { dataset, hubs };
  },
});

workerScope.addEventListener('message', (event) => {
  void session.handleMessage(event.data);
});

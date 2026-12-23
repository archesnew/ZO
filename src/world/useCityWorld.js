import { DAY_MS } from './calendar';
import { useEffect, useState } from 'react';

export function useCityWorld() {
  const [world, setWorld] = useState(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function sync() {
      const startedAt = performance.now();
      let nextCheckMs = 10_000;
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)]);
        const [response,peopleResponse] = await Promise.all([
          fetch('/api/city', { signal, cache: 'no-store' }),
          fetch('/api/citizens', { signal, cache: 'no-store' })
        ]);
        if (!response.ok || !peopleResponse.ok) throw new Error('City unavailable');
        if(response.headers.get('X-City-Revision')!==peopleResponse.headers.get('X-City-Revision')) throw new Error('City changed while loading');
        const [snapshot,citizens] = await Promise.all([response.json(),peopleResponse.json()]);
        snapshot.citizens=citizens;
        if (!Number.isFinite(snapshot.epoch) || !Number.isFinite(snapshot.now)
          || !Array.isArray(snapshot.lots) || !Array.isArray(snapshot.citizens)) {
          throw new Error('Invalid city state');
        }
        if (controller.signal.aborted) return;
        const receivedAt = performance.now();
        const realNow=Date.now();
        const phase=((realNow-snapshot.epoch)%DAY_MS+DAY_MS)%DAY_MS;
        const now = snapshot.epoch + snapshot.day * DAY_MS + phase;
        setWorld({ ...snapshot, now, receivedAt });
        nextCheckMs = DAY_MS - ((now - snapshot.epoch) % DAY_MS) + 450 + Math.random() * 450;
        setOffline(false);
      } catch {
        if (!controller.signal.aborted) setOffline(true);
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(sync, nextCheckMs);
      }
    }
    sync();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, []);

  return { world, offline };
}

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
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8_000)]);
        const response = await fetch('/api/city', { signal, cache: 'no-store' });
        if (!response.ok) throw new Error('City unavailable');
        const snapshot = await response.json();
        if (!Number.isFinite(snapshot.epoch) || !Number.isFinite(snapshot.now)
          || !Array.isArray(snapshot.lots) || !Array.isArray(snapshot.citizens)) {
          throw new Error('Invalid city state');
        }
        if (controller.signal.aborted) return;
        const receivedAt = performance.now();
        const now = snapshot.now + (receivedAt - startedAt) / 2;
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

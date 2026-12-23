import { rememberBurials } from './cemetery.js';
import { DAY_MS } from '../src/world/calendar.js';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { advanceWorld, createWorld, migrateWorld, publicWorld } from './world.js';

export function openCityStore(path = process.env.CITY_STATE_PATH || '.city-data/world.json') {
  const file = resolve(path);
  let world;
  try {
    world = JSON.parse(readFileSync(file, 'utf8'));
    if (![1, 2, 3].includes(world.version) || !Number.isFinite(world.epoch) || !Array.isArray(world.citizens)) {
      throw new Error('Unsupported city save: ' + file);
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    world = createWorld(Date.now());
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(world), { flag: 'wx' });
  }

  function update(now) {
    if (world.version === 3 && now < world.epoch + (world.day + 1) * DAY_MS) return;
    const next=structuredClone(world);
    rememberBurials(next,next.events);
    advanceWorld(migrateWorld(next),now);
    const temporaryFile = file + '.' + process.pid + '.tmp';
    writeFileSync(temporaryFile, JSON.stringify(next), { flush: true });
    renameSync(temporaryFile, file);
    world = next;
  }

  function updateSafely(now) {
    try {
      update(now);
    } catch (error) {
      console.error('City save failed:', error.message);
    }
  }

  const timer = setInterval(() => updateSafely(Date.now()), 1_000);
  timer.unref();
  return {
    close() { clearInterval(timer); },
    middleware(req, res, next) {
      const url=new URL(req.url,'http://localhost');
      if (!['/api/city','/api/cemetery'].includes(url.pathname)) return next();
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD' });
        return res.end();
      }
      const now = Date.now();
      updateSafely(now);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      const page=Math.max(0,Number.parseInt(url.searchParams.get('page') ?? '0',10)||0);
      const state=url.pathname==='/api/cemetery'
        ? {page,graves:[...(world.cemetery?.graves ?? [])].reverse().slice(page*32,(page+1)*32)}
        : publicWorld(world,now);
      res.end(req.method === 'HEAD' ? undefined : JSON.stringify(state));
    }
  };
}

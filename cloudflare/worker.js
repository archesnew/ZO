import { DAY_MS } from '../src/world/calendar.js';
import { advanceWorld, createWorld, migrateWorld, publicWorld } from '../server/world.js';

const headers = { 'Cache-Control': 'no-store' };

export async function getCity(db, now) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await db.prepare('SELECT revision, body FROM city_world WHERE id = 1').first();
    if (!row) {
      const founding = createWorld(now);
      const result = await db.prepare('INSERT OR IGNORE INTO city_world (id, body) VALUES (1, ?)')
        .bind(JSON.stringify(founding)).run();
      if (result.meta.changes === 1) return founding;
      continue;
    }

    const saved = JSON.parse(row.body);
    if (saved.version === 2 && now < saved.epoch + (saved.day + 1) * DAY_MS) return saved;
    const world = advanceWorld(migrateWorld(saved), now, 16);
    const result = await db.prepare('UPDATE city_world SET revision = revision + 1, body = ? WHERE id = 1 AND revision = ?')
      .bind(JSON.stringify(world), row.revision).run();
    if (result.meta.changes === 1) return world;
  }
  const latest = await db.prepare('SELECT body FROM city_world WHERE id = 1').first();
  if (!latest) throw new Error('City save missing');
  return JSON.parse(latest.body);
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/api/city') return env.ASSETS.fetch(request);
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
    }
    try {
      const now = Date.now();
      const state = publicWorld(await getCity(env.CITY_DB, now), now);
      if (request.method === 'HEAD') return new Response(null, { headers });
      return Response.json(state, { headers });
    } catch (error) {
      console.error('City save unavailable:', error.message);
      return new Response(null, { status: 503, headers: { ...headers, 'Retry-After': '10' } });
    }
  },
  async scheduled(_event, env) {
    await getCity(env.CITY_DB, Date.now());
  }
};

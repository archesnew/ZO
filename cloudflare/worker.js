import { advanceCouncil, publicCouncil } from '../server/divineCouncil.js';
import { rememberBurials } from '../server/cemetery.js';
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
      if (result.meta.changes === 1) {
        await db.prepare('INSERT OR REPLACE INTO city_public (id,revision,body) VALUES (1,0,?)').bind(JSON.stringify(publicWorld(founding,now))).run();
        return founding;
      }
      continue;
    }

    const saved = JSON.parse(row.body);
    if (saved.version === 3 && now < saved.epoch + (saved.day + 1) * DAY_MS) {
      await db.prepare('INSERT INTO city_public (id,revision,body) VALUES (1,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,body=excluded.body WHERE excluded.revision>=city_public.revision').bind(row.revision,JSON.stringify(publicWorld(saved,now))).run();
      return saved;
    }
    if (!saved.cemetery?.heritageImported) {
      const archive=await db.prepare("SELECT event FROM city_chronicle WHERE epoch=? AND instr(json_extract(event,'$.text'),'Город простился с жителем по имени ')=1").bind(saved.epoch).all();
      rememberBurials(saved,archive.results.map(row=>JSON.parse(row.event)));
    }
    if (saved.cemetery?.graves.length>128) saved.cemetery.graves=saved.cemetery.graves.slice(-128);
    const minds=await db.prepare('SELECT body FROM city_minds WHERE id=1').first();
    if(minds){const state=JSON.parse(minds.body);if(state.epoch===saved.epoch)saved.divineCouncil=state;}
    // Commit one simulated day per invocation: a growing city can exceed the
    // Worker CPU allowance when several overdue days are processed at once.
    const world = advanceWorld(migrateWorld(saved), now, 1);
    const results = await db.batch([
      db.prepare('UPDATE city_world SET revision = revision + 1, body = ? WHERE id = 1 AND revision = ?')
        .bind(JSON.stringify(world),row.revision),
      db.prepare('INSERT INTO city_public (id,revision,body) SELECT 1,?,? WHERE changes()=1 AND EXISTS(SELECT 1 FROM city_world WHERE id=1 AND revision=?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,body=excluded.body WHERE excluded.revision>=city_public.revision')
        .bind(row.revision+1,JSON.stringify(publicWorld(world,now)),row.revision+1)
    ]);
    if (results[0].meta.changes === 1) return world;
  }
  const latest = await db.prepare('SELECT body FROM city_world WHERE id = 1').first();
  if (!latest) throw new Error('City save missing');
  return JSON.parse(latest.body);
}

export default {
  async fetch(request, env, ctx) {
    const url=new URL(request.url);
    if (!['/api/city','/api/citizens','/api/cemetery'].includes(url.pathname)) return env.ASSETS.fetch(request);
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
    }
    try {
      const now = Date.now();
      if (url.pathname==='/api/cemetery') {
        const page=Math.max(0,Math.min(100000,Number.parseInt(url.searchParams.get('page') ?? '0',10)||0));
        const result=await env.CITY_DB.prepare("SELECT body FROM city_burials WHERE epoch=(SELECT json_extract(body,'$.epoch') FROM city_world WHERE id=1) ORDER BY buried DESC, person_id DESC LIMIT 32 OFFSET ?").bind(page*32).all();
        return Response.json({page,graves:result.results.map(row=>JSON.parse(row.body))},{headers});
      }
      if(url.pathname==='/api/citizens') {
        const people=await env.CITY_DB.prepare("SELECT revision,json_extract(body,'$.citizens') AS body FROM city_public WHERE id=1").first();
        if(!people)return new Response(null,{status:503,headers});
        return new Response(request.method==='HEAD'?null:people.body,{headers:{...headers,'Content-Type':'application/json; charset=utf-8','X-City-Revision':String(people.revision)}});
      }
      const row=await env.CITY_DB.prepare("SELECT revision,json_remove(body,'$.citizens') AS body FROM city_public WHERE id=1").first();
      if (!row) return new Response(null,{status:503,headers:{...headers,'Retry-After':'5'}});
      return new Response(request.method==='HEAD'?null:row.body,{headers:{...headers,'Content-Type':'application/json; charset=utf-8','X-City-Revision':String(row.revision)}});
    } catch (error) {
      console.error('City save unavailable:', error.message);
      return new Response(null, { status: 503, headers: { ...headers, 'Retry-After': '10' } });
    }
  },
  async scheduled(_event, env) {
    const world=await getCity(env.CITY_DB, Date.now());
    await advanceCouncil(env.CITY_DB,world,env,Date.now());
    const minds=await env.CITY_DB.prepare('SELECT body FROM city_minds WHERE id=1').first();
    if(minds){const state=JSON.parse(minds.body);if(state.epoch===world.epoch)await env.CITY_DB.prepare("UPDATE city_public SET body=json_set(body,'$.divineCouncil',json(?)) WHERE id=1").bind(JSON.stringify(publicCouncil(state))).run();}
  }
};

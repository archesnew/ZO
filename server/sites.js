import { farmFieldAt } from '../src/world/farmland.js';
import { CONCERT_SQUARE, districtBlock, LOTS, OUTPOSTS, PLOTS_PER_BLOCK, plotAt } from '../src/world/catalog.js';
import { tributaryAt } from './riverExpansion.js';
import { walkingMap } from './journeys.js';
import { cemeteryContains } from './cemetery.js';
import { classSize, homeArea, planSeats } from './education.js';

const market = { x: -0.5, z: 7 };
const port = { x: -14.7, z: 0.5 };
const bank = p => p.x < -10.8 + Math.sin(p.z * 0.12) * 2.4;
const bridges = [-7.8, 6.4].map(z => ({ x: -10.8 + Math.sin(z * 0.12) * 2.4, z }));
const distance = (a,b) => Math.hypot(a.x - b.x, a.z - b.z);
const travel = (a,b) => bank(a) === bank(b) ? distance(a,b)
  : Math.min(...bridges.map(bridge => distance(a,bridge) + distance(bridge,b)));

// One pocket per parcel, beside the footway and offset from the front door.
export function wellPocket(world, i) {
  if (i < LOTS.length) return null;
  const p = plotAt(i, world.districts);
  const block = districtBlock(Math.floor((i - LOTS.length) / PLOTS_PER_BLOCK), world.districts);
  const x = p.x - 1.65;
  const z = block.z + Math.sign(p.z - block.z) * 1.82;
  return { host: i, x, z, district: p.district };
}

export function buildingSite(world, kind, district, seats) {
  const built = world.lots.flatMap((lot, i) => lot && lot.status !== 'demolition' ? [{ ...plotAt(i, world.districts), kind: lot.kind }] : []);
  const homes = built.filter(p => p.kind === 'house');
  const wells = built.filter(p => p.kind === 'well').concat(world.streetWells ?? []);
  const farms = world.economy.farms.map(f => OUTPOSTS[f.site]);
  const nearest = (site, targets, fallback) => Math.min(...(targets.length ? targets : [fallback]).map(p => travel(site,p)));
  const services = built.filter(p => ['well','workshop','mill'].includes(p.kind));
  const warehouses = built.filter(p => p.kind === 'granary');
  const pupils = classSize[kind] ? (seats ?? planSeats(world)).missing[kind] : [];
  const walk = classSize[kind] && walkingMap(world);
  const residents = kind === 'park' ? world.citizens.filter(p => p.outpost === undefined).map(p => homeArea(world, p)) : [];
  const parks = built.filter(p => p.kind === 'park');
  let best = { lot: -1, score: Infinity, why: '' };
  for (let i = 0; i < world.lots.length; i++) {
    const pocket = kind === 'well' && wellPocket(world, i);
    const p = pocket || plotAt(i, world.districts);
    if (cemeteryContains(world,p,12) || world.economy.extraction?.deposits.some(d=>distance(p,d)<5)) continue;
    if(world.economy.farms.some(f=>Array.from({length:f.fields??1},(_,i)=>farmFieldAt(f,i)).some(s=>Math.abs(s.x-p.x)<5.5&&Math.abs(s.z-p.z)<4.8)) || world.exploration?.features?.some(s=>distance(p,s)<s.radius+5))continue;
    if (district && p.district !== district && !(world.districtReform?.completed!=null && i<LOTS.length && world.citizens.some(person=>person.home===i&&person.district===district))) continue;
    if (kind === 'house' && i>=LOTS.length && districtBlock(Math.floor((i-LOTS.length)/PLOTS_PER_BLOCK),world.districts).councilQuarter) continue;
    if (pocket && wells.some(w => distance(w, p) < 3)) continue;
    if (!pocket && (world.lots[i] || (p.reserved && p.reserved !== kind) || (kind === 'caravanserai' && p.reserved !== kind))) continue;
    let score, why;
    if (classSize[kind]) {
      const local=pupils.map(home=>walk(home,p)).filter(d=>d<=(kind==='nursery'?16:30)).sort((a,b)=>a-b).slice(0,classSize[kind]);
      if (local.length<4) continue;
      score=local.reduce((sum,d)=>sum+d,0)/local.length-2*local.length;
      why = 'Сравнили дорогу из дворов семей, детям которых ещё не хватает мест.';
    } else if (kind === 'granary' || kind === 'mill') {
      score = travel(p,port) * 0.32 + nearest(p,farms,market) * 0.36
        + (kind === 'mill' ? nearest(p,warehouses,market) : travel(p,market)) * 0.32;
      why = 'Учли путь зерна с полей, подвоз от пристани и доставку на переработку.';
    } else if (kind === 'park') {
      if (parks.some(park => travel(park,p) < 12)) continue;
      const underserved = residents.filter(h => travel(h,p) <= 14 && parks.every(park => travel(h,park) > travel(h,p) + 4));
      if (underserved.length < 16) continue;
      score = -underserved.reduce((sum,h) => sum + 1 - travel(h,p)/28,0);
      why = 'Сквер приблизит место для прогулок к домам жителей (' + underserved.length + ').';
    } else if (['well', 'stage', 'gallery'].includes(kind)) {
      const existing = kind === 'well' ? wells : built.filter(s => s.kind === kind);
      score = -homes.reduce((gain,h) => gain + Math.max(0, Math.min(30, nearest(h,existing,CONCERT_SQUARE) + (existing.length ? 0 : 15)) - travel(h,p)), 0);
      why = 'Выбрали место, которое сокращает дорогу из жилых дворов.';
    } else if (kind === 'workshop' || kind === 'caravanserai') {
      score = travel(p,market) * 0.4 + travel(p,port) * 0.25 + nearest(p,warehouses,port) * 0.35;
      why = 'Сравнили пути до базара, пристани и складов.';
    } else if (kind === 'house') {
      score = travel(p,market) * 0.25 + nearest(p,services,market) * 0.45 + nearest(p,wells,market) * 0.3;
      why = 'Учли дорогу из дома к воде, мастерским и базару.';
    } else {
      score = travel(p,CONCERT_SQUARE) * 0.45 + homes.reduce((sum,h) => sum + travel(h,p), 0) / Math.max(1,homes.length) * 0.55;
      why = 'Сравнили расстояния от жилых улиц и центральной площади.';
    }
    if (kind === 'well' && !pocket && p.reserved !== 'well') continue;
    if (score < best.score) best = { lot: i, score, why };
  }
  return best;
}

export function chooseStreet(world, focus, northOnly = false) {
  const count = (world.lots.length - LOTS.length) / PLOTS_PER_BLOCK;
  const blocks = Array.from({ length: count }, (_, i) => districtBlock(i, world.districts));
  const sites = world.lots.map((_,i) => plotAt(i, world.districts));
  // These junctions are on the caravan approach, the western road and the eastern avenue.
  const options = [
    { x: 11, z: 30, linkX: 8, linkZ: 17.6 }, { x: -36, z: -4, linkX: -39, linkZ: -14 },
    { x: -3, z: 27, linkX: 8, linkZ: 17.6 }, { x: -27, z: 25, linkX: -26, linkZ: 13.5 },
    { x: -36, z: -23, linkX: -39, linkZ: -14 },
    { x: 33, z: 0, linkX: 19.5, linkZ: 1.2 }, { x: -41, z: 27, linkX: -44, linkZ: 18 }
  ];
  const crossing=world.riverBridge;
  if (crossing && world.day>=crossing.opens) options.unshift({...crossing.future,linkX:crossing.north.x,linkZ:crossing.north.z,northBank:true});
  for (const block of blocks) {
    for (const [dx,dz] of [[0,11],[0,-11],[15,0],[-15,0]]) {
      options.push({ x: block.x + dx, z: block.z + dz,
        linkX: dx > 0 ? block.x + 12 : block.x - 3, linkZ: block.z });
    }
  }
  const tradeRoads = [
    [[-71,-19],[-39,-14],[-27,-10.5],[-15.2,-7.6]], [[6.6,-6.15],[8.4,-8.6],[13.5,-13.5],[41,-23],[72,-27]],
    [[69,24],[42,20.5],[24,18.8],[8,17.6],[-0.25,10.65]], [[-14.2,6.4],[-17,10.2],[-26,13.5],[-44,18],[-68,21]]
  ];
  if (focus) {
    for (const b of blocks) for (const dz of [-15,15]) options.push({x:b.x,z:b.z+dz,linkX:b.x-3,linkZ:b.z});
    for (const dx of [-26,-22,-18,-14,-10,4,8]) for (const dz of [-16,-12,0,8,10,12,16]) {
      const x=focus.x+dx, z=focus.z+dz;
      const connections=blocks.flatMap(b=>[{x:b.x-3,z:b.z},{x:b.x+12,z:b.z}]);
      connections.push({x:-44,z:18});
      connections.sort((a,b)=>distance(a,{x:x+4.5,z})-distance(b,{x:x+4.5,z}));
      for (const c of connections.slice(0,3)) options.push({x,z,linkX:c.x,linkZ:c.z});
    }
  }
  for (const road of tradeRoads) {
    const junctions = road.flatMap(([x,z], i) => i ? [[x,z], [(x+road[i-1][0])/2,(z+road[i-1][1])/2]] : [[x,z]]);
    for (const [jx,jz] of junctions) {
      for (const dz of [-16,-11,-8,8,11,16]) options.push({ x:jx+3,z:jz+dz,linkX:jx,linkZ:jz });
    }
  }
  function roadClear(p) {
    return tradeRoads.every(road => road.slice(1).every(([x,z], i) => {
      const [ax,az] = road[i], dx = x - ax, dz = z - az;
      const t = Math.max(0, Math.min(1, ((p.x-ax)*dx + (p.z-az)*dz)/(dx*dx+dz*dz)));
      return Math.hypot(p.x-ax-t*dx,p.z-az-t*dz) > 3;
    }));
  }
  const dry = p => Math.abs(p.x + 10.8 - Math.sin(p.z * 0.12) * 2.4) > 5.5
    && (p.x < -15 || p.z > tributaryAt(p.x)+5 || crossing && world.day>=crossing.opens && p.z<tributaryAt(p.x)-5);
  const facilities = sites.filter((_,i) => world.lots[i]?.status === 'ready' && world.lots[i].kind !== 'house');
  let best, lowest = Infinity;
  for (const o of options) {
    if (northOnly && !o.northBank) continue;
    if (blocks.some(b => Math.abs(b.x-o.x)<15 && Math.abs(b.z-o.z)<10)) continue;
    if (OUTPOSTS.some(f => Math.abs(f.x-o.x-4.5)<13 && Math.abs(f.z-o.z)<9
      || Math.abs(f.x+Math.sign(f.x)*13-o.x-4.5)<21 && Math.abs(f.z-2-o.z)<8)) continue;
    const pads = Array.from({length:6},(_,i)=>({ x:o.x+3+i%3*4,z:o.z+(i<3?-3.35:3.35) }));
    if (world.councilHall && pads.some(p=>distance(p,world.councilHall)<6)) continue;
    if (pads.some(p=>world.economy.farms.some(f=>Array.from({length:f.fields??1},(_,i)=>farmFieldAt(f,i)).some(s=>Math.abs(s.x-p.x)<5.5&&Math.abs(s.z-p.z)<4.8)) || world.exploration?.features?.some(s=>distance(p,s)<s.radius+5)))continue;
    if (pads.some(p => world.economy.extraction?.deposits.some(d=>distance(p,d)<6) || cemeteryContains(world,p,12) || !dry(p) || !roadClear(p) || sites.some(s => distance(p,s)<3.9)
      || (Math.abs(p.x)<21 && p.z>-16 && p.z<15))) continue;
    const entry = {x: Math.max(o.x-3,Math.min(o.x+12,o.linkX)), z:o.z};
    const length = distance(entry,{x:o.linkX,z:o.linkZ});
    let blocked = false;
    for (let k=0;k<=Math.ceil(length);k++) {
      const t=k/Math.max(1,Math.ceil(length)), p={x:entry.x+(o.linkX-entry.x)*t,z:entry.z+(o.linkZ-entry.z)*t};
      if (!dry(p) || cemeteryContains(world,p,10) || sites.some(s=>distance(p,s)<2.15) || pads.some(s=>distance(p,s)<2.15)) { blocked=true; break; }
    }
    if (blocked) continue;
    let hallAccess;
    if (focus) {
      const end={x:focus.x,z:focus.z+2.6};
      for (const x of [o.x+12,o.x-3]) {
        const start={x,z:o.z}, steps=Math.ceil(distance(start,end));
        const clear=Array.from({length:steps+1},(_,i)=>({x:start.x+(end.x-start.x)*i/steps,z:start.z+(end.z-start.z)*i/steps}))
          .every(p=>dry(p) && [...sites,...pads].every(s=>distance(p,s)>2.15));
        if (clear) {hallAccess={hallX:end.x,hallZ:end.z,hallEntryX:x};break;}
      }
      if (!hallAccess) continue;
    }
    const center = {x:o.x+4.5,z:o.z};
    if (focus && (distance(center,focus)>24 || bank(center)!==bank(focus))) continue;
    const cost = (o.northBank ? -80 : 0) + (focus ? distance(center,focus)*4 : 0) + travel(center,market) * 1.5 + length * 0.9 + Math.min(40,...facilities.map(s=>travel(center,s)))*0.45;
    if (cost < lowest) {
      lowest=cost;
      best={...o,...hallAccess,compact:true,entryX:entry.x,name:(center.x < -15 ? 'Западная' : center.z>15 ? 'Южная' : 'Восточная')+' слобода '+(count+1)};
    }
  }
  return best;
}

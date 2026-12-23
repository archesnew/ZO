import { OUTPOSTS, plotAt, pastureAt } from '../src/world/catalog.js';
import { foundingRoads } from '../src/world/foundingMap.js';
import { address } from './journeys.js';

const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const dry = p => Math.abs(p.x+10.8-Math.sin(p.z*.12)*2.4)>7
  && (p.x < -15 || p.z > -24-Math.max(0,p.x+11)*.56-Math.sin((p.x+11)*.09)*3.8+7);

export function cemeteryContains(world, point, margin = 0) {
  return (world.cemetery?.grounds ?? []).some(g => Math.abs(g.x-point.x)<6+margin && Math.abs(g.z-point.z)<8+margin);
}

function newGround(world) {
  const plots = world.lots.map((_,i)=>plotAt(i,world.districts));
  const fields = world.economy.farms.flatMap(f=>Array.from({length:f.fields ?? 1},(_,i)=>{
    const p=OUTPOSTS[f.site];
    return {x:p.x+Math.sign(p.x)*(6.4+7*i),z:p.z-2};
  }));
  const roads = foundingRoads.flatMap(r=>r.map(([x,z])=>({x,z})));
  const center=world.councilHall ?? {x:0,z:0};
  const options=[];
  for (const road of roads) {
    if (Math.hypot(road.x,road.z)<42) continue;
    for (const outward of [0,30,60,90,120]) for (const side of [-1,1]) {
      const dx=Math.sign(road.x)*outward, dz=side*24;
      const p={x:road.x+dx,z:road.z+dz};
      if (![-6,6].every(x=>[-8,8].every(z=>dry({x:p.x+x,z:p.z+z})))) continue;
      if (world.economy.extraction?.deposits.some(d=>distance(p,d)<17)) continue;
      if (plots.some(s=>Math.abs(p.x-s.x)<36 && Math.abs(p.z-s.z)<38)) continue;
      if (fields.some(s=>Math.abs(p.x-s.x)<11 && Math.abs(p.z-s.z)<12)) continue;
      if (world.economy.farms.some(f=>distance(p,pastureAt(f.site,f.move))<16)) continue;
      if (world.councilHall && distance(p,world.councilHall)<18 || cemeteryContains(world,p,12)) continue;
      if (roads.some(r=>Math.abs(r.x-p.x)<6 && Math.abs(r.z-p.z)<8)) continue;
      const entry={x:p.x,z:p.z-7};
      const length=distance(entry,road), n=Math.ceil(length);
      if (Array.from({length:n+1},(_,i)=>({x:road.x+(entry.x-road.x)*i/n,z:road.z+(entry.z-road.z)*i/n}))
        .some(q=>!dry(q) || plots.some(s=>distance(q,s)<2.2))) continue;
      options.push({...p,entry,road,score:distance(p,center)+length});
    }
  }
  return options.sort((a,b)=>a.score-b.score)[0];
}

export function prepareCemetery(world) {
  world.cemetery ??= { grounds:[], pending:[], graves:[], buried:0, historical:world.deaths ?? 0, debt:0 };
}

export function rememberBurials(world, events) {
  prepareCemetery(world);
  const c=world.cemetery;
  if (c.heritageImported) return;
  let recovered=0;
  const seen=new Set();
  for (const event of events) {
    const match=event.text?.match(/^Город простился с жителем по имени (.+)\. Возраст: (\d+)\.$/);
    if (!match || seen.has(event.id)) continue;
    seen.add(event.id);
    c.pending.push({id:'memory-'+event.id,name:match[1],born:null,died:event.day,age:Number(match[2]),
      family:[],historical:true,role:null,cause:'в прежней летописи не указана'});
    recovered++;
  }
  c.historical=Math.max(0,c.historical-recovered);
  c.heritageImported=true;
}

export function registerDeath(world, person, cause = 'причина не установлена') {
  prepareCemetery(world);
  const family=world.citizens.filter(p=>p.id!==person.id && (p.partner===person.id
    || p.parents?.includes(person.id) || person.parents?.includes(p.id))).map(p=>p.id);
  world.cemetery.pending.push({ id:person.id, name:person.name, born:person.born, died:world.day,
    family, cause, origin:address(world,person) ?? {x:0,z:7}, role:person.role });
  for (const p of world.citizens) if (family.includes(p.id)) {
    p.needs.social=Math.max(0,p.needs.social-12);
    p.needs.safety=Math.max(0,p.needs.safety-6);
    p.mourningUntil=world.day+7;
  }
}

export function tendCemetery(world, record) {
  prepareCemetery(world);
  const c=world.cemetery;
  c.funerals=[];
  for (const old of c.grounds) {
    if (old.peripheral) continue;
    const site=newGround(world);
    if (!site) continue;
    Object.assign(old,{x:site.x,z:site.z,entry:site.entry,road:site.road,peripheral:true,relocated:world.day});
    const cost=24+old.count;
    const paid=Math.min(cost,Math.max(0,world.treasury));
    world.treasury-=paid;c.debt+=cost-paid;
    for (const key of Object.keys(world.trails ?? {})) if (key.includes('cemetery')) delete world.trails[key];
    record(world,'steward','По решению совета Тихую рощу перенесли за внешние кварталы, дальше от жилья и полей. Имена и номера всех захоронений сохранены. На перенос выделили '+paid+' монет.');
  }
  let ground=c.grounds.find(g=>g.count<100);
  if (c.pending.length && !ground) {
    const site=newGround(world);
    if (site) {
      ground={id:c.grounds.length,x:site.x,z:site.z,entry:site.entry,road:site.road,count:0,opened:world.day,peripheral:true};
      c.grounds.push(ground);
      const paid=Math.min(24,Math.max(0,world.treasury));
      world.treasury-=paid;c.debt+=24-paid;
      record(world,'steward','Совет отвёл землю за городской застройкой под кладбище «Тихая роща». Устроили ограду и подход с дороги. На работы выделили '+paid+' монет.');
    }
  }
  for (const person of world.citizens) {
    if (person.funeralDay<world.day) {delete person.funeralDay;delete person.funeralGround;}
  }
  const waiting=[];
  for (const dead of c.pending) {
    ground=c.grounds.find(g=>g.count<100);
    if (!ground || world.day<=dead.died) {waiting.push(dead);continue;}
    const grave={...dead,ground:ground.id,slot:ground.count++,buried:world.day};
    delete grave.origin;
    c.graves.push(grave);c.buried++;
    const payment=Math.min(2,Math.max(0,world.treasury));
    world.treasury-=payment;c.debt+=2-payment;
    if (dead.historical) continue;
    const kin=world.citizens.filter(p=>dead.family.includes(p.id) && p.needs.health>35 && p.needs.energy>35);
    const helpers=world.citizens.filter(p=>p.ageDays>=18*365 && p.intent==='work' && ['keeper','watch'].includes(p.role)
      && !p.funeralDay).slice(0,2);
    c.funerals.push({id:dead.id,day:world.day,origin:dead.origin,ground:ground.id,carriers:helpers.map(p=>p.id)});
    for (const p of [...kin.slice(0,4),...helpers]) {
      p.graveMemories ??= [];
      if (dead.family.includes(p.id)) {
        p.graveMemories.push({id:dead.id,died:dead.died,ground:ground.id});
        if (p.graveMemories.length>12) p.graveMemories.shift();
      }
      p.funeralDay=world.day;p.funeralGround=ground.id;p.intent='funeral';
    }
    record(world,'lineage',dead.name+' похоронен за городом в Тихой роще. На могиле поставили именное надгробие.');
  }
  c.pending=waiting;
  if (c.debt && world.treasury>250) {
    const payment=Math.min(c.debt,world.treasury-250);
    world.treasury-=payment;c.debt-=payment;
  }
}

export function publicCemetery(world) {
  const c=world.cemetery;
  return c && {grounds:c.grounds,buried:c.buried,historical:c.historical,pending:c.pending.length,
    graves:c.graves.slice(-64).reverse(),funerals:c.funerals ?? [],debt:c.debt};
}

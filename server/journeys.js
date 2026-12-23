import { farmFieldAt } from '../src/world/farmland.js';
import { foundingRoads, foundingDoors } from '../src/world/foundingMap.js';
import { streetNetwork } from '../src/world/footpaths.js';
import { LOTS, OUTPOSTS, PLOTS_PER_BLOCK, districtBlock, plotAt } from '../src/world/catalog.js';

const bank=p=>p.x < -10.8+Math.sin(p.z*.12)*2.4;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
let topology, route, lengths;
const walkingDistances = new Map();
function line(x,z,endX,endZ) {
  const n=Math.ceil(Math.hypot(endX-x,endZ-z)/1.2);
  return Array.from({length:n?n+1:0},(_,i)=>({x:x+(endX-x)*i/n,z:z+(endZ-z)*i/n}));
}
function loadMap(w) {
  const key=JSON.stringify([w.lots.length,w.districts,w.cemetery?.grounds,w.riverBridge?.opens<=w.day]);
  if (key===topology) return;
  const roads=new Map(foundingRoads.map((r,i)=>[i<6?i:'trade'+(i-6),r.map(([x,z])=>({x,z}))]));
  OUTPOSTS.forEach(({x,z},i)=>roads.set(-i-1,line(x-3.1,z,x+3.1,z)));
  for(let i=0;i<(w.lots.length-LOTS.length)/PLOTS_PER_BLOCK;i++) {
    const b=districtBlock(i,w.districts);
    roads.set(6+i,line(b.x-2.6,b.z,b.x+12,b.z));
    if (b.hallX!=null) roads.set('hall'+i,line(b.hallEntryX,b.z,b.hallX,b.hallZ));
    if(b.linkX!=null) roads.set('link'+i,line(b.entryX??b.x-3,b.z,b.linkX,b.linkZ));
    else if(i && b.z>districtBlock(i-1,w.districts).z) roads.set('link'+i,line(b.x-3,b.z,b.x-3,districtBlock(i-1,w.districts).z));
  }
  for (const ground of w.cemetery?.grounds ?? []) roads.set('cemetery'+ground.id,line(ground.road.x,ground.road.z,ground.entry.x,ground.entry.z));
  if (w.riverBridge?.opens<=w.day) {
    const b=w.riverBridge;
    roads.set('river-south',line(b.source.x,b.source.z,b.south.x,b.south.z));
    roads.set('river-crossing',line(b.south.x,b.south.z,b.north.x,b.north.z));
  }
  route=streetNetwork(roads,(a,b)=>bank(a)===bank(b));
  lengths=new Map();
  walkingDistances.clear();
  topology=key;
}
export function walkingMap(world) {
  loadMap(world);
  return (home, site) => {
    const key = home.x+','+home.z+'>'+site.x+','+site.z;
    if (!walkingDistances.has(key)) {
      walkingDistances.set(key, route(home,site,true)?.length ?? Infinity);
    }
    return walkingDistances.get(key);
  };
}
export function address(w,p) {
  if(p.home==null) return null;
  if(p.outpost!=null) {
    const village=OUTPOSTS[p.outpost], dx=(p.home%2?1:-1)*1.55;
    return {x:village.x+dx,z:village.z+(p.home<2?-1.55:1.55),route:-1-p.outpost,progress:(dx+3.1)/6.2};
  }
  const shelter=w.reliefShelters?.find(s=>s.index===p.home);
  if(shelter) return {...plotAt(shelter.venue,w.districts),id:'shelter'+shelter.index};
  if(p.home<0) return foundingDoors[-p.home-1];
  return p.home!=null ? plotAt(p.home,w.districts) : null;
}
const jobs={ grower:['field','granary'],miller:['mill'],mason:['construction','workshop'],artisan:['workshop','gallery'],
  musician:['stage'],trader:['caravanserai','port'],watch:['square'],scholar:['archive'],healer:['archive','well'],keeper:['well','archive'],teacher:['school','nursery'] };

export function planJourneys(w,record) {
  loadMap(w);
  w.trails??={};
  const projectLot = w.project?.pocket ? null : w.project?.lot;
  const sites=w.lots.flatMap((lot,i)=>lot?.status==='ready' || projectLot===i ? [{...plotAt(i,w.districts),id:'lot'+i,index:i,kind:projectLot===i?'construction':lot.kind}] : []);
  for (const group of w.educationGroups ?? []) sites.push({...foundingDoors[-group.index-1],index:group.index,id:'homegroup'+group.index,kind:group.kind});
  for (const well of w.streetWells ?? []) sites.push({ id:'well'+well.host, kind:well.status==='ready'?'well':'construction', x:well.x, z:well.z });
  for(const farm of w.economy.farms) for(let i=0;i<(farm.fields??1);i++) {
    const {x,z}=farmFieldAt(farm,i);
    sites.push({id:'field'+farm.site+'-'+i,kind:'field',x,z:z+2.6});
  }
  if(w.riverBridge && w.day<w.riverBridge.opens) sites.push({...w.riverBridge.south,id:'riverBridge',kind:'construction'});
  sites.push({id:'port',kind:'port',x:-17,z:.5},{id:'square',kind:'square',x:3.8,z:-1.2});
  if(w.councilHall?.opens<=w.day) sites.push({id:'council',kind:'council',x:w.councilHall.x,z:w.councilHall.z+2.3});
  const official=new Set((w.council ?? []).map(m=>m.personId));
  const sitesByKind=new Map();
  for(const site of sites) {
    if(!sitesByKind.has(site.kind)) sitesByKind.set(site.kind,[]);
    sitesByKind.get(site.kind).push(site);
  }
  function leg(a,b) {
    const key=a.id+'>'+b.id;
    if(!lengths.has(key)) {
      const path=route(a,b,true);
      lengths.set(key,path ? {length:path.length,sand:path.sand,access:path.access} : null);
    }
    return lengths.get(key);
  }
  const nearestCache = new Map();
  function nearby(home,kinds,id) {
    const key = home.id + ':' + kinds.join(',') + (kinds.includes('field') ? id % 3 : '');
    if (nearestCache.has(key)) return nearestCache.get(key);
    const options=kinds.flatMap(k=>sitesByKind.get(k)??[]).sort((a,b)=>distance(home,a)-distance(home,b)).slice(0,4);
    let chosen, minimum=Infinity;
    for(const s of options) {
      const l=leg(home,s);
      const d=l ? l.length+(s.kind==='field'?Math.abs((id%3)-Number(s.id.at(-1)))*6:0) : Infinity;
      if(d<minimum) {minimum=d;chosen=s;}
    }
    nearestCache.set(key, chosen);
    return chosen;
  }
  const assignments = new Map();
  function fieldJob(home, person) {
    let best, score = Infinity;
    for (const field of sitesByKind.get('field') ?? []) {
      const crew = assignments.get(field.id) ?? 0;
      const path = leg(home,field);
      if (!path || (person.ageDays>18000 && path.length>45)) continue;
      const cost = path.length + crew*10;
      if (cost<score) {best=field;score=cost;}
    }
    return best ?? nearby(home,['granary','mill','workshop'],person.id) ?? home;
  }
  let cargoEffort=0, farWells=0;
  const people = new Map(w.citizens.map(p=>[p.id,p]));
  const ordered = [...w.citizens.filter(p=>!p.mentorId), ...w.citizens.filter(p=>p.mentorId)];
  ordered.sort((a,b)=>Number(Boolean(a.mentorId))-Number(Boolean(b.mentorId)) || Number(a.outpost==null)-Number(b.outpost==null) || (a.id+w.day*17)%997-(b.id+w.day*17)%997);
  for(const p of ordered) {
    const pos=address(w,p);
    p.journey=null;
    if(!pos || p.expedition || p.intent==='rest' || p.ageDays<3*365) continue;
    const home={...pos,kind:'house',id:'home'+(p.outpost??'t')+':'+p.home};
    const well=nearby(home,['well'],p.id);
    const role=p.apprenticeship && !p.apprenticeship.completed && w.day%3===0 ? p.apprenticeship.trade : p.role;
    const lesson=p.classLot!=null && w.day%7!==6 && !(p.ageDays>=14*365 && p.mentorId && w.day%3===0);
    const usesClass=lesson && ['work','study'].includes(p.intent);
    let kinds=({food:['granary'],water:['well'],social:['park','well'],culture:['stage','gallery'],research:['archive']})[p.intent]
      ?? (p.intent==='study' && role===p.role && !p.mentorId ? ['park'] : jobs[role] ?? ['square']);
    if(role==='mason' && w.riverBridge && w.day<w.riverBridge.opens && p.intent==='work') kinds=['construction'];
    if(role==='grower' && sitesByKind.has('field') && p.intent==='work') kinds=['field'];
    if(official.has(p.id) && w.day%7===0 && sitesByKind.has('council') && p.intent==='work') kinds=['council'];
    const mentor = people.get(p.mentorId);
    const lessonSite = w.day%3===0 && p.intent==='study' && mentor?.intent==='work' ? mentor.journey?.work : null;
    const extraction=p.intent==='work' && p.extractionJob && w.economy.extraction?.deposits.find(d=>d.id===p.extractionJob && d.status==='open');
    const mineSite=extraction ? {...extraction,kind:'extraction',mineral:extraction.kind} : null;
    const patient=p.careTarget && people.get(p.careTarget);
    const patientHome=patient && address(w,patient);
    const careSite=patientHome ? {...patientHome,id:'care'+patient.id,kind:'care'} : null;
    const burial=p.funeralDay===w.day && w.cemetery?.grounds.find(g=>g.id===p.funeralGround);
    const relativeGrave=p.graveMemories?.find(g=>w.day>g.died+7 && (w.day-g.died)%365===0);
    const memorial=relativeGrave && p.needs.energy>40 && w.cemetery.grounds.find(g=>g.id===relativeGrave.ground);
    const cemeterySite=burial ?? memorial;
    const visit=cemeterySite ? {...cemeterySite.entry,id:'cemetery'+cemeterySite.id,kind:'cemetery'} : null;
    const job=careSite ?? visit ?? mineSite ?? lessonSite ?? (usesClass ? sites.find(s=>s.index===p.classLot) : kinds[0]==='field' ? fieldJob(home,p) : nearby(home,kinds,p.id));
    if(!job) continue;
    const vulnerable=p.ageDays<5110 || p.ageDays>18000;
    const longTrip=leg(home,job)?.length>45;
    const target=vulnerable && longTrip && !careSite && !visit && !usesClass && !lessonSite ? nearby(home,['park','well'],p.id) ?? job : job;
    if (target.kind==='field') assignments.set(target.id,(assignments.get(target.id) ?? 0)+1);
    const night=p.needs.inspiration<55 && p.traits.creativity>55 ? nearby(target,['stage','gallery'],p.id) : null;
    const stops=[];
    if(!careSite && !visit && well && well!==target && (!vulnerable || leg(home,well)?.length<24)) stops.push(well);
    stops.push(target);
    if(night && night!==target && (!vulnerable || distance(home,night)<16)) stops.push(night);
    let previous=home,total=0,effort=0;
    for(const s of [...stops,home]) {
      const l=leg(previous,s);
      if(!l) continue;
      total+=l.length;
      const key=[previous.id,s.id].sort().join('|');
      const trail=w.trails[key]??={visits:0};
      trail.visits++;
      if(trail.visits>=100 && !trail.segments) trail.segments=l.access.filter(([x,z,X,Z])=>Math.hypot(x-X,z-Z)>.45);
      effort+=l.length-l.sand+l.sand*(trail.paved?.5:trail.visits>=100?1:1.5);
      if(trail.visits===100 && l.sand>2 && w.day-(w.lastTrailStory ?? -30)>=30) {record(w,'steward','Частые пешие переходы оставили заметную тропу у '+(target.kind==='field'?'полей':target.kind==='well'?'колодца':'городской улицы')+'.');w.lastTrailStory=w.day;}
      if(trail.visits>=600 && trail.segments?.length && !trail.paved && w.treasury>800 && w.materials>=3 && w.day%30===0
        && w.lastPaving!==w.day && w.citizens.some(m=>m.intent==='work' && m.skills.masonry>50)) {
        trail.paved=true;w.materials-=3;w.treasury-=8;w.lastPaving=w.day;
        record(w,'builder','Часто используемый пеший подход замостили камнем. За работу уплатили 8 монет.');
      }
      previous=s;
    }
    const freight=role==='trader' && p.intent==='work' && ['port','caravanserai'].includes(target.kind);
    if(freight) cargoEffort+=effort;
    const drain=effort*.028*(vulnerable?1.5:1)*(freight && !sitesByKind.has('caravanserai')?1.4:1);
    p.needs.energy=Math.max(0,p.needs.energy-drain);
    p.needs.thirst=Math.max(0,p.needs.thirst-total*.035);
    p.journey={water:stops[0]===well && well!==target?well:null,work:target,evening:night && stops.includes(night) && night!==target?night:null,
      distance:Math.round(total),energy:+drain.toFixed(1),time:Math.min(.5,total/(p.needs.energy<30?560:850))};
    if(well && leg(home,well)?.length>25) farWells++;
  }
  w.roadDemand={water:farWells,freight:Math.round(cargoEffort)};
  if(cargoEffort>w.citizens.length*5 && w.day%90===0 && !w.studyIdea) w.studyIdea='Распределение груза на вьючном седле';
}

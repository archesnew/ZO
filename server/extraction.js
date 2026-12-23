import { plotAt, OUTPOSTS } from '../src/world/catalog.js';
import { foundingRoads } from '../src/world/foundingMap.js';
import { cemeteryContains } from './cemetery.js';

export const mineralNames={clay:'глина',stone:'камень',ore:'железная руда'};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export function buildingInputs(action,kind,materials,floors=1) {
  if (action==='demolish') return {};
  const stonework=['well','monument','mill','archive','shrine'].includes(kind) || floors>1;
  const metalwork=['well','mill','workshop'].includes(kind) || floors>1;
  return {stone:stonework?Math.max(1,Math.ceil(materials*.2)):0,
    metal:metalwork?Math.max(1,Math.ceil(materials*.06)):0};
}

function depositSite(world) {
  const plots=world.lots.map((_,i)=>plotAt(i,world.districts));
  const existing=world.economy.extraction.deposits;
  const candidates=[];
  for (const road of foundingRoads) for (const [rx,rz] of road) {
    if (Math.hypot(rx,rz)<38) continue;
    for (const [dx,dz] of [[0,5],[0,-5],[5,0],[-5,0]]) {
      const p={x:rx+dx,z:rz+dz};
      if (Math.abs(p.x+10.8-Math.sin(p.z*.12)*2.4)<7) continue;
      if (p.x>=-15 && p.z< -24-Math.max(0,p.x+11)*.56-Math.sin((p.x+11)*.09)*3.8+6) continue;
      if (plots.some(s=>distance(p,s)<5) || existing.some(s=>distance(p,s)<8) || cemeteryContains(world,p,4)) continue;
      if (world.councilHall && distance(p,world.councilHall)<8) continue;
      if (OUTPOSTS.some(s=>Math.abs(p.x-s.x)<30 && Math.abs(p.z-s.z)<13)) continue;
      if (foundingRoads.some(r=>r.some(([x,z])=>Math.hypot(x-p.x,z-p.z)<2.5))) continue;
      candidates.push({...p,road:{x:rx,z:rz}});
    }
  }
  return candidates.sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))[0];
}

export function prepareExtraction(world) {
  const stock=world.economy.stock;
  stock.stone ??= 0;stock.ore ??= 0;
  world.economy.extraction ??= {deposits:[],nextReview:world.day,smelting:false};
}

export function extractResources(world,reserve,record) {
  prepareExtraction(world);
  const economy=world.economy, mining=economy.extraction, stock=economy.stock;
  const tasks=new Map(world.citizens.map(p=>[p.id,p.extractionJob]));
  for (const p of world.citizens) delete p.extractionJob;
  for (const deposit of mining.deposits) {
    let yieldToday=0;
    for (const p of world.citizens) {
      if (tasks.get(p.id)!==deposit.id || p.journey?.work?.id!==deposit.id || p.intent!=='work') continue;
      const tools=economy.crafts.stock.tools ?? 0;
      const output=Math.min(deposit.remaining,(1-(p.journey.time ?? 0))*(deposit.kind==='ore'?.65:1.25)*(tools>0?1:.45));
      deposit.remaining-=output;stock[deposit.kind]+=output;yieldToday+=output;
      if (tools>0) economy.crafts.stock.tools=Math.max(0,tools-output*.003);
      p.skills.masonry=Math.min(100,p.skills.masonry+.02);
    }
    deposit.lastYield=yieldToday;
    if (deposit.remaining<=.001 && deposit.status!=='exhausted') {
      deposit.status='exhausted';
      record(world,'builder','На выработке «'+deposit.name+'» иссяк доступный пласт. Рабочие ищут новое место добычи.');
    }
  }
  const craftsmen=world.lots.some(l=>l?.kind==='workshop' && l.status==='ready');
  if (!mining.smelting && craftsmen && economy.crafts.skills.tools && stock.ore>=6 && world.learning.methods.building.shared>=4) {
    mining.smelting=true;
    record(world,'scribe','Мастера освоили выплавку железа из местной руды в небольшой горновой печи.');
  }
  if (mining.smelting && craftsmen) {
    const amount=Math.min(1.5,stock.ore/2,stock.wood/.8,Math.max(0,28-stock.metal));
    stock.ore-=amount*2;stock.wood-=amount*.8;stock.metal+=amount;
    mining.lastSmelt=amount;
  }
  if (world.day>=mining.nextReview) {
    mining.nextReview=world.day+7;
    const requested=['clay','stone','ore'].find(kind=>stock[kind]<(kind==='clay'?24:kind==='stone'?18:10)
      && mining.deposits.filter(d=>d.kind===kind && d.status==='open').length < (kind==='stone'?1:Math.max(1,Math.ceil(world.citizens.length/350)))
      && (kind!=='ore' || economy.crafts.skills.tools));
    const cost=requested==='clay'?18:28;
    if (requested && !world.shortage && world.treasury>=reserve*.6+cost) {
      const surveyed=mining.deposits.find(d=>d.kind===requested && d.status==='surveyed');
      const site=surveyed??depositSite(world);
      if (site) {
        world.treasury-=cost;
        const id='deposit'+mining.deposits.length;
        if(surveyed){surveyed.status='open';surveyed.opened=world.day;}
        else mining.deposits.push({...site,id,kind:requested,name:({clay:'Глиняный лог',stone:'Каменная выработка',ore:'Рудный двор'})[requested]+' '+(mining.deposits.length+1),
          remaining:requested==='ore'?1800:5000,status:'open',opened:world.day,lastYield:0});
        record(world,'steward','Совет оплатил разведку и открыл место добычи: '+mineralNames[requested]+'. Выделили '+cost+' монет.');
      }
    }
  }
  const workers=world.citizens.filter(p=>p.outpost==null && p.ageDays>=18*365 && p.ageDays<=50*365 && p.needs.health>60 && p.needs.energy>55
    && p.intent==='work' && !p.teaching && ['grower','mason','artisan','trader'].includes(p.role)
    && !world.council.some(m=>m.personId===p.id));
  const hired=new Set();
  for (const deposit of mining.deposits) {
    if (deposit.status!=='open' || stock[deposit.kind]>=60) continue;
    const crew=workers.filter(p=>!hired.has(p.id)).sort((a,b)=>Number(tasks.get(b.id)===deposit.id)-Number(tasks.get(a.id)===deposit.id)
      || b.traits.diligence-a.traits.diligence).slice(0,3);
    for (const p of crew) {p.extractionJob=deposit.id;hired.add(p.id);}
  }
}

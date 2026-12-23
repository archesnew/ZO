import { plotAt, OUTPOSTS } from '../src/world/catalog.js';
import { farmFieldAt } from '../src/world/farmland.js';
import { foundingRoads } from '../src/world/foundingMap.js';
import { cemeteryContains } from './cemetery.js';
import { tributaryAt } from './riverExpansion.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const random=(seed)=>{const n=Math.sin(seed*71.113)*43758.5453;return n-Math.floor(n);};
function dry(p){return Math.abs(p.x+10.8-Math.sin(p.z*.12)*2.4)>9&&Math.abs(p.z-tributaryAt(p.x))>10;}
export function surveySite(w,p){
  return dry(p)&&!cemeteryContains(w,p,12)&&w.lots.every((l,i)=>!l||distance(p,plotAt(i,w.districts))>12)
    &&w.economy.farms.every(f=>Array.from({length:f.fields??1},(_,i)=>farmFieldAt(f,i)).every(s=>distance(p,s)>12))
    &&(w.economy.extraction?.deposits??[]).every(s=>distance(s,p)>15)
    &&(w.exploration?.features??[]).every(s=>distance(s,p)>(s.radius??5)+12)
    &&OUTPOSTS.every(s=>distance(s,p)>14);
}
function planTrip(w,state){
  const index=state.completed??0,roads=foundingRoads.filter(r=>r.length>2);
  const road=roads[(index+Math.floor(random(w.day+index)*roads.length))%roads.length];
  const edge=road.map(([x,z])=>({x,z})).sort((a,b)=>Math.hypot(b.x,b.z)-Math.hypot(a.x,a.z))[0];
  const scale=1+Math.floor(index/8)*.12;
  const candidates=Array.from({length:36},(_,i)=>{
    const angle=random(w.epoch+index*101+i*17)*Math.PI*2;
    return {x:edge.x+Math.cos(angle)*(18+random(i+w.day)*30)*scale,z:edge.z+Math.sin(angle)*(18+random(i+index+33)*30)*scale};
  }).filter(p=>surveySite(w,p)&&!state.surveys.some(s=>distance(s,p)<12));
  const target=candidates[0];if(!target)return null;
  // Follow the known road to its edge before surveying the adjoining countryside.
  const route=road.map(([x,z])=>({x,z}));
  const nearest=route.reduce((best,p,i)=>Math.hypot(p.x,p.z)<Math.hypot(route[best].x,route[best].z)?i:best,0);
  let leg=route.slice(nearest);
  if(distance(leg[leg.length-1],edge)>1)leg=route.slice(0,nearest+1).reverse();
  const steps=Math.ceil(distance(edge,target));
  if(!Array.from({length:steps+1},(_,i)=>({x:edge.x+(target.x-edge.x)*i/steps,z:edge.z+(target.z-edge.z)*i/steps})).every(dry))return null;
  return {target,route:[...leg,target]};
}
export function exploreTerritories(w,record){
  const state=w.exploration??={};state.surveys??=[];state.features??=[];
  if(state.active&&w.day>=state.active.returns){
    const trip=state.active,p=trip.target,seed=w.epoch+w.day*19+(state.completed??0)*31;
    let result='Караван нанёс на карту сухую равнину и путь к ней.';
    if(surveySite(w,p)){
      const chance=random(seed);
      if(chance<.62){
        const kind=['clay','stone','ore'][Math.floor(random(seed+11)*3)];
        const deposits=w.economy.extraction.deposits,id='survey-deposit-'+trip.id;
        const deposit={...p,id,road:trip.route[trip.route.length-2],kind,name:({clay:'Глиняный яр',stone:'Каменистая гряда',ore:'Железный холм'})[kind]+' '+((state.completed??0)+1),
          status:'surveyed',remaining:Math.round(1800+random(seed+55)*4200),opened:null,lastYield:0,surveyed:w.day};
        deposits.push(deposit);result='Разведчики нашли '+({clay:'пласт пригодной глины',stone:'строительный камень',ore:'железную руду'})[kind]+': «'+deposit.name+'». Для добычи нужны рабочие и оплаченная разработка.';
      }else if(chance<.9){
        const kind=chance<.77?'lake':'spring';
        const feature={...p,id:'water-'+trip.id,kind,radius:kind==='lake'?6+random(seed+28)*4:2.8,
          name:(kind==='lake'?'Озеро Айна':'Родник Булак')+' '+((state.completed??0)+1),discovered:w.day};
        state.features.push(feature);result='Караван открыл '+(kind==='lake'?'озеро':'родник')+' «'+feature.name+'». Вода далеко от города; для снабжения нужен путь и работа водоносов.';
      }
    }
    state.completed=(state.completed??0)+1;state.lastResult={day:w.day,text:result};
    state.surveys.push({...p,day:w.day,result});
    for(const person of w.citizens.filter(c=>c.expedition===trip.id)){
      delete person.expedition;person.skills.trade=Math.min(100,person.skills.trade+.3);person.skills.scholarship=Math.min(100,person.skills.scholarship+.2);
    }
    record(w,'scribe',result);state.active=null;state.next=w.day+12;
  }
  if(state.active||w.day<(state.next??0))return;
  const officials=new Set((w.council??[]).map(m=>m.personId));
  const candidates=w.citizens.filter(p=>p.outpost==null&&!officials.has(p.id)&&!w.wards?.some(h=>h.head===p.id)&&!p.teaching&&p.ageDays>=18*365&&p.ageDays<55*365
    &&p.needs.health>65&&p.needs.energy>50&&['trader','scholar','watch'].includes(p.role));
  const crew=candidates.sort((a,b)=>b.traits.curiosity+b.skills.trade-a.traits.curiosity-a.skills.trade).slice(0,3);
  const reserve=w.budget?.reserve??100;
  if(crew.length<3||w.shortage||w.treasury<reserve+28||w.grain<w.citizens.length*2+20)return;
  const plan=planTrip(w,state);if(!plan){state.next=w.day+3;return;}
  const length=plan.route.slice(1).reduce((n,p,i)=>n+distance(p,plan.route[i]),0);
  const duration=Math.max(4,Math.ceil(length/15)*2),grain=duration*crew.length*.56;
  if(w.grain<grain+w.citizens.length*2)return;
  w.treasury-=28;w.grain-=grain;
  const id='expedition-'+(state.completed??0)+'-'+w.day;
  state.active={...plan,id,crew:crew.map(p=>p.id),names:crew.map(p=>p.name),starts:w.day,returns:w.day+duration,cost:28,grain};
  for(const p of crew)p.expedition=id;
  state.requested=false;
  record(w,'steward','Совет отправил разведочный караван: '+crew.map(p=>p.name).join(', ')+'. Выдали 28 монет и '+Math.ceil(grain)+' мер зерна на путь. Разведчики ищут воду и строительное сырьё.');
}

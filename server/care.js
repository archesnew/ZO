import { address, walkingMap } from './journeys.js';
import { plotAt } from '../src/world/catalog.js';

export function careForResidents(world, record) {
  const walk=walkingMap(world);
  const patients=world.citizens.filter(p=>p.needs.health<45 || p.crisisDays>0).sort((a,b)=>a.needs.health-b.needs.health);
  const carers=world.citizens.filter(p=>p.ageDays>=18*365 && p.needs.health>55 && p.needs.energy>40 && ['work','care','social','culture'].includes(p.intent));
  for (const person of world.citizens) delete person.careTarget;
  const assigned=new Map(), posts=world.lots.flatMap((l,i)=>(l?.clinic || l?.kind==='clinic') && l.status==='ready'?[{index:i,...plotAt(i,world.districts)}]:[]);
  let treated=0;
  for (const patient of patients) {
    const home=address(world,patient);
    if (!home) continue;
    const relative=carers.find(p=>!assigned.has(p.id) && p.id!==patient.id && p.outpost===patient.outpost
      && (patient.partner===p.id || patient.parents.includes(p.id) || p.parents.includes(patient.id) || patient.parents.some(id=>p.parents.includes(id))));
    const experts=carers.filter(p=>!assigned.has(p.id) && p.outpost===patient.outpost
      && (['healer','keeper'].includes(p.role) || world.crisisPolicy?.action==='mutual-care' && p.skills.herbalism>=50))
      .map(p=>({person:p,d:walk(address(world,p) ?? home,home)})).filter(x=>x.d<50)
      .sort((a,b)=>a.d-b.d || b.person.skills.herbalism-a.person.skills.herbalism);
    const carer=experts[0]?.person ?? relative;
    if (!carer) {patient.unassistedDays=(patient.unassistedDays ?? 0)+1;continue;}
    assigned.set(carer.id,patient.id);carer.intent='care';carer.careTarget=patient.id;
    const stock=patient.outpost==null ? world : world.economy.outposts.find(v=>v.site===patient.outpost);
    const food=Math.min(.25,Math.max(0,stock?.grain ?? 0));
    if (stock) stock.grain-=food;
    const water=patient.outpost!=null || world.economy.water.supply>=world.economy.water.demand;
    patient.needs.hunger=Math.min(100,patient.needs.hunger+food*20);
    if (water) patient.needs.thirst=Math.min(100,patient.needs.thirst+8);
    const fee=Math.min(1,Math.max(0,world.treasury));
    world.treasury-=fee;carer.savings=(carer.savings ?? 0)+fee;
    const skill=carer.skills.herbalism;
    const clinic=posts.some(post=>walk(home,post)<20);
    if (patient.needs.hunger>25 && patient.needs.thirst>25) patient.needs.health=Math.min(100,patient.needs.health+1+skill/25+Number(clinic));
    patient.needs.energy=Math.min(100,patient.needs.energy+4);
    patient.needs.social=Math.min(100,patient.needs.social+4);
    patient.crisisDays=patient.needs.health<10?patient.crisisDays:0;
    patient.unassistedDays=0;patient.lastCare={day:world.day,by:carer.id};
    carer.careVisits=(carer.careVisits ?? 0)+1;carer.skills.herbalism=Math.min(100,skill+.2);
    if (carer.role==='keeper' && carer.careVisits>=30 && carer.skills.herbalism>=55) {
      carer.role='healer';
      record(world,'lineage',carer.name+' стал городским лекарем после долгой практики ухода за больными.');
    }
    treated++;
  }
  world.care={day:world.day,patients:patients.length,treated,waiting:patients.length-treated,healers:world.citizens.filter(p=>p.role==='healer').length,posts:posts.length};
}

export function reviewComplaints(world, record) {
  const walk=walkingMap(world), groups=new Map();
  for (const p of world.citizens) {
    if (p.outpost!=null) continue;
    const home=address(world,p);
    const district=world.districtReform?.completed!=null?p.district:(p.home>=0?plotAt(p.home,world.districts).district:p.district);
    const concerns=[
      ['health',p.needs.health<40 && p.unassistedDays>=3],
      ['house',p.home==null || p.needs.shelter<30],
      ['well',p.needs.thirst<35 || p.journey?.energy>8 && p.journey?.water],
      ['food',p.needs.hunger<35],
      ['culture',p.needs.inspiration<30],
      ['nursery',p.ageDays>=3*365 && p.ageDays<7*365 && p.classLot==null],
      ['school',p.ageDays>=7*365 && p.ageDays<16*365 && p.classLot==null]
    ];
    p.concernDays ??= {};
    for (const [kind,active] of concerns) {
      p.concernDays[kind]=active?(p.concernDays[kind] ?? 0)+1:0;
      if (p.concernDays[kind]<3) continue;
      const key=district+':'+kind;
      if (!groups.has(key)) groups.set(key,{district,kind,affected:0,days:0});
      const group=groups.get(key);
      group.affected++;group.days=Math.max(group.days,p.concernDays[kind]);
    }
    if (home && p.careTarget) {
      const target=world.citizens.find(r=>r.id===p.careTarget);
      if (target) p.careDistance=walk(home,address(world,target) ?? home);
    }
  }
  const old=world.petitions?.reports ?? [];
  const reports=[...groups.values()].map(r=>({...r,since:old.find(o=>o.district===r.district && o.kind===r.kind)?.since ?? world.day,day:world.day}))
    .sort((a,b)=>b.affected*b.days-a.affected*a.days);
  const resolved=old.filter(o=>!reports.some(r=>r.kind===o.kind && r.district===o.district));
  world.petitions={day:world.day,reports,resolved:(world.petitions?.resolved ?? 0)+resolved.length};
  if (world.day%30===0 && reports.length) {
    const issue=reports[0];
    const names={health:'помощь больным',house:'жильё',well:'питьевая вода',food:'питание',culture:'места для музыки и встреч',school:'обучение детей',nursery:'места в детских садах'};
    record(world,'steward','В приёмную совета поступило обращение из района «'+issue.district+'». Жителей беспокоит '+names[issue.kind]+'. Обратившихся: '+issue.affected+'.');
  }
}

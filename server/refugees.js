import { FOUNDING_HOMES, plotAt } from '../src/world/catalog.js';
import { prepareAgents } from './generations.js';

const eventId='fire-refugees-20261201';
const affectedEpoch=1796029835384;
const roles=['artisan','grower','scholar','musician','mason','artisan','trader','keeper','grower','artisan'];
const craftSkill={artisan:'masonry',grower:'agriculture',scholar:'scholarship',musician:'music',mason:'masonry',trader:'trade',keeper:'herbalism'};

export function receiveRefugees(world,createPerson,record) {
  world.reliefShelters ??= [];
  const guests=world.citizens.filter(p=>p.home<=-1000 && p.outpost==null).length;
  const upkeep=Math.min(world.treasury,guests*.04);
  world.treasury-=upkeep;
  const occupancy=new Map();
  for(const p of world.citizens) if(p.outpost==null) occupancy.set(p.home,(occupancy.get(p.home)??0)+1);
  // Temporary guests move together when a permanent municipal home has enough beds.
  for(const shelter of world.reliefShelters) {
    const guests=world.citizens.filter(p=>p.home===shelter.index && p.outpost==null);
    const groups=new Map();
    for(const p of guests) {const key=p.householdId??p.id;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p);}
    for(const family of groups.values()) {
      const index=world.lots.findIndex((l,i)=>l?.kind==='house' && !l.landlord && ['ready','repair','upgrade'].includes(l.status) &&
        (l.estate?8:l.garden?4:8+6*((l.floors??1)-1))-(occupancy.get(i)??0)>=family.length);
      if(index<0) continue;
      for(const p of family){p.home=index;p.district=plotAt(index,world.districts).district;}
      occupancy.set(index,(occupancy.get(index)??0)+family.length);
      record(world,'steward',family[0].name+' с близкими переезжает из временного приюта в постоянный дом.');
    }
  }
  world.reliefEvents ??= {};
  const existing=world.reliefEvents[eventId];
  if(existing) {
    const survivors=world.citizens.filter(p=>existing.ids.includes(p.id));
    existing.settlement={permanent:survivors.filter(p=>p.home!=null && p.home>-1000).length,
      temporary:survivors.filter(p=>p.home<=-1000).length,living:survivors.length};
  }
  if (world.epoch!==affectedEpoch || world.reliefEvents[eventId]) return;
  const residents=world.citizens.filter(p=>p.outpost==null);
  const occupied=new Map();
  for (const p of residents) if (p.home!=null) occupied.set(p.home,(occupied.get(p.home) ?? 0)+1);
  const homes=Array.from({length:FOUNDING_HOMES},(_,i)=>({index:-i-1,capacity:6,district:'Городские дворы'}));
  world.lots.forEach((l,i)=>{
    if (l?.kind==='house' && ['ready','repair','upgrade'].includes(l.status) && !l.landlord)
      homes.push({index:i,capacity:l.estate?8:l.garden?4:8+6*((l.floors ?? 1)-1),landlord:l.landlord,district:plotAt(i,world.districts).district});
  });
  for (const h of homes) h.free=h.capacity-(occupied.get(h.index) ?? 0);
  const report={id:eventId,day:world.day,origin:'Кызыл-Яр',total:100,families:25,adults:60,children:40,roles:{},ids:[],placements:[],unplaced:[],notables:[]};
  let adultNumber=0;
  function person(age,role,parent) {
    const p=createPerson(world.nextId++,world.day-age*365,(72+(world.nextId%14))*365,parent);
    if (role) {p.role=role;report.roles[role]=(report.roles[role] ?? 0)+1;}
    p.origin=report.origin;p.reliefEvent=eventId;p.arrived=world.day;p.generation=1;
    p.savings=8+(p.id%13);
    report.ids.push(p.id);
    return p;
  }
  function adult() {
    const role=roles[adultNumber++%roles.length];
    return person(24+adultNumber%17,role);
  }
  const households=[];
  for (let i=0;i<25;i++) {
    const first=adult(),second=adult();
    first.partner=second.id;second.partner=first.id;
    const family=[first,second];
    for (let j=0;j<(i<15?2:1);j++) {
      const child=person(1+(i*3+j*4)%15,null,first.id);
      child.otherParent=second.id;family.push(child);
    }
    const oldestChild=Math.max(...family.slice(2).map(p=>world.day-p.born));
    for(const parent of [first,second]) parent.born=Math.min(parent.born,world.day-oldestChild-18*365);
    households.push(family);
  }
  for(let i=0;i<10;i++) households.push([adult()]);
  // Public venues provide emergency lodging without taking private rooms.
  const venues=world.lots.flatMap((l,i)=>l?.status==='ready' && ['caravanserai','stage','gallery','archive','shrine'].includes(l.kind)?[i]:[]);
  function emergencyHome() {
    const venue=venues[world.reliefShelters.length%venues.length];
    if(venue==null) throw Error('No public venue available for emergency shelter');
    const index=-1000-world.reliefShelters.length;
    const site=plotAt(venue,world.districts);
    const shelter={index,venue,capacity:16,x:site.x,z:site.z,district:site.district};
    world.reliefShelters.push(shelter);
    const h={...shelter,free:16,temporary:true};
    homes.push(h);
    return h;
  }
  // Allocate whole households before individual arrivals.
  for(const family of households) {
    homes.sort((a,b)=>Number((occupied.get(a.index) ?? 0)>0)-Number((occupied.get(b.index) ?? 0)>0) || b.free-a.free);
    const home=homes.find(h=>h.free>=family.length) ?? emergencyHome();
    for(const p of family) p.householdId=family[0].id;
    if(home) {
      home.free-=family.length;
      for(const p of family){p.home=home.index;p.district=home.district;}
      report.placements.push({home:home.index,ids:family.map(p=>p.id),size:family.length,temporary:!!home.temporary});
    } else report.unplaced.push(family.map(p=>p.id));
    world.citizens.push(...family);
  }
  prepareAgents(world);
  for(const p of world.citizens.filter(p=>p.reliefEvent===eventId)) {
    p.needs.health=78+(p.id%15);p.needs.energy=55;p.needs.hunger=65;p.needs.thirst=65;
    if(p.ageDays<16*365) continue;
    const skill=craftSkill[p.role];
    p.skills[skill]=55+(p.id%25);
    p.skill=.55+(p.id%20)/100;
    if(p.role==='scholar') {p.traits.curiosity=90+(p.id%10);p.research={completed:1};p.knownSecrets.push('Запись наблюдений и проверка гипотез');}
    if(p.role==='musician') {p.traits.creativity=90+(p.id%10);p.knownSecrets.push('Настройка ансамбля по опорному тону');}
    if(p.role==='artisan') {p.traits.diligence=Math.max(75,p.traits.diligence);p.knownSecrets.push('Равномерный обжиг тонкостенной посуды');}
    if(['scholar','musician','artisan'].includes(p.role) && !report.notables.some(n=>n.role===p.role)) {
      p.skills[skill]=95;
      p.knownSecrets.push({artisan:'Тонкая глазурь Кызыл-Яра',scholar:'Сверка наблюдений по независимым записям',musician:'Многоголосные напевы Кызыл-Яра'}[p.role]);
      report.notables.push({id:p.id,name:p.name,role:p.role,skill});
    }
  }
  report.settlement={permanent:report.placements.filter(p=>!p.temporary).reduce((n,p)=>n+p.size,0),temporary:report.placements.filter(p=>p.temporary).reduce((n,p)=>n+p.size,0),living:100};
  world.housing.arrivals+=100;
  world.reliefEvents[eventId]=report;
  record(world,'steward','После пожара в селе Кызыл-Яр в Алтынсу прибыли 100 человек: 60 взрослых и 40 детей. Переписаны 25 семей и 10 самостоятельных жителей. По свободным домам расселены '+report.placements.filter(p=>!p.temporary).reduce((n,p)=>n+p.size,0)+' человек; остальные размещены семьями во временных приютах при общественных зданиях.');
  record(world,'scribe','Среди прибывших отмечены '+report.notables.map(p=>p.name).join(', ')+'. В город принесли мастерство ремесла, музыку и знания.');
}

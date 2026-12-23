import { DAYS_PER_YEAR } from '../src/world/calendar.js';
import { foundingDoors } from '../src/world/foundingMap.js';
import { walkingMap } from './journeys.js';
import { plotAt } from '../src/world/catalog.js';

export const classSize = { nursery: 12, school: 20 };

export function schoolKind(world, person) {
  const age = (world.day - person.born) / DAYS_PER_YEAR;
  return person.outpost !== undefined || age < 3 || age >= 16 ? null : age < 7 ? 'nursery' : 'school';
}

export function homeArea(world, person) {
  const shelter=world.reliefShelters?.find(s=>s.index===person.home);
  if(shelter) return {...shelter,district:person.district ?? shelter.district};
  if (person.home != null && person.home >= 0) {const site=plotAt(person.home, world.districts);return world.districtReform?.completed!=null?{...site,district:person.district??site.district}:site;}
  if (person.home<0 && foundingDoors[-1-person.home]) return {...foundingDoors[-1-person.home],district:person.district || 'Городские дворы'};
  return ({ 'Западный берег': { x: -18, z: 0 }, 'Южный тракт': { x: 5, z: 12 },
    'Восточный квартал': { x: 16, z: 1 } })[person.district] ?? { x: 0, z: 7, district:person.district || 'Городские дворы' };
}

export function schoolDistance(home,site) {
  const bank=p=>p.x < -10.8+Math.sin(p.z*.12)*2.4;
  if (bank(home)===bank(site)) return Math.hypot(home.x-site.x,home.z-site.z);
  return Math.min(...[-7.8,6.4].map(z=>{
    const x=-10.8+Math.sin(z*.12)*2.4;
    return Math.hypot(home.x-x,home.z-z)+Math.hypot(site.x-x,site.z-z);
  }));
}

export function planSeats(world) {
  const walk = walkingMap(world);
  const rooms = world.lots.flatMap((lot,index) => lot?.status === 'ready' && (classSize[lot.kind] || lot.nurseryGroup || lot.schoolGroup)
    ? [{index,kind:lot.nurseryGroup?'nursery':lot.schoolGroup?'school':lot.kind,site:plotAt(index,world.districts),local:0,pupils:0}] : []);
  for (const group of world.educationGroups ?? []) rooms.push({...group,site:homeArea(world,world.citizens.find(p=>p.home===group.index && p.outpost==null) ?? {home:group.index}),local:0,pupils:0});
  const missing = { nursery:[], school:[] };
  const children = world.citizens.filter(p=>schoolKind(world,p)).map(person=>{
    const kind = schoolKind(world,person), home = homeArea(world,person);
    const options = rooms.filter(r=>r.kind===kind).map(room=>({room,d:walk(home,room.site)}))
      .filter(o=>o.d <= (kind==='nursery'?16:30)).sort((a,b)=>a.d-b.d);
    return {kind,home,options};
  });
  children.sort((a,b)=>a.options.length-b.options.length);
  for (const child of children) {
    const available = child.options.find(o=>o.room.local<classSize[child.kind]);
    if (available) available.room.local++;
    else missing[child.kind].push(child.home);
  }
  return {rooms,missing};
}

export function runClasses(world, reserve, record, beds) {
  const walk = walkingMap(world);
  const {rooms,missing} = planSeats(world);
  const population=world.citizens.filter(p=>p.outpost==null);
  for (const kind of ['nursery','school'].sort((a,b)=>missing[b].length-missing[a].length)) {
    const distant = missing[kind];
    if (distant.length<2 || world.day-(world.lastSchoolGroup ?? -3)<(world.crisisPolicy?.action==='local-classes'?1:3) || world.treasury<reserve*2+18) continue;
    let best, served=1;
    world.lots.forEach((lot,index)=>{
      if (lot?.status!=='ready' || lot.nurseryGroup || lot.schoolGroup || lot.estate || !['gallery','stage','archive','shrine','house'].includes(lot.kind)) return;
      const site=plotAt(index,world.districts);
      const n=distant.filter(h=>walk(h,site)<=(kind==='nursery'?16:30)).length;
      if (n>served) {best={index,kind,site,pupils:0,local:n};served=n;}
    });
    for (const person of population) {
      if (person.home==null || person.home<=-1000 || person.home>=0 || world.educationGroups?.some(g=>g.index===person.home)) continue;
      const site=homeArea(world,person), n=distant.filter(h=>walk(h,site)<=(kind==='nursery'?16:30)).length;
      if (n>served) {best={index:person.home,kind,site,pupils:0,local:n};served=n;}
    }
    if (best) {
      if (best.index<0) (world.educationGroups ??= []).push({index:best.index,kind});
      else world.lots[best.index][kind==='nursery'?'nurseryGroup':'schoolGroup']=true;
      world.treasury-=18;world.lastSchoolGroup=world.day;
      rooms.push(best);
      record(world,'steward','Совет открыл '+(kind==='nursery'?'дошкольную группу':'школьный класс')+' рядом с домами семей в районе «'+best.site.district+'».');
    }
  }
  for (const room of rooms) {
    const lot=world.lots[room.index];
    if (lot?.kind !== 'nursery') continue;
    lot.unusedDays = room.local ? 0 : (lot.unusedDays ?? 0)+1;
    if (lot.unusedDays<30 || world.day%7!==0 || world.day-(world.lastConversion ?? -30)<7 || world.treasury<reserve*2+24 || world.materials<4 || world.project?.lot===room.index) continue;
    const town=world.citizens.filter(p=>p.outpost==null).length;
    const newKind = town >= .9*beds ? 'house' : world.economy.crafts.skills.pottery && world.lots.filter(l=>l?.kind==='workshop').length < Math.ceil(town/45) ? 'workshop' : null;
    if (!newKind) continue;
    world.treasury-=24;world.materials-=4;world.lastConversion=world.day;
    lot.kind=newKind;lot.serviced=world.day;delete lot.unusedDays;
    record(world,'steward','В районе «'+room.site.district+'» месяц пустовал сад. Совет выделил 24 монеты на '+(newKind==='house'?'жильё для семей':'ремесленную мастерскую')+' в его здании.');
  }
  rooms.sort((a,b)=>b.local-a.local);
  const teachers = world.citizens.filter(p => p.intent==='work' && p.role === 'teacher' && p.outpost === undefined && world.day - p.born >= 16 * DAYS_PER_YEAR);
  const nurseryDemand=rooms.filter(r=>r.kind==='nursery' && r.local>0).length;
  const caretakers=population.filter(p=>p.ageDays>=18*DAYS_PER_YEAR && p.ageDays<65*DAYS_PER_YEAR
    && p.needs.health>60 && p.needs.energy>40 && p.intent==='work' && !p.extractionJob
    && p.role!=='teacher' && ['keeper','musician','artisan'].includes(p.role)
    && p.traits.sociability>=35 && p.traits.diligence>=35 && !world.council.some(m=>m.personId===p.id))
    .sort((a,b)=>b.traits.diligence-a.traits.diligence).slice(0,nurseryDemand);
  const staff=[...teachers,...caretakers];
  const staffed = rooms.filter(r=>r.local>0).slice(0, Math.min(staff.length, Math.max(0, Math.floor(Math.max(0,world.treasury-8) / 2))));
  for (const person of world.citizens) {delete person.classLot;delete person.teaching;}
  const availableTeachers=[...teachers],availableCarers=[...caretakers];
  const opened=[];
  for (const room of staffed) {
    const pool=room.kind==='nursery' && availableCarers.length ? availableCarers : availableTeachers;
    const available=pool.map(p=>({person:p,d:walk(homeArea(world,p),room.site)})).sort((a,b)=>a.d-b.d);
    const teacher=available[0]?.person;
    if (!teacher) continue;
    pool.splice(pool.indexOf(teacher),1);
    teacher.classLot=room.index;
    teacher.teaching=true;
    teacher.skills.scholarship=Math.min(100,teacher.skills.scholarship+.05);
    teacher.savings=(teacher.savings ?? 0)+2;
    world.treasury-=2;opened.push(room);
  }
  for (const person of world.citizens) {
    const kind = schoolKind(world, person);
    if (!kind || person.intent==='rest' || person.intent==='food' || person.intent==='water') continue;
    const home = homeArea(world, person);
    let closest, distance = Infinity;
    for (const room of opened) {
      if (room.kind !== kind || room.pupils >= classSize[kind]) continue;
      const d = walk(home,room.site);
      if (d>(kind==='nursery'?16:30)) continue;
      if (d < distance) { closest = room; distance = d; }
    }
    if (!closest) continue;
    closest.pupils++;
    person.classLot = closest.index;
    if (world.day % 7 === 6 || (world.day-person.born >= 13*DAYS_PER_YEAR && person.apprenticeship && world.day%3===0)) continue;
    person.studyDays = (person.studyDays ?? 0) + 1;
    person.skill = Math.min(1, (person.skill ?? 0.05) + (kind === 'school' ? 0.00015 : 0.00006));
  }
  world.education = { teachers: opened.length, nursery: 0, school: 0, enrolled:{nursery:0,school:0},holiday:world.day%7===6 };
  for (const room of opened) world.education.enrolled[room.kind]+=room.pupils;
  world.education.rooms=opened.filter(r=>r.pupils>0).map(r=>({index:r.index,kind:r.kind,pupils:r.pupils,staffed:true,x:r.site.x,z:r.site.z,district:r.site.district}));
  const emptyGroups=rooms.filter(r=>!classSize[world.lots[r.index]?.kind]);
  for(const room of emptyGroups) {
    const active=opened.some(r=>r.index===room.index&&r.pupils>0);
    const group=room.index<0?world.educationGroups?.find(g=>g.index===room.index):world.lots[room.index];
    if(!group)continue;
    group.emptyClassDays=active?0:(group.emptyClassDays??0)+1;
    if(group.emptyClassDays<30)continue;
    if(room.index<0)world.educationGroups=world.educationGroups.filter(g=>g!==group);
    else {delete group.nurseryGroup;delete group.schoolGroup;delete group.emptyClassDays;}
  }
  const children=population.filter(p=>p.ageDays<16*DAYS_PER_YEAR);
  world.education.children=children.length;
  world.education.under3=children.filter(p=>p.ageDays<3*DAYS_PER_YEAR).length;
  world.education.eligible={nursery:population.filter(p=>schoolKind(world,p)==='nursery').length,school:population.filter(p=>schoolKind(world,p)==='school').length};
  world.education.unserved={nursery:world.education.eligible.nursery-world.education.enrolled.nursery,school:world.education.eligible.school-world.education.enrolled.school};
  for (const p of world.citizens) {
    if (world.day % 7 !== 6 && p.classLot != null && schoolKind(world,p) && !(world.day-p.born>=13*DAYS_PER_YEAR && p.apprenticeship && world.day%3===0))
      world.education[schoolKind(world,p)]++;
  }
}

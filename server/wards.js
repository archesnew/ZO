import { plotAt } from '../src/world/catalog.js';
import { walkingMap } from './journeys.js';
import { homeArea, schoolKind } from './education.js';

// Administrative boundaries follow people's actual addresses as the city grows.
export function reviewWards(world, record) {
  const walk=walkingMap(world);
  const council = new Set((world.council ?? []).map(member => member.personId));
  const wards = world.wards ??= [];
  const groups = new Map();
  for (const person of world.citizens) {
    if (person.outpost != null) continue;
    const area = homeArea(world, person);
    const district = area?.district ?? person.district;
    if (!groups.has(district)) groups.set(district, []);
    groups.get(district).push(person);
  }
  const employed = new Set(wards.map(ward => ward.head));
  const wells = (world.streetWells ?? []).filter(w => w.status === 'ready').concat(
    world.lots.flatMap((lot,i) => lot?.kind === 'well' && lot.status === 'ready' ? [plotAt(i,world.districts)] : []));
  const offices = Math.max(1, council.size);
  const nominees = [];
  let unresolved = 0;
  for (const [district, residents] of groups) {
    const needs = { nursery:0, school:0, well:0, house:0, park:0, stage:0, workshop:0 };
    for (const person of residents) {
      const kind = schoolKind(world, person);
      if (kind && person.classLot == null) needs[kind]++;
      if (person.home == null) needs.house++;
      if (person.needs.social<40) needs.park++;
      if (person.needs.inspiration<40) needs.stage++;
      if (person.role==='artisan' && person.journey?.time>.3) needs.workshop++;
      if (wells.every(w => walk(homeArea(world,person),w) > 18)) needs.well++;
    }
    const pressure = Math.max(needs.nursery/4, needs.school/6, needs.well/12, needs.house/4);
    if (pressure >= 1) unresolved++;
    const existing = wards.find(w => w.district === district);
    const streaks = world.wardPressure ??= {};
    streaks[district] = pressure >= 1 ? (streaks[district] ?? 0) + 1 : 0;
    if (!existing && world.districtReform?.completed==null && (residents.length < 12 || streaks[district] < 3)) continue;
    const candidates = residents.filter(p => p.ageDays >= 18*365 && !council.has(p.id));
    const merit = p => p.traits.diligence + p.traits.sociability + p.skills.trade/2;
    const head = candidates.find(p => p.id === existing?.head)
      ?? candidates.filter(p => !employed.has(p.id)).sort((a,b) => merit(b)-merit(a) || a.id-b.id)[0];
    if (!head) {
      if (existing) wards.splice(wards.indexOf(existing),1);
      continue;
    }
    const experience=existing?.experience ?? {};
    if (existing?.approvedRequest && existing.lastApproved && existing.lastApproved>=(existing.reviewed ?? 0)) {
      const kind=existing.approvedRequest.kind;
      if (world.day>=existing.lastApproved+14) {
        const benefit=Math.max(-1,Math.min(1,(existing.approvedRequest.affected-needs[kind])/Math.max(1,existing.approvedRequest.affected)));
        const past=experience[kind] ?? {reviews:0,benefit:0};
        experience[kind]={reviews:past.reviews+1,benefit:past.benefit*.7+benefit*.3};
        existing.reviewed=world.day;
      }
    }
    const priorities = [
      ['nursery',needs.nursery/4,head.traits.sociability], ['school',needs.school/6,head.traits.curiosity],
      ['well',needs.well/12,head.traits.caution], ['house',needs.house/4,head.traits.diligence],
      ['park',needs.park/8,head.traits.sociability],['stage',needs.stage/8,head.traits.creativity],
      ['workshop',needs.workshop/6,head.traits.diligence]
    ].filter(([,demand]) => demand >= 1).map(([kind,demand,trait]) => ({kind,weight:demand*(0.8+trait/250)*(1+(experience[kind]?.benefit ?? 0)*.3), affected:needs[kind]}))
      .sort((a,b) => b.weight-a.weight);
    const report = { district, head:head.id, name:head.name, residents:residents.length, day:world.day, experience, request:priorities[0] ?? null };
    if (existing) Object.assign(existing,report);
    else nominees.push(report);
    if (existing && existing.previousHead !== head.id) {
      record(world,'steward','Совет поручил район «'+district+'» жителю по имени '+head.name+'.');
      existing.previousHead=head.id;
    }
  }
  // Delegate only after several weeks of unmet local needs across the city.
  if (world.districtReform?.completed!=null) {
    for(const next of nominees) { wards.push({...next,previousHead:next.head}); record(world,'steward','Район «'+next.district+'» возглавил '+next.name+'.'); }
  } else if (unresolved >= offices) {
    const next = nominees.sort((a,b) => (b.request?.weight??0)-(a.request?.weight??0))[0];
    if (next) {
      wards.push({...next,previousHead:next.head});
      record(world,'steward','По решению совета район «'+next.district+'» получил местного главу. За нужды жителей отвечает '+next.name+'.');
    }
  }
  world.wards = wards.filter(w => groups.has(w.district));
}

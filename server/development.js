import { DAYS_PER_YEAR } from '../src/world/calendar.js';

export function prepareDevelopment(world, record) {
  world.materialCapacity=80+world.lots.filter(l=>l?.status==='ready' && l.kind==='granary').length*20
    +world.lots.filter(l=>l?.status==='ready' && l.kind==='workshop').length*8;
  if (world.day<DAYS_PER_YEAR*5 || world.industrialInitiative) return;
  world.industrialInitiative={year:5,announced:world.day,until:DAYS_PER_YEAR*6};
  record(world,'steward','Пятый год объявлен годом развития промышленности. Совет поддержит добычу, переработку сырья, мастерские и частные производственные дела.');
}

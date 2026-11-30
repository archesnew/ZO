import { DAY_MS, DAYS_PER_YEAR } from '../src/world/calendar.js';
import { BUILDINGS, COUNCIL, DISCOVERIES, LOTS } from '../src/world/catalog.js';

const FOUNDING_POPULATION = 168;
const names = ['Айра', 'Орэн', 'Тала', 'Саян', 'Мера', 'Кай', 'Илса', 'Нар', 'Зара', 'Эрен', 'Юл', 'Вей'];
const roles = ['grower', 'grower', 'grower', 'trader', 'artisan', 'musician', 'keeper', 'watch'];
const years = (value) => Math.round(value * DAYS_PER_YEAR);
const count = (world, kind) => world.lots.filter((lot) => lot?.kind === kind && lot.status === 'ready').length;
const capacity = (world) => FOUNDING_POPULATION + count(world, 'house') * 8;

function roll(seed) {
  const number = Math.sin(seed * 78.233 + 19.11) * 43758.5453;
  return number - Math.floor(number);
}

function person(id, born, lifespan, parent = null) {
  const givenName = names[(id - 1) % names.length];
  return { id, name: id > 12 ? givenName + ' · ' + id : givenName, born, lifespan, role: roles[(id - 1) % roles.length], parent };
}

function record(world, actor, text) {
  const actorName = (world.council || COUNCIL).find((official) => official.id === actor)?.name;
  world.events.unshift({ id: ++world.eventId, day: world.day, actor, actorName, text });
  world.events.length = Math.min(world.events.length, 160);
}

function founder(id, day = 0) {
  const age = id % 7 === 0 ? 2 + roll(id) * 13 : 16 + roll(id) * 53;
  return person(id, day - years(age), years(Math.max(age + 1.5, 59 + roll(id + 60) * 26)));
}

export function createWorld(epoch) {
  const world = {
    version: 2, epoch, day: 0, treasury: 125, grain: 390, shortage: false, nextId: FOUNDING_POPULATION + 1,
    citizens: Array.from({ length: FOUNDING_POPULATION }, (_, index) => founder(index + 1)),
    lots: LOTS.map(() => null), project: null, births: 0, deaths: 0,
    culture: { craft: 0, music: 0, custom: 0, art: 0 },
    discoveries: [], events: [], eventId: 0, nextBirth: 4
  };
  world.lots[0] = { kind: 'house', condition: 22, status: 'ready' };
  world.lots[1] = { kind: 'granary', condition: 85, status: 'ready' };
  world.lots[4] = { kind: 'house', condition: 96, status: 'ready' };
  record(world, 'council', 'Совет собрался впервые. Открыты торговые книги и заведена летопись.');
  return world;
}

export function migrateWorld(world) {
  if (world.version === 2) return world;
  if (world.version !== 1) throw new Error('Unsupported city save version');
  const residentsToAdd = Math.max(0, FOUNDING_POPULATION - world.citizens.length);
  for (let i = 0; i < residentsToAdd; i++) world.citizens.push(founder(world.nextId++, world.day));
  world.grain = Math.max(320, world.grain * 2.7);
  world.nextBirth = Math.min(world.nextBirth, world.day + 22);
  world.version = 2;
  record(world, 'steward', 'Провели перепись окраин. Теперь в городских книгах ' + world.citizens.length + ' жителей.');
  return world;
}

function completeProject(world) {
  const work = world.project;
  if (!work || world.day < work.ends) return;
  const name = BUILDINGS[work.kind].name;
  if (work.action === 'demolish') {
    world.lots[work.lot] = null;
    world.treasury += 8;
    record(world, 'builder', 'Разобрали ветхий дом. Годные материалы вернули на склад.');
  } else {
    world.lots[work.lot] = { kind: work.kind, condition: 100, status: 'ready' };
    const opening = work.action === 'repair' ? 'Завершили ремонт: ' : 'Открыли новую постройку: ';
    record(world, 'builder', opening + name + '. Район: ' + LOTS[work.lot].district + '.');
  }
  world.project = null;
}

function plan(world, action, lot, kind, cost, duration, actor, reason) {
  if (world.treasury < cost + 35) return false;
  world.treasury -= cost;
  world.project = { action, lot, kind, starts: world.day, ends: world.day + duration };
  world.lots[lot] = {
    kind, condition: world.lots[lot]?.condition ?? 100,
    status: { build: 'building', repair: 'repair', demolish: 'demolition' }[action]
  };
  record(world, actor, reason + '. Район: ' + LOTS[lot].district + '.');
  return true;
}

function councilMeeting(world) {
  if (world.project) return;
  const empty = world.lots.indexOf(null);
  const oldest = world.lots.reduce((selected, lot, index) =>
    lot?.status === 'ready' && (selected < 0 || lot.condition < world.lots[selected].condition) ? index : selected, -1);
  const weak = world.lots[oldest];
  const canRehouse = capacity(world) - 8 >= world.citizens.length;
  if (weak?.condition <= 12 && weak.kind === 'house' && canRehouse) {
    if (plan(world, 'demolish', oldest, weak.kind, 10, 2, 'builder', 'Совет расселил ветхий дом и постановил разобрать его')) return;
  }
  if (weak?.condition < 33 && (weak.kind !== 'house' || !canRehouse)) {
    if (plan(world, 'repair', oldest, weak.kind, 28, 2, 'builder', 'Совет выделил средства на ремонт ветхой постройки')) return;
  }
  if (empty < 0 || world.shortage) return;
  const priorities = [
    [world.citizens.length >= capacity(world) - 10, 'house', 'steward', 'Староста выделил участок под жильё для новых семей'],
    [count(world, 'granary') < 2 && world.grain > 590, 'granary', 'keeper', 'Хранитель предложил новый склад для запаса зерна'],
    [world.discoveries.includes('drying') && !count(world, 'workshop'), 'workshop', 'builder', 'Совет поручил устроить ремесленный двор'],
    [world.discoveries.includes('strings') && !count(world, 'stage'), 'stage', 'scribe', 'Музыканты получили место для школы и выступлений'],
    [world.discoveries.includes('river-vow') && !count(world, 'shrine'), 'shrine', 'scribe', 'Жители выделили место для Обряда первой воды'],
    [world.discoveries.includes('glaze') && !count(world, 'gallery'), 'gallery', 'scribe', 'Мастера получили общий двор для росписи и мозаик'],
    [world.day >= 3 && count(world, 'house') < 3, 'house', 'steward', 'Совет решил отстроить дом, чтобы сохранить свободное жильё']
  ];
  for (const [needed, kind, actor, reason] of priorities) {
    if (needed && plan(world, 'build', empty, kind, BUILDINGS[kind].cost, BUILDINGS[kind].days, actor, reason)) return;
  }
}

function updateFamilies(world) {
  world.citizens = world.citizens.filter((resident) => {
    const age = world.day - resident.born;
    if (age < resident.lifespan && !(world.shortage && age > years(64) && roll(resident.id + world.day * 71) < 0.004)) return true;
    world.deaths++;
    record(world, 'people', 'Город простился с жителем по имени ' + resident.name + '. Возраст: ' + Math.floor(age / DAYS_PER_YEAR) + '.');
    return false;
  });

  if (world.day < world.nextBirth || world.shortage || world.citizens.length >= capacity(world)) return;
  const parents = world.citizens.filter(({ born }) => world.day - born >= years(20) && world.day - born <= years(42));
  if (!parents.length) return;
  const parent = parents[Math.floor(roll(world.day * 23) * parents.length)];
  const child = person(world.nextId++, world.day, years(61 + roll(world.day * 31) * 24), parent.id);
  world.citizens.push(child);
  world.births++;
  world.nextBirth = world.day + 40 + Math.floor(roll(world.day * 41) * 40);
  record(world, 'people', 'В семье жителя по имени ' + parent.name + ' родился ребёнок. Имя: ' + child.name + '.');
}

const councilExperience = {
  steward: 'trader', keeper: 'grower', builder: 'artisan', scribe: 'keeper'
};

function updateCouncil(world) {
  const previous = world.council || COUNCIL;
  const eligible = world.citizens.filter(({ born }) => world.day - born >= years(23));
  if (!eligible.length) return;
  const electionDay = world.day % (3 * DAYS_PER_YEAR) === 0;
  const incumbents = new Set(previous.map(({ personId }) => personId));
  const used = new Set();
  world.council = previous.map((official, index) => {
    const active = eligible.find((resident) => resident.id === official.personId);
    if (active && !electionDay) {
      used.add(active.id);
      return official;
    }
    const available = eligible.filter((resident) => !used.has(resident.id) && !incumbents.has(resident.id));
    const experienced = available.filter((resident) => resident.role === councilExperience[official.id]);
    const candidates = experienced.length ? experienced : available;
    const chosen = candidates[Math.floor(roll(world.day * 59 + index * 17) * candidates.length)];
    if (!chosen) return official;
    used.add(chosen.id);
    if (official.personId) record(world, 'council', 'Городской совет обновился. ' + chosen.name + ' теперь занимает должность: ' + official.role.toLowerCase() + '.');
    return { id: official.id, role: official.role, name: chosen.name, personId: chosen.id };
  });
}

function simulateDay(world) {
  completeProject(world);
  const adults = world.citizens.filter(({ born }) => world.day - born >= years(16));
  const workers = (role) => adults.filter((person) => person.role === role).length;
  const season = Math.sin((world.day % DAYS_PER_YEAR) / DAYS_PER_YEAR * 2 * Math.PI - Math.PI / 2);
  const harvest = (workers('grower') * 2.25 + count(world, 'granary') * 10)
    * (0.91 + season * 0.13 + roll(world.day * 17) * 0.27)
    * (world.discoveries.includes('drying') ? 1.12 : 1);
  const consumption = world.citizens.length * 0.56;
  if (world.grain + harvest < consumption * 2 && world.treasury > 52) {
    world.treasury -= 17;
    world.grain += Math.ceil(consumption * 1.5);
    record(world, 'keeper', 'Купили зерно у речных торговцев, чтобы пополнить общий запас.');
  }
  world.grain = Math.min(490 + 210 * count(world, 'granary'), Math.max(0, world.grain + harvest - consumption));
  const shortage = world.grain < consumption * 1.4;
  if (shortage !== world.shortage) {
    record(world, 'keeper', shortage ? 'Запас мал. Совет отложил новые стройки.' : 'Запасы восстановлены. Снова планируем стройки.');
    world.shortage = shortage;
  }
  const surplus = Math.max(0, world.grain - consumption * 5);
  const exportIncome = Math.min(8, surplus * 0.035);
  world.grain -= exportIncome * 0.8;
  const localTrade = workers('trader') * 2 + workers('artisan') * 0.9 + count(world, 'workshop') * 4;
  const publicExpenses = 10 + world.citizens.length * 0.21 + world.lots.filter(Boolean).length * 0.8;
  world.treasury = Math.min(300 + world.citizens.length * 12,
    Math.max(0, world.treasury + localTrade + exportIncome - publicExpenses));
  updateFamilies(world);
  updateCouncil(world);

  const activity = (shortage ? 0.36 : 1) * 0.34;
  world.culture.craft += activity * (workers('artisan') * 0.9 + count(world, 'workshop') * 2.1);
  world.culture.music += activity * (workers('musician') * 0.76 + count(world, 'stage') * 2);
  world.culture.custom += activity * (workers('keeper') * 0.58 + count(world, 'shrine') * 1.5);
  world.culture.art += activity * (workers('artisan') * 0.42 + workers('musician') * 0.24 + count(world, 'gallery') * 1.8);
  for (const item of DISCOVERIES) {
    if (world.culture[item.field] < item.at || world.discoveries.includes(item.id)) continue;
    world.discoveries.push(item.id);
    record(world, 'scribe', 'В летопись внесено: «' + item.name + '».');
  }
  for (const lot of world.lots) {
    if (lot?.status === 'ready') lot.condition = Math.max(0, lot.condition
      - (world.discoveries.includes('brick') ? 0.07 : 0.14)
      - (lot.condition <= 30 ? 0.78 : 0));
  }
  councilMeeting(world);
}

export function advanceWorld(world, now, maxDays = 180) {
  const targetDay = Math.floor(Math.max(0, now - world.epoch) / DAY_MS);
  const until = Math.min(targetDay, world.day + maxDays);
  while (world.day < until) {
    world.day++;
    simulateDay(world);
  }
  return world;
}

export function publicWorld(world, now) {
  return {
    epoch: world.epoch, now: Math.min(now, world.epoch + (world.day + 1) * DAY_MS - 1),
    day: world.day, treasury: Math.floor(world.treasury), grain: Math.floor(world.grain),
    population: world.citizens.length, births: world.births, deaths: world.deaths,
    shortage: world.shortage, discoveries: world.discoveries, events: world.events.slice(0, 36),
    council: world.council || COUNCIL, lots: world.lots, project: world.project,
    citizens: world.citizens.map(({ id, name, born, role }) => ({
      id, name, born, role: world.day - born >= years(16) ? role : 'child'
    }))
  };
}

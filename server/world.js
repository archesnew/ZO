import { exploreTerritories } from './exploration.js';
import { applyCouncilOrders, publicCouncil } from './divineCouncil.js';
import { industryAssessment } from './industry.js';
import { administrativeDistrict, reformDistricts } from './districtReform.js';
import { recordAnnualFinance } from './annualFinance.js';
import { farmFieldAt } from '../src/world/farmland.js';
import { refreshDepartmentBudgets, chargeDepartment } from './departmentBudget.js';
import { DAY_MS, DAYS_PER_YEAR } from '../src/world/calendar.js';
import { BUILDINGS, CITY_NAME, COUNCIL, DISCOVERIES, FOUNDING_HOME_BEDS, FOUNDING_HOMES, LOTS, pastureAt, plotAt, PORT, PLOTS_PER_BLOCK } from '../src/world/catalog.js';
import { advanceNeighborhoods, buyFarmGrain, evolveFrontier, neighbors, planCraftExport, planDelivery, prepareCityLife, produceGoods, publicCityLife, settleCraftExport, startCityDay, tendFarms } from './cityLife.js';
import { advanceAcademy, advanceLearning, appliedKnowledge, methodGain, prepareLearning, publicLearning } from './learning.js';

import { planJourneys, address as residentAddress } from './journeys.js';
import { prepareAgents, dailyNeeds, teachTrades } from './generations.js';
import { residentName, residentSex, migrateResidentNames } from './residentNames.js';
import { workingMethod } from './methods.js';
import { buildingSite, chooseStreet, wellPocket } from './sites.js';
import { registerDeath, tendCemetery, publicCemetery, prepareCemetery, cemeteryContains } from './cemetery.js';
import { receiveRefugees } from './refugees.js';
import { prepareDevelopment } from './development.js';
import { manageCrises } from './crisis.js';
import { planRiverBridge } from './riverExpansion.js';
import { buildingInputs, extractResources, prepareExtraction } from './extraction.js';
import { careForResidents, reviewComplaints } from './care.js';
import { reviewWards } from './wards.js';
import { classSize, homeArea, planSeats, runClasses } from './education.js';
const FOUNDING_POPULATION = FOUNDING_HOMES * FOUNDING_HOME_BEDS;
const roles = ['grower', 'grower', 'grower', 'trader', 'artisan', 'musician', 'keeper', 'watch'];
const years = (value) => Math.round(value * DAYS_PER_YEAR);
const buildingServiceLife = years(20);
const inventory = (world, kind) => kind === 'well' ? world.lots.concat(world.streetWells ?? []) : world.lots;
const count = (world, kind) => inventory(world, kind).filter((lot) => lot?.kind === kind && lot.status === 'ready').length;
const usable = (world, kind) => inventory(world, kind).filter((lot) => lot?.kind === kind && (lot.status === 'ready' || lot.status === 'repair')).length;
const beds = (lot) => lot.estate ? 8 : lot.garden ? 4 : 8 + 6 * ((lot.floors ?? 1) - 1);
const capacity = (world) => world.lots.reduce((total, lot) => lot?.kind === 'house' && ['ready', 'repair', 'upgrade'].includes(lot.status)
  ? total + beds(lot) : total, FOUNDING_POPULATION);
const housingReserve = (places) => Math.ceil(places * 0.1);
const settlementCadence = (population) => Math.min(1, Math.sqrt(FOUNDING_POPULATION / population));
const townSize = (world) => world.citizens.filter(({ outpost }) => outpost === undefined).length;
const displayName = (name) => name?.replace(/ · \d+$/, '');

function assignHomes(world) {
  const townHomes = new Map(Array.from({ length: FOUNDING_HOMES }, (_, index) => [
    -index - 1, { capacity: FOUNDING_HOME_BEDS, residents: 0 }
  ]));
  world.lots.forEach((lot, index) => {
    if (lot?.kind === 'house' && ['ready', 'repair', 'upgrade'].includes(lot.status)) {
      townHomes.set(index, { capacity: beds(lot), residents: 0, landlord: lot.landlord });
    }
  });
  for(const shelter of world.reliefShelters ?? []) townHomes.set(shelter.index,{capacity:shelter.capacity,residents:0,relief:true});
  const homesByPlace = new Map([[undefined, townHomes]]);
  for (const village of world.economy?.outposts ?? []) {
    homesByPlace.set(village.site, new Map(Array.from({ length: village.homes }, (_, index) => [
      index, { capacity: 4, residents: 0 }
    ])));
  }
  const townResidents = new Map(world.citizens.filter(({ outpost }) => outpost === undefined).map((person) => [person.id, person]));
  for (const [address, home] of townHomes) {
    const owner = townResidents.get(world.lots[address]?.landlord);
    if (!owner || owner.home === address && (!townResidents.has(owner.partner) || townResidents.get(owner.partner).home === address)) continue;
    for (const resident of townResidents.values()) if (resident.home === address) delete resident.home;
    owner.home = address;
    const partner = townResidents.get(owner.partner);
    if (partner) partner.home = address;
    const children = [...townResidents.values()].filter((person) => [person.parent, person.otherParent].includes(owner.id)
      && world.day - person.born < years(16)).slice(0, home.capacity - (partner ? 2 : 1));
    for (const child of children) child.home = address;
  }
  const residents = new Map();
  for (const person of world.citizens) {
    residents.set(person.id, person);
    const home = homesByPlace.get(person.outpost)?.get(person.home);
    if (home && home.residents < home.capacity) home.residents++;
    else delete person.home;
  }
  for (const person of residents.values()) {
    if (person.home !== undefined) continue;
    const homes = homesByPlace.get(person.outpost);
    if (!homes) continue;
    const parent = residents.get(person.parent);
    const familyHome = parent?.outpost === person.outpost ? parent?.home : undefined;
    let selected = familyHome;
    if (!homes.has(selected) || homes.get(selected).residents >= homes.get(selected).capacity) {
      let occupancy = Infinity;
      for (const [address, home] of homes) {
        if(home.residents>=home.capacity || home.relief) continue;
        if (home.landlord && ![person.id,person.partner,person.parent,person.otherParent].includes(home.landlord)) continue;
        const pos=person.journey?.work && residentAddress(world,{...person,home:address});
        const ratio = home.residents / home.capacity + (pos ? .045*Math.hypot(pos.x-person.journey.work.x,pos.z-person.journey.work.z) : 0);
        if (ratio >= occupancy) continue;
        selected = address;
        occupancy = ratio;
      }
      if (!homes.has(selected) || !Number.isFinite(occupancy)) continue;
    }
    person.home = selected;
    homes.get(selected).residents++;
  }
  for (const person of residents.values()) {
    if (!person.partner || person.id > person.partner) continue;
    const partner = residents.get(person.partner);
    if (!partner || person.outpost !== partner.outpost || person.home === partner.home) continue;
    const homes = homesByPlace.get(person.outpost);
    const first = homes?.get(person.home);
    const second = homes?.get(partner.home);
    const family = [person, partner, ...[...residents.values()].filter(({ parent, otherParent, born, outpost }) =>
      outpost === person.outpost && world.day - born < years(16) && [person.id, partner.id].some((id) => id === parent || id === otherParent))];
    const fits = (address, home) => home && !home.landlord && !home.relief
      && home.capacity - home.residents >= family.filter((member) => member.home !== address).length;
    const place = fits(person.home, first) ? person.home : fits(partner.home, second) ? partner.home
      : [...homes].find(([address, home]) => fits(address, home))?.[0];
    if (place === undefined) continue;
    for (const member of family) {
      if (member.home === place) continue;
      const origin = homes.get(member.home);
      if (origin) origin.residents--;
      member.home = place;
      homes.get(place).residents++;
    }
  }
}

function roll(seed) {
  const number = Math.sin(seed * 78.233 + 19.11) * 43758.5453;
  return number - Math.floor(number);
}

function person(id, born, lifespan, parent = null) {
  return { id, sex: residentSex(id), name: residentName(id), born, lifespan, role: roles[(id - 1) % roles.length], parent };
}

function record(world, actor, text, day = world.day) {
  const actorName = (world.council || COUNCIL).find((official) => official.id === actor)?.name;
  world.events.unshift({ id: ++world.eventId, day, actor, actorName, text });
  world.events.length = Math.min(world.events.length, 160);
}

function founder(id, day = 0) {
  const age = id % 7 === 0 ? 2 + roll(id) * 13 : 16 + roll(id) * 53;
  return person(id, day - years(age), years(Math.max(age + 1.5, 59 + roll(id + 60) * 26)));
}

export function createWorld(epoch) {
  const world = {
    version: 2, namedResidents: 2, epoch, day: 0, treasury: 125, grain: 390, shortage: false, nextId: FOUNDING_POPULATION + 1,
    citizens: Array.from({ length: FOUNDING_POPULATION }, (_, index) => founder(index + 1)),
    lots: LOTS.map(() => null), project: null, births: 0, deaths: 0,
    culture: { craft: 0, music: 0, custom: 0, art: 0 },
    discoveries: [], events: [], eventId: 0, nextBirth: 4
  };
  world.lots[0] = { kind: 'house', condition: 22, status: 'ready' };
  world.lots[1] = { kind: 'granary', condition: 85, status: 'ready' };
  world.lots[4] = { kind: 'house', condition: 96, status: 'ready' };
  assignHomes(world);
  record(world, 'council', 'Совет собрался впервые. Открыты торговые книги и заведена летопись.');
  return advanceWorld(migrateWorld(world),epoch,0);
}

export function migrateWorld(world) {
  if (world.version === 3) return world;
  if (world.version === 2) { prepareAgents(world,true); world.version=3; return world; }
  if (world.version !== 1) throw new Error('Unsupported city save version');
  const residentsToAdd = Math.max(0, FOUNDING_POPULATION - world.citizens.length);
  for (let i = 0; i < residentsToAdd; i++) world.citizens.push(founder(world.nextId++, world.day));
  world.grain = Math.max(320, world.grain * 2.7);
  world.nextBirth = Math.min(world.nextBirth, world.day + 22);
  world.version = 2;
  record(world, 'steward', 'Провели перепись окраин. Теперь в городских книгах ' + world.citizens.length + ' жителей.');
  return migrateWorld(world);
}

function completeProject(world) {
  const work = world.project;
  if (!work || world.day < work.ends) return;
  const name = BUILDINGS[work.kind].name;
  if (work.pocket) {
    const well = world.streetWells.find(w => w.host === work.lot);
    Object.assign(well, { status: 'ready', built: world.day, serviced: world.day });
    record(world, 'builder', 'У тротуара в районе «' + well.district + '» открыли колодец.');
  } else if (work.action === 'demolish') {
    world.lots[work.lot] = null;
    world.materials = Math.min(world.materialCapacity ?? 80, world.materials + 6);
    record(world, 'builder', 'Разобрали ветхий дом. Годные материалы вернули на склад.');
  } else {
    const lot = world.lots[work.lot];
    world.lots[work.lot] = { ...lot, kind: work.kind, condition: 100, status: 'ready',
      built: work.action === 'build' ? world.day : lot.built, serviced: world.day, floors: work.floors ?? lot.floors };
    if (work.action === 'build' && work.kind === 'park') world.lots[work.lot].treeGrowth = 0;
    const opening = { repair: 'Завершили ремонт: ', upgrade: 'Надстроили ещё один этаж: ' }[work.action] ?? 'Открыли новую постройку: ';
    record(world, 'builder', opening + (lot.name ?? (lot.garden ? 'усадьба с огородом' : name))
      + (lot.dedication?.legacy ? ' — ' + lot.dedication.legacy : '') + '. Район: ' + plotAt(work.lot, world.districts).district + '.');
  }
  for(const order of world.councilOrders ?? []) {
    if(order.status==='started' && order.lot===work.lot && order.kind===work.kind && order.started===work.starts){
      order.status='done';order.result=work.pocket?'Колодец открыт у тротуара':'Постройка открыта для жителей';
    }
  }
  world.project = null;
}

function plan(world, action, lot, kind, cost, duration, actor, reason, funding = 'city', floors, patron) {
  const buildingMethod = workingMethod(world, 'building');
  const materials = action === 'demolish' ? 0 : Math.ceil(cost * (1 - buildingMethod.economy) / (action === 'repair' ? 5 : 4));
  duration = Math.max(1, duration - Math.round(duration * buildingMethod.output));
  const reserve = Math.ceil(operatingCosts(world) * 1.5);
  const inputs=buildingInputs(action,kind,materials,floors);
  if (world.materials < materials || Object.entries(inputs).some(([resource,n])=>(world.economy.stock[resource] ?? 0)<n)) return false;
  if (action==='build' && world.citizens.some(p=>p.role==='mason' && p.intent==='work' && p.traits.diligence>=80 && p.skills.masonry>=55)) duration=Math.max(2,duration-1);
  if (funding !== 'city') {
    if (patron) {
      if (patron.savings < cost) return false;
      patron.savings -= cost;
    } else {
      if (world.housing.capital < cost) return false;
      world.housing.capital -= cost;
      world.economy.profitTax.housing.net -= cost;
    }
    // The builders purchase materials from the city at one coin per measure.
    world.treasury += materials;
    world.housing.materialRevenue += materials;
  } else {
    if (world.treasury < cost + reserve) return false;
    world.treasury -= cost;
    const department=kind==='clinic'?'health':['school','nursery'].includes(kind)?'education':kind==='archive'?'science':['monument','stage','gallery','shrine','park'].includes(kind)?'culture':kind==='caravanserai'?'trade':kind==='granary'?'keeper':'builder';
    chargeDepartment(world,department,cost);
  }
  for (const [resource,n] of Object.entries(inputs)) world.economy.stock[resource]-=n;
  world.materials -= materials;
  world.project = { action, lot, kind, starts: world.day, ends: world.day + duration, cost, materials, inputs, funding, floors };
  if (action === 'build' && kind === 'house') world.project.ends -= Math.min(duration - 1, Math.round(methodGain(world, 'frames')));
  const hireFee = 24;
  const needsSpecialists = action === 'build' && ['caravanserai', 'workshop', 'well'].includes(kind);
  if (action === 'build' && (world.learning?.methods.building.shared ?? 0) >= 5 && duration >= 4) world.project.ends--;
  if (needsSpecialists && duration >= 3 && world.treasury >= reserve * 3 + hireFee) {
    world.treasury -= hireFee;
    world.project.cost += hireFee;
    world.project.specialists = 2;
    world.project.ends--;
  }
  const pocket = kind === 'well' && action === 'build' && wellPocket(world, lot);
  if (pocket) {
    (world.streetWells ??= []).push({ ...pocket, kind, status: 'building', condition: 100 });
    world.project.pocket = true;
  } else world.lots[lot] = {
    ...world.lots[lot], kind, condition: world.lots[lot]?.condition ?? 100,
    owner: funding === 'guild' ? 'guild' : world.lots[lot]?.owner,
    ...(patron && { garden: true, landlord: patron.id }),
    ...(action === 'build' && floors && { floors }),
    status: { build: 'building', repair: 'repair', demolish: 'demolition', upgrade: 'upgrade' }[action]
  };
  const payment = patron ? 'Семья оплатила ' : funding === 'guild' ? 'Артель вложила ' : 'Из казны: ';
  record(world, actor, reason + '. Район: ' + plotAt(lot, world.districts).district + '. ' + payment + cost + ' монет.');
  if (world.project.specialists) {
    record(world, 'steward', 'Пригласили двух мастеров из соседнего города за ' + hireFee + ' монеты. Срок работ сократился на день.');
  }
  if (action === 'build' && ['house', 'workshop', 'archive', 'gallery'].includes(kind)) {
    const glazed = world.economy.crafts.skills.glaze && world.economy.crafts.stock.glaze >= 7 && (patron || kind === 'gallery' || kind === 'archive');
    if (glazed) world.economy.crafts.stock.glaze -= 6;
    world.lots[lot].finish = glazed ? 'glazed' : world.discoveries.includes('brick') && lot % 3 !== 1 ? 'brick' : 'clay';
  }
  return true;
}

function nearestPasture(world, farm, proposedBlock) {
  const parcels = world.lots.map((_, i) => plotAt(i, world.districts));
  for (let move = 0; ; move++) {
    const p = pastureAt(farm.site, move);
    if (proposedBlock && Math.abs(p.x - proposedBlock.x - 4.5) < 12 && Math.abs(p.z - proposedBlock.z) < 7.5) continue;
    if (!parcels.some(lot => Math.abs(lot.x - p.x) < 5.2 && Math.abs(lot.z - p.z) < 3.5)) return move;
  }
}

function openDistrict(world, reserve, councilQuarter = false, northBank = false) {
  const cost = 58;
  if (world.treasury < reserve + cost || world.materials < 10) return false;
  const index = (world.lots.length - LOTS.length) / PLOTS_PER_BLOCK;
  const block = chooseStreet(world, councilQuarter ? world.councilHall : null,northBank);
  if (!block) return false;
  const reclaimed = world.economy.farms.filter(farm => {
    const p = pastureAt(farm.site, farm.move);
    return Math.abs(p.x - (block.x + 4.5)) < 12 && Math.abs(p.z - block.z) < 7.5;
  });
  if (world.treasury < reserve + cost + reclaimed.length * 25) return false;
  for (const farm of reclaimed) {
    farm.move = nearestPasture(world, farm, block);
    world.treasury -= 25;
    record(world, 'steward', 'Стада перевели на луг дальше от города. Совет оплатил новый выгон за 25 монет, а прежнюю землю отвёл под улицу.');
  }
  world.treasury -= cost;
  world.materials -= 10;
  world.districts ??= [];
  if (councilQuarter) Object.assign(block, {name:'Ак-Сарай',councilQuarter:true});
  if(world.districtReform?.completed!=null) block.adminDistrict=administrativeDistrict({x:block.x+4.5,z:block.z});
  world.districts[index] = block;
  world.lots.push(...Array(PLOTS_PER_BLOCK).fill(null));
  record(world, 'steward', 'Совет проложил улицу в районе «' + block.name + '» и открыл шесть участков. Из казны: ' + cost + ' монет.');
  return true;
}

function planHousing(world, empty, densify = false) {
  const building = world.learning.methods.building;
  const advanced = Math.min(Math.floor(world.day / years(1000)), Math.floor(building.shared / 100),
    Math.floor((building.breakthroughs ?? 0) / 3));
  const trainedBuilder=world.citizens.some(p=>p.skills?.masonry>50 && p.knownSecrets?.includes('Перекрытия для двухэтажных домов'));
  const maxFloors = !trainedBuilder ? 1 : world.discoveries.includes('load-bearing-brick') ? 3 + advanced : world.discoveries.includes('upper-floors') ? 2 : 1;
  const suitable = densify ? world.lots.findIndex((lot, index) => index < LOTS.length
    && lot?.kind === 'house' && lot.status === 'ready' && !lot.garden
    && lot.condition >= 25 && (lot.floors ?? 1) < maxFloors
    && world.day - (lot.serviced ?? lot.built ?? 0) >= buildingServiceLife * 0.9) : -1;
  if (suitable >= 0) {
    const lot = world.lots[suitable];
    const floors = (lot.floors ?? 1) + 1;
    if (lot.owner === 'guild' && plan(world, 'upgrade', suitable, 'house', 36, 3, 'builder', 'Артель начала надстраивать дом', 'guild', floors)) return true;
    if (plan(world, 'upgrade', suitable, 'house', 40, 4, 'builder', 'Совет согласовал надстройку заселённого дома', 'city', floors)) return true;
  }
  if (empty < 0) return false;
  const { cost, days } = BUILDINGS.house;
  const district = plotAt(empty, world.districts).district;
  const parcels = world.lots.map((lot, i) => ({ lot, plot: plotAt(i, world.districts) })).filter(({ plot }) => plot.district === district && !plot.reserved);
  const dense = parcels.filter(({ lot }) => lot).length >= Math.max(2, parcels.length * 0.65);
  const tight = capacity(world) - townSize(world) <= housingReserve(capacity(world))
    + (world.housing.arrivals > 0 && (advanced > 0 || parcels.some(({ lot }) => (lot?.floors ?? 1) >= 2)) ? 8 : 0);
  const taller = dense && tight && maxFloors >= 2;
  if (taller) {
    const height = Math.min(maxFloors, 1 + Math.max(1, ...parcels.map(({lot}) => lot?.kind === 'house' ? lot.floors ?? 1 : 0)));
    for (let floors = height; floors >= 2; floors--) {
      const price = cost + (floors - 1) * 24;
      const duration = days + (floors - 1) * 2;
      const reason = 'В квартале мало участков и свободного жилья. Решили строить дом в несколько этажей (' + floors + ')';
      if (plan(world, 'build', empty, 'house', price, duration, 'builder', reason, 'guild', floors)
        || plan(world, 'build', empty, 'house', price, duration, 'steward', reason, 'city', floors)) return true;
    }
  }
  const reason = taller ? 'Средств или материалов на второй этаж пока мало. Заложили одноэтажный дом'
    : !dense ? 'На улице есть земля под дворы. Заложили одноэтажный дом'
    : !tight ? 'Для запаса жилья достаточно одноэтажного дома' : 'Мастера заложили дом в один этаж по освоенному способу';
  if (plan(world, 'build', empty, 'house', cost, days, 'builder', reason, 'guild', 1)) return true;
  return plan(world, 'build', empty, 'house', cost, days, 'steward', reason, 'city', 1);
}

function planGardenHouse(world) {
  const price = 48;
  const existing = world.lots.filter((lot) => lot?.landlord);
  const residents = townSize(world);
  if (world.day%5!==2 || world.shortage || world.grain<residents*1.7) return false;
  const owner = world.citizens.reduce((best, person) => person.outpost === undefined && person.ageDays>=18*365 && person.savings >= price+32
    && (person.partner || person.traits.caution>65 || person.needs.shelter<50)
    && person.savings > (best?.savings ?? 0) && !existing.some((lot) => lot.landlord === person.id) ? person : best, null);
  if (!owner) return false;
  const options=world.lots.flatMap((lot,index)=>{
    const p=plotAt(index,world.districts);
    if (lot || p.reserved || cemeteryContains(world,p,12) || world.economy.extraction?.deposits.some(d=>Math.hypot(p.x-d.x,p.z-d.z)<5)) return [];
    const work=owner.journey?.work;
    const distance=work?Math.hypot(work.x-p.x,work.z-p.z):Math.hypot(p.x,p.z);
    const river=Math.abs(p.x+10.8-Math.sin(p.z*.12)*2.4);
    const landPrice=12+Math.round(20/(1+river/8));
    return [{index,landPrice,score:distance+river*.3}];
  }).sort((a,b)=>a.score-b.score);
  const chosen=options.find(p=>owner.savings>=price+p.landPrice+8);
  if (!chosen) return false;
  if (!plan(world,'build',chosen.index,'house',price,4,'builder',owner.name+' решил приобрести землю и построить собственный дом','private',1,owner)) return false;
  owner.savings-=chosen.landPrice;world.treasury+=chosen.landPrice;
  const lot=world.lots[chosen.index];
  const family=world.citizens.filter(p=>p.id===owner.id || p.id===owner.partner || p.parents?.includes(owner.id));
  lot.garden=family.length<=4;
  lot.owner='private';lot.landPrice=chosen.landPrice;lot.purchased=world.day;
  record(world,'steward',owner.name+' выкупил участок в районе «'+plotAt(chosen.index,world.districts).district+'» за '+chosen.landPrice+' монет. Стоимость земли поступила в казну.');
  return true;
}

function supportPrivateBusiness(world) {
  const reserve=operatingCosts(world)*4;
  if (world.day%7!==3 || world.shortage || world.treasury<reserve+20) return false;
  if (!industryAssessment(world).expand) return false;
  const grant=20,cost=BUILDINGS.workshop.cost,landPrice=16;
  const owner=world.citizens.filter(p=>p.outpost==null && p.ageDays>=18*DAYS_PER_YEAR && p.role==='artisan'
    && p.needs.health>50 && p.savings>=cost+landPrice-grant+12
    && !world.lots.some(l=>l?.kind==='workshop' && l.landlord===p.id))
    .sort((a,b)=>b.skills.masonry-a.skills.masonry)[0];
  if (!owner) return false;
  const location=buildingSite(world,'workshop');
  if (location.lot<0) return false;
  const savings=owner.savings,eligible=!owner.businessGrant;
  owner.savings+=eligible?grant:0;
  if (owner.savings<cost+landPrice+12 || !plan(world,'build',location.lot,'workshop',cost,BUILDINGS.workshop.days,'builder',
    owner.name+' открывает частную мастерскую','private',1,owner)) {owner.savings=savings;return false;}
  const lot=world.lots[location.lot];
  delete lot.garden;
  Object.assign(lot,{owner:'private',landlord:owner.id,landPrice,purchased:world.day});
  owner.savings-=landPrice;world.treasury+=landPrice;
  if (eligible) {
    world.treasury-=grant;owner.businessGrant={day:world.day,amount:grant};
    const support=world.economy.businessSupport ??= {paid:0,recipients:0};
    support.paid+=grant;support.recipients++;
    record(world,'steward','Для открытия мастерской '+owner.name+' получил разовую помощь 20 монет. Сам оплатил стройку и землю. Дело будет работать по общим правилам налога на прибыль.');
  }
  return true;
}

function developCouncilQuarter(world) {
  if (!world.councilHall || world.day<world.councilHall.opens || world.day%7!==0 || world.shortage) return false;
  const reserve=operatingCosts(world)*5;
  if (world.treasury<reserve+96 || world.grain<townSize(world)*2) return false;
  let block=world.districts?.findIndex(d=>d?.councilQuarter) ?? -1;
  if (block<0) return openDistrict(world,reserve,true);
  const lots=Array.from({length:PLOTS_PER_BLOCK},(_,i)=>LOTS.length+block*PLOTS_PER_BLOCK+i);
  const residents=new Map(world.citizens.filter(p=>p.outpost==null).map(p=>[p.id,p]));
  for (const official of world.council ?? []) {
    const person=residents.get(official.personId);
    if (!person || lots.some(i=>world.lots[i]?.landlord===person.id)) continue;
    const site=lots.find(i=>!world.lots[i] && plotAt(i,world.districts).reserved==='house');
    if (site==null) continue;
    const trained=world.citizens.some(p=>p.skills?.masonry>50 && p.knownSecrets?.includes('Перекрытия для двухэтажных домов'));
    const floors=trained && world.discoveries.includes('upper-floors') ? 2 : 1;
    if (!plan(world,'build',site,'house',96,6,'steward','Совет утвердил усадьбу рядом с залом заседаний для семьи '+person.name,'city',floors)) return false;
    Object.assign(world.lots[site],{estate:true,landlord:person.id,finish:world.discoveries.includes('glaze')?'glazed':'brick',treeGrowth:0,name:'Усадьба семьи '+person.name});
    return true;
  }
  const park=lots.find(i=>!world.lots[i] && plotAt(i,world.districts).reserved==='park');
  if (park!=null && !lots.some(i=>world.lots[i]?.kind==='park') && world.economy.water.supply>world.economy.water.demand+4) {
    return plan(world,'build',park,'park',BUILDINGS.park.cost,BUILDINGS.park.days,'steward','Совет выделил средства на сад у жилых усадеб Ак-Сарая');
  }
  return false;
}

function councilMeeting(world) {
  if (world.project) return;
  if (!world.ordaMonument && !world.shortage) {
    const sites=world.lots.map((lot,i)=>({lot,i,p:plotAt(i,world.districts)}))
      .filter(({lot,p})=>!lot&&!p.reserved&&!cemeteryContains(world,p,12)
        && !world.economy.farms.some(f=>Array.from({length:f.fields??1},(_,n)=>farmFieldAt(f,n)).some(q=>Math.abs(q.x-p.x)<5.5&&Math.abs(q.z-p.z)<4.8)))
      .sort((a,b)=>{const score=p=>Math.abs(Math.abs(p.x+10.8-Math.sin(p.z*.12)*2.4)-7)+Math.hypot(p.x,p.z)*.18;return score(a.p)-score(b.p);});
    const site=sites[0];
    if(site&&plan(world,'build',site.i,'monument',120,8,'steward','У воды заложили монумент Золотой Орды')){
      world.lots[site.i].ordaMonument=true;world.lots[site.i].name='Монумент Золотой Орды';
      world.ordaMonument={lot:site.i,day:world.day};return;
    }
    if (!site && openDistrict(world, Math.ceil(operatingCosts(world)*1.5))) {
      const location = buildingSite(world, 'monument');
      if (location.lot >= 0 && plan(world,'build',location.lot,'monument',120,8,'steward','Заложили монумент Золотой Орды')) {
        world.lots[location.lot].ordaMonument=true; world.lots[location.lot].name='Монумент Золотой Орды';
        world.ordaMonument={lot:location.lot,day:world.day}; return;
      }
    }
  }
  if (world.riverBridge && world.day<world.riverBridge.opens) return;
  if (planRiverBridge(world,Math.ceil(operatingCosts(world)*1.5),record)) return;
  if (world.councilHall && world.day < world.councilHall.opens) return;
  if (!world.councilHall && !world.shortage && townSize(world)>=220 && world.materials>=28 && world.treasury>=operatingCosts(world)*4+150) {
    const plots=world.lots.map((_,i)=>plotAt(i,world.districts));
    for (let z=31; z<=45; z+=2) {
      const x=-10.8+Math.sin(z*.12)*2.4-8.4;
      if (plots.some(p=>Math.hypot(p.x-x,p.z-z)<5.3)) continue;
      world.treasury-=150; world.materials-=28;
      world.councilHall={x,z,starts:world.day,opens:world.day+9,cost:150};
      record(world,'steward','Совет отвёл участок у западного берега под Дом совета. На стройку выделили 150 монет и 28 мер материалов.');
      return;
    }
  }
  const healthRequest=(world.petitions?.reports ?? []).find(r=>r.kind==='health' && r.affected>=3);
  if ((world.care?.waiting??0)>=3 && !(world.care?.healers>0)) world.healerAppealUntil=world.day+14;
  if (healthRequest && world.treasury>=operatingCosts(world)*3+32 && world.materials>=4) {
    const clinic=world.lots.find((l,i)=>l?.status==='ready' && !l.clinic && ['archive','shrine','gallery'].includes(l.kind) && plotAt(i,world.districts).district===healthRequest.district);
    if (clinic) {
      clinic.clinic=true;world.treasury-=32;world.materials-=4;
      record(world,'steward','По обращению жителей совет открыл лечебный двор в районе «'+healthRequest.district+'». Выделили 32 монеты и 4 меры материалов.');
      return;
    }
  }
  if (supportPrivateBusiness(world)) return;
  if (developCouncilQuarter(world)) return;
  let empty = world.lots.findIndex((lot, index) => !lot && !plotAt(index, world.districts).reserved);
  const oldest = world.lots.reduce((selected, lot, index) =>
    lot?.status === 'ready' && lot.condition <= 33
      && world.day - (lot.serviced ?? lot.built ?? 0) >= buildingServiceLife * 0.9
      && (selected < 0 || lot.condition < world.lots[selected].condition) ? index : selected, -1);
  const weak = world.lots[oldest];
  const residents = townSize(world);
  const canRehouse = weak?.kind !== 'house' || capacity(world) - beds(weak) >= residents;
  if (weak?.condition <= 12 && weak.kind === 'house' && canRehouse) {
    if (plan(world, 'demolish', oldest, weak.kind, 10, 2, 'builder', 'Совет расселил ветхий дом и постановил разобрать его')) return;
  }
  if (weak?.condition < 33) {
    if (plan(world, 'repair', oldest, weak.kind, 28, 2, 'builder', 'Совет выделил средства на ремонт ветхой постройки')) return;
  }
  const places = capacity(world);
  // Leave room for arrivals during construction as well as the standing vacancy reserve.
  const arrivalBuffer = world.housing.rumor && world.treasury > operatingCosts(world) * 6 ? beds({}) : 0;
  const pressure = places - residents <= housingReserve(places) + arrivalBuffer || world.citizens.some(p=>p.outpost==null && p.home<=-1000);
  const constructionYears = Math.floor(world.day/DAYS_PER_YEAR)===12 || Math.floor(world.day/DAYS_PER_YEAR)===13;
  const needStorage = 490 + 210 * usable(world, 'granary') < residents * 0.56 * 6;
  const water = world.economy.water;
  const industry=industryAssessment(world);
  world.economy.industry=industry;
  if(industry.shortages.length){world.economy.urgentSupplies=true;if(world.economy.extraction)world.economy.extraction.nextReview=Math.min(world.economy.extraction.nextReview??world.day,world.day);}
  const needWater = world.discoveries.includes('wells') && water && water.supply < water.demand * 1.16;
  if (!constructionYears && !needWater && !needStorage && planGardenHouse(world)) return;
  const reserve = Math.ceil(operatingCosts(world) * 2);
  const memory = world.governance ??= { experience: {}, pending: [] };
  const storage = 490 + 210 * usable(world, 'granary');
  const conditions = {
    house: (places - residents) / Math.max(1, housingReserve(places)),
    well: water.supply / Math.max(1, water.demand),
    granary: storage / (residents * 0.56 * 6),
    workshop: industry.capacity / Math.max(1,industry.artisans),
    mill: count(world, 'mill') * 115 / residents
  };
  const measure = kind => conditions[kind] ?? count(world, kind);
  for (const review of memory.pending.filter(item => item.day <= world.day)) {
    const observed = measure(review.kind) - review.before;
    const accuracy = Math.max(-1, Math.min(1, observed / review.expected));
    const past = memory.experience[review.kind] ??= { reviews: 0, benefit: 0 };
    past.benefit += (accuracy - past.benefit) / Math.min(8, ++past.reviews);
    memory.review = { kind: review.kind, day: world.day, before: review.before, after: measure(review.kind) };
  }
  memory.pending = memory.pending.filter(item => item.day > world.day);
  const seatsPlan = planSeats(world);
  const options = [];
  const propose = (kind, demand, expected, sponsor, reason, district) => {
    if (world.crisisPolicy?.kind==='food' && world.crisisPolicy.until>=world.day && !['granary','well'].includes(kind)) return;
    if (world.crisisPolicy?.kind==='water' && world.crisisPolicy.until>=world.day && kind!=='well') return;
    if (demand <= 0 || (world.shortage && !['granary', 'well'].includes(kind))) return;
    const spec = BUILDINGS[kind];
    if (world.materials < Math.ceil(spec.cost / 4)
      || (world.treasury < reserve + spec.cost && !(kind === 'house' && world.housing.capital >= spec.cost))) return;
    const location = buildingSite(world, kind, district, seatsPlan);
    if (district && location.lot < 0) return;
    const lot = location.lot;
    if ((kind === 'park' || classSize[kind]) && lot < 0) return;
    const cost = spec.cost + (lot < 0 ? 58 : 0);
    const learned = memory.experience[kind]?.benefit ?? 0;
    const votes = (world.council ?? COUNCIL).map(member => {
      const affinity = 0.8 + roll((member.personId ?? 1) * 37 + kind.charCodeAt(0)) * 0.4;
      const industrialYear=world.industrialInitiative?.until>=world.day && ['workshop','mill','granary'].includes(kind);
      const weight = affinity + Number(member.id === sponsor) * 0.45 + Number(industrialYear)*.35 + Number(constructionYears)*.25;
      return demand * weight * (1 + learned * 0.25) - cost / Math.max(reserve, world.treasury) * 0.4;
    });
    options.push({ kind, expected, sponsor, reason, lot, district, why: location.why, score: votes.reduce((a,b) => a + b, 0) / votes.length });
  };
  if (pressure && world.grain>residents*1.65 && (world.citizens.some(p=>p.home<=-1000) || world.citizens.some(p=>p.ageDays>=14*365 && p.ageDays<=25*365))) propose('house', 1.2 + Math.max(0, 1 - conditions.house) * 3, 8 / housingReserve(places), 'builder', 'Нужны места для семей и приезжих');
  if (needWater || (world.roadDemand?.water>residents*.17 && count(world,'well')<Math.ceil(residents/35)) || (world.discoveries.includes('wells') && !count(world, 'well'))) propose('well', 1.25 / conditions.well, 48 / water.demand, 'keeper', world.roadDemand?.water>residents*.17 ? 'Семьям далеко ходить за водой. Нужен колодец ближе к домам' : 'Кварталу нужен запас питьевой воды');
  if (needStorage || (count(world, 'granary') < 2 && world.grain > 590)) propose('granary', 1.3 / conditions.granary, 210 / (residents * 0.56 * 6), 'keeper', 'Городу нужно больше места для запаса зерна');
  if ((world.care?.waiting??0)>=3 && count(world,'clinic') < Math.ceil((world.care?.waiting??0)/12))
    propose('clinic',1.35+Math.min(.8,(world.care.waiting??0)/20),1,'crisis','Жителям нужна доступная медицинская помощь');
  if (world.discoveries.includes('drying') && industry.expand)
    propose('workshop', 1.1 + Math.min(0.8,industry.unmet/100), 6 / Math.max(1,industry.artisans), 'builder', 'Мастерские загружены, а спрос соседних городов превышает доступные запасы');
  if (world.discoveries.includes('stone-milling') && conditions.mill < 1 && world.grain > residents * 2.5)
    propose('mill', 1.1 - conditions.mill, 115 / residents, 'keeper', 'Есть зерно для нового мукомольного двора');
  for (const [kind, eligible, sponsor, reason] of [
    ['caravanserai', world.day >= 12, 'steward', 'Караванам нужен двор для отдыха и обмена'],
    ['archive', Object.values(world.learning.methods).some(m => m.adopted), 'scribe', 'Мастерам нужно место для учёбы и хранения записей'],
    ['shrine', world.discoveries.includes('river-vow'), 'scribe', 'Жителям нужно место для Обряда первой воды'],
  ]) if (eligible && !count(world, kind)) propose(kind, 0.88, 1, sponsor, reason);
  const parks = count(world, 'park');
  for (const [kind, seats] of Object.entries(classSize)) {
    const missing = seatsPlan.missing[kind].length;
    if (missing >= 4) propose(kind, Math.min(1.6, 0.8 + missing / seats * 0.35), 1, 'scribe',
      'Детям нужны места для занятий. Не хватает мест: ' + missing);
  }
  const desiredParks = Math.ceil(residents / 120);
  if (world.discoveries.includes('gardens') && parks < desiredParks && water.supply >= water.demand + 4
    && world.treasury > reserve * 1.5 + BUILDINGS.park.cost)
    propose('park', 0.72 + 0.4 * (1 - parks / desiredParks), 1, 'steward', 'Жилым кварталам нужен сквер в пешей доступности');
  for (const [kind, discovery, firstReason] of [
    ['stage', 'strings', 'Музыкантам нужно место для выступлений'],
    ['gallery', 'glaze', 'Мастерам нужен двор для выставок']
  ]) {
    if (!world.discoveries.includes(discovery)) continue;
    const venues = count(world, kind);
    const event = world.economy.boxOffice?.[kind];
    if (!venues) propose(kind, 0.88, 1, 'scribe', firstReason);
    else if (event?.fullShows >= 2 && event.demand > venues * 32 && world.day - event.day <= 18)
      propose(kind, Math.min(1.5, event.demand / (venues * 32) - 0.3), 1, 'scribe',
        'Дважды подряд билеты разобрали, и часть зрителей осталась за дверями. Кварталу нужна ещё одна площадка');
  }
  if (world.memorials?.length && world.treasury >= reserve * 3 && world.day - (world.lastMemorial ?? -365) >= DAYS_PER_YEAR)
    propose('monument', 1, 1, 'scribe', 'Совет решил увековечить память о жителе по имени ' + world.memorials[0].name);
  for (const report of world.petitions?.reports ?? []) {
    const kind=({house:'house',well:'well',food:'granary',culture:'stage',school:'school',nursery:'nursery'})[report.kind];
    if (kind && report.affected>=3) propose(kind,Math.min(2.5,1+report.affected/20),1,'steward','По обращению жителей района «'+report.district+'»',report.district);
  }
  for (const ward of world.wards ?? []) {
    const request = ward.request;
    if (!request || world.day-ward.day>7 || (ward.lastApproved ?? -30)+14>world.day) continue;
    if (request.kind==='house' && !pressure) continue;
    const reason = ward.name+' просит совет улучшить условия в районе «'+ward.district+'». Ждут решения: '+request.affected;
    propose(request.kind, Math.min(2, 0.8+request.weight/3), 1, 'steward', reason, ward.district);
  }
  for(const order of world.councilOrders ?? []) {
    if(order.action!=='build' || order.status!=='pending' || order.until<world.day) continue;
    const orderReason='Начато поручение руководителя: '+(BUILDINGS[order.kind]?.name??order.kind);
    propose(order.kind,1.6,1,order.agent?.split(':')[0],orderReason,order.district);
    const option=options[options.length-1];
    if(option?.reason===orderReason)option.orderId=order.id;
  }
  options.sort((a,b) => b.score - a.score);
  for (const option of options) {
    const { kind, reason, sponsor, expected } = option;
    let site = option.lot;
    if (site < 0 && openDistrict(world, reserve)) empty = world.lots.length - PLOTS_PER_BLOCK;
    if (site < 0 && empty >= 0) {
      const location = buildingSite(world, kind, option.district);
      site = location.lot;
      option.why = location.why;
    }
    const spec = BUILDINGS[kind];
    const before = measure(kind);
    const started = kind === 'house' ? planHousing(world, site, site < 0 && world.lots.length >= LOTS.length + 8 * PLOTS_PER_BLOCK)
      : site >= 0 && plan(world, 'build', site, kind, spec.cost, spec.days, sponsor, reason);
    if (!started) continue;
    const councilOrder=world.councilOrders?.find(o=>o.id===option.orderId);
    if(councilOrder){councilOrder.status='started';councilOrder.started=world.day;councilOrder.lot=site;councilOrder.result='Начата оплаченная стройка';}
    const localHead=option.district && world.wards?.find(w=>w.district===option.district);
    if (localHead) {
      localHead.lastApproved=world.day;
      localHead.approvedRequest={...localHead.request};
    }
    if (kind === 'monument') {
      const dedication = world.memorials.shift();
      Object.assign(world.lots[site], { name: 'Памяти ' + dedication.name, dedication });
      world.lastMemorial = world.day;
    }
    const location = option.why || '';
    memory.decision = { day: world.day, kind, reason, location, alternatives: options.filter(o => o !== option).slice(0, 2).map(o => o.kind) };
    memory.pending.push({ kind, before, expected, day: world.project.ends + 7 });
    return;
  }
  if (!world.shortage) planGardenHouse(world);
}

function causeOfDeath(world, person) {
  if (world.day-person.born>=person.lifespan) return 'старость';
  if (person.emergency?.fatal && person.emergency.day===world.day) return person.emergency.cause;
  if (person.lastCare?.day>=world.day-1 && person.needs.health>0) return null;
  if (person.needs.health>=8) return null;
  if (person.needs.thirst<10 && person.dehydrationDays>=7) return 'длительное тяжёлое обезвоживание';
  if (person.needs.hunger<10 && person.starvationDays>=21) return 'длительный голод';
  if (person.illness?.criticalSince!=null && world.day-person.illness.criticalSince>=14 && person.needs.health===0) return 'осложнения болезни';
  return null;
}

function updateFamilies(world) {
  world.citizens = world.citizens.filter((resident) => {
    const age = world.day - resident.born;
    const cause=causeOfDeath(world,resident);
    if (!cause || cause!=='старость' && !resident.emergency?.fatal && roll(world.day*37+resident.id)>=0.025) return true;
    registerDeath(world,resident,cause);
    for (const lot of world.lots) if (lot?.landlord===resident.id) {
      const heir=world.citizens.find(p=>p.id===resident.partner)
        ?? world.citizens.filter(p=>p.id!==resident.id && p.parents?.includes(resident.id)).sort((a,b)=>a.born-b.born)[0];
      if (heir) lot.landlord=heir.id;
      else {delete lot.landlord;lot.owner='city';}
    }
    world.deaths++;
    const legacy = resident.research?.successes >= 6 || resident.research?.breakthroughs >= 2 ? 'за труды в академии'
      : resident.trained >= 3 ? 'за обучение мастеров' : resident.concerts >= 12 ? 'за музыку для горожан' : null;
    if (legacy) {
      world.memorials ??= [];
      world.memorials.push({ personId: resident.id, name: displayName(resident.name), day: world.day, legacy });
    }
    if (legacy) {
      const site=world.lots.find(l=>l?.status==='ready' && !l.name && ['archive','workshop','stage'].includes(l.kind));
      if (site) site.name=BUILDINGS[site.kind].name+' имени '+resident.name;
    }
    for (const secret of resident.knownSecrets ?? []) if (!world.secretArchive.includes(secret) && !world.lostSecrets.includes(secret) && !world.citizens.some(p=>p!==resident && p.ageDays<p.lifespan && p.knownSecrets?.includes(secret))) {
      world.lostSecrets.push(secret); record(world,'lineage','С уходом мастера '+resident.name+' утрачен приём «'+secret+'».');
    }
    record(world, 'lineage', resident.name+' умер в возрасте '+Math.floor(age/DAYS_PER_YEAR)+' лет. Причина — '+cause+'. Близкие готовятся к погребению.');
    return false;
  });
  const living = new Map(world.citizens.map((person) => [person.id, person]));
  for (const person of world.citizens) if (person.partner && !living.has(person.partner)) delete person.partner;
  if (!world.shortage && world.day % 9 === 2) {
    const eligible = world.citizens.filter((person) => !person.partner && person.needs.social>=55 && person.needs.hunger>50 && person.needs.thirst>50 && world.day - person.born >= years(19)
      && world.day - person.born <= years(46));
    for (let round = 0; round < Math.ceil(eligible.length / 30) && eligible.length > 1; round++) {
      const selected = Math.floor(roll(world.day * 27 + round * 41) * eligible.length);
      const person = eligible.splice(selected, 1)[0];
      const candidate = eligible.findIndex((other) => other.outpost === person.outpost && Math.abs(person.traits.creativity-other.traits.creativity)<55 && Math.abs(person.born - other.born) <= years(12)
        && ![other.parent, other.otherParent].includes(person.id) && ![person.parent, person.otherParent].includes(other.id)
        && ![other.parent, other.otherParent].some((id) => id && [person.parent, person.otherParent].includes(id)));
      if (candidate < 0) continue;
      const partner = eligible.splice(candidate, 1)[0];
      person.partner = partner.id;
      partner.partner = person.id;
      if (world.day - (world.lastFamilyStory ?? -90) >= 24) {
        world.lastFamilyStory = world.day;
        record(world, 'scribe', displayName(person.name) + ' и ' + displayName(partner.name) + ' создали семью. Теперь они ищут общий дом.');
      }
    }
  }

  if (world.day < world.nextBirth || world.shortage) return;
  const spareHomes = capacity(world) - townSize(world);
  const parents = world.citizens.filter(({ id, born, outpost, partner, home }) => {
    const age = world.day - born;
    const other = living.get(partner);
    if (!other || living.get(id).comfortDays<91 || other.comfortDays<91 || id > other.id || outpost !== other.outpost || home === undefined || home !== other.home
      || age < years(20) || age > years(42) || world.day - other.born > years(47)) return false;
    if (outpost === undefined) return spareHomes > 0;
    const village = world.economy.outposts.find(({ site }) => site === outpost);
    return village?.grain >= 6 && world.citizens.filter((person) => person.outpost === outpost).length < village.homes * 4;
  });
  if (!parents.length) return;
  const parent = parents[Math.floor(roll(world.day * 23) * parents.length)];
  const child = person(world.nextId++, world.day, years(61 + roll(world.day * 31) * 24), parent.id);
  child.otherParent = parent.partner;
  child.generation = Math.max(parent.generation ?? 0, living.get(parent.partner)?.generation ?? 0) + 1;
  if (parent.outpost !== undefined) child.outpost = parent.outpost;
  world.citizens.push(child);
  world.births++;
  const comfortable = spareHomes >= 12 && world.grain >= townSize(world) * 1.9;
  const interval = (comfortable ? 31 : 48) + Math.floor(roll(world.day * 41) * 34);
  world.nextBirth = world.day + Math.max(1, Math.round(interval * settlementCadence(townSize(world))));
  prepareAgents(world);
  const strongest=Object.entries(child.traits).sort((a,b)=>b[1]-a[1])[0][0];
  record(world,'lineage',parent.name+' и '+living.get(parent.partner).name+' назвали ребёнка '+child.name+'. Среди унаследованных черт выделяется '+({creativity:'творческая жилка',curiosity:'любознательность',diligence:'трудолюбие',sociability:'общительность',caution:'осторожность'})[strongest]+'.');
}

const councilExperience = {
  steward: 'trader', keeper: 'grower', builder: 'artisan', scribe: 'keeper', crisis:'trader'
};

function updateCouncil(world) {
  const previous = [...(world.council || COUNCIL)];
  if (!previous.some(m=>m.id==='crisis')) previous.push({id:'crisis',role:'Кризисный управляющий',name:''});
  const eligible = world.citizens.filter(({ born, outpost }) => outpost === undefined && world.day - born >= years(23));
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
    const chosen = official.id==='crisis'
      ? candidates.sort((a,b)=>(b.traits.curiosity+b.traits.caution+b.traits.diligence)-(a.traits.curiosity+a.traits.caution+a.traits.diligence))[0]
      : candidates[Math.floor(roll(world.day * 59 + index * 17) * candidates.length)];
    if (!chosen) return official;
    used.add(chosen.id);
    if (official.personId) record(world, 'council', 'Городской совет обновился. ' + chosen.name + ' теперь занимает должность: ' + official.role.toLowerCase() + '.');
    return { id: official.id, role: official.role, name: chosen.name, personId: chosen.id };
  });
}

const upkeep = { house: 0.4, well: 0.6, park: 0.8, workshop: 1.4, granary: 1.1, caravanserai: 1.2, mill: 2.2 };

function operatingCosts(world) {
  const upkeepTotal = world.lots.reduce((sum, lot) =>
    lot?.status === 'ready' ? sum + (upkeep[lot.kind] ?? 0.9) : sum, 0);
  return 10 + townSize(world) * 0.21 + upkeepTotal + (world.streetWells ?? []).filter(w => w.status === 'ready').length * upkeep.well;
}

function bookPortCall(world) {
  const dailyGrain = townSize(world) * 0.56;
  const via = world.economy.river >= 0.52 ? 'river' : 'land';
  const service = { day: world.day, kind: 'service' };
  if (via === 'land' && !count(world, 'caravanserai')) return service;
  const purchasePrice = via === 'land' ? 23 : 17;
  if (world.grain < dailyGrain * 2.2 && world.treasury >= purchasePrice) {
    return { day: world.day, kind: 'import', quantity: Math.ceil(dailyGrain * 1.5), coins: purchasePrice, via };
  }
  if (world.day % 3 !== 0) return service;
  const capacity = world.discoveries.includes('river-charts') ? 60 : 40;
  const quantity = Math.min(capacity, Math.floor(world.grain - dailyGrain * 5));
  return quantity >= 10 ? { day: world.day, kind: 'export', quantity, coins: Math.floor(quantity * (via === 'land' ? 0.49 : 0.6)), via } : service;
}

function eventChronicle(world) {
  const history = [];
  const published = new Set();
  for (const event of [...world.events].sort((a,b) => b.day - a.day || b.id - a.id)) {
    if (/^(После собрания: |Принимаю одно новое решение:)/.test(event.text)) continue;
    if (event.actor === 'people') continue;
    if (/^(Речной порт|Караванный двор) (отправил|закупил)| доставил (древесину|глину|металл)|^(Судно|Караван) доставило? заказ|^При переборке запасов|^Город принял \d+ мер зерна/.test(event.text)) continue;
    if (published.has(event.text)) continue;
    published.add(event.text);
    history.push({ ...event, actorName: displayName(event.actorName), text: event.text.replace(/ · \d+\b/g, '') });
    if (history.length === 36) break;
  }
  return history;
}

function settlePortCall(world) {
  const call = world.portCall;
  if (!call || call.day !== world.day - 1 || call.kind === 'service') return 0;
  const purchase = call.kind === 'import';
  world.grain += purchase ? call.quantity : -call.quantity;
  const payment = purchase ? -call.coins : call.coins;
  world.treasury += payment;
  const receipt = purchase ? ' закупил ' + call.quantity + ' мер зерна за ' + call.coins + ' монет.'
    : ' отправил ' + call.quantity + ' мер зерна. В казну поступило ' + call.coins + ' монет.';
  record(world, 'keeper', (call.via === 'land' ? 'Караванный двор' : PORT.name) + receipt, call.day);
  return payment;
}

function investSurplus(world, reserve) {
  if (world.shortage || world.day - (world.lastInvestment ?? -30) < 10) return;
  if (world.discoveries.includes('field-channels') && world.treasury >= reserve * 4 + 88) {
    const farm = world.economy.farms.find(({ channels }) => !channels);
    if (farm && world.materials >= 12) {
      world.treasury -= 88;
      world.materials -= 12;
      farm.channels = true;
      world.lastInvestment = world.day;
      record(world, 'steward', 'У загородного поля проложили оросительные канавы. Из казны выделили 88 монет.');
      return;
    }
  }
}

function sellTickets(world, kind, role) {
  const venues = count(world, kind);
  const residents = world.citizens.filter(p => p.outpost === undefined && world.day - p.born >= years(16));
  const hosts = residents.filter(p => p.role === role);
  if (!hosts.length) return 0;
  const interested = residents.filter(p => p.role !== role && p.savings >= 4 && roll(p.id * 41 + world.day * 17) < 0.42);
  const seats = venues * 32;
  const sales = Math.min(seats, interested.length);
  for (let i = 0; i < sales; i++) interested[(i + world.day) % interested.length].savings--;
  const fee = Math.floor(sales * 0.15);
  for (const host of hosts) host.savings = (host.savings ?? 0) + (sales - fee) / hosts.length;
  world.treasury += fee;
  const ledger = world.economy.boxOffice ??= {};
  ledger[kind] = { day: world.day, sales, demand: interested.length, fee,
    fullShows: interested.length > seats ? (ledger[kind]?.fullShows ?? 0) + 1 : 0 };
  return fee;
}

function recordCityLife(world, workers) {
  let fees = 0;
  if (world.day % 13 === 3 && count(world, 'stage') && workers('musician') && !world.shortage) {
    const pieces = ['Песни трёх берегов', 'Мелодии караванного тракта', 'Песни лодочников'];
    const piece = pieces[Math.floor(world.day / 13) % pieces.length];
    fees += sellTickets(world, 'stage', 'musician');
    record(world, 'scribe', 'В доме музыки сыграли «' + piece + '». Продано билетов: ' + (world.economy.boxOffice?.stage?.sales ?? 0) + '.');
  }
  if (world.day % 17 === 9 && count(world, 'gallery') && workers('artisan') && !world.shortage) {
    record(world, 'scribe', 'Во дворе искусств ремесленники показали новые расписные изделия.');
    fees += sellTickets(world, 'gallery', 'artisan');
  }
  if (world.day % 29 === 17 && count(world, 'shrine') && !world.shortage) {
    record(world, 'scribe', 'Во дворе обрядов зажгли огни и собрались на общий праздник.');
  }
  if (world.day % 19 === 5 && count(world, 'park') && !world.shortage) {
    record(world, 'scribe', 'После базара жители собрались в сквере на прогулку.');
  }
  return fees;
}

function planConcert(world, residents, reserve, musicians) {
  const economy = world.economy;
  const previous = economy.concert;
  if (previous?.day === world.day - 1) {
    if (previous.councilOrder) economy.lastCouncilConcert=world.day;
    const soloist = residents.find(({ id }) => id === previous.soloist);
    if (soloist) soloist.concerts = (soloist.concerts ?? 0) + 1;
    record(world, 'scribe', 'На площади выступили «' + previous.performer + '».' + (soloist ? ' Соло сыграл ' + displayName(soloist.name) + '.' : ''), previous.day);
  }
  if (previous?.day >= world.day || world.day < (economy.councilConcertUntil>=world.day ? 0 : economy.nextConcert ?? 25)
    || world.shortage || !musicians || !count(world, 'stage')) return;
  const cost = 18;
  const guest = !economy.finance?.conserving && world.treasury >= reserve * 3 + cost
    && economy.trust.some((trust) => trust >= 3);
  const date = world.day + 3;
  if (date % DAYS_PER_YEAR < 3 || date % DAYS_PER_YEAR >= DAYS_PER_YEAR - 4) return;
  const acts = ['Струнники Караагача', 'Мастера Акташа', 'Музыканты Бакыртау'];
  const neighbor = economy.trust.findIndex((trust, index) => trust >= 3 && index >= Math.floor(world.day / 31) % acts.length);
  const performer = guest ? acts[neighbor < 0 ? economy.trust.findIndex((trust) => trust >= 3) : neighbor] : 'Ансамбль Алтынсу';
  const localAudience = residents.filter(({ role, id }) => !['watch', 'musician'].includes(role) && (id + date) % 3 !== 0).length;
  if (localAudience < 12) return;
  if (guest) world.treasury -= cost;
  const ensemble = residents.filter(({ role, born }) => role === 'musician' && world.day - born >= years(16));
  const soloist = !guest && ensemble[Math.floor(roll(date) * ensemble.length)];
  economy.concert = { day: date, performer, guest, soloist: soloist?.id, opens: 0.74, closes: 0.85, councilOrder:economy.councilConcertUntil>=world.day };
  if(economy.concert.councilOrder) economy.councilConcertUntil=0;
  economy.nextConcert = date + 27;
  record(world, 'scribe', 'На площади готовят концерт. Выступят «' + performer + '».'
    + (guest ? ' На приглашение музыкантов потратили ' + cost + ' монет.' : ''));
}

function reviewFinances(world, reserve) {
  const finance = world.economy.finance ??= { balance: 0, conserving: false };
  const balance = world.budget ? world.budget.income - world.budget.expenses : 0;
  finance.balance = finance.balance * 0.9 + balance * 0.1;
  const conserving = finance.conserving
    ? world.treasury < reserve * 4 || finance.balance < -0.4
    : world.treasury < reserve * 2.5 || finance.balance < -1.5;
  if (conserving && !finance.conserving) {
    record(world, 'keeper', 'Казна теряет деньги. Совет отложил необязательные расходы и предложил купцам чаще брать ремесленные заказы.');
  }
  finance.conserving = conserving;
}

function hireWorkshopMentor(world) {
  const fee = 30;
  if (world.shortage || world.economy.finance?.conserving || world.mentor || !count(world, 'workshop')
    || world.day < (world.nextMentorDay ?? 25) || world.treasury < operatingCosts(world) * 5 + fee) return;
  world.treasury -= fee;
  world.mentor = { ends: world.day + 14 };
  world.nextMentorDay = world.day + 42;
  record(world, 'steward', 'Староста пригласил мастера из соседнего города на 14 дней. Из казны: ' + fee + ' монет. Мастер будет учить ремесленников в мастерской.');
}

function settleHousingAndMigration(world, adults, workers) {
  const population = townSize(world);
  if (!world.housing.paradiseCampaign2026 && !world.shortage && world.treasury>=operatingCosts(world)*3+9) {
    world.housing.paradiseCampaign2026=world.day;
    world.housing.rumor={...(world.housing.rumor??{}),day:world.day-5,dispatch:world.day,amplified:true};
    world.treasury-=9;
    record(world,'steward','Гонцы и караванщики понесли в соседние и дальние земли весть: «В Алтынсу живут как в раю». Семьи и мастера приглашены в город.');
  }
  if ((world.housing.invitationCampaign ?? 0)<2 && !world.shortage && world.treasury>=operatingCosts(world)*3+9) {
    world.housing.invitationCampaign=2;
    world.housing.rumor={day:world.day-5,amplified:true};
    record(world,'steward','Купцы и караванщики разносят весть: «В Алтынсу живут как в раю — есть еда, работа и место для семьи». Совет приглашает семьи и мастеров переселиться в город.');
  }
  const renters = world.citizens.filter(person => person.outpost === undefined && world.lots[person.home]?.owner === 'guild');
  const rent = renters.length * 0.12;
  world.housing.capital += rent;
  world.economy.profitTax.housing.net += rent;
  if (!world.shortage && world.day % 7 === 0) {
    for (const person of adults) {
      const rate = { trader: 6, artisan: 4.5, miller: 4, mason: 4 }[person.role];
      if (rate && (person.skill ?? 0) >= 0.28) {
        person.savings = (person.savings ?? 0) + rate * person.skill * 2;
      }
    }
  }
  if (world.shortage || world.grain < population * 1.65) return;
  if (!world.housing.rumor && world.economy.trust.some((trust) => trust >= 2)) {
    world.housing.rumor = { day: world.day };
    record(world, 'scribe', 'Купцы развезли по речным пристаням и караванным дворам слух, что в городе ' + CITY_NAME + ' хватает еды и есть работа.');
  }
  const spreading = world.housing.rumor && world.day >= world.housing.rumor.day + 5;
  const roomForFamilies = capacity(world) - population - housingReserve(capacity(world)) >= 4;
  const water = world.economy.water;
  const canWelcome = roomForFamilies && water?.supply >= water?.demand && world.grain >= population * 2;
  if (spreading && canWelcome && !world.housing.rumor.dispatch && world.treasury >= operatingCosts(world) * 4 + 9) {
    world.treasury -= 9;
    world.housing.rumor.dispatch = world.day;
    record(world, 'steward', 'Совет отправил гонцов в Караагач, Акташ и Бакыртау. Велел передать семьям, что в Алтынсу есть зерно, питьевая вода и свободное жильё.');
  }
  const newsReached = i => {
    const age = world.day - world.housing.rumor?.dispatch;
    return age >= 2 + i * 2 && age <= 45 && canWelcome;
  };
  const reach = world.economy.reputation?.filter((score) => score >= 3).length ?? 0;
  const baseInterval = spreading ? Math.max(5, 13 - reach * 2 - world.economy.trust.filter((trust) => trust >= 5).length) : 17;
  const grant = reach && world.treasury > operatingCosts(world) * 8 && world.grain > population * 2 ? 24 : 0;
  const interval = Math.max(2, Math.round(baseInterval * settlementCadence(population) * (grant ? 0.65 : 1)
    * (world.housing.rumor?.amplified && world.day-(world.housing.rumor.dispatch ?? 0)<45 ? .75 : 1)
    * (neighbors.some((_, i) => newsReached(i)) ? 0.65 : 1)));
  const places = capacity(world);
  const teacherShortage=(world.education?.unserved?.school ?? 0)>=4 || (world.education?.unserved?.nursery ?? 0)>=12;
  const schoolInvitation=(teacherShortage || world.teacherAppealUntil>=world.day || world.healerAppealUntil>=world.day) && world.day-(world.lastTeacherArrival ?? -7)>=3;
  if (!schoolInvitation && world.day % interval !== 6 % interval || places - population <= housingReserve(places)) return;
  const jobs = [
    ['healer',Math.ceil((world.care?.patients ?? 0)/8),'лекарь'],
    ['teacher', world.treasury >= operatingCosts(world) * 3 + 24 ? count(world, 'school') + count(world, 'nursery') + world.lots.filter(l=>l?.nurseryGroup || l?.schoolGroup).length + (world.educationGroups?.filter(g=>g.kind==='school').length ?? 0) : 0, 'педагог'],
    ['miller', count(world, 'mill') * 4, 'мельник'],
    ['mason', Math.max(1, count(world, 'workshop') * 2), 'каменщик'],
    ['grower', Math.ceil(adults.length * 0.43), 'земледелец'],
    ['artisan', count(world, 'workshop') * 7, 'ремесленник'],
    ['trader', Math.ceil(adults.length * 0.19), 'торговец']
  ];
  const vacancy = jobs.find(([role, demand]) => demand > (role==='healer'?world.citizens.filter(p=>p.outpost==null && p.role==='healer').length:workers(role))
    && (role !== 'mason' || world.discoveries.includes('upper-floors')));
  if (!vacancy) return;
  const [role, , title] = vacancy;
  const contacts = neighbors.map((_, i) => i).filter(i => world.economy.reputation[i] >= 3 || newsReached(i));
  if (['teacher','healer'].includes(role) && !contacts.length) return;
  const coupled = contacts.length > 0 && (['teacher','healer'].includes(role) || roll(world.day * 37 + world.nextId) < 0.55);
  const children = coupled ? Math.floor(roll(world.day * 19) * 3) : 0;
  const size = coupled ? 2 + children : 1;
  if (places - population - size < housingReserve(places) || world.grain < (population + size) * 1.65) return;
  const origins = contacts.filter(i => world.economy.towns[i].population - size >= 24);
  if (contacts.length && !origins.length) return;
  const invited = origins.filter(newsReached);
  const candidates = invited.length ? invited : origins;
  const knewCity = candidates[world.day % candidates.length];
  const origin = neighbors[knewCity]?.name;
  const occupied = new Map();
  for (const p of world.citizens) if (p.outpost === undefined) occupied.set(p.home, (occupied.get(p.home) ?? 0) + 1);
  let home;
  for (let address = -FOUNDING_HOMES; address < world.lots.length; address++) {
    const lot = world.lots[address];
    const rooms = address < 0 ? FOUNDING_HOME_BEDS : lot?.kind === 'house' && !lot.landlord && ['ready','repair','upgrade'].includes(lot.status) ? beds(lot) : 0;
    if (rooms - (occupied.get(address) ?? 0) >= size) { home = address; break; }
  }
  if (home === undefined) return;
  const newcomer = person(world.nextId++, world.day - years(23 + roll(world.day * 71) * 13), years(62 + roll(world.day * 49) * 20));
  newcomer.role = role;
  if (role==='teacher') world.lastTeacherArrival=world.day;
  if (role === 'teacher') { world.treasury -= 12; newcomer.savings = 12; }
  const household = [newcomer];
  if (coupled) {
    const spouse = person(world.nextId++, world.day - years(23 + roll(world.day * 41) * 12), years(64 + roll(world.day * 17) * 18));
    newcomer.partner = spouse.id;
    spouse.partner = newcomer.id;
    household.push(spouse);
    for (let i = 0; i < children; i++) {
      const child = person(world.nextId++, world.day - years(roll(world.day + i) * 6), years(65 + roll(world.nextId) * 16), newcomer.id);
      child.otherParent = spouse.id;
      household.push(child);
    }
  }
  for (const p of household) { p.home = home; p.origin = origin; }
  world.citizens.push(...household);
  if (origin) world.economy.towns[knewCity].population -= size;
  if (grant) {
    world.treasury -= grant;
    newcomer.savings = (newcomer.savings ?? 0) + grant;
    world.housing.relocationSpent = (world.housing.relocationSpent ?? 0) + grant;
  }
  world.housing.arrivals += size;
  record(world, 'scribe', coupled ? 'Из города ' + origin + ' переехала семья. ' + newcomer.name + ' и ' + household[1].name
    + (children ? ' с детьми (' + household.slice(2).map(p => p.name).join(', ') + ')' : '') + ' поселились вместе. В городе требовался ' + title + '.'
    : 'По торговому тракту приехал ' + title + ' ' + displayName(newcomer.name) + (origin ? ' из города ' + origin : '') + '. Нашёл работу и поселился в городе.');
}

function settleProfitTax(world) {
  const tax = world.economy.profitTax;
  if (world.day < tax.next) return 0;
  const pay = (account, cash) => {
    account.due += Math.max(0, account.net) * tax.rate;
    account.net = Math.min(0, account.net);
    const paid = Math.min(account.due, Math.max(0, cash));
    account.due -= paid;
    return paid;
  };
  const crafts = world.economy.crafts;
  const profit = Math.max(0, tax.workshops.net) + Math.max(0, tax.housing.net);
  const workshops = pay(tax.workshops, crafts.cash);
  const housing = pay(tax.housing, world.housing.capital);
  crafts.cash -= workshops;
  world.housing.capital -= housing;
  world.treasury += workshops + housing;
  tax.last = { day: world.day, workshops, housing, rate: tax.rate };
  tax.next = world.day + 30;
  const reserve = operatingCosts(world) * 4;
  const strained = world.shortage || profit < 1 || tax.housing.due + tax.workshops.due > 1;
  const needsRevenue = world.treasury < reserve || (world.economy.finance?.balance < -1 && world.treasury < reserve * 2);
  const step = strained || world.treasury > reserve * 3 ? -1 : needsRevenue ? 1 : 0;
  const rate = Math.max(4, Math.min(18, Math.round(tax.rate * 100) + step)) / 100;
  if (rate !== tax.rate && !(world.councilTaxUntil>=world.day)) {
    const reason = strained ? 'оставить больше средств артелям' : step > 0 ? 'пополнить резерв городских расходов' : 'уменьшить сбор при достаточном запасе казны';
    tax.rate = rate;
    record(world, 'steward', 'Совет установил налог на прибыль на следующий месяц: ' + Math.round(rate * 100) + '%. Решили ' + reason + '.');
  }
  const makers = world.citizens.filter(person => person.outpost === undefined && person.role === 'artisan' && world.day - person.born >= years(16));
  if (makers.length && crafts.cash > 0) {
    const owners=world.lots.filter(l=>l?.kind==='workshop' && l.status==='ready' && l.owner==='private')
      .map(l=>world.citizens.find(p=>p.id===l.landlord)).filter(Boolean);
    const capitalShare=owners.length?crafts.cash*.2:0;
    for (const owner of owners) owner.savings=(owner.savings ?? 0)+capitalShare/owners.length;
    const dividend = (crafts.cash-capitalShare) / makers.length;
    for (const maker of makers) maker.savings = (maker.savings ?? 0) + dividend;
    crafts.cash = 0;
  }
  return workshops + housing;
}

function tendPublicTrees(world, spareWater) {
  const reserve = operatingCosts(world) * 3;
  const plantings = [];
  const yards = [];
  world.lots.forEach((lot, i) => {
    if (lot?.status !== 'ready') return;
    if (lot.kind === 'park' || lot.treeGrowth != null) plantings.push(i);
    else if (lot.kind === 'house' && !lot.garden) yards.push(i);
  });
  const waterNeeded = plantings.reduce((sum, i) => sum + (world.lots[i].kind === 'park' ? 4 : 1), 0);
  if (world.discoveries.includes('gardens') && world.day % 30 === 0 && yards.length
    && !world.shortage && spareWater >= waterNeeded + 1 && world.treasury >= reserve + 8) {
    const positions = plantings.map(i => plotAt(i, world.districts));
    let best = yards[0], longest = -1;
    for (const i of yards) {
      const yard = plotAt(i, world.districts);
      const distance = positions.reduce((min, p) => Math.min(min, Math.hypot(yard.x - p.x, yard.z - p.z)), Infinity);
      if (distance > longest) { best = i; longest = distance; }
    }
    world.treasury -= 8;
    world.lots[best].treeGrowth = 0;
    plantings.push(best);
    record(world, 'steward', 'У жилого двора посадили дерево. Совет выделил 8 монет на саженец и посадку. Район: ' + plotAt(best, world.districts).district + '.');
  }
  let irrigation = 0;
  // Rotate the watering order when only part of the town can be served.
  for (let j = 0; j < plantings.length; j++) {
    const lot = world.lots[plantings[(j + world.day) % plantings.length]];
    const trees = lot.kind === 'park' ? 4 : 1;
    if (irrigation + trees > spareWater || world.treasury < reserve + trees * 0.04) continue;
    irrigation += trees;
    world.treasury -= trees * 0.04;
    lot.treeGrowth = Math.min(DAYS_PER_YEAR * 2, (lot.treeGrowth ?? DAYS_PER_YEAR * 2) + 1);
  }
  return irrigation;
}

function simulateDay(world) {
  refreshDepartmentBudgets(world);
  reformDistricts(world,record);
  if(world.districtReform?.completed===world.day) reviewWards(world,record);
  exploreTerritories(world,record);
  applyCouncilOrders(world,record);
  receiveRefugees(world,person,record);
  const opening = world.treasury;
  prepareDevelopment(world,record);
  if (world.councilHall?.opens===world.day) record(world,'steward','На западной набережной открыли Дом совета. Советники заняли места в зале под куполом.');
  world.economy.inputReceipts = 0;
  world.economy.dailyCraftProfit = 0;
  world.housing.materialRevenue = 0;
  const tradePayment = settlePortCall(world);
  const deliveryPayment = startCityDay(world, record);
  const craftPayment = settleCraftExport(world, record);
  completeProject(world);
  if (world.riverBridge?.opens===world.day) planRiverBridge(world,0,record);
  extractResources(world,Math.ceil(operatingCosts(world)*1.5),record);
  if (world.riverBridge?.opens<=world.day && !world.riverBridge.districtOpened
    && openDistrict(world,Math.ceil(operatingCosts(world)*3),false,true)) world.riverBridge.districtOpened=world.day;
  if (world.mentor && world.day >= world.mentor.ends) world.mentor = null;
  const mainResidents = world.citizens.filter((person) => person.outpost === undefined);
  const adults = mainResidents.filter(({ born }) => world.day - born >= years(16));
  const workers = (role) => adults.reduce((sum,p)=>sum+(p.role===role && !p.extractionJob && !p.teaching && (!p.intent || p.intent==='work') ? (1-(p.journey?.time ?? 0))*(role==='grower' || role==='mason' ? .9+(p.traits?.diligence ?? 50)/500 : 1) : 0),0);
  const season = Math.sin((world.day % DAYS_PER_YEAR) / DAYS_PER_YEAR * 2 * Math.PI - Math.PI / 2);
  const wells = usable(world, 'well');
  const drought = world.economy.weather.drought;
  const waterDemand = Math.ceil(mainResidents.reduce((total,p)=>{
    const travel=p.journey?.distance ? p.journey.distance*.035 : 0;
    const recovery=Math.min(30,Math.max(0,100-p.needs.thirst));
    return total+(0.78+drought*.14)*(25+travel+recovery)/30;
  },0));
  const waterSupply = Math.floor(75 + world.economy.river * 90 + wells * (world.discoveries.includes('wells') ? 48 : 25));
  const irrigation = tendPublicTrees(world, waterSupply - waterDemand);
  world.economy.water = { demand: waterDemand + irrigation, supply: waterSupply, irrigation };
  const dryLoss = drought * (world.discoveries.includes('irrigation') ? 0.09 : 0.21)
    + Math.max(0, 1 - waterSupply / Math.max(1, waterDemand)) * 0.35;
  const gardenHarvest = wells * (world.discoveries.includes('irrigation') ? 6 : 2)
    + (world.discoveries.includes('orchards') ? count(world, 'park') * 3 : 0);
  const harvest = (workers('grower') * 2.25 + count(world, 'granary') * 10 + gardenHarvest)
    * (0.91 + season * 0.13 + roll(world.day * 17) * 0.27)
    * (world.discoveries.includes('drying') ? 1.12 : 1) * (1 + appliedKnowledge(world, 'food') * 0.08 + workingMethod(world, 'food').output)
    * (1 - dryLoss * (1 - workingMethod(world, 'food').economy));
  const consumption = mainResidents.length * 0.56;
  const storage = 490 + 210 * usable(world, 'granary');
  const reserve = Math.ceil(operatingCosts(world) * 1.5);
  const spoilage = Math.min(world.grain, world.grain * (1 - 0.15 * methodGain(world, 'bins')) * (0.0006 + 0.004 * (world.grain / storage) ** 4)
    * (1 + Math.max(0, season) * 0.6) * (world.discoveries.includes('dry-granaries') ? 0.42 : 1));
  world.grain -= spoilage;
  world.spoiledGrain = (world.spoiledGrain ?? 0) + spoilage;
  if (world.day % 30 === 0) {
    if (world.spoiledGrain >= 30) record(world, 'keeper', 'При переборке запасов списали ' + Math.floor(world.spoiledGrain) + ' мер испорченного зерна.');
    world.spoiledGrain = 0;
  }
  const milling = Math.min(Math.min(12 * count(world, 'mill'), count(world, 'mill') * 5 + workers('miller') * 2),
    Math.max(0, world.grain - consumption * 4));
  world.grain -= milling;
  buyFarmGrain(world, storage, reserve, record);
  world.grain += harvest;
  dailyNeeds(world, waterSupply-irrigation, beds, record);
  world.grain = Math.min(storage,world.grain);
  const shortage = world.grain < consumption * 1.4;
  if (shortage !== world.shortage) {
    record(world, 'keeper', shortage ? 'Запас мал. Совет отложил новые стройки.' : 'Запасы восстановлены. Снова планируем стройки.');
    world.shortage = shortage;
  }
  const goodsIncome = produceGoods(world, workers('artisan'), count(world, 'workshop'), record);
  const localTrade = workers('trader') * 2 + workers('artisan') * 0.65 + count(world, 'workshop') * 3
    + goodsIncome + world.economy.inputReceipts + milling * 0.32 + workers('trader') * appliedKnowledge(world, 'trade') * 0.22;
  const schoolReserve=Math.max(12,(world.education?.teachers ?? 0)*2);
  const careReserve=Math.min(12,world.care?.patients ?? 0);
  const essentialReserve=schoolReserve+careReserve+12;
  const upkeepBudget=world.economy.finance?.conserving
    ? Math.max(0,localTrade-essentialReserve)
    : operatingCosts(world);
  const publicExpenses = Math.min(world.treasury + localTrade, operatingCosts(world),upkeepBudget);
  world.economy.services={paid:publicExpenses,requested:operatingCosts(world),schoolReserve,careReserve};
  world.treasury = Math.max(0, world.treasury + localTrade - publicExpenses);
  careForResidents(world,record);
  updateFamilies(world);
  tendCemetery(world,record);
  settleHousingAndMigration(world, adults, workers);
  updateCouncil(world);
  advanceNeighborhoods(world, record);
  if(world.districtReform?.completed!=null) for(const p of world.citizens) if(p.outpost==null) p.district=administrativeDistrict(homeArea(world,p));
  runClasses(world, reserve, record, capacity(world));
  prepareAgents(world);
  planJourneys(world,record);
  teachTrades(world,record);
  const venueFees = recordCityLife(world, workers);

  const activity = (shortage ? 0.36 : 1) * 0.34 * (1 + appliedKnowledge(world, 'culture') * 0.13);
  world.culture.craft += activity * (workers('artisan') * 0.9 + count(world, 'workshop') * 2.1 + (world.mentor ? 2.5 : 0));
  world.culture.music += activity * (1 + workingMethod(world, 'culture').output) * (workers('musician') * 0.76 + count(world, 'stage') * (2 + 0.4 * methodGain(world, 'notation')));
  world.culture.custom += activity * (workers('keeper') * 0.58 + count(world, 'shrine') * 1.5);
  world.culture.art += activity * (workers('artisan') * 0.42 + workers('musician') * 0.24
    + count(world, 'gallery') * 1.8 + count(world, 'park') * 0.6 + count(world, 'monument') * 0.55);
  for (const item of DISCOVERIES) {
    if (world.culture[item.field] < item.at || world.discoveries.includes(item.id)) continue;
    if (world.day < (item.after ?? 0) || (item.requires && !world.discoveries.includes(item.requires))) continue;
    world.discoveries.push(item.id);
    if (item.id==='upper-floors') {
      const builder=world.citizens.filter(p=>p.skills?.masonry>50).sort((a,b)=>b.skills.masonry-a.skills.masonry)[0];
      if(builder) builder.knownSecrets.push(item.name);
    }
    record(world, 'scribe', 'В летопись внесено: «' + item.name + '».');
  }
  for (const [index, lot] of world.lots.entries()) {
    if (lot?.status !== 'ready') continue;
    const serviceInterval = buildingServiceLife + years(((index * 7) % 9 - 4) / 2);
    const age = world.day - (lot.serviced ?? lot.built ?? 0);
    lot.condition = Math.max(0, 100 - age * 67 / serviceInterval);
  }
  reviewFinances(world, reserve);
  advanceAcademy(world, reserve, record);
  manageCrises(world,record);
  if (world.day % 7 === 0) {
    reviewComplaints(world,record);
    reviewWards(world, record);
  }
  councilMeeting(world);
  hireWorkshopMentor(world);
  evolveFrontier(world, capacity(world), reserve, record);
  tendFarms(world, reserve, record);
  for (const farm of world.economy.farms) if (!farm.grazingStrip) {
    farm.move = nearestPasture(world, farm);
    farm.grazingStrip = true;
  }
  investSurplus(world, reserve);
  advanceLearning(world, adults.filter(p=>p.intent==='work' || p.intent==='research'), reserve, record);
  planConcert(world, mainResidents, reserve, workers('musician'));
  assignHomes(world);
  world.portCall = bookPortCall(world);
  planDelivery(world, reserve);
  planCraftExport(world);
  // Pay families only from cash left after contracts, a week's upkeep and the next street and house.
  let familySupport = 0;
  if (world.day % 7 === 0) {
    const available = world.treasury - operatingCosts(world) * 7 - 58 - BUILDINGS.house.cost
      - (world.economy.delivery?.price ?? 0) - (world.portCall?.kind === 'import' ? world.portCall.coins : 0);
    const residents = new Map(world.citizens.map(person => [person.id, person]));
    const carers = world.citizens.filter(person => world.day - person.born < years(16))
      .map(child => residents.get(child.parent) ?? residents.get(child.otherParent)).filter(Boolean);
    const allowance = Math.max(0, Math.min(14, Math.floor(available / Math.max(1, carers.length))));
    for (const carer of carers) carer.savings = (carer.savings ?? 0) + allowance;
    familySupport = allowance * carers.length;
    world.treasury -= familySupport;
    world.housing.lastSupport = { day: world.day, children: allowance ? carers.length : 0, coins: familySupport };
  }
  if (world.lostSecrets.length && world.day%30===0 && world.economy.trust.some(t=>t>=3)) {
    const master=adults.find(p=>p.intent==='work' && p.skills?.masonry>50);
    if(master) { const secret=world.lostSecrets.shift(); master.knownSecrets.push(secret); record(world,'lineage',master.name+' перенял у караванных мастеров забытый приём «'+secret+'».'); }
  }
  const taxIncome = settleProfitTax(world);
  const income = localTrade + taxIncome + venueFees + Math.max(0, tradePayment) + craftPayment + world.housing.materialRevenue + world.economy.livestockIncome;
  world.budget = { income, venueFees, marketLevy: world.economy.marketLevy, expenses: opening + income - world.treasury, delivery: deliveryPayment, reserve: Math.ceil(operatingCosts(world) * 1.5) };
  recordAnnualFinance(world,world.day,income,world.budget.expenses,world.economy.dailyCraftProfit??0);
}

export function advanceWorld(world, now, maxDays = 180) {
  migrateResidentNames(world);
  for(const event of world.events ?? []) if(event.text.includes('«undefined»'))event.text=event.text.replaceAll('«undefined»','«Городские дворы»');
  prepareCemetery(world);
  prepareCityLife(world);
  world.economy.profitTax ??= { rate: 0.10, next: world.day + 30, housing: { net: 0, due: 0 }, workshops: { net: 0, due: 0 } };
  prepareLearning(world);
  prepareExtraction(world);
  world.housing ??= { capital: 132, arrivals: 0, materialRevenue: 0 };
  world.materials ??= 40;
  while (world.lots.length < LOTS.length) world.lots.push(null);
  const targetDay = Math.floor(Math.max(0, now - world.epoch) / DAY_MS);
  const until = Math.min(targetDay, world.day + maxDays);
  while (world.day < until) {
    world.day++;
    world.streetWells ??= [];
    for (let i = LOTS.length; i < world.lots.length; i++) {
      const lot = world.lots[i];
      if (lot?.kind !== 'well' || lot.status !== 'ready' || world.project?.lot === i || world.economy.meeting?.lot === i) continue;
      world.streetWells.push({ ...lot, ...wellPocket(world, i) });
      world.lots[i] = null;
    }
    prepareAgents(world);
    simulateDay(world);
    prepareAgents(world);
  }
  if (!world.addressesAssigned) {
    assignHomes(world);
    world.addressesAssigned = true;
  }
  return world;
}

export function publicWorld(world, now) {
  const townResidents = world.citizens.filter((person) => person.outpost === undefined);
  const places = capacity(world);
  return {
    name: CITY_NAME, epoch: world.epoch, now: Math.min(now, world.epoch + (world.day + 1) * DAY_MS - 1),
    day: world.day, treasury: Math.floor(world.treasury), grain: Math.floor(world.grain),
    population: townResidents.length,
    shortage: world.shortage, discoveries: world.discoveries,
    materials: Math.floor(world.materials ?? 40), budget: world.budget, departmentBudgets:world.departmentBudgets, mentor: world.mentor, economy: publicCityLife(world),
    portCall: world.portCall ?? { day: world.day, kind: 'service' },
    events: eventChronicle(world),
    councilDecision: world.governance?.decision, wards:world.wards ?? [],
    administration:{delegated:(world.wards ?? []).reduce((n,w)=>n+w.residents,0),direct:Math.max(0,townResidents.length-(world.wards ?? []).reduce((n,w)=>n+w.residents,0)),residents:townResidents.length},
    exploration:world.exploration, crisisManager:world.crisisManager, divineCouncil:publicCouncil(world.divineCouncil), councilOrders:world.councilOrders ?? [],
    council: (world.council || COUNCIL).map((official) => ({ ...official, name: displayName(official.name) })),
    lots: world.lots, streetWells: world.streetWells ?? [], districts: world.districts, project: world.project,
    housing: { capacity: places, vacant: Math.max(0, places - townResidents.length),
      reserve: housingReserve(places), arrivals: world.housing?.arrivals ?? 0, lastSupport: world.housing?.lastSupport },
    learning: publicLearning(world),
    paths:Object.values(world.trails ?? {}).filter(t=>t.segments?.length).flatMap(t=>t.segments.map(segment=>({segment,paved:!!t.paved}))),
    reliefEvents:world.reliefEvents, reliefShelters:world.reliefShelters ?? [], education: world.education, educationGroups:world.educationGroups ?? [], riverBridge:world.riverBridge, councilHall:world.councilHall, cemetery:publicCemetery(world), care:world.care, petitions:world.petitions,
    citizens: [...townResidents, ...world.citizens.filter(({ outpost }) => outpost !== undefined)]
      .map(({ id, name, sex, born, role, district, tradition, apprenticeship, home, outpost, partner, parent, classLot, intent, generation, mentorId, needs, journey, extractionJob, expedition }) => ({
      id, name, born, district, tradition, home, outpost, partner, parent, apprentice: Boolean(apprenticeship && !apprenticeship.completed),
      journey, extractionJob, expedition, intent, generation, mentorId, needs, sex: sex ?? residentSex(id), classLot, trade: apprenticeship?.trade, role: world.day - born >= years(16) ? role : 'child'
    }))
  };
}

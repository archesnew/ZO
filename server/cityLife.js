import { farmFieldAt } from '../src/world/farmland.js';
import { tributaryAt } from './riverExpansion.js';
import { DAYS_PER_YEAR } from '../src/world/calendar.js';
import { methodGain } from './learning.js';
import { workingMethod } from './methods.js';
import { CRAFTS, plotAt, OUTPOSTS, pastureAt } from '../src/world/catalog.js';
import { foundingRoads, foundingDoors } from '../src/world/foundingMap.js';
import { cemeteryContains } from './cemetery.js';

function farmExpansionClear(world, {x,z}, ownFarm, ownIndex) {
  // The historic centre also contains permanent decorative buildings that do
  // not occupy lots. Keep farmland outside their full rendered footprint.
  if(Math.hypot(x,z)<40 || foundingDoors.some(p=>Math.abs(p.x-x)<6&&Math.abs(p.z-z)<5))return false;
  if(world.councilHall && Math.abs(world.councilHall.x-x)<9&&Math.abs(world.councilHall.z-z)<8)return false;
  if((world.streetWells??[]).some(p=>Math.abs(p.x-x)<5&&Math.abs(p.z-z)<4))return false;
  if(Math.abs(x+10.8-Math.sin(z*.12)*2.4)<8 || Math.abs(z-tributaryAt(x))<9)return false;
  if(world.economy.farms.some(f=>Array.from({length:f.fields??1},(_,i)=>({p:farmFieldAt(f,i),i})).some(({p,i})=>!(f===ownFarm&&i===ownIndex)&&Math.abs(p.x-x)<7&&Math.abs(p.z-z)<5.8)))return false;
  if(world.districts?.some(b=>b&&x>b.x-6&&x<b.x+15&&Math.abs(z-b.z)<5.6))return false;
  if(OUTPOSTS.some(p=>Math.abs(p.x-x)<6&&Math.abs(p.z-z)<6))return false;
  if(world.economy.farms.some(f=>{const p=pastureAt(f.site,f.move);return Math.abs(p.x-x)<5&&Math.abs(p.z-z)<4.3;}))return false;
  if(world.exploration?.features?.some(p=>Math.hypot(p.x-x,p.z-z)<(p.radius??4)+5))return false;
  if (cemeteryContains(world,{x,z},6)) return false;
  if (world.lots.some((lot,i)=>{
    if (!lot) return false;
    const p=plotAt(i,world.districts);
    return Math.abs(p.x-x)<5.5 && Math.abs(p.z-z)<5;
  })) return false;
  if (world.economy.extraction?.deposits.some(p=>Math.abs(p.x-x)<6 && Math.abs(p.z-z)<5)) return false;
  return foundingRoads.every(road=>road.slice(1).every(([bx,bz],i)=>{
    const [ax,az]=road[i],dx=bx-ax,dz=bz-az;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
    return Math.hypot(x-ax-t*dx,z-az-t*dz)>4;
  }));
}

export function findFarmParcel(world,farm){
  const origin=OUTPOSTS[farm.site],candidates=[];
  const radius=8+Math.ceil(Math.sqrt((farm.fields??1)*2));
  for(let dx=-radius;dx<=radius;dx++)for(let dz=-radius;dz<=radius;dz++){
    const p={x:origin.x+dx*7,z:origin.z-2+dz*6};
    if(farmExpansionClear(world,p))candidates.push(p);
  }
  return candidates.sort((a,b)=>Math.hypot(a.x-origin.x,a.z-origin.z)-Math.hypot(b.x-origin.x,b.z-origin.z))[0];
}

export function repairFarmParcels(world,record){
  // Recheck only after the layout changes; parcel geometry is otherwise
  // identical every day, even though crops and livestock keep changing.
  const layoutKey=()=>JSON.stringify([
    world.lots.map(l=>l?l.kind:null),world.districts,world.streetWells?.map(w=>[w.x,w.z]),
    world.councilHall&&[world.councilHall.x,world.councilHall.z],world.cemetery?.grounds,
    world.economy.extraction?.deposits?.map(d=>[d.x,d.z]),world.exploration?.features,
    world.economy.farms.map(f=>[f.site,f.fields,f.move,f.parcels])
  ]);
  if(world.farmLayoutChecked===layoutKey())return;
  for(const farm of world.economy.farms){
    farm.parcels=Array.from({length:farm.fields??1},(_,i)=>farmFieldAt(farm,i));
    let moved=0;
    for(let i=0;i<farm.parcels.length;i++){
      if(farmExpansionClear(world,farm.parcels[i],farm,i))continue;
      const place=findFarmParcel(world,farm);
      if(!place)continue;
      farm.parcels[i]=place;moved++;
    }
    if(moved)record(world,'steward','В хозяйстве «'+OUTPOSTS[farm.site].name+'» перенесли '+moved+' участков с занятых мест за пределы застройки и дорог.');
  }
  world.farmLayoutChecked=layoutKey();
}

export const DISTRICTS = ['Западный берег', 'Базар', 'Южный тракт', 'Восточный квартал'];
export const neighbors = [
  { name: 'Караагач', resource: 'wood', goods: 'древесину', price: 1.1, output: 5, orders: { pottery: 14, glaze: 8, tools: 22 } },
  { name: 'Акташ', resource: 'clay', goods: 'глину', price: 0.8, output: 7, orders: { pottery: 5, glaze: 10, tools: 24 } },
  { name: 'Бакыртау', resource: 'metal', goods: 'металл', price: 1.4, output: 3.5, orders: { pottery: 24, glaze: 14, tools: 6 } }
];
const traditions = ['Огонь у колодца', 'Песни речников', 'Гостевой стол'];
const names = { wood: 'древесину', clay: 'глину', metal: 'металл',stone:'камень',ore:'железную руду' };

export function prepareCityLife(world) {
  world.economy ??= {
    stock: { wood: 36, clay: 46, metal: 20, goods: 0 },
    trust: neighbors.map(() => 0), delivery: null, meeting: null, river: 0.7
  };
  world.economy.outposts ??= [];
  world.economy.farms ??= [];
  world.economy.crafts ??= { skills: {}, stock: { pottery: 0, glaze: 0, tools: 0 } };
  world.economy.neighborSupply ??= neighbors.map(({ output }) => output * 8);
  world.economy.neighborDemand ??= neighbors.map(({ orders }) => ({ ...orders }));
  world.economy.reputation ??= neighbors.map(() => 0);
  world.economy.towns ??= neighbors.map((_, i) => ({ population: 80 + i * 16, houses: 22 + i * 4, coins: 100, workshops: 1 }));
  if (!world.economy.renamed) {
    const rename = text => text.replaceAll('Лесной Брод', 'Караагач').replaceAll('Каменная Гряда', 'Акташ')
      .replaceAll('Медный Холм', 'Бакыртау').replaceAll('Сухой Брод', 'Акбулак').replaceAll('Дальние Сады', 'Гульбакча')
      .replaceAll('Лесного Брода', 'Караагача').replaceAll('Каменной Гряды', 'Акташа').replaceAll('Медного Холма', 'Бакыртау');
    for (const event of world.events) event.text = rename(event.text);
    const { concert, crafts } = world.economy;
    if (concert) concert.performer = rename(concert.performer);
    if (crafts.shipment) crafts.shipment.to = rename(crafts.shipment.to);
    world.economy.renamed = true;
  }
}

export function evolveFrontier(world, housing, reserve, record) {
  const economy = world.economy;
  const population = world.citizens.filter((person) => person.outpost === undefined);
  const next = economy.outposts.length;
  if (!world.shortage && next < OUTPOSTS.length && population.length >= housing * 0.87
    && world.day >= (next + 1) * 120 && world.day % 31 === 0 && world.treasury >= reserve * 2 + 54
    && world.materials >= 12) {
    const officials = new Set(world.council?.map(({ personId }) => personId));
    const founders = population.filter((person) => (person.role === 'grower' || person.role === 'artisan')
      && world.day - person.born >= 16 * DAYS_PER_YEAR && !officials.has(person.id))
      .filter((person) => (world.day * 17 + person.id * 23) % 19 < 5)
      .sort((a, b) => (a.id * 29 + world.day) % 101 - (b.id * 29 + world.day) % 101)
      .slice(0, 5);
    const familyIds = new Set(founders.flatMap((person) => [person.id, person.partner].filter(Boolean)));
    const settlers = population.filter((resident) => familyIds.has(resident.id)
      || ((familyIds.has(resident.parent) || familyIds.has(resident.otherParent)) && world.day - resident.born < 16 * DAYS_PER_YEAR));
    if (founders.length === 5 && settlers.length <= 16) {
      for (const resident of settlers) {
        resident.outpost = next;
        delete resident.home;
      }
      world.treasury -= 54;
      world.materials -= 12;
      economy.outposts.push({ site: next, founded: world.day, grain: 14, homes: Math.ceil(settlers.length / 4) });
      record(world, 'steward', 'Семьи выехали к тракту. На основание деревни «' + OUTPOSTS[next].name + '» выдали 54 монеты и 12 мер материалов.');
    }
  }
  for (const outpost of economy.outposts) {
    const residents = world.citizens.filter((person) => person.outpost === outpost.site);
    outpost.homes = Math.max(outpost.homes, Math.ceil(residents.length / 4));
    const growers = residents.filter((person) => person.role === 'grower' && world.day - person.born >= 16 * DAYS_PER_YEAR).length;
    const farm = economy.farms.find(({ site }) => site === outpost.site);
    const ration = residents.length * 0.23;
    const farmRations = Math.min(farm?.grain ?? 0, Math.max(0, ration - growers * 0.9 - outpost.grain));
    if (farm) farm.grain -= farmRations;
    outpost.grain = Math.max(0, Math.min(100, outpost.grain + growers * 0.9 + farmRations));
    const age = world.day - outpost.founded;
    const homes = Math.min(Math.ceil(residents.length / 3), Math.floor(age / 4));
    if (homes > outpost.homes && outpost.grain > 3) {
      outpost.homes++;
      record(world, 'scribe', 'В деревне «' + OUTPOSTS[outpost.site].name + '» закончили новый жилой дом.');
    }
  }

  advanceFestivals(world, reserve, record);
}

const celebrations = [
  ['Праздник первого света', 'keeper', 0], ['Ночь семи струн', 'musician', 1],
  ['Праздник двух рек', 'trader', 1], ['Ночь гончарных огней', 'artisan', 0],
  ['Пир первого снопа', 'grower', 2], ['Ночь открытых дворов', 'mason', 2],
  ['Праздник хлебных печей', 'miller', 2], ['Шествие фонарей', 'watch', 0]
];

function advanceFestivals(world, reserve, record) {
  const economy = world.economy;
  const year = Math.floor(world.day / DAYS_PER_YEAR);
  if (economy.holidays?.year !== year) {
    const votes = celebrations.map(() => 0);
    for (const person of world.citizens) {
      const seed = person.id * 17 + year * 53 + world.epoch % 100003;
      const scores = celebrations.map(([, role, tradition], i) => {
        const noise = Math.sin(seed * 3.71 + i * 18.97) * 43758.54;
        return noise - Math.floor(noise) + Number(role === person.role) * 0.48 + Number(tradition === person.tradition) * 0.32;
      });
      votes[scores.indexOf(Math.max(...scores))]++;
    }
    const ranked = votes.map((votes, i) => ({ name: celebrations[i][0], votes })).sort((a,b) => b.votes - a.votes);
    const count = ranked[3].votes >= world.citizens.length * 0.10 ? 4 : 3;
    const dates = ranked.slice(0, count).map((entry, i) => ({ ...entry,
      celebration: year * DAYS_PER_YEAR + Math.floor((i + 0.55) * DAYS_PER_YEAR / count) + entry.votes % 13 }));
    economy.holidays = { year, dates };
  }
  if (economy.festival && world.day >= economy.festival.end) economy.festival = null;
  const next = economy.holidays.dates.find(({ celebration }) => world.day >= celebration - 3 && world.day <= celebration);
  if (next && !economy.festival) {
    const cost = !world.shortage && world.treasury >= reserve + 32 ? 32 : 0;
    world.treasury -= cost;
    economy.festival = { ...next, start: next.celebration - 3, end: next.celebration + 1, cost };
    record(world, 'steward', 'Жители готовят «' + next.name + '». На улицах развешивают фонари.' + (cost ? ' Совет выделил 32 монеты.' : ''));
  }
  if (economy.festival?.celebration === world.day) record(world, 'scribe', 'Алтынсу встретил рассвет на улицах после праздника «'
    + (economy.festival.name ?? 'Праздник первого света') + '».');
}

const cropSeasons = [
  { sow: 20, harvest: 104, crop: 'Ячмень' },
  { sow: 127, harvest: 240, crop: 'Просо' }
];

export function buyFarmGrain(world, storage, reserve, record) {
  if (world.day % 7 !== 3 && world.grain > storage * 0.55) return;
  for (const farm of world.economy.farms) {
    const residents = world.citizens.filter(({ outpost }) => outpost === farm.site).length;
    const homeReserve = residents * 6 + Math.ceil(farm.sheep * 11);
    const quantity = Math.floor(Math.min(45, farm.grain - homeReserve, storage - world.grain));
    if (quantity < 15) continue;
    const cost = Math.ceil(quantity / 4);
    if (world.treasury < reserve + cost) continue;
    world.treasury -= cost;
    world.grain += quantity;
    farm.grain -= quantity;
    record(world, 'keeper', 'Город принял ' + quantity + ' мер зерна с хозяйства «' + OUTPOSTS[farm.site].name + '». Заплатили ' + cost + ' монет.');
  }
}

export function tendFarms(world, reserve, record) {
  const { farms, outposts } = world.economy;
  repairFarmParcels(world,record);
  world.economy.livestockIncome = 0;
  const site = farms.length;
  const growers = world.citizens.filter(person => person.role === 'grower' && person.intent==='work' && world.day - person.born >= 16 * DAYS_PER_YEAR).length;
  const canOpen = site === 0 ? world.day >= 20 : outposts.some((village) => village.site === site)
    || (farms[site - 1].harvested && growers >= site * 8 && world.citizens.length >= site * 180);
  if (site < OUTPOSTS.length && canOpen && world.day % 7 === 0 && !world.shortage
    && world.treasury >= reserve + 36 && world.materials >= 8) {
    world.treasury -= 36;
    world.materials -= 8;
    farms.push({ site, grain: 0, sheep: 0, opened: world.day, planted: null });
    record(world, 'steward', 'У урочища «' + OUTPOSTS[site].name + '» разбили поле. Из казны выделили 36 монет и 8 мер материалов.');
  }

  const yearDay = world.day % DAYS_PER_YEAR;
  const season = cropSeasons.find(({ sow, harvest }) => yearDay >= sow && yearDay <= harvest);
  for (const farm of farms) {
    const name = OUTPOSTS[farm.site].name;
    farm.fields ??= 1;
    farm.hay ??= 0;
    farm.goats ??= 0;
    farm.cattle ??= 0;
    const needsLand=world.citizens.length*.56*365>farms.reduce((sum,f)=>sum+(f.fields??1)*300,0) || world.farmDevelopmentUntil>=world.day;
    const parcel=needsLand && !farm.planted && world.day%7===farm.site%7 && world.materials>=8 && world.treasury>=reserve+55 ? findFarmParcel(world,farm) : null;
    farm.expansion={demand:needsLand,workers:growers>=farms.reduce((n,f)=>n+(f.fields??1)*3,0)+3,land:!!parcel};
    if (farm.harvested && parcel && needsLand
      && farm.expansion.workers && world.day - (farm.expanded ?? farm.opened) >= 30
      && !farm.planted && !world.shortage && world.treasury >= reserve + 55 && world.materials >= 8) {
      world.treasury -= 55;
      world.materials -= 8;
      farm.parcels=Array.from({length:farm.fields},(_,i)=>farmFieldAt(farm,i));
      farm.parcels.push(parcel);
      farm.fields++;
      farm.expanded = world.day;
      record(world, 'steward', 'В хозяйстве «' + name + '» распахали ещё одно поле и отвели луг под выпас. Совет выделил 55 монет и 8 мер материалов.');
    }
    if (season && yearDay <= season.sow + 14 && !farm.planted && world.day >= farm.opened + 3
      && !world.shortage && world.treasury >= reserve + 7 * farm.fields) {
      world.treasury -= 7 * farm.fields;
      farm.planted = { day: world.day, ripe: world.day + season.harvest - yearDay, crop: season.crop };
      record(world, 'keeper', 'Засеяли поле у урочища «' + name + '». Культура · ' + season.crop.toLowerCase() + '. На семена ушло ' + 7 * farm.fields + ' монет.');
    }
    const crews = Array.from({length:farm.fields},(_,i)=>'field'+farm.site+'-'+i);
    const laborByField = new Map(crews.map(id=>[id,0]));
    for (const person of world.citizens) {
      const id = person.journey?.work?.id;
      if (person.intent==='work' && laborByField.has(id)) laborByField.set(id,laborByField.get(id)+1-person.journey.time);
    }
    // Three effective workers cover the usual field work; additional hands
    // still help, but increasingly compete for the same tasks and space.
    const labor = [...laborByField.values()].reduce((sum,n)=>sum+Math.min(1,n/3)+(n>3?.3*(1-Math.exp(-(n-3)/4)):0),0)/farm.fields;
    if (farm.planted && farm.planted.ripe<=world.day && labor>0) {
      const harvest = labor*(110 + (farm.channels ? 65 : 0) + (world.day * 17 + farm.site * 9) % 36);
      const stored = Math.min(280 * farm.fields - farm.grain, Math.floor(harvest * farm.fields * (1 + 0.08 * methodGain(world, 'seed'))));
      farm.grain += stored;
      const year=Math.floor(world.day/DAYS_PER_YEAR);
      farm.harvestHistory??=[];
      let yearly=farm.harvestHistory.find(h=>h.year===year);
      if(!yearly){yearly={year,grain:0,fieldHarvests:0};farm.harvestHistory.unshift(yearly);farm.harvestHistory=farm.harvestHistory.slice(0,5);}
      yearly.grain+=stored;yearly.fieldHarvests+=farm.fields;
      farm.harvested = world.day;
      farm.planted = null;
      record(world, 'keeper', 'У урочища «' + name + '» убрали поле. В амбаре прибавилось ' + Math.floor(stored) + ' мер зерна.');
    }
    const winter = yearDay < 20 || yearDay >= 300;
    if (!winter) farm.hay = Math.min(farm.fields * 230, farm.hay + farm.fields * (1.7 + 0.2 * methodGain(world, 'fodder') - (world.economy.weather?.drought ?? 0)));
    if (!winter && !world.shortage && world.day % 31 === farm.site && farm.harvested && growers >= 6) {
      const kind = !farm.goats ? 'goats' : !farm.cattle && farm.fields >= 2 ? 'cattle' : null;
      const cost = kind === 'cattle' ? 64 : 28;
      if (kind && farm.hay > 35 && world.treasury >= reserve * 3 + cost) {
        world.treasury -= cost;
        farm[kind] += kind === 'cattle' ? 2 : 3;
        record(world, 'keeper', 'Для хозяйства «' + name + '» приобрели ' + (kind === 'cattle' ? 'пару голов крупного скота' : 'трёх коз') + '. Из казны выделили ' + cost + ' монет.');
      }
    }
    if (farm.sheep === 0 && world.day >= farm.opened + 14 && !winter && !world.shortage
      && farm.grain >= 20 && world.treasury >= reserve + 18) {
      farm.sheep = 5;
      world.treasury -= 18;
      record(world, 'steward', 'Для хозяйства «' + name + '» купили пять овец за 18 монет.');
    }
    if (winter) {
      const ration = farm.sheep * 0.09 + farm.goats * 0.07 + farm.cattle * 0.25;
      const hay = Math.min(ration, farm.hay);
      farm.hay -= hay;
      const unfed = ration - hay > farm.grain + 0.00001;
      farm.grain = Math.max(0, farm.grain - (ration - hay));
      if (unfed && world.day % 7 === 0) {
        const kind = ['sheep', 'goats', 'cattle'].sort((a,b) => farm[b] - farm[a])[0];
        if (farm[kind]) farm[kind]--;
      }
    }
    if (yearDay === 65 && farm.sheep >= 2 && farm.hay + farm.grain > farm.sheep * 2) {
      const lambs = Math.min(Math.floor((farm.hay+farm.grain-farm.sheep*2)/2), Math.ceil(farm.sheep * 0.35));
      if (lambs > 0) {
        farm.sheep += lambs;
        record(world, 'scribe', 'На пастбище «' + name + '» впервые за весну вывели ягнят. Стадо пополнилось на ' + lambs + '.');
      }
    }
    if (yearDay === 82 && farm.goats >= 2 && farm.hay > 12) farm.goats += Math.min(Math.ceil(farm.goats / 3),Math.floor(farm.hay/12));
    if (yearDay === 106 && farm.cattle >= 2 && farm.hay > 25) farm.cattle += Math.min(Math.ceil(farm.cattle / 4),Math.floor(farm.hay/25));
    if (yearDay === 245 && !world.shortage) {
      let meat = 0;
      let hides = 0;
      for (const [kind, breeding, portions] of [['sheep', 5, 8], ['goats', 3, 6], ['cattle', 2, 24]]) {
        const sold = Math.min(Math.ceil(farm[kind] / 6), Math.max(0, farm[kind] - breeding - 1));
        farm[kind] -= sold;
        meat += sold * portions;
        hides += sold;
      }
      if (hides) {
        const receipts = meat + hides * 3;
        farm.sale = { day: world.day, meat, hides, receipts };
        world.economy.meat=(world.economy.meat ?? 0)+meat;
        world.economy.livestockIncome += receipts;
        world.treasury += receipts;
        record(world, 'keeper', 'Хозяйство «' + name + '» продало на базаре мясо (' + meat + ' порций) и шкуры (' + hides + ' шт.). Выручка — ' + receipts + ' монет.');
      }
    }

  }
}

export function startCityDay(world, record) {
  const economy = world.economy;
  let payment = 0;
  if (economy.delivery?.day === world.day - 1) {
    const { neighbor, quantity, price, via } = economy.delivery;
    const seller = neighbors[neighbor];
    const prices = economy.inputPrices ??= {};
    prices[seller.resource] = ((prices[seller.resource] ?? seller.price) * economy.stock[seller.resource] + price)
      / (economy.stock[seller.resource] + quantity);
    economy.stock[seller.resource] += quantity;
    if (economy.councilSupplyUntil >= world.day) economy.lastCouncilDelivery=world.day;
    economy.neighborSupply[neighbor] = Math.max(0, economy.neighborSupply[neighbor] - quantity);
    economy.trust[neighbor] = Math.min(12, economy.trust[neighbor] + 1);
    if (world.housing.rumor && !world.shortage) economy.reputation[neighbor] = Math.min(12, economy.reputation[neighbor] + 1);
    payment = price;
    economy.towns[neighbor].coins += price;
    world.treasury -= payment;
    record(world, 'keeper', seller.name + ' доставил ' + names[seller.resource]
      + (via === 'river' ? ' в речной порт.' : ' в караванный двор.') + ' Оплачено ' + price + ' монет.', world.day - 1);
  }
  const yearPhase = (world.day % DAYS_PER_YEAR) / DAYS_PER_YEAR;
  const year = Math.floor(world.day / DAYS_PER_YEAR);
  const weatherSeed = Math.sin((world.epoch % 63031 + year * 19) * 8.31) * 5637;
  const dryYear = weatherSeed - Math.floor(weatherSeed) < 0.26;
  const drought = dryYear && yearPhase > 0.32 && yearPhase < 0.72
    ? Math.sin((yearPhase - 0.32) / 0.4 * Math.PI) : 0;
  const wasDry = economy.weather?.drought > 0.55;
  economy.weather = { drought };
  if (!wasDry && drought > 0.55) {
    record(world, 'keeper', 'Началась засуха. Река мелеет, а полям и складам потребуется больше внимания.');
  }
  economy.river = Math.max(0.27, 0.63 + 0.26 * Math.cos((yearPhase - 0.28) * Math.PI * 2)
    + 0.045 * Math.sin(Math.floor(world.day / 19) * 2.13) - drought * 0.24);
  for (const [index, { output, orders }] of neighbors.entries()) {
    const town = economy.towns[index];
    town.coins += town.population * 0.012;
    const order = economy.crafts.shipment;
    const spendable = town.coins - (order?.neighbor === index && order.day === world.day - 1 ? order.proceeds : 0);
    if (world.day % 30 === index && drought < 0.5) {
      if (town.population >= town.houses * 4 && spendable >= 95) {
        town.coins -= 55;
        town.houses++;
      } else if (economy.neighborSupply[index] < output * 5 && spendable >= 160) {
        town.coins -= 90;
        town.workshops++;
      }
      if (town.population < town.houses * 4) town.population++;
    }
    economy.neighborSupply[index] = Math.min(output * 12,
      economy.neighborSupply[index] + output * (1 + Math.log2(town.workshops) / 3) * (1 - drought * (index === 0 ? 0.44 : 0.18)));
    for (const id of Object.keys(orders)) {
      const current = economy.neighborDemand[index];
      current[id] = Math.min(orders[id], (current[id] ?? orders[id]) + orders[id] / 18);
    }
  }
  return payment;
}

// A maker compares small batches against their own working recipe. Heat costs fuel,
// and the useful firing range depends on the material and the maker's experience.
function chooseTechnique(world, maker, id, raw, input) {
  if (!maker || (maker.id % 7 !== 0 && !maker.techniques?.[id])) return { fuel: 0.28, quality: 1 };
  const book = maker.techniques ??= {};
  const known = book[id] ?? { heat: 1, trials: 0 };
  const seed = (world.epoch % 997 + maker.id * 73 + world.day * 17 + id.length * 11);
  const trial = known.trials < 4 || seed % 5 === 0;
  const heat = trial ? Math.max(0.55, Math.min(1.6, known.heat + Math.sin(seed) * 0.24)) : known.heat;
  const ideal = (raw === 'metal' ? 1.42 : id === 'glaze' ? 1.25 : 0.94) - (maker.skill ?? 0) * 0.08;
  const qualityAt = setting => Math.max(0.7, 1.22 - 1.5 * (setting - ideal) ** 2);
  const valueAt = setting => qualityAt(setting) / (input + 0.28 * setting);
  return { fuel: 0.28 * heat, quality: qualityAt(heat), note: {
    heat: valueAt(heat) > valueAt(known.heat) ? heat : known.heat, trials: known.trials + Number(trial)
  } };
}

export function produceGoods(world, artisans, workshops, record) {
  const { stock } = world.economy;
  const batches = Math.min(1 + workshops, artisans / 6, stock.wood / 2, stock.clay / 3,
    Math.max(0, (world.materialCapacity - world.materials) / 2));
  stock.wood -= batches * 2;
  stock.clay -= batches * 3;
  world.materials = Math.min(world.materialCapacity, world.materials + batches * (world.discoveries.includes('brick') ? 2.7 : 2));

  const crafts = world.economy.crafts;
  const production=world.economy.production={day:world.day,workshops,artisans:+artisans.toFixed(1),materials:batches*(world.discoveries.includes('brick')?2.7:2),goods:{},shortages:[]};
  const training = world.citizens.filter(({ role, apprenticeship, outpost }) => outpost === undefined
    && role === 'artisan' && apprenticeship?.completed).length;
  const unlock = (id, eligible, description) => {
    if (crafts.skills[id] || !eligible) return;
    crafts.skills[id] = world.day;
    record(world, 'scribe', description + ' На базаре появится товар «' + CRAFTS[id].name + '».');
  };
  if (workshops && artisans) {
    unlock('pottery', true, 'Ремесленники начали обжигать посуду в общей печи.');
    unlock('glaze', world.discoveries.includes('glaze') && (world.mentor || training > 0
      || world.learning.methods.building.shared >= 2), 'Мастера освоили глазурь и показали ученикам, как покрывать ею посуду.');
    unlock('tools', world.discoveries.includes('brick') && (training > 0 || world.learning.methods.building.shared >= 3),
      'В мастерских освоили ковку инструментов.');
  }
  const effort = workshops && artisans ? Math.min(workshops * 2, artisans / 3) * (world.mentor ? 1.25 : 1) : 0;
  const makers = world.citizens.filter(p => p.role === 'artisan' && p.intent==='work' && p.outpost === undefined && world.day - p.born >= 16 * DAYS_PER_YEAR);
  crafts.quality ??= {};
  crafts.unitCost ??= {};
  crafts.cash ??= 0;
  const recipes = [['pottery', 'clay', 0.65], ['glaze', 'clay', 0.9], ['tools', 'metal', 0.75]];
  let localReceipts = 0;
  for (const [index, [id, raw, input]] of recipes.entries()) {
    if (!crafts.skills[id]) continue;
    const capacity = 36 + 8 * workshops;
    const maker = makers.length && makers[(index + Math.floor(world.day / 7)) % makers.length];
    const technique = chooseTechnique(world, maker, id, raw, input);
    if (raw === 'clay') technique.fuel *= 1 - 0.10 * methodGain(world, 'kiln');
    const output = Math.min(effort, (raw==='metal'?Math.max(0,stock[raw]-8):stock[raw]) / input, stock.wood / technique.fuel, Math.max(0, capacity - crafts.stock[id]));
    production.goods[id]=output;
    if (effort>0 && output<Math.min(effort,Math.max(0,capacity-crafts.stock[id]))*.5) {
      if (stock[raw]<input*effort) production.shortages.push(raw);
      if (stock.wood<technique.fuel*effort) production.shortages.push('wood');
    }
    stock[raw] -= output * input;
    stock.wood -= output * technique.fuel;
    if (maker && output > 0) {
      maker.practice ??= {};
      const previous = maker.practice[id] ?? 0;
      maker.practice[id] = previous + output;
      if (technique.note) { maker.techniques[id] = technique.note; if (!maker.knownSecrets.includes(id)) maker.knownSecrets.push(id); }
      const grade = (1 + Math.min(0.5, previous / 120)) * technique.quality * (.85+(maker?.needs?.inspiration ?? 75)/500);
      crafts.quality[id] = ((crafts.quality[id] ?? 1) * crafts.stock[id] + grade * output) / (crafts.stock[id] + output);
    }
    const prices = world.economy.inputPrices;
    const rawPrice = prices?.[raw] ?? (raw === 'metal' ? 1.4 : 0.8);
    const batchCost = input * rawPrice + technique.fuel * (prices?.wood ?? 1.1);
    const previousCost = crafts.unitCost[id] ?? batchCost;
    crafts.unitCost[id] = output > 0 ? (previousCost * crafts.stock[id] + batchCost * output) / (crafts.stock[id] + output) : previousCost;
    crafts.stock[id] += output;
    const sold = Math.min(Math.max(0, crafts.stock[id] - 3), world.citizens.length / (id === 'pottery' ? 90 : 170));
    crafts.stock[id] -= sold;
    const gross = sold * CRAFTS[id].price * (crafts.quality[id] ?? 1);
    const levy = gross * 0.22;
    const inputs = sold * crafts.unitCost[id];
    const profit = gross - levy - inputs;
    world.economy.dailyCraftProfit=(world.economy.dailyCraftProfit??0)+profit;
    localReceipts += levy;
    world.economy.inputReceipts += inputs;
    crafts.cash += profit;
    world.economy.profitTax.workshops.net += profit;
  }
  const remaining = Math.min(stock.goods, world.citizens.length / 38);
  stock.goods -= remaining;
  world.economy.marketLevy = localReceipts;
  production.shortages=[...new Set(production.shortages)];
  return localReceipts + remaining * 1.5;
}

export function planCraftExport(world) {
  const { crafts, river, trust, neighborDemand } = world.economy;
  crafts.shipment = null;
  if (world.day % (world.economy.seekRevenueUntil>=world.day ? 1 : world.economy.finance?.conserving ? 3 : 5) !== (world.economy.seekRevenueUntil>=world.day ? 0 : 1) || world.portCall?.kind === 'import') return;
  const via = river >= 0.52 ? 'river' : 'land';
  if (via === 'land' && !world.lots.some((lot) => lot?.kind === 'caravanserai' && lot.status === 'ready')) return;
  const reserve = world.economy.finance?.conserving ? 5 : 10;
  const bids = neighbors.flatMap(({ name }, index) => {
    if (!trust[index]) return [];
    const orders = Object.keys(CRAFTS).map((id) => ({
      id, count: Math.floor(Math.min(12 * (1 + workingMethod(world, 'trade').output) + 3 * methodGain(world, via === 'river' ? 'holds' : 'packing'), crafts.stock[id] - reserve, neighborDemand[index][id]))
    })).filter(({ count }) => count >= 4);
    if (!orders.length) return [];
    const proceeds = Math.floor(orders.reduce((sum, { id, count }) => sum + CRAFTS[id].price * count * (crafts.quality?.[id] ?? 1), 0)
      * (1 - (via === 'land' ? 0.28 : 0.18) * (1 - workingMethod(world, 'trade').economy)));
    return proceeds <= world.economy.towns[index].coins ? [{ neighbor: index, to: name, orders, proceeds }] : [];
  });
  const bid = bids.sort((a, b) => b.proceeds - a.proceeds || trust[b.neighbor] - trust[a.neighbor])[0];
  if (bid) crafts.shipment = { ...bid, day: world.day, via };
}

export function settleCraftExport(world, record) {
  const { crafts } = world.economy;
  const shipment = crafts.shipment;
  if (!shipment || shipment.day !== world.day - 1) return 0;
  for (const { id, count } of shipment.orders) {
    crafts.stock[id] -= count;
    if (shipment.neighbor !== undefined) {
      const market = world.economy.neighborDemand[shipment.neighbor];
      market[id] = Math.max(0, market[id] - count);
    }
  }
  if (shipment.neighbor !== undefined && world.housing.rumor && !world.shortage) {
    const reputation = world.economy.reputation;
    reputation[shipment.neighbor] = Math.min(12, reputation[shipment.neighbor] + 1);
  }
  world.treasury += shipment.proceeds;
  if (world.economy.seekRevenueUntil >= world.day) world.economy.lastCouncilSale=world.day;
  if (shipment.neighbor !== undefined) world.economy.towns[shipment.neighbor].coins -= shipment.proceeds;
  const goods = shipment.orders.map(({ id, count }) => CRAFTS[id].name.toLowerCase() + ' — ' + count + ' шт.').join(', ');
  record(world, 'keeper', (shipment.via === 'land' ? 'Караван доставил' : 'Судно доставило') + ' заказ в город '
    + shipment.to + ' (' + goods + '). В казну поступило ' + shipment.proceeds + ' монет.', shipment.day);
  return shipment.proceeds;
}

export function planDelivery(world, reserve) {
  const economy = world.economy;
  economy.delivery = null;
  if (world.day % 3 !== 1 && !economy.urgentSupplies && !(economy.councilSupplyUntil>=world.day)) return;
  economy.urgentSupplies=false;
  const via = economy.river >= 0.52 ? 'river' : 'land';
  if (via === 'land' && !world.lots.some((lot) => lot?.kind === 'caravanserai' && lot.status === 'ready')) return;
  const target = neighbors.map((neighbor, index) => ({ neighbor, index }))
    .filter(({ index }) => economy.neighborSupply[index] >= 6)
    .sort((a, b) => (economy.stock[a.neighbor.resource]-(economy.production?.shortages.includes(a.neighbor.resource)?12:0)) - (economy.stock[b.neighbor.resource]-(economy.production?.shortages.includes(b.neighbor.resource)?12:0)))[0];
  if (!target) return;
  const onHand = economy.stock[target.neighbor.resource];
  if (onHand >= 30) return;
  const quantity = Math.min(25, Math.ceil(40 - onHand), Math.floor(economy.neighborSupply[target.index]));
  const discount = 1 - economy.trust[target.index] * 0.015;
  const scarcity = 1 + (1 - economy.neighborSupply[target.index] / (target.neighbor.output * 12)) * 0.26;
  const price = Math.ceil(quantity * target.neighbor.price * discount * scarcity * (via === 'land' ? 1.22 : 1));
  const grainCommitment = world.portCall?.kind === 'import' ? world.portCall.coins : 0;
  if (world.treasury < reserve + price + grainCommitment) return;
  economy.delivery = { day: world.day, neighbor: target.index, via, quantity, price };
}

export function advanceNeighborhoods(world, record) {
  const people = world.citizens.filter((person) => person.outpost === undefined);
  const residents = new Map(world.citizens.map((person) => [person.id, person]));

  for (const person of people) {
    const parent = residents.get(person.parent);
    person.district ??= parent?.district ?? DISTRICTS[(person.id + Math.floor(person.id / 8)) % DISTRICTS.length];
    person.tradition ??= parent?.tradition ?? -1;
    const age = world.day - person.born;

    if (age >= 16 * DAYS_PER_YEAR && person.apprenticeship && !person.apprenticeship.completed) {
      person.role = person.apprenticeship.trade;
      person.apprenticeship.completed = true;
      const mentor = residents.get(person.apprenticeship.mentor);
      if (mentor) mentor.trained = (mentor.trained ?? 0) + 1;
      if (mentor?.practice) person.practice = Object.fromEntries(Object.entries(mentor.practice).map(([id, practice]) => [id, practice * 0.45]));
      if (mentor?.techniques) person.techniques = Object.fromEntries(Object.entries(mentor.techniques)
        .filter(([id])=>person.knownSecrets.includes(id)).map(([id, note]) => [id, { heat: note.heat, trials: 0 }]));
      person.skill = Math.max(person.skill ?? 0.18, 0.22 + (mentor?.skill ?? 0.18) * 0.45);
      record(world, 'scribe', person.name + ' завершил обучение и поступил работать в мастерскую.');
    }
    if ((world.day + person.id * 11) % 47 === 0) {
      const practice = person.district === 'Западный берег' ? 1 : person.district === 'Южный тракт' ? 2 : 0;
      const meetingPlace = world.lots.some((lot) => lot?.status === 'ready'
        && (practice === 0 ? lot.kind === 'well' : practice === 2 ? lot.kind === 'caravanserai' : lot.kind === 'granary'));
      if (meetingPlace && (world.day * 17 + person.id * 13) % 11 < 4) person.tradition = practice;
      else if (world.shortage && (world.day + person.id) % 3 === 0) person.tradition = -1;
    }
  }

  if (world.day % 37 === 0 && !world.shortage && world.lots.some((lot, index) =>
    lot?.kind === 'house' && lot.status === 'ready' && plotAt(index, world.districts).district === 'Восточный квартал')) {
    const mover = people.find((person) => person.role === 'artisan' && person.district !== 'Восточный квартал'
      && world.day - person.born >= 22 * DAYS_PER_YEAR);
    if (mover && world.lots.some((lot, index) => lot?.kind === 'workshop' && lot.status === 'ready'
      && plotAt(index, world.districts).district === 'Восточный квартал')) {
      mover.district = 'Восточный квартал';
      for (const child of people) if (child.parent === mover.id && world.day - child.born < 16 * DAYS_PER_YEAR) child.district = mover.district;
      record(world, 'scribe', 'Семья ремесленника переселилась ближе к мастерским восточного квартала.');
    }
  }
  if (world.economy.meeting?.day === world.day - 1) {
    const { title, district, lot } = world.economy.meeting;
    const place = world.lots[lot];
    const gathering = place.gatherings ??= { first: world.day - 1, count: 0 };
    gathering.count++;
    if (gathering.count === 1) {
      record(world, 'scribe', 'В районе «' + district + '» впервые собрались на «' + title + '».', world.day - 1);
    }
    if (!place.name && gathering.count >= 3 && world.day - gathering.first >= DAYS_PER_YEAR) {
      place.name = { well: 'Колодец вечернего огня', granary: 'Склад лодочников', caravanserai: 'Гостевой двор' }[place.kind];
      if (place.name) record(world, 'scribe', 'В районе «' + district + '» прижилось название «' + place.name
        + '». Здесь уже не первый год собираются на «' + title + '».');
    }
  }
  world.economy.meeting = null;
  if (!world.shortage && world.day % 11 === 0) {
    const index = Math.floor(world.day / 11) % traditions.length;
    const followers = people.filter((person) => person.tradition === index);
    if (followers.length >= 5) {
      const district = DISTRICTS.find((name) => followers.filter((person) => person.district === name).length >= 5);
      if (!district) return;
      const kinds = [['well'], ['granary'], ['caravanserai']][index];
      const lot = world.lots.findIndex((item, id) => item?.status === 'ready'
        && kinds.includes(item.kind) && (plotAt(id, world.districts).district === district || index === 1 && plotAt(id, world.districts).district === 'Пристань'));
      if (lot >= 0) world.economy.meeting = { day: world.day, title: traditions[index], district: plotAt(lot, world.districts).district, lot };
    }
  }
}

export function publicCityLife(world) {
  const economy = world.economy;
  if (!economy) return undefined;
  const delivery = economy.delivery;
  return {
    extraction:economy.extraction, production:economy.production, industry:economy.industry, businessSupport:economy.businessSupport,
    stock: Object.fromEntries(Object.entries(economy.stock).map(([key, quantity]) => [key, Math.floor(quantity)])),
    river: economy.river >= 0.52 ? 'normal' : 'low',
    delivery: delivery && { ...delivery, from: neighbors[delivery.neighbor].name, cargo: neighbors[delivery.neighbor].goods },
    meeting: economy.meeting,
    finance: economy.finance,
    boxOffice: economy.boxOffice,
    profitTax: economy.profitTax && { rate: economy.profitTax.rate, next: economy.profitTax.next, last: economy.profitTax.last },
    drought: economy.weather?.drought > 0.55,
    water: economy.water,
    concert: economy.concert?.day >= world.day - 1 ? economy.concert : null,
    crafts: economy.crafts && Object.keys(CRAFTS).filter((id) => economy.crafts.skills[id]).map((id) => ({
      id, name: CRAFTS[id].name, quantity: Math.floor(economy.crafts.stock[id])
    })),
    craftShipment: economy.crafts?.shipment,
    neighbors: neighbors.map(({ name, goods }, index) => ({ name, goods, shipments: economy.trust[index], ...economy.towns?.[index] })),
    districts: DISTRICTS.map((name) => {
      const residents = world.citizens.filter((person) => person.district === name && person.outpost === undefined);
      const artisans = residents.filter((person) => person.role === 'artisan').length;
      const traders = residents.filter((person) => person.role === 'trader').length;
      return { name, residents: residents.length, focus: artisans > traders + 1 ? 'Ремесло'
        : traders > artisans + 1 ? 'Торговля' : 'Жилые дворы' };
    }),
    outposts: economy.outposts.map(({ site, founded, homes }) => ({
      site, founded, homes, residents: world.citizens.filter((person) => person.outpost === site).length
    })),
    farms: economy.farms.map(({ site, grain, sheep, goats, cattle, move, sale, fields, parcels, expansion, hay, planted, harvested, channels }) => ({
      site, grain: Math.floor(grain), sheep, goats, cattle, move, sale, fields: fields ?? 1, parcels, expansion, hay: Math.floor(hay ?? 0), planted, harvested, channels: Boolean(channels)
    })),
    festival: economy.festival ?? null, holidays: economy.holidays
  };
}

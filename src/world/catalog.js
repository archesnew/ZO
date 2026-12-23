export const CITY_NAME = 'Алтынсу';
export const FOUNDING_HOMES = 28;
export const FOUNDING_HOME_BEDS = 6;

export const LOTS = [
  [-23.5, 4, 'Западный берег'], [-22.5, 9.8, 'Пристань'], [-17, 15.4, 'Пристань'],
  [-14, 14.8, 'Южный берег'], [-3.5, 13, 'Базар'], [1.5, 17.2, 'Базар'],
  [8.5, 13.5, 'Южный квартал'], [14, 10.4, 'Южный квартал'],
  [20.2, 5.8, 'Восточный квартал'], [20.8, -0.1, 'Восточный квартал'],
  [17.8, -7.7, 'Восточный квартал'], [9.8, -15.8, 'Цитадель'],
  [-21.2, -2.8, 'Западный берег', 'park'], [7.6, 4.1, 'Восточный квартал', 'park'],
  [-21.2, 1.5, 'Западный берег', 'well'], [2.7, 6.7, 'Базар', 'well'],
  [-24, -3, 'Западный берег'], [-24, 1.1, 'Западный берег'],
  [21.8, 10.7, 'Восточный квартал'], [25.9, 7.4, 'Восточный квартал'],
  [23.7, -5.4, 'Восточный квартал'], [19.1, -12.9, 'Северный квартал', 'mill'],
  [26, 22, 'Южный тракт', 'caravanserai']
].map(([x, z, district, reserved]) => ({ x, z, district, reserved }));

export const PLOTS_PER_BLOCK = 6;

export function districtBlock(index, districts) {
  if (districts?.[index]) return districts[index];
  const row = Math.floor(index / 8);
  const z = row * 32 + (row > 0 ? 8 : 0);
  return { x: 33 + (index % 8) * 15, z, ...(index === 0 && { entryX:30, linkX:30, linkZ:19.35 }), name: 'Восточная слобода ' + (index + 1) };
}

export function plotAt(index, districts) {
  if (index < LOTS.length) return LOTS[index];
  const offset = index - LOTS.length;
  const block = districtBlock(Math.floor(offset / PLOTS_PER_BLOCK), districts);
  const slot = offset % PLOTS_PER_BLOCK;
  const gap = block.compact ? 3.35 : 4.2;
  return { x: block.x + 3 + (slot % 3) * (block.compact ? 4 : 4.5), z: block.z + (slot < 3 ? -gap : gap), district: block.adminDistrict ?? block.name,
    ...(block.councilQuarter && { reserved: slot === 2 || slot === 5 ? 'park' : 'house' }) };
}

export const BUILDINGS = {
  nursery: { name: 'детский сад', cost: 52, days: 4 },
  school: { name: 'квартальная школа', cost: 76, days: 5 },
  house: { name: 'жилой дом', cost: 48, days: 3 },
  granary: { name: 'зернохранилище', cost: 60, days: 3 },
  workshop: { name: 'ремесленный двор', cost: 68, days: 4 },
  mill: { name: 'мукомольный двор', cost: 112, days: 6 },
  stage: { name: 'дом музыки', cost: 65, days: 4 },
  shrine: { name: 'двор обрядов', cost: 62, days: 4 },
  gallery: { name: 'двор искусств', cost: 66, days: 4 },
  archive: { name: 'академия наук', cost: 96, days: 5 },
  clinic: { name: 'лечебный двор', cost: 90, days: 5 },
  monument: { name: 'памятник', cost: 68, days: 4 },
  well: { name: 'общественный колодец', cost: 39, days: 3 },
  park: { name: 'городской сквер', cost: 56, days: 5 },
  caravanserai: { name: 'караванный двор', cost: 86, days: 5 }
};

export const PORT = { name: 'Речной порт', berthZ: 0.5, arrival: 0.26, docked: 0.44, departure: 0.74, clear: 0.93 };
export const OUTPOSTS = [
  { name: 'Акбулак', x: 35, z: 16.5 },
  { name: 'Гульбакча', x: -37, z: 16 }
];
export const FESTIVAL_NIGHT = { opens: 0.77, closes: 0.20 };
export function pastureAt(site, move = 0) {
  const { x, z } = OUTPOSTS[site];
  // Try both margins of each field before moving farther from the farmstead.
  return { x: x + Math.sign(x) * (6.4 + Math.floor(move / 2) * 7), z: z + (move % 2 ? 2.6 : -6.6) };
}
export const CONCERT_SQUARE = { x: 1.2, z: -1.2 };
export const CRAFTS = {
  pottery: { name: 'Глиняные кувшины', price: 4 },
  glaze: { name: 'Глазурованные чаши', price: 7 },
  tools: { name: 'Металлические инструменты', price: 6 }
};

export const COUNCIL = [
  { id: 'steward', role: 'Староста', name: 'Аруна' },
  { id: 'keeper', role: 'Хранитель запасов', name: 'Керей' },
  { id: 'builder', role: 'Смотритель построек', name: 'Тамир' },
  { id: 'scribe', role: 'Летописец', name: 'Сая' }
];

export const DISCOVERIES = [
  ['drying', 'craft', 35, 'Сушка зерна на решётках'],
  ['brick', 'craft', 110, 'Кирпич из общей печи'],
  ['strings', 'music', 35, 'Песни трёх берегов'],
  ['ensemble', 'music', 115, 'Школа ансамблей'],
  ['river-vow', 'custom', 35, 'Обряд первой воды'],
  ['lanterns', 'custom', 115, 'Праздник ночных огней'],
  ['glaze', 'art', 35, 'Бирюзовая роспись'],
  ['mosaic', 'art', 115, 'Мозаичные дворы'],
  ['wells', 'craft', 165, 'Каменная обкладка колодцев', 'brick', 55],
  ['gardens', 'art', 235, 'Планировка городских садов', 'mosaic', 70],
  ['irrigation', 'craft', 320, 'Полив огородов из колодцев', 'wells', 105],
  ['river-charts', 'craft', 530, 'Речные карты и мерные вехи', 'irrigation', 145],
  ['orchards', 'custom', 640, 'Правила ухода за общими садами', 'gardens', 200],
  ['stone-milling', 'craft', 2300, 'Каменные жернова', 'brick', 375],
  ['dry-granaries', 'craft', 3100, 'Проветриваемые зернохранилища', 'drying', 470],
  ['field-channels', 'craft', 4200, 'Полевые оросительные канавы', 'irrigation', 600],
  ['upper-floors', 'craft', 2400, 'Перекрытия для двухэтажных домов', 'brick', 380],
  ['load-bearing-brick', 'craft', 5200, 'Кирпичные своды для трёхэтажных домов', 'upper-floors', 950]
].map(([id, field, at, name, requires, after]) => ({ id, field, at, name, requires, after }));

export const LOTS = [
  [-23.5, 4, 'Западный берег'], [-22.5, 9.8, 'Пристань'], [-17.5, 12, 'Пристань'],
  [-14, 14.8, 'Южный берег'], [-3.5, 13, 'Базар'], [1.5, 15.1, 'Базар'],
  [8.5, 13.5, 'Южный квартал'], [14, 10.4, 'Южный квартал'],
  [20.2, 5.8, 'Восточный квартал'], [20.8, -0.1, 'Восточный квартал'],
  [17.8, -7.7, 'Восточный квартал'], [9.8, -13, 'Цитадель']
].map(([x, z, district]) => ({ x, z, district }));

export const BUILDINGS = {
  house: { name: 'жилой дом', cost: 48, days: 3 },
  granary: { name: 'зернохранилище', cost: 60, days: 3 },
  workshop: { name: 'ремесленный двор', cost: 68, days: 4 },
  stage: { name: 'дом музыки', cost: 65, days: 4 },
  shrine: { name: 'двор обрядов', cost: 62, days: 4 },
  gallery: { name: 'двор искусств', cost: 66, days: 4 }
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
  ['mosaic', 'art', 115, 'Мозаичные дворы']
].map(([id, field, at, name]) => ({ id, field, at, name }));

// Each step trades output per shift against economy of resources. Only tested
// steps can be extended. The city keeps a productive and a frugal working method.
const steps = {
  food: ['калибровка семян', 'боронование', 'рядовой посев', 'прореживание', 'заделка семян', 'рыхление междурядий', 'чередование полос', 'мульчирование', 'сбор росы', 'задержание влаги', 'подсев бобовых', 'внесение компоста'],
  building: ['обмер заготовок', 'разметка шнуром', 'раскрой по шаблону', 'предварительная сборка', 'сортировка деталей', 'подача партиями', 'подгонка на месте', 'повторное использование обрезков', 'сушка под навесом', 'сверка размеров', 'подбор соединений', 'контроль нагрузки'],
  trade: ['сортировка тюков', 'маркировка партий', 'укладка ярусами', 'согласование отправлений', 'предварительная погрузка', 'объединение заказов', 'учёт осадки', 'развесовка поклажи', 'прокладки из соломы', 'перевязка ремнями', 'защита от дождя', 'проверка креплений'],
  culture: ['занятия в парах', 'обучение малыми группами', 'чередование партий', 'общая репетиция', 'разбор образца', 'показ мастера', 'повтор по памяти', 'запись ошибок', 'разбор по частям', 'медленное повторение', 'взаимная проверка', 'самостоятельный показ']
};

function describe(field, mask) {
  return steps[field].filter((_, i) => mask & (1 << i)).join(', ');
}

function refinement(world,field) {
  const level=(world.learning.frontiers?.[field]?.level ?? 0)+1;
  const topic={food:'Повышение отдачи земледелия',building:'Повышение точности изготовления и экономии материалов',trade:'Ускорение обработки и доставки грузов',culture:'Улучшение обучения и передачи мастерства'}[field];
  return {refinement:level,title:topic+' · опыт '+level};
}

export function proposeMethod(world, field, seed) {
  const known = world.learning.school?.[field]?.known ?? [];
  if (known.length>=8*((world.learning.frontiers?.[field]?.level ?? 0)+1)) return refinement(world,field);
  const learned = new Set(known);
  const parents = [0, ...known];
  const start = Math.abs(seed) % parents.length;
  for (let n = 0; n < parents.length; n++) {
    const base = parents[(start + n) % parents.length];
    if (base.toString(2).replaceAll('0', '').length >= 4) continue;
    for (let k = 0; k < 12; k++) {
      const mask = base | (1 << ((seed + k) % 12));
      if (!learned.has(mask)) return { mask, title: describe(field, mask) };
    }
  }
  return refinement(world,field);
}

export function adoptRefinement(world,field,level,study) {
  world.learning.frontiers ??= {};
  const previous=world.learning.frontiers[field]?.level ?? 0;
  if (level<=previous) return;
  world.learning.frontiers[field]={level,day:study.day,author:study.author,topic:study.topic};
}

export function adoptMethod(world, study, mask) {
  const school = world.learning.school ??= {};
  const field = school[study.field] ??= { known: [], best: {} };
  if (field.known.includes(mask)) return;
  field.known.push(mask);
  let output = 0, economy = 0;
  for (let i = 0; i < 12; i++) if (mask & (1 << i)) {
    output += (12 - i) * 0.002;
    economy += (i + 1) * 0.002;
  }
  for (const focus of ['output', 'economy']) {
    const candidate = { mask, output, economy };
    if (!field.best[focus] || candidate[focus] > field.best[focus][focus]) field.best[focus] = candidate;
  }
}

export function workingMethod(world, field) {
  const frugal = world.shortage || world.economy.finance?.conserving || (field === 'food' && world.economy.weather?.drought > 0.4);
  const base=world.learning.school?.[field]?.best[frugal ? 'economy' : 'output'] ?? { output: 0, economy: 0 };
  const progress=Math.log2(1+(world.learning.frontiers?.[field]?.level ?? 0));
  return {...base,output:base.output+progress*.025,economy:1-(1-base.economy)/(1+progress*.02)};
}

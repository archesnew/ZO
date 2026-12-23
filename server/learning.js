import { DAYS_PER_YEAR } from '../src/world/calendar.js';
import { adoptMethod, adoptRefinement, proposeMethod, workingMethod } from './methods.js';

const fields = [
  { id: 'food', name: 'земледелие и хранение', roles: ['grower', 'miller', 'keeper'], topics: ['Сравнение урожаев', 'Хранение зерна в разную погоду'] },
  { id: 'building', name: 'зодчество и ремёсла', roles: ['mason', 'artisan','scholar'], topics: ['Испытание кладки под нагрузкой', 'Подбор пропорций раствора'] },
  { id: 'trade', name: 'торговля и перевозки', roles: ['trader', 'keeper'], topics: ['Учёт времени в пути', 'Сравнение способов укладки груза'] },
  { id: 'culture', name: 'музыка и искусство', roles: ['musician', 'artisan'], topics: ['Запись мелодий для учеников', 'Сравнение звучания инструментов'] }
];

const applications = [
  ['food', 'seed', 'Отбор полновесного зерна для посева', w => w.economy.farms.some(f => f.harvested)],
  ['food', 'bins', 'Раздельные закрома для влажного зерна', w => w.discoveries.includes('drying')],
  ['food', 'fodder', 'Сушка сена под навесом', w => w.economy.farms.some(f => f.sheep)],
  ['building', 'kiln', 'Повторное использование тепла гончарной печи', w => w.economy.crafts.skills.pottery],
  ['building', 'frames', 'Сборка стропил по шаблону', w => w.discoveries.includes('upper-floors')],
  ['trade', 'packing', 'Ячеистая укладка посуды в караванные тюки', w => w.economy.crafts.skills.pottery],
  ['trade', 'holds', 'Разметка трюма под мерные партии груза', w => w.discoveries.includes('river-charts')],
  ['culture', 'lessons', 'Парное обучение мастера и ученика', w => w.lots.some(l => l?.kind === 'archive' && l.status === 'ready')],
  ['culture', 'notation', 'Запись ансамблевых партий по голосам', w => w.discoveries.includes('ensemble')]
];

export function methodGain(world, id) {
  const entry = world.learning?.applications?.[id];
  return entry ? 2 - 1 / (entry.level ?? 1) : 0;
}

function draw(seed) {
  const value = Math.sin(seed * 38.491) * 15271;
  return value - Math.floor(value);
}

function temperament(world, person) {
  if (person.traits) return { curiosity:person.traits.curiosity/100, originality:person.traits.creativity/100 };
  const seed = (world.epoch % 100003) + person.id * 61;
  return { curiosity: draw(seed), originality: draw(seed + 3781) };
}

export function prepareLearning(world) {
  world.learning ??= {
    experiment: null, nextReview: world.day + 1,
    methods: Object.fromEntries(fields.map(({ id }) => [id, { tried: 0, adopted: 0, shared: 0 }]))
  };
  world.learning.archive ??= [];
  world.learning.applications ??= {};
  world.learning.library ??= Object.fromEntries(world.learning.archive.filter(({ success, topic }) => success && topic)
    .map((study) => [study.field + ':' + study.topic, study]));
}

export function appliedKnowledge(world, field) {
  const { shared, adopted, breakthroughs = 0 } = world.learning.methods[field];
  const practice = shared * (1 + breakthroughs / Math.max(1, adopted));
  return practice / (practice + 10);
}

export function advanceLearning(world, adults, reserve, record) {
  const learning = world.learning;
  const relatives = new Map(world.citizens.map((person) => [person.id, person]));
  const shared = fields.reduce((sum, { id }) => sum + appliedKnowledge(world, id), 0) / fields.length;
  for (const child of world.citizens) {
    const age = world.day - child.born;
    if (age < 6 * DAYS_PER_YEAR || age >= 16 * DAYS_PER_YEAR) continue;
    const parent = relatives.get(child.parent);
    child.generation ??= parent ? (parent.generation ?? 0) + 1 : 0;
    const ceiling = 0.23 + (parent?.skill ?? 0.18) * 0.32 + shared * 0.24;
    child.skill = Math.max(child.skill ?? 0.05, ceiling * (age / (16 * DAYS_PER_YEAR)));
  }
  const specialists = new Map();
  const experienced = new Map();
  const candidates = [];
  const hasArchive = world.lots.some((lot) => lot?.kind === 'archive' && lot.status === 'ready');
  for (const person of adults) {
    const field = fields.find(({ roles }) => roles.includes(person.role));
    if (!field) continue;
    const available = appliedKnowledge(world, field.id);
    person.skill = Math.min(1, (person.skill ?? 0.18) + 0.00025 * (1 + available));
    specialists.set(person.role, (specialists.get(person.role) ?? 0) + 1);
    experienced.set(person.role, (experienced.get(person.role) ?? 0) + person.skill);
    const age = world.day - person.born;
    if (!relatives.has(person.id) || age < 18 * DAYS_PER_YEAR || age >= person.lifespan) continue;
    const { curiosity, originality } = temperament(world, person);
    const inventive = originality >= 0.985 && curiosity >= 0.45;
    if (curiosity >= 0.74 || inventive || person.research) {
      const mentorship = person.apprenticeship?.completed ? 0.1 : 0;
      candidates.push({ person, inventive, curiosity, score: person.skill * 0.48 + curiosity * 0.31 + mentorship });
    }
  }
  const skills = fields.map((field) => {
    const workersInField = field.roles.reduce((sum, role) => sum + (specialists.get(role) ?? 0), 0);
    const experience = field.roles.reduce((sum, role) => sum + (experienced.get(role) ?? 0), 0) / Math.max(1, workersInField);
    const method = learning.methods[field.id];
    const instructors = candidates.filter(({ person }) => field.roles.includes(person.role) && person.research?.completed > 0).length;
    const teaching = Math.ceil(workersInField / 9) + Math.min(4, instructors) + (instructors ? methodGain(world, 'lessons') : 0)
      + Number(Boolean(world.mentor && field.id === 'building')) + Number(hasArchive) * 2;
    method.shared = Math.min(method.adopted, method.shared + teaching * (1 + workingMethod(world, 'culture').economy) / 90);
    return { ...field, workersInField, method, experience };
  });
  const experiment = learning.experiment;
  if (experiment && experiment.lead && !['research','work'].includes(relatives.get(experiment.lead.id)?.intent) && relatives.has(experiment.lead.id)) experiment.ends++;
  if (experiment && world.day >= experiment.ends) {
    const result = skills.find(({ id }) => id === experiment.field);
    const { method, workersInField, experience } = result;
    method.tried++;
    const leader = relatives.get(experiment.lead?.id);
    const radical = Boolean(experiment.source);
    const confidence = 0.43 + 0.23 * workersInField / (workersInField + 20) + 0.19 * experience
      + 0.1 * method.adopted / (method.tried + 1) + (leader?.skill ?? 0) * 0.09
      - (experiment.lead && !leader ? 0.12 : 0) - (radical ? 0.21 : 0);
    const outcome = draw(world.epoch % 100003 + experiment.starts * 41 + result.id.length * 31
      + (experiment.lead?.id ?? 0) * 17);
    const success = workersInField > 0 && outcome < confidence;
    if (success && leader && experiment.topic) {
      if (!leader.knownSecrets.includes(experiment.topic)) leader.knownSecrets.push(experiment.topic);
      if (hasArchive && !world.secretArchive.includes(experiment.topic)) world.secretArchive.push(experiment.topic);
      world.lostSecrets=world.lostSecrets.filter(s=>s!==experiment.topic);
    }
    if (leader?.research) {
      leader.research.completed++;
      if (experiment.topic && !experiment.mask) {
        const notes = leader.research.notes ??= {};
        const note = notes[experiment.topic] ??= { attempts: 0, successes: 0 };
        note.attempts++;
        note.successes += Number(success);
      }
    }
    const study = {
      day: world.day, field: result.id, topic: experiment.topic, author: experiment.lead?.name,
      source: experiment.source, success
    };
    learning.archive.unshift(study);
    learning.archive.length = Math.min(learning.archive.length, 32);
    const credit = experiment.lead ? ' Автор — ' + experiment.lead.name + '.' : '';
    if (success) {
      method.adopted++;
      if (leader?.research) {
        leader.research.successes = (leader.research.successes ?? 0) + 1;
        if (radical) leader.research.breakthroughs = (leader.research.breakthroughs ?? 0) + 1;
      }
      if (study.topic && !experiment.mask) learning.library[study.field + ':' + study.topic] = study;
      if (experiment.mask) {
        adoptMethod(world, study, experiment.mask);
        record(world, 'scribe', 'Мастера освоили новый способ работы в области «' + result.name + '»: ' + study.topic + '.' + credit);
      }
      if (experiment.refinement) {
        adoptRefinement(world,study.field,experiment.refinement,study);
        record(world,'scribe','Практические испытания завершены. '+study.topic+'. Новые результаты начали применять в городе.'+credit);
      }
      if (experiment.mask || experiment.application || experiment.refinement) {
        const recent = learning.recentDiscoveries ??= [];
        recent.unshift({ name: study.topic, day: study.day, author: study.author });
        recent.length = Math.min(3, recent.length);
      }
      if (experiment.application) {
        const prior = learning.applications[experiment.application];
        learning.applications[experiment.application] = { name: study.topic, day: world.day, author: study.author, level: (prior?.level ?? 0) + 1 };
        record(world, 'scribe', (prior ? 'Мастера усовершенствовали приём' : 'В Алтынсу впервые применили новый приём') + ' «' + study.topic + '».' + credit);
      }
      if (radical) method.breakthroughs = (method.breakthroughs ?? 0) + 1;
      if (!experiment.application && !experiment.mask && !experiment.refinement) record(world, 'scribe', (radical ? 'Удалось соединить знания из разных ремёсел. ' : 'Опыт удался. ')
        + (experiment.topic ? '«' + experiment.topic + '».' : 'Новый приём в направлении «' + result.name + '».')
        + credit + ' Приём начали передавать другим мастерам.');
    } else {
      record(world, 'scribe', 'Опыт «' + (experiment.topic ?? result.name) + '» не дал ожидаемого результата.'
        + credit + ' Записи сохранили для следующих исследований.');
    }
    learning.experiment = null;
    learning.nextReview = world.day + 12;
  }

  if (learning.experiment || world.day < learning.nextReview || world.shortage) return;
  const needs = {
    food: 6 * Math.max(0, 1 - world.grain / (world.citizens.length * 3.5)),
    building: world.project ? 2.5 : world.materials < 32 ? 4 : 1.5,
    trade: world.economy.finance?.conserving ? 5 : world.economy.river < 0.52 ? 3.5 : 1,
    culture: world.economy.festival ? 4 : 1.8
  };
  const availableFields = skills.filter(({ workersInField }) => workersInField >= 3);
  const eligible = applications.filter(([, , , ready]) => ready(world));
  const fresh = eligible.filter(([, id]) => !learning.applications[id]);
  const untested = fresh.length ? fresh : eligible.filter(([, id]) => world.day - learning.applications[id].day >= DAYS_PER_YEAR);
  const rank = ({ id, workersInField, method }) => Number(world.studyField===id)*10+needs[id]
    + (untested.some(([field]) => field === id) ? 2 : 0) + 2 * workersInField / (workersInField + 15) - Math.log2(1 + method.tried);
  availableFields.sort((a, b) => rank(b) - rank(a));
  const chosen = availableFields[0];
  if (!chosen || world.treasury < reserve * .6 + 16) return;
  const recentAuthors = new Set(learning.archive.slice(0, 3).map(({ author }) => author));
  const qualified = candidates.filter(({ person }) => chosen.roles.includes(person.role));
  const nameOf = (person) => person.name.replace(/ · \d+$/, '');
  const leadScore = ({ person, score }) => score - (recentAuthors.has(person.name) ? 0.18 : 0);
  qualified.sort((a, b) => leadScore(b) - leadScore(a) || a.person.id - b.person.id);
  const source = Object.values(learning.library).filter(({ field }) => field !== chosen.id).sort((a, b) => b.day - a.day)[0];
  const pioneer = source && world.treasury >= reserve * 2 + 28 && world.materials >= 4
    ? qualified.find(({ person, inventive }) => inventive && person.skill >= 0.38 && !recentAuthors.has(person.name))
    : null;
  const lead = pioneer ?? qualified[0];
  const cost = Math.ceil((pioneer ? 28 : 16) * (1 - workingMethod(world, 'culture').economy));
  const topicScore = (title, index) => {
    const note = lead?.person.research?.notes?.[title];
    const attempts = note?.attempts ?? 0;
    const preference = draw((lead?.person.id ?? 0) * 31 + index * 17 + chosen.id.length);
    const exploration = (lead?.curiosity ?? 0.5) * Math.sqrt(Math.log(2 + chosen.method.tried) / (1 + attempts));
    return ((note?.successes ?? 0) + 1) / (attempts + 2) + exploration + preference * 0.25;
  };
  const trials = untested.filter(([field]) => field === chosen.id);
  const titles = trials.length ? trials.map(([, , title]) => title) : chosen.topics;
  const proposal = hasArchive && (trials.length === 0 || chosen.method.tried % 2 === 1)
    ? proposeMethod(world, chosen.id, world.day * 17 + (lead?.person.id ?? 0)) : null;
  const topic = world.studyIdea ?? proposal?.title ?? titles.map((title, index) => ({ title, score: topicScore(title, index) - (learning.archive[0]?.topic === title ? 0.4 : 0) }))
    .sort((a, b) => b.score - a.score)[0].title;
  delete world.studyIdea;delete world.studyField;
  world.treasury -= cost;
  if (pioneer) world.materials -= 4;
  if (lead) lead.person.research ??= { completed: 0 };
  const researcher = lead && { id: lead.person.id, name: lead.person.name };
  learning.experiment = {
    field: chosen.id, starts: world.day, ends: world.day + Math.round((pioneer ? 29 : 19)*(1.18-(lead?.person.needs?.inspiration ?? 75)/400)) + chosen.method.tried % 11,
    topic, mask: topic===proposal?.title ? proposal.mask : undefined, refinement:topic===proposal?.title ? proposal.refinement : undefined, application: trials.find(([, , title]) => title === topic)?.[1], lead: researcher, source: pioneer ? { field: source.field, day: source.day, topic: source.topic } : undefined
  };
  const opening = lead ? 'Исследователь ' + nameOf(lead.person) + ' начал опыт' : 'Мастера начали опыт';
  const origin = pioneer ? ' За основу взяли результаты опыта «' + source.topic + '».' : '';
  record(world, 'scribe', opening + ' «' + topic + '».' + origin + ' Из казны выделили ' + cost + ' монет.');
}

export function advanceAcademy(world, reserve, record) {
  const learning = world.learning;
  if (world.day < (learning.nextProposal ?? 0) || !world.lots.some((lot) => lot?.kind === 'archive'
    && (lot.status === 'ready' || lot.status === 'repair'))) return;
  const residents = world.citizens.filter(({ outpost }) => outpost === undefined).length;
  const water = world.economy.water;
  const options = [
    [water && water.supply < water.demand * 1.16, 'wells', 'Проверить запасы воды и устроить колодцы там, где их не хватает'],
    [world.shortage || world.grain < residents * 2.5, 'food', 'Испытать способы хранения зерна и пополнить продовольственный резерв'],
    [world.economy.finance?.conserving || world.treasury < reserve * 3, 'trade', 'Собирать больше ремесленных заказов для соседних городов'],
    [world.economy.farms.some(({ channels }) => !channels) && world.discoveries.includes('field-channels'),
      'water', 'Подвести оросительные канавы к загородному полю'],
    [true, 'culture', 'Разучить новые мелодии и передать их ученикам']
  ];
  const [, kind, title] = options.find(([needed]) => needed);
  learning.nextProposal = world.day + 24;
  if (learning.proposal?.kind === kind) return;
  learning.proposal = { kind, title, day: world.day };
  record(world, 'scribe', 'Предложение академии: ' + title.charAt(0).toLowerCase() + title.slice(1) + '.');
}

export function publicLearning(world) {
  if (!world.learning) return undefined;
  const { methods, experiment } = world.learning;
  return {
    frontiers:world.learning.frontiers, proposal: world.learning.proposal, lastStudy:world.learning.archive?.[0],
    recorded: Object.keys(world.learning.library ?? {}).length + Object.values(world.learning.school ?? {}).reduce((n, s) => n + s.known.length, 0),
    discoveries: world.learning.recentDiscoveries ?? [],
    experiment: experiment && {
      name: fields.find(({ id }) => id === experiment.field).name,
      topic: experiment.topic, ends: experiment.ends,
      researcherId: experiment.lead?.id,
      researcher: experiment.lead?.name.replace(/ · \d+$/, ''),
      source: experiment.source?.topic
    },
    methods: fields.map(({ id, name }) => ({ name, adopted: methods[id].adopted, shared: Math.floor(methods[id].shared) }))
  };
}

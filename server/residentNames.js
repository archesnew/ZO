// The first twelve founders already appear by these names in the oldest chronicles.
const founders = 'Айра Орэн Тала Саян Мера Кай Илса Нар Зара Эрен Юл Вей'.split(' ');
const names = [...new Set(`
Айгуль Рустам Зульфия Боротай Наиля Булат Гузель Арслан Чулпан Ильяс
Амина Байрам Алсу Тимур Сююмбике Марат Айсылу Эмир Лейсан Батыр
Зухра Камиль Альфия Сардар Айгерим Алишер Рания Ильдар Наргиза Султан
Миляуша Искандер Зиля Мурат Сабина Явуз Нурай Азамат Идель Газиз
Римма Наиль Зайнаб Равиль Роза Фарид Ляйла Зуфар Сафия Таир
Фарида Бахтияр Гульназ Кутлуг Ширин Илгиз Динара Ахмет Айназ Айтуган
Тансылу Байбарс Гульшат Салават Нигяр Эльдар Резеда Карабек Ирина Мустафа
Асия Сарман Ясмина Ринат Нафиса Ризван Зубайда Азгар Рахиля Ильнур
Айбике Тамерлан Гульсум Рашид Саида Алмаз Разия Талгат Хадича Назим
Нармин Юсуф Фатима Рахман Энже Сагит Айдана Фанис Алтынай Даут
Бану Каныбек Дильбар Аскар Нурбике Алпамыш Гульмира Сапар Жанар Олжас
Мадина Аман Айпери Нурлан Кунсулу Серик Асель Талас Сауле Ермек
Айша Дамир Фируза Ильшат Эльмира Самат Камила Аяз Латифа Мансур
Сания Рамиль Фаузия Фаик Халима Рустем Сурайя Ильсур Тахмина Данияр
Улбике Асхат Гаухар Тулпар Гульчехра Айдос Дилором Жасур Малика Бехзод
Зебо Улугбек Нилуфар Фирдавс Лола Умид Мохира Анвар Мехри Сухроб
Ягмур Эмре Дамла Дениз Севги Берк Дерья Толга Сельма Озан
Элиф Тунджай Дуйгу Эрдем Лале Танер Айлин Керем Севда Алпер
Аслы Барыш Дилара Хакан Сибель Орхан Мелтем Синан Назлы Кыванч
Арзу Алтай Чичек Урал Умай Кузей Йылдыз Айхан Севиль Туран
Айнур Саяхат Сандугач Гариф Язгуль Даян Шафак Аргын Дурдана Сафар
Мунира Баязит Адиля Айрат Гайша Зиннур Айзиля Дастан Нурия Тугрул
Райхана Хамза Зульхиза Карахан Гульфия Илфат Таисия Тахир Раушан Сырым
`.trim().split(/\s+/))];
const compounds = `Айбек Айболат Айганым Айгиза Айдай Айдар Айзада Айжан Айкиз Айкут Айсель Айсун
Актай Акылбек Алтынбек Алтынгуль Алтынчеч Ардабек Байболат Байжигит Баймурза Бектемир
Берикбол Ербол Ерболат Ержан Еркебулан Ерлан Ермекбай Ернар Ерсултан Есенбек
Жанболат Жангуль Жандос Жанибек Жансая Ильбек Ильгам Ильдус Ильназ Ильсияр
Кутберди Кутдус Кутлухан Нурбол Нургали Нургиса Нургуль Нурдаулет Нуржамал Нуржан
Нуржигит Нурислам Нурлыбек Нурсулу Нуртай Нурхан Сарсенбай Султанбек Тангуль
Тимербай Тимербулат Тимергалий Тимерхан Турсунбек Шахноза Шахриёр Эльвина Эльза Юлдаш`.trim().split(/\s+/);
const given = [...new Set([...founders, ...names, ...compounds])];
export function residentSex(id) {
  const n = id - 1;
  const slot = (n % given.length + Math.floor(n / given.length) * 37) % given.length;
  return slot % 2 ? 'male' : 'female';
}
const clans = 'Аргын Кыпчак Найман Барлас Дулат Керей Конырат Жалаир Канглы Тамьян Бурзян Катай Табын Юрматы Мин Уйсун Курама Сарыбагыш Телеу Таз Сирин Барын Мангыт'.split(' ');

export function residentName(id) {
  const n = id - 1;
  const generation = Math.floor(n / given.length);
  const index = (n % given.length + generation * 37) % given.length;
  const first = given[index];
  if (!generation) return first;
  // Rotate clan names within the same cohort so neighbours have different full names.
  const clan = clans[(generation - 1 + index * 7) % clans.length];
  return first + ' ' + clan;
}

export function migrateResidentNames(world) {
  if (world.namedResidents === 2) return;
  const translate = (text) => text?.replace(/([А-Яа-яЁё]+) · (\d+)/g, (match, old, digits) => {
    const id = Number(digits);
    return id > founders.length && founders[(id - 1) % founders.length] === old ? residentName(id) : match;
  });
  for (const person of world.citizens) {
    person.name = person.name === founders[(person.id - 1) % founders.length] ? residentName(person.id) : translate(person.name);
  }
  const living = new Map(world.citizens.map(p => [p.id, p.name]));
  for (const official of world.council ?? []) official.name = living.get(official.personId) ?? translate(official.name);
  for (const event of world.events) {
    event.text = translate(event.text);
    event.actorName = translate(event.actorName);
  }
  const lead = world.learning?.experiment?.lead;
  if (lead) lead.name = living.get(lead.id) ?? translate(lead.name);
  for (const work of [...(world.learning?.archive ?? []), ...Object.values(world.learning?.library ?? {})]) {
    if (work.author) work.author = translate(work.author);
  }
  for (const dedication of world.memorials ?? []) if (dedication.personId) dedication.name = residentName(dedication.personId);
  for (const lot of world.lots) if (lot?.dedication?.personId) {
    lot.dedication.name = residentName(lot.dedication.personId);
    lot.name = 'Памяти ' + lot.dedication.name;
  }
  world.namedResidents = 2;
}

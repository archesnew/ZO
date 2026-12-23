import React, { useEffect, useState } from 'react';
import { constitution } from '../world/constitution';
import BurialBook from './BurialBook';
import DivineCouncil from './DivineCouncil';
import { Clock3 } from 'lucide-react';
import { calendarAt, estimateCityTime, formatCityDate } from '../world/calendar';
import { BUILDINGS, CRAFTS, DISCOVERIES, plotAt, OUTPOSTS } from '../world/catalog';

export default function CityClock({ world, offline, onLocateFarm }) {
  const [page, setPage] = useState('Летопись');
  const [residentId,setResidentId]=useState('');
  const resident=world?.citizens.find(p=>String(p.id)===residentId);
  const [limit, setLimit] = useState(6);
  const [clockTick, setClockTick] = useState(() => performance.now());
  useEffect(() => {
    const timer = window.setInterval(() => setClockTick(performance.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  const now = world && estimateCityTime(world, clockTick);
  const date = world ? calendarAt(world.epoch, now) : null;
  const project = world?.project;
  const latest = world?.events[0];
  const economy = world?.economy;
  const concert = economy?.concert?.day >= world?.day ? economy.concert : null;
  const festival = economy?.festival;
  const festivalStatus = festival && date.day >= festival.start && date.day < festival.end
    ? date.day < festival.celebration - 1
      ? 'Украшают улицы к празднику «' + (festival.name ?? 'Праздник первого света') + '»'
      : date.day < festival.celebration
        ? 'Сегодня ночью город отмечает «' + (festival.name ?? 'Праздник первого света') + '»'
        : 'До рассвета гуляли на улицах Алтынсу'
    : null;
  const recentDiscoveries = world?.learning?.discoveries?.length ? world.learning.discoveries
    : (world?.discoveries ?? []).slice(-3).reverse().map(id => DISCOVERIES.find(item => item.id === id)).filter(Boolean);

  return (
    <div className="relative">
      <details data-city-clock className="peer relative" onToggle={event => {
        if (event.target === event.currentTarget && !event.currentTarget.open) { setPage('Летопись'); setLimit(6); }
      }}>
        <summary
          title="Открыть городскую летопись"
          className="flex min-h-10 cursor-pointer list-none items-center gap-1.5 rounded-full border border-[#D4AF37]/55 bg-[#100d09]/85 px-2.5 text-[#F3E5AB] shadow-lg backdrop-blur-sm hover:border-[#F3E5AB] focus-visible:outline-2 focus-visible:outline-[#F3E5AB] sm:gap-2 sm:px-3 [&::-webkit-details-marker]:hidden"
        >
          <Clock3 aria-hidden="true" className="hidden h-3.5 w-3.5 sm:block" />
          <span className="font-mono text-xs tabular-nums">{date?.clock || '–:–'}</span>
          <span className="whitespace-nowrap text-[10px] text-[#d9c494]">{date ? 'Год ' + String(date.year).padStart(4, '0') : 'Город'}</span>
          <span className="sr-only">Открыть городскую летопись</span>
        </summary>

        <section aria-label="Городская летопись" className="fixed top-[4.5rem] right-3 left-3 max-h-[min(70dvh,38rem)] overflow-y-auto rounded-lg border border-[#D4AF37]/45 bg-[#16100b]/95 p-4 text-sm text-[#eee1ca] shadow-2xl backdrop-blur-lg sm:absolute sm:top-[calc(100%+0.65rem)] sm:right-0 sm:left-auto sm:w-80">
          <h2 className="font-cinzel text-lg text-[#f3e5ab]">{world?.name || 'Городская летопись'}</h2>
          {date && <p className="mt-1 font-mono text-[11px] text-[#d5bf93]">{formatCityDate(date.day)} · {date.clock}</p>}
          {offline && <p className="mt-2 text-xs text-[#f0bc80]">Связь с городом прервана. Переподключаемся…</p>}
          {!world && !offline && <p className="mt-3">Загружаем летопись…</p>}
          {world && (
            <>
              <nav aria-label="Сведения о городе" className="my-3 flex flex-wrap gap-x-4 gap-y-1 border-b border-[#D4AF37]/25">
                {['Летопись', 'О городе', 'Курултай'].map(label => (
                  <button type="button" key={label} aria-pressed={page === label} onClick={() => setPage(label)}
                    className={'min-h-10 border-b-2 text-sm ' + (page === label ? 'border-[#d4af37] text-[#f3e5ab]' : 'border-transparent text-[#c8bca6]')}>{label}</button>
                ))}
              </nav>
              {page === 'Летопись' ? <>
                <ol className="space-y-3">
                  {world.events.slice(0, limit).map((event, i) => (
                    <li key={event.id}>
                      {world.events[i - 1]?.day !== event.day && <h3 className="mb-1 text-xs font-semibold text-[#d9bf83]">{formatCityDate(event.day)}</h3>}
                      <p className="border-l border-[#D4AF37]/30 pl-3 text-sm leading-relaxed">{event.text}</p>
                    </li>
                  ))}
                </ol>
                {!world.events.length && <p className="py-2 text-sm">Первая запись ещё впереди.</p>}
                {limit < world.events.length && <button type="button" className="mt-3 min-h-10 text-xs text-[#ead292] underline underline-offset-4"
                  onClick={() => setLimit(n => n + 6)}>Более ранние записи</button>}
              </> : page === 'Курултай' ? <DivineCouncil council={world.divineCouncil} orders={world.councilOrders}/> : <div>
                <details className="border-b border-[#D4AF37]/20">
                  <summary className="cursor-pointer py-3 text-sm text-[#f3e5ab]">Конституция Алтынсу</summary>
                  <p className="mb-3 text-xs text-[#d5bf93]">Редакция {constitution.revision}</p>
                  <ol className="mb-3 space-y-3 text-xs text-[#e2d5bd]">{constitution.articles.map(article=><li key={article.id}>
                    <strong className="text-[#f3e5ab]">{article.title}</strong><p className="mt-1">{article.text}</p>
                  </li>)}</ol>
                </details>
                {Object.values(world.reliefEvents ?? {}).map(census=><details key={census.id} className="border-b border-[#D4AF37]/20">
                  <summary className="cursor-pointer py-3 text-sm text-[#f3e5ab]">Переселенцы из {census.origin}</summary>
                  <p className="mb-2 text-xs leading-relaxed">{census.total} прибывших · {census.adults} взрослых · {census.children} детей. Семей: {census.families}.</p>
                  <p className="mb-2 text-xs leading-relaxed">В постоянных домах: {census.settlement?.permanent ?? 0}. Во временных приютах: {census.settlement?.temporary ?? 0}.</p>
                  <p className="mb-2 text-xs leading-relaxed">Ремесленников: {census.roles.artisan ?? 0}, музыкантов: {census.roles.musician ?? 0}, ученых: {census.roles.scholar ?? 0}.</p>
                  <ul className="mb-3 space-y-1 text-xs">{census.notables.map(p=><li key={p.id}>{p.name} — {{artisan:'выдающийся ремесленник',musician:'выдающийся музыкант',scholar:'выдающийся ученый'}[p.role]}</li>)}</ul>
                </details>)}
                {world.education && <details className="border-b border-[#D4AF37]/20">
                  <summary className="cursor-pointer py-3 text-sm text-[#f3e5ab]">Образование</summary>
                  <p className="mt-2 text-xs text-[#d5bf93]">Всего детей до 16 лет · {world.education.children ?? '—'}. Младше трёх лет · {world.education.under3 ?? '—'}.</p>
                  <dl className="mt-3 grid grid-cols-2 gap-3 text-center">
                    {[[world.education.enrolled?.nursery ?? world.education.nursery,'В детских садах'],
                      [world.education.enrolled?.school ?? world.education.school,'В школах']].map(([n,title])=><div key={title}>
                      <dt className="text-xs text-[#d5bf93]">{title}</dt>
                      <dd className="mt-1 font-mono text-xl text-[#f3e5ab]">{n}</dd>
                    </div>)}
                  </dl>
                  <p className="mt-3 text-xs text-[#d5bf93]">{world.education.holiday ? 'Сегодня выходной. Показано зачисленных детей.' : 'Сегодня на занятиях · '+world.education.nursery+' в садах, '+world.education.school+' в школах.'}</p>
                  {world.education.unserved && <p className="mt-2 text-xs text-[#e8bd85]">Ожидают места · {world.education.unserved.nursery} в садах, {world.education.unserved.school} в школах.</p>}
                  <p className="mt-1 text-xs text-[#d5bf93]">Педагогов на смене · {world.education.holiday ? 0 : world.education.teachers}</p>
                </details>}
                {world.care && <details className="border-b border-[#D4AF37]/20">
                  <summary className="cursor-pointer py-3 text-sm text-[#f3e5ab]">Помощь жителям</summary>
                  <p className="mb-3 text-xs text-[#d5bf93]">Больных · {world.care.patients}. Помощь получили · {world.care.treated}. Ждут помощи · {world.care.waiting}.</p>
                  <p className="mb-3 text-xs text-[#d5bf93]">Лекарей · {world.care.healers}. Лечебных дворов · {world.care.posts}.</p>
                  <h3 className="mb-2 text-xs font-semibold text-[#f3e5ab]">Приёмная совета</h3>
                  <ul className="mb-3 space-y-1 text-xs text-[#d5bf93]">{(world.petitions?.reports ?? []).map(r=><li key={r.district+r.kind}>
                    {r.district} · {{health:'помощь больным',house:'жильё',well:'вода',food:'еда',culture:'культурная жизнь',school:'обучение',nursery:'детские сады'}[r.kind]} · {r.affected} жит.
                  </li>)}</ul>
                  {!world.petitions?.reports?.length && <p className="mb-3 text-xs text-[#d5bf93]">Затяжных обращений сейчас нет.</p>}
                </details>}
                {world.cemetery && <BurialBook cemetery={world.cemetery}/>}
                <details className="border-b border-[#D4AF37]/20">
                  <summary className="cursor-pointer py-3 text-sm text-[#f3e5ab]">Жители и жильё</summary>
                  <dl className="my-4 grid grid-cols-3 gap-2 border-y border-[#D4AF37]/25 py-3">
                    {[[world.population, 'Жителей'], [world.grain, 'Зерно'], [world.treasury, 'Казна']].map(([value, label]) => (
                      <div key={label}>
                        <dt className="text-xs text-[#d5bf93]">{label}</dt>
                        <dd className="mt-1 font-mono text-lg tabular-nums">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  {world.housing?.reserve !== undefined && (
                    <p className="mb-3 text-xs text-[#d5bf93]">
                      Свободно мест в жилье: {world.housing.vacant} из {world.housing.capacity}. Цель резерва: {world.housing.reserve} (10%).
                    </p>
                  )}
                  {economy?.drought && (
                    <p className="mb-3 text-xs text-[#e1bc8a]">
                      Засуха. Вода на день: {economy.water.supply} из {economy.water.demand} необходимых мер.
                    </p>
                  )}
                </details>
                <details className="border-b border-[#D4AF37]/20">
                  <summary className="cursor-pointer py-3 text-sm text-[#f3e5ab]">Совет и казна</summary>
                  <h3 className="mb-1 font-semibold text-[#f3e5ab]">Городской совет</h3>
                  <ul className="mb-3 grid gap-0.5 text-xs text-[#e2d5bd]">
                    {world.council.map(({ id, name, role }) => <li key={id}>{name} · {role}</li>)}
                  </ul>
                  {world.wards?.length > 0 && <details className="mb-3 text-xs text-[#d5bf93]">
                    <summary className="cursor-pointer">Главы районов · {world.wards.length}</summary>
                    {world.administration && <p className="mt-2">В районах с главами · {world.administration.delegated} жителей. Под прямым управлением совета · {world.administration.direct}. Всего · {world.administration.residents}.</p>}
                    <ul className="mt-2 space-y-2">{world.wards.map(ward => <li key={ward.district}>
                      <strong>{ward.district}</strong> · {ward.name}
                      <div>Всего жителей района · {ward.residents}</div>
                      <div>{ward.request ? 'Запрос в совет — '+BUILDINGS[ward.request.kind].name+'. Затронуто жителей · '+ward.request.affected : 'Срочных запросов нет'}</div>
                    </li>)}</ul>
                  </details>}
                  {world.crisisManager && <details className="mb-3 text-xs text-[#d5bf93]">
                    <summary className="cursor-pointer">Кризисный управляющий · {world.crisisManager.name}</summary>
                    <p className="mt-2">{world.crisisManager.current?.name ?? 'Срочных мер сейчас не требуется.'}</p>
                    <p className="mt-1">Проверено решений · {world.crisisManager.reviews}. {world.crisisManager.pending && 'Следующая оценка · '+formatCityDate(world.crisisManager.pending.reviewDay)}</p>
                    <ul className="mt-2 space-y-1">{world.crisisManager.history.slice(0,3).map(h=><li key={h.reviewed}>
                      {h.name} · {h.result>0?'положение улучшилось':h.result<0?'положение ухудшилось':'заметного улучшения пока нет'}
                    </li>)}</ul>
                  </details>}
                  {world.councilDecision && <p className="mb-3 text-xs text-[#d5bf93]">
                    {formatCityDate(world.councilDecision.day)} · Совет выбрал {BUILDINGS[world.councilDecision.kind].name}.
                    {' '}{world.councilDecision.reason}.
                    {' '}{world.councilDecision.location}
                    {world.councilDecision.alternatives.length > 0 && ' Также обсуждали: ' + world.councilDecision.alternatives.map(kind => BUILDINGS[kind].name).join(', ') + '.'}
                  </p>}
                  {project && (
                    <p className="mb-3 border border-[#D4AF37]/30 px-2.5 py-2 text-xs">
                      {{build: 'Строительство', repair: 'Ремонт', demolish: 'Разбор', upgrade: 'Надстройка'}[project.action]} · {!project.pocket && world.lots[project.lot]?.garden ? 'усадьба с огородом' : BUILDINGS[project.kind].name}
                      <span className="mt-1 block text-[#d5bf93]">{plotAt(project.lot, world.districts).district} · Ещё {project.ends - world.day} дн.</span>
                    </p>
                  )}
                  {world.budget && (
                    <p className="mb-3 text-xs text-[#d5bf93]">За день: +{Math.floor(world.budget.income)} / −{Math.floor(world.budget.expenses)} монет. Резерв: {world.budget.reserve} · Материалы: {world.materials}
                      {world.budget.marketLevy != null && <span className="mt-1 block">В том числе рыночный сбор с ремесленных продаж · {world.budget.marketLevy.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} мон.</span>}
                    </p>
                  )}
                  {economy?.finance?.conserving && (
                    <p className="mb-3 text-xs text-[#d5bf93]">Казна экономит на приглашениях и ищет больше покупателей для мастерских.</p>
                  )}
                  {economy?.profitTax && <div className="mb-3 text-xs text-[#e2d5bd]">
                    <h3 className="mb-1 font-semibold text-[#f3e5ab]">Налог на прибыль · {Math.round(economy.profitTax.rate * 100)}%</h3>
                    {economy.profitTax.last && <p>Собрано {formatCityDate(economy.profitTax.last.day)} · мастерские {economy.profitTax.last.workshops.toLocaleString('ru-RU', {maximumFractionDigits: 1})} мон., жилищная артель {economy.profitTax.last.housing.toLocaleString('ru-RU', {maximumFractionDigits: 1})} мон.</p>}
                    <p>Следующий сбор · {formatCityDate(economy.profitTax.next)}</p>
                  </div>}
                  <label className="block text-xs">Житель города
                    <select className="block w-full bg-stone-900 p-1" value={residentId} onChange={e=>setResidentId(e.target.value)}>
                      <option value="">Выбрать жителя</option>
                      {world.citizens.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </label>
                  {resident && <p className="my-2 text-xs">Поколение {resident.generation} · {Math.floor((world.day-resident.born)/365)} лет.
                    {resident.journey ? ' За день в пути '+resident.journey.distance+' ед., '+Math.round(resident.journey.time*24*60)+' мин. Стоимость пути — '+resident.journey.energy+' сил.' : ' На сегодня переходов нет.'}</p>}
                  {world.housing?.lastSupport?.coins > 0 && (
                    <p className="mb-3 text-xs text-[#d5bf93]">Помощь семьям за неделю · {world.housing.lastSupport.coins} монет на {world.housing.lastSupport.children} детей.</p>
                  )}
                </details>
                <details className="border-b border-[#D4AF37]/20">
                  <summary className="cursor-pointer py-3 text-sm text-[#f3e5ab]">Наука и открытия</summary>
                  {world.learning?.proposal && (
                    <div className="mb-3 text-xs text-[#e2d5bd]">
                      <h3 className="mb-1 font-semibold text-[#f3e5ab]">Предложение академии</h3>
                      <p>{world.learning.proposal.title}</p>
                    </div>
                  )}
                  {world.learning?.recorded > 0 && (
                    <p className="mb-3 text-xs text-[#d5bf93]">Проверенных работ в архиве академии: {world.learning.recorded}.</p>
                  )}
                  {world.learning?.experiment && (
                    <div className="mb-3 text-xs text-[#e2d5bd]">
                      <h3 className="mb-1 font-semibold text-[#f3e5ab]">Исследование</h3>
                      <p>{world.learning.experiment.topic ?? world.learning.experiment.name}</p>
                      {world.learning.experiment.researcher && <p>Ведёт {world.learning.experiment.researcher}</p>}
                      {world.learning.experiment.source && <p>Опирается на опыт «{world.learning.experiment.source}»</p>}
                      <p className="text-[#d5bf93]">До {formatCityDate(world.learning.experiment.ends)} · осталось {Math.max(0,world.learning.experiment.ends-world.day)} дн.</p>
                    </div>
                  )}
                  {world.learning?.lastStudy && <p className="mb-3 text-xs text-[#d5bf93]">
                    Последний завершённый опыт · {formatCityDate(world.learning.lastStudy.day)} · {world.learning.lastStudy.topic}.
                    {world.learning.lastStudy.success ? ' Опыт удался.' : ' Гипотеза не подтвердилась.'}
                  </p>}
                  {recentDiscoveries.length > 0 && (
                    <div className="mb-3">
                      <h3 className="mb-1 font-semibold text-[#f3e5ab]">Последние открытия</h3>
                      <ul className="space-y-0.5 text-xs text-[#e2d5bd]">
                        {recentDiscoveries.map(item => <li key={item.name + (item.day ?? '')}>{item.name}{item.day != null && ' · ' + formatCityDate(item.day)}</li>)}
                      </ul>
                    </div>
                  )}
                </details>
                <details className="border-b border-[#D4AF37]/20">
                  <summary className="cursor-pointer py-3 text-sm text-[#f3e5ab]">Праздники и музыка</summary>
                  {festivalStatus && (
                    <p className="mb-3 text-xs text-[#e2d5bd]">
                      <strong className="block text-[#f3e5ab]">{festival.name ?? 'Праздник первого света'}</strong>
                      {festivalStatus} · {formatCityDate(festival.celebration)}
                    </p>
                  )}
                  {economy?.holidays?.dates && <div className="mb-3 text-xs text-[#e2d5bd]">
                    <h3 className="mb-1 font-semibold text-[#f3e5ab]">Праздники, выбранные жителями</h3>
                    {economy.holidays.dates.map(h => <p key={h.name}>{h.name} · ночь на {formatCityDate(h.celebration)}</p>)}
                  </div>}
                  {concert && (
                    <div className="mb-3 text-xs text-[#e2d5bd]">
                      <h3 className="mb-1 font-semibold text-[#f3e5ab]">Концерт на площади</h3>
                      <p>{concert.performer} · {formatCityDate(concert.day)}</p>
                    </div>
                  )}
                </details>
                <details className="border-b border-[#D4AF37]/20">
                  <summary className="cursor-pointer py-3 text-sm text-[#f3e5ab]">Ремесло и торговля</summary>
                  {economy?.production && <div className="mb-3 text-xs text-[#d5bf93]">
                    <p>Мастерских · {economy.production.workshops}. Работников с учётом дороги · {economy.production.artisans}.</p>
                    <p className="mt-1">Выпуск за день · {Object.entries(economy.production.goods).map(([id,n])=>CRAFTS[id].name+" "+n.toFixed(1)).join(" · ")}</p>
                    {economy.production.shortages.length>0 && <p className="mt-1 text-[#e8bd85]">Производство сдерживает нехватка {economy.production.shortages.map(k=>({wood:"древесины",clay:"глины",metal:"металла"})[k]).join(", ")}.</p>}
                  </div>}
                  {economy?.extraction && <div className="mb-3 text-xs text-[#d5bf93]">
                    <h3 className="mb-2 font-semibold text-[#f3e5ab]">Сырьё и добыча</h3>
                    {economy.businessSupport && <p className="mb-2">Поддержано частных дел · {economy.businessSupport.recipients}. Помощь из казны · {economy.businessSupport.paid} монет.</p>}
                    <p>Глина · {economy.stock.clay ?? 0}. Камень · {economy.stock.stone ?? 0}. Руда · {economy.stock.ore ?? 0}. Металл · {economy.stock.metal ?? 0}.</p>
                    <ul className="mt-2 space-y-1">{economy.extraction.deposits.map(d=><li key={d.id}>{d.name} · добыто за день {Math.floor(d.lastYield ?? 0)}, осталось в пласте {Math.floor(d.remaining)}</li>)}</ul>
                  </div>}
                  {economy?.crafts?.length > 0 && (
                    <div className="mb-3 text-xs text-[#e2d5bd]">
                      <h3 className="mb-1 font-semibold text-[#f3e5ab]">Ремесло и торговля</h3>
                      <p>{economy.crafts.map(({ name, quantity }) => name + ' · ' + quantity).join(' / ')}</p>
                      {economy.craftShipment && (
                        <p className="mt-1 text-[#d5bf93]">
                          Заказ для города {economy.craftShipment.to} · {economy.craftShipment.via === 'river' ? 'судном' : 'караваном'}
                          <span className="block">{economy.craftShipment.orders.map(({ id, count }) => CRAFTS[id].name + ' · ' + count).join(' / ')}</span>
                        </p>
                      )}
                    </div>
                  )}
                </details>
                <details className="border-b border-[#D4AF37]/20">
                  <summary className="cursor-pointer py-3 text-sm text-[#f3e5ab]">Поселения и хозяйства</summary>
                  {economy?.outposts?.length > 0 && (
                    <ul className="mb-3 grid gap-0.5 text-xs text-[#e2d5bd]" aria-label="Поселения">
                      {economy.outposts.map(({ site, residents, homes }) => (
                        <li key={site}>{OUTPOSTS[site].name} · Жителей {residents} · Домов {homes}</li>
                      ))}
                    </ul>
                  )}
                  {economy?.farms?.length > 0 && (
                    <div className="mb-3">
                      <h3 className="mb-1 font-semibold text-[#f3e5ab]">Загородные хозяйства</h3>
                      <ul className="grid gap-1 text-xs text-[#e2d5bd]">
                        {economy.farms.map(({ site, grain, sheep, goats, cattle, fields, hay, sale, planted }) => (
                          <li key={site}>
                            <button type="button" className="underline underline-offset-2 hover:text-[#f3e5ab]"
                              onClick={(event) => {
                                const { x, z } = OUTPOSTS[site];
                                onLocateFarm({ x: x + Math.sign(x) * 6.4, z: z - 2 });
                                event.currentTarget.closest('[data-city-clock]').open = false;
                              }}>{OUTPOSTS[site].name}</button> · Полей {fields ?? 1} · Зерно {grain} · Овцы {sheep} · Козы {goats ?? 0} · Крупный скот {cattle ?? 0} · Сено {hay ?? 0}
                            {sale && <span className="block text-[#d5bf93]">Продано мяса {sale.meat} порц., шкур {sale.hides} шт. · {formatCityDate(sale.day)}</span>}
                            <span className="block text-[#d5bf93]">
                              {planted ? planted.crop + ' · Жатва ' + formatCityDate(planted.ripe) : 'Поле отдыхает'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </details>
              </div>}
            </>
          )}
        </section>
      </details>
      <aside
        aria-label="Сводка города"
        className="pointer-events-none absolute top-[calc(100%+0.55rem)] right-0 w-48 rounded-md border border-[#D4AF37]/40 bg-[#16100b]/88 px-2.5 py-2 text-[#eee1ca] shadow-lg backdrop-blur-sm peer-open:hidden sm:w-60 sm:px-3.5 sm:py-2.5"
      >
        <div className="mb-1.5 grid gap-0.5 text-[10px]">
          <strong className="text-[#f3e5ab] sm:text-xs">{world?.name ? world.name + ' · Летопись' : 'Городская летопись'}</strong>
          <span className="shrink-0 font-mono text-[#d5bf93]">{date ? formatCityDate(date.day) : '—'}</span>
        </div>
        {world ? (
          <>
            <dl className="grid grid-cols-3 gap-1.5 text-[10px]">
              {[[world.population, 'Жители'], [world.grain, 'Зерно'], [world.treasury, 'Казна']].map(([value, label]) => (
                <div key={label}>
                  <dt className="text-[#d5bf93]">{label}</dt>
                  <dd className="font-mono text-xs tabular-nums text-[#faf0dc]">{value}</dd>
                </div>
              ))}
            </dl>
            {(festivalStatus || latest) && <p className="mt-1.5 line-clamp-2 border-t border-[#D4AF37]/20 pt-1.5 text-[10px] leading-snug text-[#e2d5bd] sm:text-[11px]">{festivalStatus || latest.text}</p>}
            {offline && <p className="mt-1 text-[10px] text-[#f0bc80]">Связь прервана</p>}
          </>
        ) : (
          <p className="text-[10px] text-[#d5bf93]">{offline ? 'Переподключаемся…' : 'Загружаем данные…'}</p>
        )}
      </aside>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { Clock3 } from 'lucide-react';
import { calendarAt, estimateCityTime, formatCityDate } from '../world/calendar';
import { BUILDINGS, DISCOVERIES, LOTS } from '../world/catalog';

export default function CityClock({ world, offline }) {
  const [clockTick, setClockTick] = useState(() => performance.now());
  useEffect(() => {
    const timer = window.setInterval(() => setClockTick(performance.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  const now = world && estimateCityTime(world, clockTick);
  const date = world ? calendarAt(world.epoch, now) : null;
  const project = world?.project;
  const latest = world?.events[0];

  return (
    <div className="relative">
      <details className="peer relative">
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
          <h2 className="font-cinzel text-lg text-[#f3e5ab]">Городская летопись</h2>
          {date && <p className="mt-1 font-mono text-[11px] text-[#d5bf93]">{formatCityDate(date.day)} · {date.clock}</p>}
          {offline && <p className="mt-2 text-xs text-[#f0bc80]">Связь с городом прервана. Переподключаемся…</p>}
          {!world && !offline && <p className="mt-3">Загружаем летопись…</p>}
          {world && (
            <>
              <dl className="my-4 grid grid-cols-3 gap-2 border-y border-[#D4AF37]/25 py-3">
                {[[world.population, 'Жителей'], [world.grain, 'Зерно'], [world.treasury, 'Казна']].map(([value, label]) => (
                  <div key={label}>
                    <dt className="text-xs text-[#d5bf93]">{label}</dt>
                    <dd className="mt-1 font-mono text-lg tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="mb-3 text-xs text-[#d5bf93]">Родилось {world.births} · Умерло {world.deaths}</p>
              <h3 className="mb-1 font-semibold text-[#f3e5ab]">Городской совет</h3>
              <ul className="mb-3 grid gap-0.5 text-xs text-[#e2d5bd]">
                {world.council.map(({ id, name, role }) => <li key={id}>{name} · {role}</li>)}
              </ul>
              {project && (
                <p className="mb-3 border border-[#D4AF37]/30 px-2.5 py-2 text-xs">
                  {{build: 'Строительство', repair: 'Ремонт', demolish: 'Разбор'}[project.action]} · {BUILDINGS[project.kind].name}
                  <span className="mt-1 block text-[#d5bf93]">{LOTS[project.lot].district} · Ещё {project.ends - world.day} дн.</span>
                </p>
              )}
              {world.discoveries.length > 0 && (
                <p className="mb-3 text-xs text-[#e2d5bd]">{DISCOVERIES.filter(({ id }) => world.discoveries.includes(id)).map(({ name }) => name).join(' · ')}</p>
              )}
              <h3 className="mb-2 font-semibold text-[#f3e5ab]">Последние события</h3>
              <ol className="space-y-2.5">
                {world.events.slice(0, 9).map((event) => (
                  <li key={event.id} className="border-l border-[#D4AF37]/40 pl-2.5 text-xs leading-relaxed">
                    <span className="block text-[10px] text-[#d5bf93]">
                      {formatCityDate(event.day)}
                      {event.actorName && ' · ' + event.actorName}
                    </span>
                    {event.text}
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      </details>
      <aside
        aria-label="Сводка города"
        className="pointer-events-none absolute top-[calc(100%+0.55rem)] right-0 w-48 rounded-md border border-[#D4AF37]/40 bg-[#16100b]/88 px-2.5 py-2 text-[#eee1ca] shadow-lg backdrop-blur-sm peer-open:hidden sm:w-60 sm:px-3.5 sm:py-2.5"
      >
        <div className="mb-1.5 grid gap-0.5 text-[10px]">
          <strong className="text-[#f3e5ab] sm:text-xs">Городская летопись</strong>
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
            {latest && <p className="mt-1.5 line-clamp-2 border-t border-[#D4AF37]/20 pt-1.5 text-[10px] leading-snug text-[#e2d5bd] sm:text-[11px]">{latest.text}</p>}
            {offline && <p className="mt-1 text-[10px] text-[#f0bc80]">Связь прервана</p>}
          </>
        ) : (
          <p className="text-[10px] text-[#d5bf93]">{offline ? 'Переподключаемся…' : 'Загружаем данные…'}</p>
        )}
      </aside>
    </div>
  );
}

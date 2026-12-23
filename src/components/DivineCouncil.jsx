import { formatCityDate } from '../world/calendar';

const traitNames={initiative:'Инициативность',empathy:'Забота о людях',frugality:'Бережливость',diplomacy:'Дипломатия',openness:'Открытость идеям',riskTolerance:'Готовность к риску'};
const statusNames={pending:'Ждет условий',assigned:'Поручено службе',started:'Выполняется',done:'Выполнено',deferred:'Оставлено на рассмотрение',expired:'Не исполнено в срок'};
export default function DivineCouncil({council,orders=[]}){
  if(!council)return <p className="py-3 text-sm leading-relaxed text-[#d5bf93]">Староста созовёт совет. Писарь сохранит здесь слова собравшихся и решения на новый год.</p>;
  const current=council.current;
  return <div className="space-y-5 text-sm leading-relaxed">
    <header className="relative overflow-hidden border-y border-[#d4af37]/30 bg-gradient-to-br from-[#8d6532]/15 to-transparent px-4 py-5">
      <div aria-hidden="true" className="absolute right-3 top-1 text-7xl leading-none text-[#d4af37]/10">✧</div>
      <p className="text-[9px] uppercase tracking-[0.28em] text-[#b79b62]">Дом совета · Алтынсу</p>
      <h3 className="mt-2 font-cinzel text-xl text-[#f3e5ab]">Слова под куполом</h3>
      <p className="mt-3 text-xs leading-6 text-[#d5bf93]">Раз в год главы районов приходят к старосте: вспоминают прошлые решения и вместе намечают путь вперёд.</p>
      <p className="mt-3 text-[11px] italic text-[#b9a47d]">Каждый отвечает за своё дело, а староста разрешает споры.</p>
    </header>
    {!current&&!council.reports?.length&&<div className="border-l-2 border-[#d4af37]/40 py-2 pl-4"><p className="text-[#f3e5ab]">До следующего совета</p><p className="mt-1 text-xs text-[#c9b895]">Слободы живут своими заботами. Староста ждёт глав на ближайший совет; указы ещё не скреплены печатью.</p></div>}
    {council.lastError&&current&&<p role="status" className="border-l border-[#a67b3a]/50 pl-3 text-xs italic text-[#c7ae82]">Обсуждение задержалось. Новые указы пока не утверждены; город следует прежним решениям.</p>}
    {current&&<details open className="border-b border-[#D4AF37]/20 pb-3">
      <summary className="cursor-pointer py-2 font-semibold text-[#f3e5ab]">Совет под куполом · {formatCityDate(current.day)}</summary>
      <p className="mb-3 text-xs text-[#d5bf93]">{{discussion:'Слово держат руководители',replies:'Спорят и ищут согласие',audit:'Староста сверяет принятые решения'}[current.stage]} · {new Set(current.turns.map(t=>t.agent)).size} из {current.participants.length}</p>
      {!current.turns.length&&<p className="text-xs italic text-[#c9b895]">Писарь разложил донесения. Совет ещё не взял слово.</p>}
      {current.turns.length>0&&!current.summary&&<p className="text-xs italic text-[#c9b895]">Руководители обсуждают развитие города. Общий план появится здесь после решения старосты.</p>}
      {current.summary&&<p className="mt-3 text-[#f3e5ab]">{current.summary}</p>}
    </details>}
    {(council.reports??[]).map(report=><details key={report.month} className="border-b border-[#D4AF37]/20 pb-2">
      <summary className="cursor-pointer py-2 font-semibold text-[#f3e5ab]">{report.failed?'Прерванное заседание':'Свиток решений'} · {formatCityDate(report.day)}</summary>
      <p className="mt-2">{report.summary}</p>
      {!!report.disagreements?.length&&<><p className="mt-3 font-semibold">Остались разногласия</p><ul className="mt-1 space-y-2">{report.disagreements.map((s,i)=><li key={i}>{s}</li>)}</ul></>}
      <ul className="mt-3 space-y-3">{orders.filter(o=>o.meeting===report.month).map(o=><li key={o.id}><p className="font-semibold">{o.plan}</p><p className="text-[#d5bf93]">{o.name} · {statusNames[o.status]??'Принято'}</p>{o.result&&<p>{o.result}</p>}</li>)}</ul>
      {report.audit&&<section aria-label="Обзор трёх месяцев" className="mt-3 border-t border-[#D4AF37]/20 pt-3"><h3 className="font-semibold text-[#f3e5ab]">Три месяца пути</h3><p className="mt-2">{report.audit.status==='budget'?'Большой свод ещё не завершён. Решения месяца остаются в силе.':report.audit.assessment}</p>
        <ul className="mt-2 space-y-2">{report.audit.risks?.map((s,i)=><li key={i}>Риск: {s}</li>)}{report.audit.recommendations?.map((s,i)=><li key={i}>{s}</li>)}</ul>
        <p className="mt-2 text-[#d5bf93]">{report.audit.nextQuarter}</p></section>}
      {report.nextReview&&<p className="mt-3 text-[#d5bf93]">Следующая проверка: {report.nextReview}</p>}
    </details>)}
    <details><summary className="cursor-pointer py-2 text-xs font-semibold uppercase tracking-wider text-[#cfb982]">Лица совета</summary><div className="space-y-3">{council.agents.map(m=><details key={m.key} className="border-t border-[#d4af37]/10"><summary className="cursor-pointer py-3 text-xs"><span className="text-[#f3e5ab]">{m.name}</span><span className="mt-1 block text-[#a99471]">{m.title}{m.district?' · '+m.district:''}</span></summary><p className="text-xs">{m.task}</p><dl className="my-3 space-y-2">{Object.entries(m.leadership).map(([k,v])=><div key={k} className="flex justify-between gap-2 text-[11px]"><dt className="text-[#b5a183]">{traitNames[k]??k}</dt><dd className="text-[#dfc996]">{v>=75?'Сильная черта':v>=45?'Умеренная':'Сдержанная'}</dd></div>)}</dl></details>)}</div></details>
  </div>;
}

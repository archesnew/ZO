import { BUILDINGS } from '../src/world/catalog.js';

const sectorFocus={
  keeper:'Урожай, новые поля, животноводство, хранение и доставка продовольствия; как уменьшить тяжёлый труд и потери.',
  builder:'Жильё, дороги и мосты, материалы, ближайшая застройка, доступность работы и услуг; как уменьшить время в пути.',
  treasury:'Доходы, торговля, производство, предпринимательство, налоги и окупаемость; как создать рабочие места и улучшить достаток семей.',
  trade:'Внешняя торговля: спрос соседних городов, поставки сырья, сбыт ремесленных товаров, транспорт и выручка.',
  scribe:'Культура, музыка, праздники, память и образование; как сделать жизнь богаче и передавать знания.',
  crisis:'Здоровье, помощь, уязвимость и последствия прошлых мер; как снизить риск кризисов, не останавливая развитие.',
  science:'Опыты, передача знаний, продуктивность и применение исследований; как облегчить конкретный труд жителей.',
  ward:'Собственный район: местные рабочие места, расстояния, жильё, помощь и специализация. Ищи улучшение именно здесь.',
  steward:'Согласуй предложения разных сфер, разреши споры и оцени пользу для жизни людей.'
};

export const councilCharter=`Главная цель — чтобы жизнь людей в Алтынсу год от года становилась лучше: легче работать, удобнее жить, доступнее обучение и помощь. Новая эпоха и рост ради роста не обязательны.
Разберите прошлый год: что выполнено, что не удалось, почему и чему научились. При отсутствии сопоставимых данных не выдумывайте улучшения. Обсуждайте жизнь семей, работу и доходы, производство и торговлю, поля и фермы, добычу и разведку, жильё и дороги, науку, культуру и помощь жителям. Главы районов знают местные нужды; староста согласует их планы и разрешает споры.
Проверка средств и материалов — часть принятия решений, а не годовой план сама по себе. Если денег не хватает, предложите реальные способы заработка через производство и торговлю; если не хватает сырья — разведку, добычу или закупку; если нет места — поиск подходящей земли и связь с городом. Назначайте исполнителей и сроки. Соблюдайте стоимость, потребности жителей и ограничения движка, не называйте идею выполненным проектом.
Отчет для жителей: результаты и ошибки прошлого года; решения и ответственные на следующий год; цели на пять лет; идеи, которым ещё не хватает условий; как отслеживается исполнение. Срочную помощь оказывают без ожидания следующего собрания.`;

const months=[31,28,31,30,31,30,31,31,30,31,30,31];
export function monthAt(day) {
  let d=day%365,m=0;while(d>=months[m])d-=months[m++];
  return Math.floor(day/365)*12+m;
}
const professions={
  steward:{title:'Староста',task:'Общее благополучие, стратегия, согласование проектов и разногласий. Сравнивай пользу, расходы и последствия для жителей.',actions:['build','explore','farm','research','tax','supply','trade','culture','wait']},
  keeper:{title:'Хранитель запасов',task:'Еда, питьевая вода, урожай, животные, порча запасов и снабжение. Поддерживай запас на неурожай.',actions:['build','farm','explore','wait']},
  builder:{title:'Смотритель построек',task:'Жилье, свободные места для семей, удобное расположение зданий, расстояния и материалы. Используй свободную землю без разрывов застройки.',actions:['build','explore','wait']},
  scribe:{title:'Хранитель культуры и образования',task:'Школы рядом с детьми, обучение, музыка, праздники, памятники и сохранение знаний поколений.',actions:['build','research','culture','wait']},
  crisis:{title:'Кризисный управляющий',task:'Предупреждай голод и болезни; проверяй доступность лечения, предлагай лечебные дворы и приглашение лекарей, оценивай результаты мер.',actions:['build','explore','farm','wait']},
  science:{title:'Руководитель академии наук',task:'Выбирай исследования из реальных проблем города. Предлагай проверяемые опыты, учитывай предыдущие неудачи. Открытие требует труда, времени и испытания.',actions:['research','explore','wait']},
  treasury:{title:'Казначей',task:'Доходы, налоги на прибыль, расходы, рабочие места и поддержка частного производства. Не истощай казну и не повышай налоги ради самого накопления.',actions:['tax','build','supply','trade','wait']},
  trade:{title:'Управляющий внешней торговлей',task:'Торговля с соседними городами, поставки сырья, поиск покупателей, караваны и доходы. Согласовывай расходы с казначеем.',actions:['trade','supply','explore','wait']},
  ward:{title:'Глава района',task:'Самостоятельно оценивай район и предлагай нужные жителям рабочие места, жильё, помощь, лечебные дворы и места отдыха. Договаривайся с соседями.',actions:['build','wait']}
};
const cityActions=['build','explore','farm','research','tax','supply','trade','culture','wait'];
const trim=(s,n=700)=>typeof s==='string'?s.trim().slice(0,n):'';
export const prohibitedAnnualTopic = value => /колод(?:ец|ца|цу|цем|це|цы|цев|цам|цами|цах|езн[а-яё]*)|\bwell\b|детск(?:ий|ого|ому|им|ом|ие|их|ими) сад[а-яё]*|садик[а-яё]*|яс(?:ли|лей|лям|лях|ельн[а-яё]*)|школ[а-яё]*/iu.test(typeof value==='string'?value:JSON.stringify(value));
export function cleanAnnualText(value){
  return typeof value==='string'?value.split(/(?<=[.!?])\s+/u).filter(s=>!prohibitedAnnualTopic(s)).join(' ').trim():'';
}
function cleanAnnualProposal(proposal){
  const result={...proposal};
  for(const key of ['problem','plan','reason']) result[key]=cleanAnnualText(result[key]);
  if(['well','nursery','school'].includes(result.kind)||!result.plan||!result.reason){
    result.action='wait';delete result.kind;delete result.field;delete result.topic;delete result.rate;
    result.plan=result.plan||'Предложение требует переработки по городской повестке.';
    result.reason=result.reason||'Руководитель продолжит работу в своей области.';
  }
  return result;
}
function personality(p){
  const t=p.traits??{};
  return {initiative:Math.round(((t.diligence??50)+(t.curiosity??50))/2),empathy:t.sociability??50,
    frugality:t.caution??50,diplomacy:Math.round(((t.sociability??50)+100-(t.caution??50))/2),
    openness:t.curiosity??50,riskTolerance:100-(t.caution??50)};
}
export function councilMembers(world,state) {
  const living=new Map(world.citizens.map(p=>[p.id,p]));
  const entries=(world.council??[]).filter(m=>living.has(m.personId)).map(m=>({id:m.id,personId:m.personId,office:m.id}));
  for(const ward of world.wards??[])if(living.has(ward.head))entries.push({id:'ward:'+ward.district,personId:ward.head,office:'ward',district:ward.district});
  const appointed=new Set(entries.map(m=>m.personId));
  for(const [office,score]of [['science',p=>(p.skills?.scholarship??0)+(p.traits?.curiosity??0)],['treasury',p=>(p.skills?.trade??0)+(p.traits?.caution??0)],['trade',p=>(p.skills?.trade??0)+(p.traits?.sociability??0)]]){
    const eligible=world.citizens.filter(p=>p.outpost==null&&p.ageDays>=18*365&&!appointed.has(p.id));
    const previous=state.members?.find(m=>m.office===office);
    const person=eligible.find(p=>p.id===previous?.personId)??eligible.sort((a,b)=>score(b)-score(a))[0];
    if(person){entries.push({id:office,personId:person.id,office});appointed.add(person.id);}
  }
  state.agents??={};
  return entries.map(entry=>{
    const p=living.get(entry.personId),key=entry.id+':'+p.id;
    const memory=state.agents[key]??={leadership:personality(p),notes:[],outcomes:[]};
    return {...entry,key,name:p.name,...(professions[entry.office]??professions.ward),actions:cityActions,leadership:memory.leadership};
  });
}
export function facts(w,district){
  const people=w.citizens.filter(p=>p.outpost==null&&(!district||p.district===district));
  const mean=key=>Math.round(people.reduce((n,p)=>n+(p.needs?.[key]??0),0)/Math.max(1,people.length));
  return {day:w.day,population:people.length,treasury:Math.floor(w.treasury),reserve:Math.ceil(w.budget?.reserve??100),
    grain:Math.floor(w.grain),materials:Math.floor(w.materials),tax:w.economy.profitTax?.rate,
    needs:Object.fromEntries(['hunger','thirst','health','energy','social','inspiration'].map(k=>[k,mean(k)])),
    education:w.education&&{eligible:w.education.eligible,unserved:w.education.unserved,enrolled:w.education.enrolled,teachers:w.education.teachers},housing:{unhoused:people.filter(p=>p.home==null||p.home<=-1000).length},
    complaints:(w.petitions?.reports??[]).filter(r=>!district||r.district===district).map(r=>({kind:r.kind,affected:r.affected,district:r.district})),
    farms:w.economy.farms.map(f=>({site:f.site,fields:f.fields??1,grain:Math.floor(f.grain),sheep:f.sheep,harvestHistory:f.harvestHistory??[]})),
    resources:w.economy.stock,project:w.project,experiment:w.learning.experiment,
    finance:w.economy.finance,annualFinance:w.economy.annualFinance,profitTax:w.economy.profitTax?.last,budget:w.budget,
    production:w.economy.production,industry:w.economy.industry,crafts:w.economy.crafts && {skills:w.economy.crafts.skills,stock:w.economy.crafts.stock},
    trade:{delivery:w.economy.delivery,shipment:w.economy.crafts?.shipment},
    culture:{concert:w.economy.concert,festival:w.economy.festival,holidays:w.economy.holidays},
    care:w.care,crisisReviews:(w.crisisManager?.history??[]).slice(0,5),
    studies:(w.learning.archive??[]).slice(0,5),extraction:w.economy.extraction?.deposits?.map(d=>({kind:d.kind,status:d.status,remaining:Math.floor(d.remaining??0)})),
    buildings:w.lots.reduce((n,l)=>{if(l?.status==='ready')n[l.kind]=(n[l.kind]??0)+1;return n;},{}),
    previousStudy:w.learning.archive?.[0],exploration:w.exploration?.lastResult};
}
export function validateProposal(raw,member,world){
  const action=raw?.action;
  if(!member.actions.includes(action))throw Error('action outside responsibility');
  const result={action,problem:trim(raw.problem),plan:trim(raw.plan),reason:trim(raw.reason),
    replyTo:trim(raw.replyTo,120),stance:['support','object','compromise','new'].includes(raw.stance)?raw.stance:'new'};
  if(!result.plan||!result.reason)throw Error('empty proposal');
  if(action==='build'){
    if(!BUILDINGS[raw.kind])throw Error('unknown building');
    result.kind=raw.kind;
    result.district=member.district??(typeof raw.district==='string'&&world.districts?.some(d=>d?.name===raw.district)?raw.district:undefined);
  }
  if(action==='research'){
    if(!['food','building','trade','culture'].includes(raw.field))throw Error('unknown research field');
    result.field=raw.field;result.topic=trim(raw.topic,160);if(!result.topic)throw Error('empty topic');
  }
  if(action==='tax'){
    if(!Number.isFinite(raw.rate)||raw.rate<.04||raw.rate>.18)throw Error('invalid tax rate');
    result.rate=Math.round(raw.rate*100)/100;
  }
  return result;
}

// Do not mistake a passive statement for a job, or approve the same project
// twice. Prefer executable proposals from different responsibilities.
export function selectCouncilDecisions(turns,accepted,world,limit=8){
  const ids=new Set(accepted), open=world.councilOrders??[];
  const eligible=turns.filter(t=>t.action!=='wait' && ids.has(t.id));
  const used=new Set(),offices=new Set(),result=[];
  const insert=t=>{
    if(t.action==='build' && ['well','nursery','school'].includes(t.kind))return;
    const key=t.action==='build'?['build',t.kind,t.district??''].join(':'):t.action==='research'?['research',t.field,t.topic].join(':'):t.action;
    if(used.has(key)||open.some(o=>['pending','started','assigned'].includes(o.status) && o.action===t.action && (t.action!=='build'||o.kind===t.kind&&o.district===t.district)))return;
    used.add(key);offices.add(t.office);result.push(t.id);
  };
  for(const t of eligible)if(!offices.has(t.office))insert(t);
  for(const t of eligible)if(result.length<limit)insert(t);
  return result.slice(0,limit);
}
// Ask for a correction only when an executable, unblocked proposal exists in
// an omitted area. Never silently approve an idea the chair did not accept.
export function omittedCouncilOffices(turns, accepted, world){
  const chosen=selectCouncilDecisions(turns,accepted,world);
  const available=selectCouncilDecisions(turns,turns.map(t=>t.id),world);
  const chosenOffices=new Set(turns.filter(t=>chosen.includes(t.id)).map(t=>t.office));
  return [...new Set(turns.filter(t=>available.includes(t.id)&&t.office&&t.office!=='ward'&&!chosenOffices.has(t.office)).map(t=>t.office))];
}
export function publicCouncil(state){
  if(!state)return null;
  const current=state.current;
  return {version:state.version??0,enabled:state.enabled,lastError:state.lastError,
    current:current?{day:current.day,stage:current.stage,summary:current.summary,
      turns:(current.turns??[]).map(t=>({agent:t.agent})),participants:(current.participants??[]).map(p=>({key:p.key}))}:null,
    reports:(state.reports??[]).map(r=>({month:r.month,day:r.day,summary:r.summary,failed:r.failed,
      disagreements:r.disagreements,nextReview:r.nextReview,audit:r.audit})),
    agents:(state.members??[]).map(({key,name,title,district,task,leadership})=>({key,name,title,district,task,leadership}))};
}
export function applyCouncilOrders(w,record){
  const council=w.divineCouncil;if(!council)return;
  w.councilOrders??=[];
  for(const order of council.orders??[]){
    if(w.councilOrders.some(o=>o.id===order.id))continue;
    w.councilOrders.push({...order,status:'pending'});
  }
  // Migrate only the explicitly identified commitments from the existing
  // annual report. Keep the original record intact and make each job idempotent.
  const annual=(council.reports??[]).find(r=>!r.failed&&r.month===84&&typeof r.summary==='string');
  if(annual && w.day<annual.finished+365){
    for(const [action,pattern,plan] of [
      ['supply',/закупк[ауи] сырья/i,'Организовать закупку и доставку сырья для мастерских'],
      ['culture',/музыкальн.{0,30}встреч/i,'Провести музыкальное выступление на действующей площадке']
    ]){
      const id='annual:'+annual.month+':'+action;
      if(pattern.test(annual.summary)&&!w.councilOrders.some(o=>o.id===id))w.councilOrders.push({id,action,plan,day:w.day,until:annual.finished+365,meeting:annual.month,status:'pending'});
    }
  }
  const review=council.midyear;
  if(review?.finished!=null && w.lastMidyearSummary!==review.year){
    const actions=(review.decisions??[]).filter(d=>d.accepted);
    const labels={build:'стройки',research:'исследования',explore:'разведку',farm:'хозяйства',tax:'налоги',supply:'снабжение',trade:'торговлю',culture:'культурные события'};
    const kinds=[...new Set(actions.map(a=>labels[a.action]).filter(Boolean))];
    record(w,'steward',kinds.length?'За полгода руководители продолжили городской план и направили в работу: '+kinds.join(', ')+'.':'За полгода руководители оценили городской план; новых поручений не назначено.');
    w.lastMidyearSummary=review.year;
  }
  for(const o of w.councilOrders){
    if(o.action==='wait'&&o.status==='done'){o.status='deferred';o.result='Идея оставлена на рассмотрение; действие не назначено';}
    if(o.status==='started'&&o.action==='build'&&o.kind==='well'&&(w.streetWells??[]).some(well=>well.host===o.lot&&well.status==='ready'&&well.built>=o.started)){o.status='done';o.result='Постройка открыта для жителей';}
    if(o.status==='started'&&w.lots[o.lot]?.status==='ready'&&w.lots[o.lot]?.built>=o.started){o.status='done';o.result='Постройка открыта для жителей';}
    if(o.status==='assigned'&&o.action==='research'&&w.learning.archive.some(s=>s.topic===o.topic&&s.day>=o.day)){o.status='done';o.result='Опыт проведён; выводы сохранены академией';}
    if(o.status==='assigned'&&o.action==='explore'&&(w.exploration?.completed??0)>(o.before??0)){o.status='done';o.result='Караван вернулся с результатами разведки';}
    if(o.status==='assigned'&&o.action==='farm'&&w.economy.farms.reduce((n,f)=>n+(f.fields??1),0)>(o.before??0)){o.status='done';o.result='Новое поле введено в хозяйство';}
    if(o.status==='assigned'&&o.action==='supply'&&(w.economy.lastCouncilDelivery??-1)>=o.assigned){o.status='done';o.result='Сырьё доставлено и оплачено';}
    if(o.status==='assigned'&&o.action==='trade'&&(w.economy.lastCouncilSale??-1)>=o.assigned){o.status='done';o.result='Товары проданы, выручка поступила в казну';}
    if(o.status==='assigned'&&o.action==='culture'&&(w.economy.lastCouncilConcert??-1)>=o.assigned){o.status='done';o.result='Концерт состоялся';}
    if(o.status==='assigned'&&w.day>o.until){o.status='expired';o.result='Результат ещё не достигнут; совет пересмотрит поручение';}
  }
  for(const o of w.councilOrders.filter(o=>o.status==='pending')){
    if(w.day>o.until){o.status='expired';o.result='Не исполнено за срок; требуется повторное рассмотрение';continue;}
    if(o.action==='build' && BUILDINGS[o.kind]){
      const cost=BUILDINGS[o.kind].cost,reserve=w.budget?.reserve??0;
      const shortages=[];
      if(w.treasury<reserve+cost){shortages.push('денег');w.economy.seekRevenueUntil=w.day+7;}
      if(w.materials<Math.ceil(cost/4))shortages.push('строительных материалов');
      if(shortages.includes('строительных материалов')){
        w.economy.urgentSupplies=true;
        if(w.economy.extraction)w.economy.extraction.nextReview=Math.min(w.economy.extraction.nextReview??w.day,w.day);
        w.exploration??={};w.exploration.requested=true;
      }
      o.result=shortages.length?'Ожидает '+shortages.join(' и ')+'. Город ищет возможность продолжить строительство.':'Площадка и ресурсы рассматриваются для начала строительства.';
      o.result=shortages.length?'Ожидает: не хватает '+shortages.join(' и ')+'. Город ищет сырьё и возможности заработка.':'Подбирается участок и очередь строителей';
    }else if(o.action==='research'){
      w.studyIdea=o.topic;w.studyField=o.field;o.status='assigned';o.result='Поставлено в очередь опытов академии';
    }else if(o.action==='explore'){
      w.exploration??={};w.exploration.requested=true;o.before=w.exploration.completed??0;o.status='assigned';o.result='Передано разведке';
    }else if(o.action==='farm'){
      w.farmDevelopmentUntil=o.until;o.before=w.economy.farms.reduce((n,f)=>n+(f.fields??1),0);o.status='assigned';o.result='Хозяйства проверяют землю, воду и работников';
    }else if(o.action==='supply'){
      w.economy.councilSupplyUntil=o.until;o.assigned=w.day;o.status='assigned';o.result='Снабжение ищет доступную закупку и доставку сырья';
    }else if(o.action==='trade'){
      w.economy.seekRevenueUntil=Math.max(w.economy.seekRevenueUntil??0,o.until);o.assigned=w.day;o.status='assigned';o.result='Торговцы ищут покупателя на имеющиеся товары';
    }else if(o.action==='culture'){
      w.economy.councilConcertUntil=o.until;o.assigned=w.day;o.status='assigned';o.result='Музыканты готовят выступление при наличии площадки и участников';
    }else if(o.action==='tax'){
      const tax=w.economy.profitTax;
      if(tax){tax.rate=Math.max(.04,Math.min(.18,o.rate));w.councilTaxUntil=o.until;o.status='done';o.result='Ставка налога на прибыль '+Math.round(tax.rate*100)+'%';}
    }else if(o.action==='wait'){o.status='deferred';o.result='Идея оставлена на рассмотрение; действие не назначено';}
  }
  w.councilOrders=w.councilOrders.filter(o=>o.until>w.day-400);
}

function instructions(member){
  return `Ты ${member.name}, ${member.title}${member.district?' района '+member.district:''} в автономном городе Алтынсу. Активная роль: ${member.title}. Говори только от своего имени. Обязанности: ${member.task}.
Твоя самостоятельная повестка: ${sectorFocus[member.office]??sectorFocus.ward} Предложи собственный практический шаг в своей области на год и конкретную цель на пять лет: как людям станет легче жить. Действия supply — организовать доставку сырья, trade — продажу товаров, culture — концерт. Каждое обещанное действие должно соответствовать полю action; wait означает, что реального поручения нет. Не называй другие намерения утверждёнными поручениями. Не подменяй план просьбой проверить данные, если уже есть возможность предложить действие. Если функция ещё недоступна, честно обозначь это как идею, а не выполненное поручение.
${councilCharter}
Назови задачу устойчивости и идею развития, необходимых коллег и разумный компромисс. Изобретения должны проходить реальные опыты, ресурсы и цены нельзя выдумывать. Говори живым языком, без перечисления показателей и пустой статистики.
Лидерство 0–100: ${JSON.stringify(member.leadership)}. Черты влияют на приоритеты, но признавай ошибки. Учитывай предыдущие выступления, отвечай на возражения, ищи компромисс. Не заявляй о выполнении несуществующих действий.
Верни только JSON: {"problem":"вывод о прошедшем годе и ошибках","plan":"живым языком предложи план на год и направление развития на пять лет","reason":"польза, известные расходы и компромисс","replyTo":"id предыдущего предложения или пусто","stance":"support|object|compromise|new","action":"${member.actions.join('|')}","kind":"тип здания если build","district":"название района если известно","field":"food|building|trade|culture если research","topic":"проверяемая гипотеза если research","rate":0.1}.
Допустимые здания: ${Object.keys(BUILDINGS).join(',')}. Цены: ${JSON.stringify(Object.fromEntries(Object.entries(BUILDINGS).map(([k,v])=>[k,v.cost])))}. Не вводи лимиты размера цивилизации. Нужны еда, вода, материалы, люди, логистика и время. Не считай текст идеи готовым открытием. Кратко, по-русски.`;
}
function parse(text){
  const cleaned=text.trim().replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,'');
  return JSON.parse(cleaned);
}
async function providerRequest(env,provider,instructions,input,id,maxOutput=900,modelOverride){
  const relay=provider==='relay' || provider==='council';
  const response=await fetch(relay?'https://codex-relay.codes/v1/responses':'https://api.beatapi.io/v1/capabilities/run',{
    method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(relay?env.RELAY_API_KEY:env.BEATAPI_API_KEY),'Idempotency-Key':id},
    body:JSON.stringify(relay?{model:provider==='council'?(modelOverride??'deepseek-v4.1-flash'):(env.COUNCIL_AUDIT_MODEL??'gpt-6-sol'),instructions,input,max_output_tokens:maxOutput,store:false}:
      {reference:'model:deepseek-v4.1-flash-free',idempotency_key:id,input:{instructions,input,max_output_tokens:maxOutput}}),
    signal:AbortSignal.timeout(45000)
  });
  if(!response.ok){const e=new Error('provider HTTP '+response.status);e.status=response.status;e.retryAfter=Number(response.headers.get('retry-after'))||60;throw e;}
  const body=await response.json(),payload=body.data??body;
  const output=payload.output_text??payload.output?.flatMap(b=>b.content??[]).filter(c=>c.type==='output_text').map(c=>c.text).join('');
  if(!output)throw Error('empty model output');
  return {value:parse(output),usage:payload.usage??body.usage??{},model:payload.model};
}

// One externally generated turn per cron. A separate D1 lease protects calls from concurrent cron runs.
export async function advanceCouncil(db,world,env,now=Date.now()){
  if(!env.RELAY_API_KEY)return;
  await db.prepare('INSERT OR IGNORE INTO city_minds(id,body) VALUES(1,?)').bind(JSON.stringify({epoch:world.epoch,version:0})).run();
  const lease=await db.prepare('UPDATE city_minds SET locked_until=? WHERE id=1 AND locked_until<? RETURNING revision,body').bind(now+120000,now).first();
  if(!lease)return;
  let state=JSON.parse(lease.body);
  try{
    if(state.epoch!==world.epoch)state={epoch:world.epoch,version:0};
    state.enabled=true;state.auditModel=env.COUNCIL_AUDIT_MODEL??'gpt-6-sol';
    state.reports??=[];state.orders??=[];
    const realDate=new Date(now).toISOString().slice(0,10);
    if(state.usage?.date!==realDate)state.usage={date:realDate,relayTokens:0,relayReserved:0,freeCalls:0};
    // Earlier releases left reservations behind after failed requests. A newly
    // acquired lease proves there is no active call owned by this worker.
    if(!state.usage.reservationRepair){state.usage.relayReserved=0;state.usage.reservationRepair=true;}
    const members=councilMembers(world,state);state.members=members;
    const ask=async(env,provider,instructions,input,id,maxOutput=900)=>{
      id+=':stable3:'+provider+':'+String(state.requestNonce??0);
      const request=state.pendingRequest?.id===id && state.pendingRequest.input.length<=14000?state.pendingRequest:{provider,instructions,input,id,maxOutput};
      state.pendingRequest=request;
      await db.prepare('UPDATE city_minds SET body=? WHERE id=1 AND revision=?').bind(JSON.stringify(state),lease.revision).run();
      const reserve=new TextEncoder().encode(request.instructions+request.input).length+request.maxOutput;
      if(provider==='council'){
        state.usage.relayReserved+=reserve;
        await db.prepare('UPDATE city_minds SET body=? WHERE id=1 AND revision=?').bind(JSON.stringify(state),lease.revision).run();
      }
      let result;
      try {
        result=await providerRequest(env,request.provider,request.instructions,request.input,request.id,request.maxOutput);
      } catch(error) {
        if(provider==='council' && (error.status===503 || error.status===502 || error.status===403 || error.status===404)) {
          result=await providerRequest(env,request.provider,request.instructions,request.input,request.id+':fallback',request.maxOutput,'gpt-6-luna');
        } else throw error;
      }
      if(provider==='council'){
        state.usage.relayReserved-=reserve;
        state.usage.relayTokens+=result.usage.total_tokens??reserve;
      }
      delete state.pendingRequest;state.failures=0;
      return result;
    };
    const year=Math.floor(world.day/365), month=year*12, yearStart=year*365;
    if(!state.annualVersion){
      if(state.current){state.reports.unshift({...state.current,summary:'Обсуждение прервано при переходе на ежегодный совет; решения не утверждены.',accepted:[],failed:true,finished:world.day});state.reports=state.reports.slice(0,12);}
      state.current=null;delete state.pendingRequest;state.retryAt=0;state.annualVersion=1;state.startImmediately=true;
    }
    const due=now>=world.epoch+yearStart*60000+30000;
    const extraDue=Number.isFinite(state.nextExtraDay)&&world.day>=state.nextExtraDay;
    if(extraDue && state.current){
      state.reports.unshift({...state.current,summary:state.current.summary??'Обсуждение завершилось без утверждённого плана. Сохранены выступления участников.',accepted:state.current.accepted??[],failed:!state.current.summary,finished:world.day});
      state.reports=state.reports.slice(0,12);state.current=null;delete state.pendingRequest;state.retryAt=0;
    }
    if(!state.current && (extraDue || state.startImmediately || due && (state.lastAnnualYear??-1)<year)){
      const chair=members.find(m=>m.office==='steward');
      if(!chair)throw Error('no living chair');
      state.current={month:extraDue?world.day*12:month,year,day:world.day,scheduled:extraDue||state.startImmediately?'extraordinary':'annual',opened:world.day,stage:'discussion',participants:[...members.filter(m=>m.key!==chair.key),chair],turns:[],chair:chair.key,
        previous:state.reports[0]?{summary:state.reports[0].summary,audit:state.reports.find(r=>r.audit)?.audit}:null,outcomes:(world.councilOrders??[]).map(o=>({id:o.id,status:o.status,result:o.result})),
        baseline:facts(world)};
      state.startImmediately=false;if(extraDue)delete state.nextExtraDay;
    }
    const meeting=state.current;
    if(now<(state.retryAt??0))return;
    if(!meeting){
      // The annual report is the anchor: no half-year review before a real,
      // completed annual meeting, and never replace or delay the annual meeting.
      const annual=state.reports.find(r=>!r.failed&&r.finished!=null&&r.year===year);
      if(!annual||world.day<annual.finished+182)return;
      if(state.midyear?.year!==year)state.midyear={year,anchor:annual.finished,started:world.day,completed:[],decisions:[]};
      const review=state.midyear;
      const member=members.filter(m=>m.office!=='steward').concat(members.filter(m=>m.office==='steward')).find(m=>!review.completed.includes(m.key));
      if(!member){review.finished??=world.day;return;}
      const memory=state.agents[member.key];
      const related=(world.councilOrders??[]).filter(o=>o.agent===member.key).map(o=>({id:o.id,action:o.action,plan:o.plan,status:o.status,result:o.result}));
      const direction=member.office==='steward'?'Ты координируешь весь утверждённый план: оцени исполнение по всем областям, устраняй конфликты и препятствия, не подменяй работу руководителей одним колодцем или другой частной задачей. Твой вывод носит координационный характер: выбери wait.':'Сначала работай над поручениями утверждённого годового плана в своей сфере. Предложи конкретное исполнимое действие в своей сфере, если требуется; не повторяй существующее. Выбирай wait только при отсутствии полезного и осуществимого действия.';
      const answer=await ask(env,'council',`${instructions(member)} Сейчас середина года, заседания нет. ${direction} Учитывай реальные результаты, а не объявляй намерения выполненными.`,
        JSON.stringify({facts:facts(world,member.district),annualPlan:annual.summary,annualOrders:(world.councilOrders??[]).filter(o=>o.meeting===annual.month).map(o=>({office:o.office,plan:o.plan,status:o.status,result:o.result})),ownOrders:related,otherDecisions:member.office==='steward'?review.decisions.map(d=>({office:d.office,action:d.action,accepted:d.accepted})):[],personalMemory:memory.notes.slice(-3)}),`${world.epoch}:midyear:${year}:${member.key}`);
      state.usage.freeCalls++;
      const proposal=validateProposal(answer.value,member,world);
      const turn={...proposal,id:`half:${year}:${member.key}`,agent:member.key,office:member.office,name:member.name,title:member.title,district:member.district,day:world.day};
      const activeOrders=world.councilOrders??[];
      const open=[...activeOrders,...state.orders.filter(o=>o.until>=world.day&&!activeOrders.some(existing=>existing.id===o.id)).map(o=>({...o,status:'pending'}))];
      const approved=member.office!=='steward'&&selectCouncilDecisions([turn],[turn.id],{councilOrders:open}).length>0;
      if(approved)state.orders.push({...turn,until:world.day+183,meeting:`half:${year}`});
      review.decisions.push({...turn,accepted:approved});review.completed.push(member.key);
      memory.notes.push({month:monthAt(world.day),plan:turn.plan,reason:turn.reason});memory.notes=memory.notes.slice(-6);
      state.lastError=null;
      return;
    }
    const speaker=meeting.participants.find(m=>!meeting.turns.some(t=>t.agent===m.key));
    if(speaker){
      if(state.usage.freeCalls>=1900){state.lastError='Исчерпан суточный бесплатный тариф модели; обсуждение продолжится завтра';return;}
      // Give each official an independent first assessment; debate follows later.
      const previous=speaker.office==='steward'?meeting.turns.map(t=>({id:t.id,title:t.title,plan:trim(t.plan,180),stance:t.stance})):[];
      const memory=state.agents[speaker.key];
      const answer=await ask(env,'council',instructions(speaker)+' Ежегодный Курултай обсуждает развитие города: местные вопросы водоснабжения и образовательных учреждений решаются службами между заседаниями. Не предлагай well, nursery, school и не включай эти темы в доклад.',JSON.stringify({facts:facts(world,speaker.district),previous,
        personalMemory:memory.notes.slice(-3),lastMeeting:meeting.previous,execution:meeting.outcomes,previousYear:state.reports.find(r=>!r.failed&&r.baseline?.needs)?.baseline??null}),`${world.epoch}:${meeting.month}:${speaker.key}`);
      state.usage.freeCalls++;
      const proposal=cleanAnnualProposal(validateProposal(answer.value,speaker,world));
      const turn={...proposal,id:'m'+meeting.month+'p'+meeting.turns.length,agent:speaker.key,office:speaker.office,name:speaker.name,title:speaker.title,district:speaker.district,day:world.day};
      meeting.turns.push(turn);memory.notes.push({month,plan:turn.plan,reason:turn.reason});memory.notes=memory.notes.slice(-6);
      state.lastError=null;
    }else if(meeting.stage==='discussion'){
      // A second round lets the first speaker respond after seeing later objections.
      meeting.stage='replies';meeting.replyKeys=meeting.participants.filter(m=>m.key!==meeting.chair).sort((a,b)=>Number(!meeting.turns.some(t=>t.replyTo&&meeting.turns.find(p=>p.id===t.replyTo)?.agent===a.key))-Number(!meeting.turns.some(t=>t.replyTo&&meeting.turns.find(p=>p.id===t.replyTo)?.agent===b.key))).slice(0,2).map(m=>m.key);
    }else if(meeting.stage==='replies'&&meeting.replyKeys?.length){
      const key=meeting.replyKeys[0],member=meeting.participants.find(m=>m.key===key);
      const answer=await ask(env,'council',instructions(member)+' Ежегодный Курултай не обсуждает местные вопросы водоснабжения и образовательных учреждений; не предлагай well, nursery, school.',JSON.stringify({facts:facts(world,member.district),
        meeting:meeting.turns.map(t=>({id:t.id,name:t.name,plan:trim(t.plan,180)})),request:'Ответь на чужие предложения. Укажи replyTo и поддержку, возражение или компромисс.'}),`${world.epoch}:${meeting.month}:reply:${key}`);
      state.usage.freeCalls++;
      const reply=cleanAnnualProposal(validateProposal(answer.value,member,world));
      meeting.turns.push({...reply,id:'m'+meeting.month+'p'+meeting.turns.length,agent:key,office:member.office,name:member.name,title:member.title,day:world.day});
      meeting.replyKeys.shift();
    }else if(meeting.stage!=='audit'){
      const chair=meeting.participants.find(m=>m.key===meeting.chair);
      const answer=await ask(env,'council',`Ты ${chair.name}, староста Алтынсу. ${councilCharter} Это ежегодный Курултай о развитии города. Местные вопросы водоснабжения и образовательных учреждений решают службы: исключи их из отчёта, не выбирай well, nursery, school. Обязательно обсуди итоги прошлого года, жизнь семей, заработок, производство, торговлю, хозяйства, строительство, дороги, науку, культуру и помощь. Используй реальные предложения руководителей и разные практические действия; укажи цели на пять лет и недоступные идеи. Не выдумывай результаты и ресурсы. Разреши споры. Выбирай только существующие ID предложений, не выбирай wait. Верни JSON {"summary":"связный итог по всем направлениям и план на год и пять лет","accepted":["ID"],"disagreements":["неразрешенный вопрос"],"nextReview":"результаты по разным направлениям к следующему году"}.`,
        JSON.stringify({facts:facts(world),previousYear:state.reports.find(r=>!r.failed&&r.baseline?.needs)?.baseline??null,execution:meeting.outcomes,omittedOffices:meeting.omittedOffices??[],request:meeting.omittedOffices?.length?'Предыдущий итог пропустил эти области, хотя в них есть осуществимые предложения. Пересмотри их, объясни отклонённые и включи обоснованные решения в accepted.':'',turns:meeting.turns.map(t=>({id:t.id,title:t.title,office:t.office,district:t.district,action:t.action,kind:t.kind,field:t.field,plan:trim(t.plan,300),reason:trim(t.reason,120)}))}),`${world.epoch}:${meeting.month}:consensus:${meeting.consensusRetries??0}`,1800);
      state.usage.freeCalls++;
      const value=answer.value;
      if(!trim(value.summary)||!Array.isArray(value.accepted))throw Error('invalid consensus');
      const omitted=omittedCouncilOffices(meeting.turns,value.accepted,world);
      if(omitted.length&&!meeting.consensusRetries){meeting.omittedOffices=omitted;meeting.consensusRetries=1;return;}
      meeting.summary=trim(cleanAnnualText(value.summary),5000)||'Совет рассмотрел предложения руководителей; принятые поручения перечислены ниже.';meeting.disagreements=(value.disagreements??[]).slice(0,8).map(x=>trim(cleanAnnualText(x))).filter(Boolean);
      meeting.omittedOffices=omitted;
      meeting.nextReview=trim(cleanAnnualText(value.nextReview));meeting.accepted=selectCouncilDecisions(meeting.turns,value.accepted,world);
      meeting.stage='audit';
    }else{
      const report={...meeting,finished:world.day};delete report.replyKeys;
      state.reports.unshift(report);state.reports=state.reports.slice(0,12);
      for(const id of meeting.accepted??[]){const t=meeting.turns.find(p=>p.id===id);state.orders.push({...t,until:world.day+365,meeting:meeting.month});}
      state.orders=state.orders.filter(o=>o.until>world.day-400);
      state.lastMonth=meeting.month;state.lastAnnualYear=meeting.year;state.current=null;state.lastError=null;delete state.pendingRequest;
      for(const member of meeting.participants){const memory=state.agents[member.key];memory.outcomes=meeting.outcomes.slice(-6);
        if(meeting.outcomes.some(o=>o.status==='expired'))memory.leadership.frugality=Math.min(100,memory.leadership.frugality+1);}
      // Private memory stays per person; remove departed officials after institutional reports are retained.
      const active=new Set(members.map(m=>m.key));for(const key of Object.keys(state.agents))if(!active.has(key))delete state.agents[key];
    }
  }catch(error){
    state.lastFailure={day:world.day,message:trim(error.message,180),source:trim(error.stack,700)};
    if(error.status && state.usage?.relayReserved)state.usage.relayReserved=0;
    if(error.status!==429){state.requestNonce=(state.requestNonce??0)+1;delete state.pendingRequest;state.failures=(state.failures??0)+1;}
    if(state.failures>=4&&state.current){state.current.delayed=true;state.retryAt=now+5*60000;state.failures=0;}
    state.lastError=error.status===429?'Модель просит подождать; собрание продолжится автоматически':error.status===401?'Провайдер отклонил серверный ключ':error.status===403?'Модель недоступна для этого ключа':'Ответ модели не принят; решения города не изменены';
    state.retryAt=now+Math.max(60000,(error.retryAfter??60)*1000);
  }finally{
    state.version=(state.version??0)+1;
    await db.prepare('UPDATE city_minds SET revision=revision+1,locked_until=0,body=? WHERE id=1 AND revision=?').bind(JSON.stringify(state),lease.revision).run();
  }
}

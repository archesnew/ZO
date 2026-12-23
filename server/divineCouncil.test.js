import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { advanceCouncil, applyCouncilOrders, monthAt, validateProposal, selectCouncilDecisions, omittedCouncilOffices, prohibitedAnnualTopic, cleanAnnualText } from './divineCouncil.js';
import { advanceWorld, createWorld } from './world.js';

test('calendar uses real month boundaries rather than thirty day drift',()=>{
  assert.equal(monthAt(30),0);assert.equal(monthAt(31),1);assert.equal(monthAt(58),1);assert.equal(monthAt(59),2);assert.equal(monthAt(365),12);
});
test('district scope, building kinds and taxes are validated',()=>{
  const member={actions:['build','tax'],district:'Акбулак'};
  const w={districts:[null]};
  const value=validateProposal({action:'build',kind:'school',district:'чужой район',plan:'Школа рядом с детьми',reason:'Сократить дорогу'},member,w);
  assert.equal(value.district,'Акбулак');
  assert.throws(()=>validateProposal({action:'build',kind:'spaceship',plan:'x',reason:'x'},member,w));
  assert.throws(()=>validateProposal({action:'tax',rate:1,plan:'x',reason:'x'},member,w));
  assert.throws(()=>validateProposal({action:'research',plan:'x',reason:'x'},member,w));
});
test('annual subject guard catches inflected forms',()=>{
  for(const word of ['колодец','колодца','колодцы','колодезные']) assert.equal(prohibitedAnnualTopic(word),true);
  assert.equal(prohibitedAnnualTopic('Развитие промышленности и торговли'),false);
  assert.equal(cleanAnnualText('Развиваем торговлю. Нужен колодец. Откроем мастерскую.'),'Развиваем торговлю. Откроем мастерскую.');
});
test('whole assembly persists independent turns, debate, consensus, audit and idempotent orders',async()=>{
  const sql=new DatabaseSync(':memory:');
  sql.exec('CREATE TABLE city_minds(id INTEGER PRIMARY KEY,revision INTEGER NOT NULL DEFAULT 0,locked_until INTEGER NOT NULL DEFAULT 0,body TEXT NOT NULL)');
  const db={prepare(query){return {bind(...args){return {async first(){return sql.prepare(query).get(...args);},async run(){return sql.prepare(query).run(...args);}};}};}};
  const w=createWorld(1700000000000);advanceWorld(w,w.epoch+59*60000);
  const original=globalThis.fetch;let calls=0,auditCalls=0;
  globalThis.fetch=async(_url,options)=>{
    calls++;
    const request=JSON.parse(options.body),input=request.input?.input??request.input,instruction=request.instructions??request.input.instructions;
    let value;
    if(instruction.includes('независимый квартальный')){auditCalls++;value={assessment:'Резерв сохранён',risks:['Следить за водой'],recommendations:['Проверить расстояния'],nextQuarter:'Измерить доступность'};}
    else if(instruction.includes('связный итог по всем направлениям')){const context=JSON.parse(input);value={summary:'Согласовали проверку',accepted:[context.turns[0].id],disagreements:['Сроки требуют оценки'],nextReview:'Проверить результат'};}
    else value={problem:'Нужно изучить состояние города',plan:'Проверить нужды жителей',reason:'Сначала собрать данные',action:'wait',stance:'compromise'};
    return Response.json({output_text:JSON.stringify(value),usage:{total_tokens:120,input_tokens:80,output_tokens:40}});
  };
  try{
    const env={BEATAPI_API_KEY:'fake',RELAY_API_KEY:'fake'};
    let now=1700000000000;
    for(let i=0;i<45;i++){await advanceCouncil(db,w,env,now);now+=61000;const s=JSON.parse(sql.prepare('select body from city_minds').get().body);if(s.reports?.length)break;}
    const state=JSON.parse(sql.prepare('select body from city_minds').get().body),report=state.reports[0];
    assert.ok(report,JSON.stringify(state.lastError));assert.equal(auditCalls,0);assert.equal(state.usage.relayReserved,0);
    assert.equal(new Set(report.turns.map(t=>t.agent)).size,report.participants.length);
    assert.ok(report.turns.length>report.participants.length);assert.ok(report.summary);
    const before=calls;await advanceCouncil(db,w,env,now);assert.equal(calls,before,'no duplicate meeting in same month');
    w.divineCouncil=state;applyCouncilOrders(w,()=>{});applyCouncilOrders(w,()=>{});
    assert.equal(w.councilOrders.length,0,'passive words do not create completed orders');
    sql.prepare('update city_minds set locked_until=?').run(now+500000);await advanceCouncil(db,w,env,now);assert.equal(calls,before,'lease prevents concurrent calls');
  }finally{globalThis.fetch=original;sql.close();}
});

test('decisions skip passive and duplicate work and keep different sectors',()=>{
  const turns=[{id:'a',office:'keeper',action:'build',kind:'well',district:'A'},
    {id:'b',office:'ward',action:'build',kind:'well',district:'A'},
    {id:'c',office:'science',action:'research',field:'building',topic:'Кладка'},
    {id:'d',office:'treasury',action:'wait'},{id:'e',office:'keeper',action:'farm'}];
  assert.deepEqual(selectCouncilDecisions(turns,['a','b','c','d','e'],{councilOrders:[]}),['c','e']);
  assert.deepEqual(selectCouncilDecisions(turns,['a','b','c'],{councilOrders:[{action:'build',kind:'well',district:'A',status:'started'}]}),['c']);
  assert.deepEqual(omittedCouncilOffices(turns,['a'],{councilOrders:[]}),['science','keeper']);
  assert.deepEqual(omittedCouncilOffices(turns,['a','c','e'],{councilOrders:[]}),[]);
});

test('old passive orders are not completed work and only matching street wells finish',()=>{
  const w={day:100,divineCouncil:{orders:[]},lots:[],streetWells:[{host:3,status:'ready',built:90}],councilOrders:[
    {id:'a',action:'wait',status:'done',until:200},
    {id:'b',action:'build',kind:'well',lot:3,started:80,status:'started',until:200},
    {id:'c',action:'build',kind:'well',lot:4,started:80,status:'started',until:200},
  ]};
  applyCouncilOrders(w,()=>{});
  assert.deepEqual(w.councilOrders.map(o=>o.status),['deferred','done','started']);
});

test('supply, trade and culture orders complete only after their actual outcomes',()=>{
  const w=createWorld(1700000000000);w.day=40;
  w.divineCouncil={orders:['supply','trade','culture'].map(action=>({id:action,action,day:40,until:80,plan:action}))};
  applyCouncilOrders(w,()=>{});
  assert.deepEqual(w.councilOrders.map(o=>o.status),['assigned','assigned','assigned']);
  w.day=41;applyCouncilOrders(w,()=>{});
  assert.deepEqual(w.councilOrders.map(o=>o.status),['assigned','assigned','assigned']);
  w.economy.lastCouncilDelivery=41;w.economy.lastCouncilSale=41;w.economy.lastCouncilConcert=41;
  applyCouncilOrders(w,()=>{});
  assert.deepEqual(w.councilOrders.map(o=>o.status),['done','done','done']);
});

test('half-year officials act separately, persist an executable order and do not repeat',async()=>{
  const sql=new DatabaseSync(':memory:');
  sql.exec('CREATE TABLE city_minds(id INTEGER PRIMARY KEY,revision INTEGER NOT NULL DEFAULT 0,locked_until INTEGER NOT NULL DEFAULT 0,body TEXT NOT NULL)');
  const db={prepare(query){return {bind(...args){return {async first(){return sql.prepare(query).get(...args);},async run(){return sql.prepare(query).run(...args);}};}};}};
  const w=createWorld(1700000000000);w.day=200;
  sql.prepare('INSERT INTO city_minds(id,body) VALUES(1,?)').run(JSON.stringify({epoch:w.epoch,annualVersion:1,lastAnnualYear:0,reports:[{year:0,finished:10,summary:'Годовой план'}],orders:[]}));
  const original=globalThis.fetch;let calls=0;
  globalThis.fetch=async(_url,options)=>{
    calls++;const request=JSON.parse(options.body),science=request.instructions.includes('Руководитель академии наук');
    const value=science?{problem:'Труд на полях',plan:'Испытать новый способ обработки',reason:'Снизить трудозатраты',action:'research',field:'food',topic:'Обработка почвы'}:
      {problem:'Работа продолжается',plan:'Продолжить начатое',reason:'Дополнительное поручение не нужно',action:'wait'};
    return Response.json({output_text:JSON.stringify(value),usage:{total_tokens:100}});
  };
  try{
    let now=w.epoch+201*60000;
    for(let i=0;i<40;i++){await advanceCouncil(db,w,{RELAY_API_KEY:'fake'},now);now+=61000;const state=JSON.parse(sql.prepare('SELECT body FROM city_minds').get().body);if(state.midyear?.finished!=null)break;}
    const state=JSON.parse(sql.prepare('SELECT body FROM city_minds').get().body);
    assert.ok(state.midyear?.finished!=null);assert.equal(state.midyear.completed.length,state.members.length);
    assert.equal(state.orders.length,1);assert.equal(state.orders[0].action,'research');
    w.divineCouncil=state;applyCouncilOrders(w,()=>{});assert.equal(w.councilOrders[0].status,'assigned');
    const before=calls;await advanceCouncil(db,w,{RELAY_API_KEY:'fake'},now);assert.equal(calls,before);
  }finally{globalThis.fetch=original;sql.close();}
});

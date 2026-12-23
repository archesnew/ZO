const remedies = {
  budget: [{id:'protect-services',name:'Сохранить обучение и уход, сократить общие расходы'}],
  food: [{id:'food-first',name:'Отложить необязательные стройки до пополнения еды'}],
  water: [{id:'water-first',name:'Направить стройки на доступ к воде'}],
  health: [
    {id:'mutual-care',name:'Расширить помощь родственников и лекарей'},
    {id:'invite-healer',name:'Пригласить лекарей для помощи больным'},
    {id:'local-clinic',name:'Подготовить лечебный двор рядом с больными'}
  ],
  education: [
    {id:'local-classes',name:'Открывать группы рядом с семьями'},
    {id:'invite-teachers',name:'Пригласить педагогов с семьями'}
  ],
  supply: [
    {id:'exploration',name:'Проверить сырьё и открыть замену выработанному пласту'},
    {id:'trade',name:'Ускорить закупки недостающего сырья'}
  ]
};

function indicators(world) {
  const town=world.citizens.filter(p=>p.outpost==null);
  const hunger=town.filter(p=>p.needs.hunger<30).length;
  const thirst=town.filter(p=>p.needs.thirst<30).length;
  const students=(world.education?.eligible?.school ?? 0)+(world.education?.eligible?.nursery ?? 0);
  const unserved=(world.education?.unserved?.school ?? 0)+(world.education?.unserved?.nursery ?? 0);
  const exhausted=world.economy.extraction?.deposits.filter(d=>d.status==='exhausted'
    && !world.economy.extraction.deposits.some(other=>other.kind===d.kind && other.status==='open')).length ?? 0;
  return {
    budget: Math.max(0,1-world.treasury/Math.max(1,(world.budget?.reserve ?? 16)*2)),
    food: Math.max(hunger/Math.max(1,town.length)*5,world.shortage?1:0),
    water: thirst/Math.max(1,town.length)*5,
    health:(world.care?.waiting ?? 0)/Math.max(1,world.care?.patients ?? 1),
    education:unserved/Math.max(1,students),
    supply:exhausted?1:world.materials<8?.8:0
  };
}

export function manageCrises(world, record) {
  const official=world.council?.find(m=>m.id==='crisis');
  const person=world.citizens.find(p=>p.id===official?.personId);
  if (!person) return;
  const state=world.crisisManager ??= {memory:{},history:[],reviews:0};
  state.personId=person.id;state.name=person.name;
  const current=indicators(world);
  if (state.pending && world.day>=state.pending.reviewDay) {
    const {kind,action,before}=state.pending;
    const result=Math.max(-1,Math.min(1,(before-current[kind])/Math.max(.05,before)));
    const key=kind+':'+action;
    const memory=state.memory[key] ??= {trials:0,value:0};
    memory.trials++;
    memory.value+=(result-memory.value)/Math.min(8,memory.trials);
    state.reviews++;
    state.history.unshift({...state.pending,after:current[kind],result,reviewed:world.day});
    state.history.length=Math.min(12,state.history.length);
    person.skills.scholarship=Math.min(100,person.skills.scholarship+.1);
    state.pending=null;
  }
  // Keep one measure long enough to observe its effects.
  if (state.pending) {
    const emergency=Object.entries(current).find(([kind,severity])=>['food','water','health'].includes(kind) && severity>=.5);
    if (!emergency || emergency[0]===state.pending.kind) return;
    state.interrupted=state.pending;
    state.pending=null;
  }
  const concerns=Object.entries(current).filter(([,severity])=>severity>.08).sort((a,b)=>b[1]-a[1]);
  world.crisisPolicy=null;
  if (!concerns.length) {state.current=null;return;}
  const [kind,severity]=concerns[0];
  const last=state.history.find(h=>h.kind===kind);
  if(last && world.day-last.reviewed<30 && severity<Math.max(.5,(last.after??severity)+.15))return;
  const rank=action=>{
    const memory=state.memory[kind+':'+action.id] ?? {trials:0,value:0};
    const explore=person.traits.curiosity/100*Math.sqrt(Math.log(2+state.reviews)/(1+memory.trials));
    const suitability=action.id==='invite-teachers'?(person.traits.sociability/500):person.traits.caution/500;
    return memory.value+explore+suitability;
  };
  const action=[...remedies[kind]].sort((a,b)=>rank(b)-rank(a))[0];
  state.current={kind,action:action.id,name:action.name,day:world.day};
  state.pending={kind,action:action.id,name:action.name,before:severity,day:world.day,reviewDay:world.day+14};
  world.crisisPolicy={kind,action:action.id,until:world.day+14};
  if (kind==='budget') world.economy.finance.conserving=true;
  if (action.id==='exploration') world.economy.extraction.nextReview=world.day;
  if (action.id==='trade') world.economy.urgentSupplies=true;
  if (action.id==='invite-teachers') world.teacherAppealUntil=world.day+14;
  if (action.id==='invite-healer') world.healerAppealUntil=world.day+14;
  if (world.day-(state.lastStory ?? -90)>=90 || state.lastStoryAction!==action.id && severity>=.5) {
    record(world,'crisis',person.name+' предложил меру выхода из затруднений: '+action.name.toLowerCase()+'. Через две недели проверит результат.');
    state.lastStory=world.day;
    state.lastStoryAction=action.id;
  }
}

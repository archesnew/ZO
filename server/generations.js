import { DAYS_PER_YEAR as YEAR } from '../src/world/calendar.js';

const traits = ['curiosity','diligence','creativity','sociability','caution'];
const crafts = { grower:'agriculture', miller:'agriculture', mason:'masonry', artisan:'masonry', trader:'trade', musician:'music', teacher:'scholarship', scholar:'scholarship', keeper:'herbalism', healer:'herbalism', watch:'trade' };
const careers = { curiosity:'teacher', diligence:'grower', creativity:'musician', sociability:'trader', caution:'keeper' };
const limit = n => Math.min(100,Math.max(0,n));
function draw(id, day, salt) {
  const n = Math.sin(id*71.3+day*17.7+salt*91.1)*43758.5453;
  return n-Math.floor(n);
}
export function prepareAgents(w, migration=false) {
  const living = new Map(w.citizens.map(p=>[p.id,p]));
  for (const p of w.citizens) {
    p.ageDays = w.day-p.born;
    p.partnerId = p.partner ?? null;
    p.parents ??= [p.parent,p.otherParent].filter(Boolean);
    const parents = p.parents.map(id=>living.get(id)).filter(Boolean);
    if (migration) p.generation = 1+(p.generation ?? 0);
    p.generation ??= 1;
    if (parents.length) p.generation = Math.max(p.generation,...parents.map(parent=>(parent.generation ?? 1)+1));
    p.traits ??= Object.fromEntries(traits.map((key,i)=>{
      const values = parents.map(parent=>parent.traits?.[key]).filter(Number.isFinite);
      const n = draw(p.id,p.born,i);
      return [key,limit(Math.round(values.length ? values.reduce((a,b)=>a+b,0)/values.length+30*n-15 : n*100))];
    }));
    p.skills ??= Object.fromEntries([...new Set(Object.values(crafts))].map((key,i)=>[key,
      key===crafts[p.role] && p.ageDays>=16*YEAR ? Math.min(95,Math.round(30+45*(p.skill ?? .2)+20*draw(p.id,0,i))) : 3]));
    p.knownSecrets ??= [...new Set([...Object.keys(p.techniques ?? {}),...Object.entries(p.research?.notes ?? {}).filter(([,n])=>n.successes).map(([k])=>k)])];
    p.needs ??= { hunger:85,thirst:85,energy:85,shelter:80,health:90,social:76,inspiration:76,safety:85 };
    p.mentorId = !p.apprenticeship?.completed && living.has(p.apprenticeship?.mentor) ? p.apprenticeship.mentor : null;
    p.apprenticeId = null;
  }
  for (const p of w.citizens) if (p.mentorId) living.get(p.mentorId).apprenticeId = p.id;
  w.secretArchive ??= [];
  w.lostSecrets ??= [];
  if (migration) {
    for (const study of Object.values(w.learning?.library ?? {})) if (study.success && study.topic && !w.secretArchive.includes(study.topic)) w.secretArchive.push(study.topic);
    if (w.discoveries.includes('upper-floors')) {
      const master=w.citizens.filter(p=>p.skills.masonry>50).sort((a,b)=>b.skills.masonry-a.skills.masonry)[0];
      if(master && !master.knownSecrets.includes('Перекрытия для двухэтажных домов')) master.knownSecrets.push('Перекрытия для двухэтажных домов');
    }
  }
}

export function dailyNeeds(w, water, beds, record) {
  const occupancy = new Map(), villages = new Map(w.economy.outposts.map(v=>[v.site,v]));
  const living = new Set(w.citizens.map(p=>p.id));
  const kin = p => Number(living.has(p.partner))+Number(p.parents.some(id=>living.has(id)));
  const ordered = [...w.citizens].sort((a,b)=>kin(b)-kin(a) || (a.id+w.day)%127-(b.id+w.day)%127);
  const venues = new Set(w.lots.filter(l=>l?.status==='ready').map(l=>l.kind));
  const drought = w.economy.weather.drought;
  for (const p of ordered) {
    if(p.expedition){p.intent='explore';p.needs.hunger=Math.min(100,p.needs.hunger+2);p.needs.thirst=Math.min(100,p.needs.thirst+2);p.needs.energy=Math.max(40,p.needs.energy-.2);continue;}
    const n=p.needs, traits=p.traits, elder=p.ageDays >= (55+p.id%11)*YEAR;
    const village=villages.get(p.outpost), stock=village ?? w;
    const key=(p.outpost ?? 'town')+':'+p.home;
    const occupied=(occupancy.get(key) ?? 0)+1;
    occupancy.set(key,occupied);
    const house=w.lots[p.home];
    const shelter=w.reliefShelters?.find(s=>s.index===p.home);
    const rooms=shelter ? shelter.capacity : village ? (p.home>=0 && p.home<village.homes ? 4 : 0) : p.home<0 ? 6 : house?.kind==='house' ? beds(house) : 0;
    const sheltered=rooms>=occupied;
    const ration=village ? .23 : .56;
    const meat=village ? 0 : Math.min(ration,w.economy.meat ?? 0);
    if (meat) w.economy.meat-=meat;
    const food=Math.min(ration-meat,stock.grain);
    stock.grain-=food;
    const cup=.78+drought*.14;
    const travelWater=p.journey?.distance ? p.journey.distance*.035 : 0;
    const refill=25+travelWater+Math.min(30,Math.max(0,100-n.thirst));
    const requested=cup*refill/30;
    const drink=village ? requested*(1-drought*.35) : Math.min(requested,water);
    if (!village) water-=drink;
    n.thirst=limit(n.thirst-25+30*drink/cup);
    n.hunger=limit(n.hunger-18+22*(food+meat)/ration);
    n.shelter=limit(n.shelter+(sheltered ? (house?.finish==='brick'?4:2) : -6)-drought);
    const worked=['work','study','research','care','funeral'].includes(p.intent);
    n.energy=limit(n.energy+(sheltered?1:.5)*(worked?23:29)-(worked?20:8)-(elder?2:0));
    n.safety=limit(n.safety+(n.hunger<35 || n.thirst<35 ? -6 : 1)-drought*(.4+traits.caution/100));
    n.health=limit(n.health+(Math.min(n.hunger,n.thirst,n.energy)<25 ? -4 : n.shelter<25 ? -1 : .8));
    n.social=limit(n.social-6+(kin(p)?4:1)+(worked?5:0)+(p.intent==='social'?18:0));
    n.inspiration=limit(n.inspiration-5+(venues.has('gallery')?3.5:0)+(w.economy.concert?.day===w.day?24:0)+(p.intent==='culture'?18:0));
    const choice=draw(p.id,w.day,30);
    p.intent=n.thirst<=50?'water':n.hunger<=50?'food':n.energy<35 || n.health<45?'rest':
      elder && choice<.24?'social':n.social<50 && choice<.2+traits.sociability/350?'social':
      n.inspiration<55 && venues.has('stage') && choice>.79-traits.creativity/450?'culture':
      p.ageDays<16*YEAR?'study':n.energy<=40 || (n.energy<48 && choice>traits.diligence/100)?'rest':p.ageDays>=18*YEAR && venues.has('archive') && traits.curiosity>85 && choice<.07?'research':'work';
    p.comfortDays=n.hunger>75 && n.thirst>75 ? (p.comfortDays ?? 0)+1 : 0;
    p.dehydrationDays=n.thirst<10 ? (p.dehydrationDays ?? 0)+1 : 0;
    p.starvationDays=n.hunger<10 ? (p.starvationDays ?? 0)+1 : 0;
    p.crisisDays=n.health<10 ? (p.crisisDays ?? 0)+1 : 0;
    if (p.crisisDays===3 && w.day-(w.lastHealthStory ?? -20)>=7) {
      record(w,'lineage',p.name+' третьи сутки тяжело болеет и остаётся дома.');
      w.lastHealthStory=w.day;
    }
  }
}

export function teachTrades(w,record) {
  const living=new Map(w.citizens.map(p=>[p.id,p]));
  for (const p of w.citizens) {
    const adult=p.ageDays>=16*YEAR, key=crafts[p.role];
    if (adult && p.intent==='work' && key) p.skills[key]=limit(p.skills[key]+.025);
    if (adult || p.ageDays<14*YEAR || p.intent!=='study') continue;
    let mentor=living.get(p.mentorId);
    if (!mentor) {
      const preference=traits.reduce((a,b)=>p.traits[a]>=p.traits[b]?a:b);
      const career=preference==='curiosity' && p.traits.curiosity>85 ? 'scholar' : preference==='diligence' && p.id%2 ? 'mason' : careers[preference];
      mentor=w.citizens.find(m=>m.outpost===p.outpost && m.role===career && m.ageDays>=16*YEAR && !m.apprenticeId && m.skills[crafts[career]]>50);
      if (!mentor) continue;
      p.apprenticeship={mentor:mentor.id,trade:career};
      p.mentorId=mentor.id;
      mentor.apprenticeId=p.id;
      record(w,'lineage',p.name+' начинает учиться у мастера по имени '+mentor.name+'.');
    }
    if (w.day%3!==0 || mentor.intent!=='work' || !p.journey?.work || mentor.journey?.work?.id !== p.journey.work.id) continue;
    const skill=crafts[mentor.role];
    if (!skill) continue;
    p.skills[skill]=limit(p.skills[skill]+.05);
    if (Math.floor(w.day/30)===(p.lastLessonMonth ?? -1)) continue;
    p.lastLessonMonth=Math.floor(w.day/30);
    const secret=mentor.knownSecrets.find(s=>!p.knownSecrets.includes(s));
    if (!secret || draw(p.id,w.day,77)>.45) continue;
    p.knownSecrets.push(secret);
    record(w,'lineage',mentor.name+' передал приём «'+secret+'» ученику по имени '+p.name+'.');
    if (draw(p.id,w.day,78)<.1) w.studyIdea='Новый способ применения: '+secret;
  }
}

import { LOTS, PLOTS_PER_BLOCK, plotAt, districtBlock } from '../src/world/catalog.js';

export const tributaryAt=x=>-24-Math.max(0,x+11)*.56-Math.sin((x+11)*.09)*3.8;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export function planRiverBridge(world, reserve, record) {
  const current=world.riverBridge;
  if (current) {
    if (world.day===current.opens) record(world,'builder','Открыли мост через северную реку. По нему можно пройти к новому береговому кварталу.');
    return false;
  }
  const stock=world.economy.stock;
  if (world.day%7!==0 || world.shortage || world.treasury<reserve*3+98 || world.materials<20
    || stock.stone<8 || stock.metal<2 || stock.wood<8) return false;
  const plots=world.lots.map((_,i)=>plotAt(i,world.districts));
  const blocks=Array.from({length:(world.lots.length-LOTS.length)/PLOTS_PER_BLOCK},(_,i)=>districtBlock(i,world.districts));
  const sources=blocks.filter(b=>b.x>0 && b.z<0).flatMap(b=>[{x:b.x-3,z:b.z},{x:b.x+12,z:b.z}]);
  for (let x=16;x<=44;x+=1.5) {
    const z=tributaryAt(x),south={x,z:z+8},north={x,z:z-8};
    if (plots.some(p=>distance(p,south)<3 || distance(p,north)<3)) continue;
    const source=sources.sort((a,b)=>distance(a,south)-distance(b,south)).find(a=>{
      const steps=Math.ceil(distance(a,south));
      return Array.from({length:steps+1},(_,i)=>({x:a.x+(south.x-a.x)*i/steps,z:a.z+(south.z-a.z)*i/steps}))
        .every(p=>plots.every(s=>distance(p,s)>2.15));
    });
    if (!source) continue;
    const future={x:x+5,z:north.z-10};
    const pads=Array.from({length:6},(_,i)=>({x:future.x+3+i%3*4,z:future.z+(i<3?-3.35:3.35)}));
    if (pads.some(p=>plots.some(s=>distance(p,s)<4) || p.z>tributaryAt(p.x)-6)) continue;
    world.treasury-=98;world.materials-=20;stock.stone-=8;stock.metal-=2;stock.wood-=8;
    world.riverBridge={x,z,south,north,source,starts:world.day,opens:world.day+8,cost:98,future};
    record(world,'steward','Совет утвердил мост через северную реку для освоения свободного берега. Выделили 98 монет, 20 мер стройматериалов, 8 камня, 8 древесины и 2 металла.');
    return true;
  }
  return false;
}

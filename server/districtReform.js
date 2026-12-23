import { plotAt } from '../src/world/catalog.js';
import { homeArea } from './education.js';

export function administrativeDistrict(p) {
  if (p.z < -35) return 'Северный берег';
  if (p.x < -25) return p.z > 20 ? 'Ак-Сарай' : 'Западный берег';
  if (p.z > 20) return 'Южный тракт';
  return p.x > 20 ? 'Восточный квартал' : 'Базар';
}

export function reformDistricts(world, record) {
  if(world.districtReform?.completed) return;
  world.districtReform??={day:(Math.floor(world.day/365)+1)*365};
  if(world.day<world.districtReform.day) return;
  for(const b of world.districts??[]) if(b) b.adminDistrict=administrativeDistrict({x:b.x+4.5,z:b.z});
  for(const p of world.citizens) if(p.outpost==null){
    const home=homeArea(world,p);p.district=administrativeDistrict(home);
  }
  for(const well of world.streetWells??[]) well.district=administrativeDistrict(well);
  for(const order of world.councilOrders??[]) if(order.district && order.lot!=null){
    order.district=administrativeDistrict(plotAt(order.lot,world.districts));
  }
  // Select the existing head with the strongest local support; others remain residents.
  const previous=world.wards??[], selected=new Map();
  for(const ward of previous){
    const head=world.citizens.find(p=>p.id===ward.head && p.outpost==null);
    if(!head)continue;
    const district=head.district, current=selected.get(district);
    if(!current || (ward.residents??0)>(current.residents??0))selected.set(district,{...ward,district});
  }
  world.wards=[...selected.values()];world.wardPressure={};
  world.districtReform.completed=world.day;
  record(world,'steward','Город объединил слободы в шесть районов; дома и улицы сохранили свои места.');
}

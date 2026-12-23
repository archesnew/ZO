// Indicative annual allocations against the shared treasury, not separate funds.
export function refreshDepartmentBudgets(world) {
  const year=Math.floor(world.day/365);
  if(world.departmentBudgets?.year===year)return;
  const available=Math.max(0,world.treasury-(world.budget?.reserve??0));
  const departments=Object.fromEntries(Object.entries({builder:.28,science:.12,education:.12,health:.12,trade:.10,culture:.08,keeper:.10,wards:.08})
    .map(([id,share])=>[id,{allocated:Math.floor(available*share),spent:0}]));
  world.departmentBudgets={year,departments};
}
export function chargeDepartment(world,id,amount){
  const account=world.departmentBudgets?.departments?.[id];
  if(account)account.spent+=amount;
}

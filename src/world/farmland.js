import { OUTPOSTS } from './catalog.js';

// Legacy fields retain their exact coordinates; only newly surveyed parcels get explicit positions.
export function farmFieldAt(farm,index){
  if(farm.parcels?.[index])return farm.parcels[index];
  const {x,z}=OUTPOSTS[farm.site];
  return {x:x+Math.sign(x)*(6.4+7*index),z:z-2};
}

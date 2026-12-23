import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,advanceWorld} from './world.js';
import {repairFarmParcels} from './cityLife.js';
import {farmFieldAt} from '../src/world/farmland.js';
import {plotAt} from '../src/world/catalog.js';

test('overlapping old parcels relocate to clear land without losing fields',()=>{
  const world=createWorld(1700000000000);
  advanceWorld(world,world.epoch+60000);
  world.treasury=0;
  world.economy.farms=[{site:0,fields:2,parcels:[{x:10,z:10},{x:35,z:14.5}],grain:0,sheep:0,move:0}];
  const count=world.economy.farms[0].fields;
  repairFarmParcels(world,()=>{});
  const f=world.economy.farms[0];
  assert.equal(f.fields,count);
  for(let i=0;i<f.fields;i++){
    const p=farmFieldAt(f,i);
    assert.ok(Math.hypot(p.x,p.z)>=40);
    assert.ok(!world.lots.some((lot,index)=>{if(!lot)return false;const q=plotAt(index,world.districts);return Math.abs(q.x-p.x)<5.5 && Math.abs(q.z-p.z)<5;}));
  }
  const result=JSON.stringify(f.parcels);
  repairFarmParcels(world,()=>{});
  assert.equal(JSON.stringify(f.parcels),result);
});

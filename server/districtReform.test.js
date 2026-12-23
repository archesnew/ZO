import test from 'node:test';
import assert from 'node:assert/strict';
import { administrativeDistrict, reformDistricts } from './districtReform.js';
import { createWorld } from './world.js';

test('district reform waits until next year and preserves building coordinates',()=>{
  const w=createWorld(1700000000000);w.day=400;const before=JSON.stringify(w.lots);
  reformDistricts(w,()=>{});assert.equal(w.districtReform.day,730);assert.equal(w.districtReform.completed,undefined);
  w.day=730;reformDistricts(w,()=>{});assert.equal(w.districtReform.completed,730);assert.equal(JSON.stringify(w.lots),before);
  assert.equal(new Set([[-40,-5],[-40,40],[30,0],[0,30],[0,0],[0,-55]].map(([x,z])=>administrativeDistrict({x,z}))).size,6);
  assert.ok(w.citizens.filter(p=>p.outpost==null).every(p=>p.district));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { streetNetwork } from '../src/world/footpaths.js';
import { waterAt } from '../src/world/water.js';

test('district street stops at water while a named bridge remains traversable',()=>{
  const road=Array.from({length:41},(_,i)=>({x:16,z:-60+i}));
  const a={x:16,z:-55},b={x:16,z:-30};
  assert.ok(waterAt(16,-41.6));
  assert.equal(streetNetwork(new Map([[6,road]]),()=>true)(a,b),null);
  assert.ok(streetNetwork(new Map([['river-crossing',road]]),()=>true)(a,b));
});

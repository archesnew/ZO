import test from 'node:test';
import assert from 'node:assert/strict';
import { industryAssessment } from './industry.js';

test('industry expands only with capacity pressure and reachable demand',()=>{
  const w={lots:[{kind:'workshop',status:'ready'}],economy:{production:{artisans:6,shortages:[]},crafts:{skills:{pottery:1},stock:{pottery:2}},neighborDemand:[{pottery:30}],trust:[1]}};
  assert.equal(industryAssessment(w).expand,true);
  w.economy.production.shortages=['clay'];assert.equal(industryAssessment(w).expand,false);
  w.economy.production.shortages=[];w.economy.production.artisans=2;assert.equal(industryAssessment(w).expand,false);
  w.economy.production.artisans=6;w.economy.trust=[0];assert.equal(industryAssessment(w).expand,false);
});

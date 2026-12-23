import test from 'node:test';
import assert from 'node:assert/strict';
import { recordAnnualFinance } from './annualFinance.js';

test('annual records distinguish treasury balance from craft profit and partial years',()=>{
  const w={economy:{},citizens:[]};
  recordAnnualFinance(w,100,10,7,2);recordAnnualFinance(w,100,10,7,2);recordAnnualFinance(w,101,5,8,-1);
  assert.equal(w.economy.annualFinance.current.days,2);
  assert.equal(w.economy.annualFinance.current.treasuryNet,0);
  assert.equal(w.economy.annualFinance.current.craftProfit,1);
  recordAnnualFinance(w,365,1,1,0);
  assert.equal(w.economy.annualFinance.history[0].complete,false);
});

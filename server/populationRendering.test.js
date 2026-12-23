import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createWorld,advanceWorld,publicWorld} from './world.js';
import {createResidentCrowd} from '../src/components/ResidentCrowd.js';

test('public snapshot includes every town resident and crowd grows without dropping figures',()=>{
  const w=createWorld(1700000000000);advanceWorld(w,w.epoch+60000);
  const base=w.citizens[0];
  while(w.citizens.length<650)w.citizens.push({...base,id:10000+w.citizens.length,outpost:undefined});
  const snapshot=publicWorld(w,w.epoch+w.day*60000);
  assert.equal(snapshot.citizens.filter(p=>p.outpost===undefined).length,snapshot.population);
  const scene=new THREE.Scene(),crowd=createResidentCrowd(scene,2);
  crowd.beginFrame();
  for(let i=0;i<snapshot.population;i++)crowd.add(crowd.figure({color:0x112233,scale:1,child:false,sex:'male'}));
  crowd.endFrame();
  assert.ok(scene.children.every(mesh=>mesh.count===snapshot.population));
  crowd.dispose();
});

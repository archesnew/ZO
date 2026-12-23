import * as THREE from 'three';
import { disposeGroup } from './DevelopingCity.js';

export function createResourceSites(scene, materials, height) {
  const root=new THREE.Group();
  scene.add(root);
  let signature='';
  function clear() {disposeGroup(root,Object.values(materials));root.clear();}
  return {
    update(deposits) {
      const key=JSON.stringify((deposits ?? []).map(d=>[d.id,d.status]));
      if (key===signature) return;
      signature=key;clear();
      for (const deposit of deposits ?? []) {
        const group=new THREE.Group();
        group.position.set(deposit.x,height(deposit.x,deposit.z),deposit.z);
        const soil=new THREE.Mesh(new THREE.CylinderGeometry(1.8,1.65,.08,12),materials.darkAdobe);
        soil.position.y=.03;group.add(soil);
        for (let i=0;i<9;i++) {
          const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(.22+(i%3)*.13,0),deposit.kind==='clay'?materials.adobe:materials.stone);
          rock.position.set(Math.cos(i*2.4)*(i%3)*.48,.15+(.2*(i%2)),Math.sin(i*2.4)*(i%3)*.48);
          rock.castShadow=true;group.add(rock);
        }
        if (deposit.status==='open') {
          const roof=new THREE.Mesh(new THREE.BoxGeometry(1.4,.1,1),materials.wood);
          roof.position.set(0,1.3,-1.15);group.add(roof);
          for (const x of [-.6,.6]) {
            const post=new THREE.Mesh(new THREE.BoxGeometry(.1,1.3,.1),materials.wood);
            post.position.set(x,.65,-1.15);group.add(post);
          }
        }
        root.add(group);
        const points=[];
        for (let i=0;i<=8;i++) {
          const t=i/8,x=deposit.road.x+(deposit.x-deposit.road.x)*t,z=deposit.road.z+(deposit.z-deposit.road.z)*t;
          points.push(new THREE.Vector3(x,height(x,z)+.06,z));
        }
        root.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),8,.12,4,false),materials.adobe));
      }
    },
    dispose(){clear();scene.remove(root);}
  };
}

import * as THREE from 'three';
import { disposeGroup } from './DevelopingCity.js';

// Every slot gets its own instance, while markers and burial names come from the register.
export function createCemetery(scene, materials, height) {
  const root=new THREE.Group();
  scene.add(root);
  let signature='',funeralSignature='';
  const processions=new THREE.Group();scene.add(processions);
  let trips=[];
  const escorts=new Map();
  function clear() {
    disposeGroup(root,Object.values(materials));
    root.clear();
  }
  function box(group,w,h,d,x,z,mat) {
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    mesh.position.set(x,height(x,z)+h/2+.04,z);
    mesh.castShadow=true;mesh.receiveShadow=true;
    group.add(mesh);
    return mesh;
  }
  function lane(a,b) {
    const n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)), points=[];
    for(let i=0;i<=n;i++) {
      const x=a.x+(b.x-a.x)*i/n,z=a.z+(b.z-a.z)*i/n;
      points.push(new THREE.Vector3(x,height(x,z)+.055,z));
    }
    const curve=new THREE.CatmullRomCurve3(points);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(curve,n,.17,4,false),materials.adobe));
  }
  return {
    update(cemetery) {
      const key=JSON.stringify(cemetery?.grounds);
      if (key===signature) return;
      signature=key;clear();
      for(const ground of cemetery?.grounds ?? []) {
        const {x,z}=ground;
        box(root,.16,.38,15,x-5.2,z,materials.adobe);
        box(root,.16,.38,15,x+5.2,z,materials.adobe);
        box(root,10.4,.38,.16,x,z+7.5,materials.adobe);
        for(const side of [-1,1]) box(root,4.3,.38,.16,x+side*3.05,z-7.5,materials.adobe);
        lane(ground.road,ground.entry);
        lane(ground.entry,{x,z:z+7});
        const stones=new THREE.InstancedMesh(new THREE.BoxGeometry(.27,.55,.1),materials.stone ?? materials.darkAdobe,Math.max(1,ground.count));
        const mounds=new THREE.InstancedMesh(new THREE.BoxGeometry(.42,.07,.75),materials.darkAdobe,Math.max(1,ground.count));
        const dummy=new THREE.Object3D();
        stones.count=mounds.count=ground.count;
        for(let i=0;i<ground.count;i++) {
          const col=i%10, row=Math.floor(i/10);
          const px=x+(col<5?-1:1)*(.65+(col%5)*.87),pz=z-5.75+row*1.2;
          dummy.position.set(px,height(px,pz)+.32,pz);
          dummy.updateMatrix();stones.setMatrixAt(i,dummy.matrix);
          dummy.position.set(px,height(px,pz+.42)+.075,pz+.42);
          dummy.updateMatrix();mounds.setMatrixAt(i,dummy.matrix);
        }
        stones.castShadow=true;mounds.receiveShadow=true;
        root.add(stones,mounds);
        // A shared memorial preserves the memory of deaths before the burial register began.
        if (ground.id===0 && cemetery.historical) box(root,.65,.95,.35,x+1.1,z-6.9,materials.stone ?? materials.darkAdobe);
      }
    },
    animate(cemetery,time,route) {
      const key=JSON.stringify(cemetery?.funerals);
      if (key!==funeralSignature) {
        funeralSignature=key;disposeGroup(processions,Object.values(materials));processions.clear();trips=[];escorts.clear();
        for (const funeral of cemetery?.funerals ?? []) {
          const ground=cemetery.grounds.find(g=>g.id===funeral.ground);
          const path=ground && route?.(funeral.origin,ground.entry);
          if (!path) continue;
          const bier=new THREE.Group();
          const base=new THREE.Mesh(new THREE.BoxGeometry(.58,.08,1.18),materials.wood);
          const cloth=new THREE.Mesh(new THREE.BoxGeometry(.46,.22,1.02),materials.felt ?? materials.adobe);
          base.position.y=.48;cloth.position.y=.62;bier.add(base,cloth);
          processions.add(bier);
          const trip={funeral,path,bier};
          trips.push(trip);
          funeral.carriers.forEach((id,i)=>escorts.set(id,{trip,side:i%2?-1:1}));
        }
      }
      for (const trip of trips) {
        const phase=time%1;
        trip.bier.visible=Math.floor(time)===trip.funeral.day && phase>=.32 && phase<=.72;
        if (!trip.bier.visible) continue;
        const pos=trip.path.sample((phase-.32)/.4);
        trip.bier.position.set(pos.x,height(pos.x,pos.z)+.04,pos.z);
        trip.bier.rotation.y=pos.heading;
      }
    },
    escort(id,time) {
      const entry=escorts.get(id);
      if (!entry?.trip.bier.visible) return null;
      const pos=entry.trip.path.sample((time%1-.32)/.4);
      return {...pos,x:pos.x+Math.cos(pos.heading)*entry.side*.46,z:pos.z-Math.sin(pos.heading)*entry.side*.46};
    },
    dispose() {clear();scene.remove(root);disposeGroup(processions,Object.values(materials));scene.remove(processions);}
  };
}

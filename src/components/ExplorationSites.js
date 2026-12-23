import * as THREE from 'three';
import { disposeGroup } from './DevelopingCity.js';

export function createExplorationSites(scene,height,originalHeight,createCamel){
  const root=new THREE.Group();scene.add(root);
  const water=new THREE.MeshStandardMaterial({color:0x668e96,roughness:.24,metalness:.25,transparent:true,opacity:.92});
  let signature='',tripId,curve;
  const camels=Array.from({length:3},(_,i)=>{const unit=createCamel(.45,i===0,i*1.1);scene.add(unit.group);unit.group.visible=false;return unit;});
  return {
    update(features,trip){
      const key=JSON.stringify((features??[]).map(f=>f.id));
      if(key!==signature){
        signature=key;disposeGroup(root,[water]);root.clear();
        for(const f of features??[]){
          const geometry=new THREE.CircleGeometry(f.radius,40);geometry.rotateX(-Math.PI/2);geometry.scale(1,1,.72);
          const mesh=new THREE.Mesh(geometry,water);mesh.position.set(f.x,originalHeight(f.x,f.z)-.09,f.z);root.add(mesh);
        }
      }
      if(trip?.id!==tripId){tripId=trip?.id;curve=trip?new THREE.CurvePath():null;
        if(trip)trip.route.slice(1).forEach((p,i)=>{const a=trip.route[i];curve.add(new THREE.LineCurve3(new THREE.Vector3(a.x,0,a.z),new THREE.Vector3(p.x,0,p.z)));});}
    },
    animate(day,time,elapsed,trip){
      const phase=trip?(day+time-trip.starts)/(trip.returns-trip.starts):-1;
      for(let i=0;i<camels.length;i++){
        const unit=camels[i];unit.group.visible=!!curve&&phase>=0&&phase<=1;
        if(!unit.group.visible)continue;
        const t=THREE.MathUtils.clamp((phase<.5?phase*2:(1-phase)*2)-i*.008,0,1),p=curve.getPoint(t),tangent=curve.getTangent(t);
        unit.group.position.set(p.x,height(p.x,p.z)+.03,p.z);unit.group.rotation.y=Math.atan2(tangent.x,tangent.z)+(phase>.5?Math.PI:0);
        unit.legs.forEach(leg=>{leg.mesh.rotation.x=Math.sin(elapsed*5.8+leg.phase+unit.phaseOffset)*.32;});
      }
    },
    dispose(){disposeGroup(root,[water]);scene.remove(root);water.dispose();for(const c of camels){disposeGroup(c.group,[]);scene.remove(c.group);}}
  };
}

import { portrait } from './OrdaDetails.js';
import * as THREE from 'three';

export function createResidentCrowd(scene, capacity, camera) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.86 });
  const armGeo = new THREE.CylinderGeometry(0.022, 0.017, 0.17, 5).translate(0, -0.085, 0);
  const legGeo = new THREE.CylinderGeometry(0.023, 0.020, 0.18, 5).translate(0, -0.09, 0);
  const geometries = [
    new THREE.CylinderGeometry(0.069, 0.090, 0.23, 7),
    new THREE.SphereGeometry(0.054, 12, 9),
    new THREE.SphereGeometry(0.060, 12, 7),
    armGeo, armGeo, legGeo, legGeo, new THREE.CylinderGeometry(0.053,0.079,0.15,7), new THREE.BoxGeometry(0.016,0.36,0.017).translate(0,-0.15,0), new THREE.BoxGeometry(0.093,0.024,0.063).translate(0,-0.324,0.016)
  ];
  let parts = geometries.map((geometry) => {
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  });

  const details = new THREE.InstancedMesh(portrait(),new THREE.MeshStandardMaterial({vertexColors:true}),128);
  details.frustumCulled=false;
  if(camera) scene.add(details);
  let visible = 0;

  function grow(required) {
    if(required<=capacity)return;
    while(capacity<required)capacity*=2;
    parts=parts.map((old,index)=>{
      const mesh=new THREE.InstancedMesh(geometries[index],material,capacity);
      mesh.count=0;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow=true;mesh.frustumCulled=false;
      for(let i=0;i<visible;i++){
        const matrix=new THREE.Matrix4();old.getMatrixAt(i,matrix);mesh.setMatrixAt(i,matrix);
        const color=new THREE.Color();old.getColorAt(i,color);mesh.setColorAt(i,color);
      }
      scene.remove(old);old.dispose();scene.add(mesh);return mesh;
    });
  }

  function figure({ color, scale, child, sex }) {
    const group = new THREE.Object3D();
    const offsets = [
      [0, 0.27, 0], [0, 0.43, 0], [0, 0.463, -0.004],
      [-0.083, 0.35, 0], [0.083, 0.35, 0], [-0.033, 0.18, 0], [0.033, 0.18, 0], [0,0.35,-0.034]
    ];
    const joints = offsets.map(([x, y, z]) => {
      const joint = new THREE.Object3D();
      joint.position.set(x, y, z);
      group.add(joint);
      return joint;
    });
    joints[2].scale.y = child ? 0.56 : 0.66;
    const scarf = sex === 'female';
    joints[7].scale.setScalar(scarf ? 1 : 0);
    if (scarf) {
      joints[0].scale.set(1.07,1.34,1.04);
      joints[0].position.y -= 0.027;
      joints[2].scale.set(1.09,0.9,1.13);
    }
    const hoe=new THREE.Object3D();
    hoe.position.set(0,-0.15,0.015);
    hoe.rotation.x=-0.8;
    joints[4].add(hoe);
    joints.push(hoe,hoe);
    group.scale.setScalar(scale);
    return {
      group, joints, hoe, shades: [color, 0xd9a77e, scarf ? 0xc6ae79 : child ? 0x34261c : 0xe3cfa8, color, color, 0x36281c, 0x36281c,0xc6ae79,0x79512f,0x55504a]
        .map((shade) => new THREE.Color(shade)),
      armL: joints[3], armR: joints[4], legL: joints[5], legR: joints[6]
    };
  }

  return {
    figure,
    beginFrame() { details.count=0; visible = 0; },
    add(figure) {
      grow(visible+1);
      figure.hoe.scale.setScalar(figure.hoe.visible ? 1 : 0);
      figure.group.updateMatrixWorld();
      if(camera && details.count<128 && camera.position.distanceToSquared(figure.group.position)<100) {
        details.setMatrixAt(details.count++,figure.group.matrixWorld);
      }
      parts.forEach((mesh, index) => {
        mesh.setMatrixAt(visible, figure.joints[index].matrixWorld);
        mesh.setColorAt(visible, figure.shades[index]);
      });
      visible++;
    },
    endFrame() {
      if(details.count) details.instanceMatrix.needsUpdate=true;
      parts.forEach((mesh) => {
        mesh.count = visible;
        if (visible === 0) return;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      });
    },
    dispose() {
      scene.remove(details); details.geometry.dispose(); details.material.dispose(); details.dispose();
      parts.forEach((mesh) => {
        scene.remove(mesh);
        mesh.dispose();
      });
      new Set(geometries).forEach((geometry) => geometry.dispose());
      material.dispose();
    }
  };
}

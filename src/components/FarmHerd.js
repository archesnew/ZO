import * as THREE from 'three';
import { pastureAt } from '../world/catalog.js';

export function createFarmHerd(group, terrain) {
  const dummy = new THREE.Object3D();
  function instances(geometry, color, count) {
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 1 }), count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  }
  let bodies = instances(new THREE.SphereGeometry(1, 9, 6), 0xffffff, 72);
  let heads = instances(new THREE.BoxGeometry(1, 1, 1), 0x695649, 72);
  let legs = instances(new THREE.BoxGeometry(1, 1, 1), 0x503e30, 288);
  let horns = instances(new THREE.ConeGeometry(1, 1, 5), 0xcfbc99, 144);
  const coats = [0xe7dec1, 0xb88e67, 0x915d42].map(c => new THREE.Color(c));
  const grass = new THREE.PlaneGeometry(6.6, 3.4, 12, 6);
  grass.rotateX(-Math.PI / 2);
  const meadow = new THREE.Mesh(grass, new THREE.MeshStandardMaterial({color: 0x909056, roughness: 1}));
  group.add(meadow);
  let center, herd;
  function update(farm) {
    herd = farm;
    const p = pastureAt(farm.site, farm.move);
    if (center?.x !== p.x || center?.z !== p.z) {
      center = p;
      meadow.position.set(p.x, 0, p.z);
      const coords = grass.attributes.position;
      for (let i=0; i<coords.count; i++) coords.setY(i, terrain(p.x+coords.getX(i), p.z+coords.getZ(i)) + 0.045);
      coords.needsUpdate = true;
      grass.computeVertexNormals();
      grass.computeBoundingSphere();
    }
    const count=farm.sheep+(farm.goats ?? 0)+(farm.cattle ?? 0);
    if (count>bodies.instanceMatrix.count) {
      const capacity=Math.max(count,bodies.instanceMatrix.count*2);
      function grow(mesh,n) {
        const next=new THREE.InstancedMesh(mesh.geometry,mesh.material,n);
        next.instanceMatrix.setUsage(THREE.DynamicDrawUsage);next.frustumCulled=false;
        group.remove(mesh);mesh.dispose();group.add(next);return next;
      }
      bodies=grow(bodies,capacity);heads=grow(heads,capacity);legs=grow(legs,capacity*4);horns=grow(horns,capacity*2);
    }
    bodies.count = heads.count = count;
    legs.count = 4 * bodies.count;
    horns.count = 2 * (bodies.count - farm.sheep);
    for (let i=0; i<bodies.count; i++) bodies.setColorAt(i, coats[i < farm.sheep ? 0 : i < farm.sheep + (farm.goats ?? 0) ? 1 : 2]);
    if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
  }
  function animate(seconds) {
    if (!group.visible || !herd || !bodies.count) return;
    for (let i=0; i<bodies.count; i++) {
      const species = i < herd.sheep ? 0 : i < herd.sheep + (herd.goats ?? 0) ? 1 : 2;
      const size = [1,0.9,1.7][species];
      const phase = seconds * (0.18 + i % 4 * 0.018) + i * 2.4;
      const progress = phase - Math.sin(phase);
      const walking = (1 - Math.cos(phase)) / 2;
      const x = center.x + 1.88 * Math.sin(i * 8.73) + 0.68 * Math.cos(progress);
      const z = center.z + 0.78 * Math.sin(i * 5.17) + 0.45 * Math.sin(progress);
      const yaw = Math.atan2(-0.45 * Math.cos(progress), -0.68 * Math.sin(progress));
      const ground = terrain(x,z) + 0.046;
      const grazing = (1-walking) * (0.7 + 0.3*Math.sin(seconds*1.5+i));
      function place(mesh, index, dx, dy, dz, sx, sy, sz, pitch=0) {
        dummy.position.set(x + size*(dx*Math.cos(yaw)+dz*Math.sin(yaw)), ground + size*dy,
          z + size*(dz*Math.cos(yaw)-dx*Math.sin(yaw)));
        dummy.rotation.set(0,yaw,pitch,'YXZ');
        dummy.scale.set(sx*size,sy*size,sz*size);
        dummy.updateMatrix();
        mesh.setMatrixAt(index,dummy.matrix);
      }
      place(bodies,i,0,0.145,0,0.136,0.067,species === 1 ? 0.049 : 0.061);
      place(heads,i,0.133,0.156-0.082*grazing,0,0.075,0.066,0.06,-0.65*grazing);
      for(let n=0; n<4; n++){
        const step = walking * 0.38 * Math.sin(seconds*4+i+(n===0||n===3 ? 0 : Math.PI));
        place(legs,i*4+n,(n<2?-0.075:0.075)+step*0.025,0.057,n%2?-0.033:0.033,0.022,0.114,0.022,step);
      }
      if (species) for(let n=0;n<2;n++) place(horns,2*(i-herd.sheep)+n,0.12,0.2-0.082*grazing,n?0.023:-0.023,0.012,0.044,0.012);
    }
    for (const mesh of [bodies,heads,legs,horns]) mesh.instanceMatrix.needsUpdate = true;
  }
  return { update, animate };
}

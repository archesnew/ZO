import * as THREE from 'three';

export function createResidentCrowd(scene, capacity) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.86 });
  const armGeo = new THREE.CylinderGeometry(0.022, 0.017, 0.17, 5).translate(0, -0.085, 0);
  const legGeo = new THREE.CylinderGeometry(0.023, 0.020, 0.18, 5).translate(0, -0.09, 0);
  const geometries = [
    new THREE.CylinderGeometry(0.069, 0.090, 0.23, 7),
    new THREE.SphereGeometry(0.054, 7, 5),
    new THREE.SphereGeometry(0.060, 7, 5),
    armGeo, armGeo, legGeo, legGeo
  ];
  const parts = geometries.map((geometry) => {
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  });
  let visible = 0;

  function figure({ color, scale, child }) {
    const group = new THREE.Object3D();
    const offsets = [
      [0, 0.27, 0], [0, 0.43, 0], [0, 0.463, -0.004],
      [-0.083, 0.35, 0], [0.083, 0.35, 0], [-0.033, 0.18, 0], [0.033, 0.18, 0]
    ];
    const joints = offsets.map(([x, y, z]) => {
      const joint = new THREE.Object3D();
      joint.position.set(x, y, z);
      group.add(joint);
      return joint;
    });
    joints[2].scale.y = child ? 0.56 : 0.66;
    group.scale.setScalar(scale);
    return {
      group, joints, shades: [color, 0xd9a77e, child ? 0x34261c : 0xe3cfa8, color, color, 0x36281c, 0x36281c]
        .map((shade) => new THREE.Color(shade)),
      armL: joints[3], armR: joints[4], legL: joints[5], legR: joints[6]
    };
  }

  return {
    figure,
    beginFrame() { visible = 0; },
    add(figure) {
      if (visible >= capacity) return;
      figure.group.updateMatrixWorld();
      parts.forEach((mesh, index) => {
        mesh.setMatrixAt(visible, figure.joints[index].matrixWorld);
        mesh.setColorAt(visible, figure.shades[index]);
      });
      visible++;
    },
    endFrame() {
      parts.forEach((mesh) => {
        mesh.count = visible;
        if (visible === 0) return;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      });
    },
    dispose() {
      parts.forEach((mesh) => {
        scene.remove(mesh);
        mesh.dispose();
      });
      new Set(geometries).forEach((geometry) => geometry.dispose());
      material.dispose();
    }
  };
}

import * as THREE from 'three';
import { LOTS } from '../world/catalog.js';
import { createUniqueBuilding } from './GoldenHordeArchitecture.js';

const forms = { house: 8, granary: 5, workshop: 3, stage: 4, shrine: 1, gallery: 0 };

export function disposeGroup(group, keepMaterials = []) {
  const geometries = new Set();
  const materials = new Set();
  group.traverse((child) => {
    if (child.isInstancedMesh) child.dispose();
    if (child.geometry) geometries.add(child.geometry);
    if (child.material) {
      for (const material of [child.material].flat()) {
        if (!keepMaterials.includes(material)) materials.add(material);
      }
    }
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
}

export function createDevelopingCity(scene, materials, surfaceHeight) {
  const shared = Object.values(materials);
  const models = new Map();
  let currentLots = null;

  function remove(index) {
    const entry = models.get(index);
    if (!entry) return;
    scene.remove(entry.plot);
    disposeGroup(entry.plot, shared);
    models.delete(index);
  }

  function sync(lots) {
    if (lots === currentLots) return;
    currentLots = lots;
    LOTS.forEach(({ x, z }, index) => {
      const lot = lots[index];
      const previous = models.get(index);
      if (previous?.kind === lot?.kind && previous?.status === lot?.status) return;
      remove(index);
      if (!lot) return;

      const plot = new THREE.Group();
      plot.position.set(x, surfaceHeight(x, z), z);
      const pad = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.09, 2.8), materials.darkAdobe);
      pad.receiveShadow = true;
      plot.add(pad);

      const house = createUniqueBuilding(forms[lot.kind], materials, index + 601);
      house.rotation.y = Math.PI * (index % 3 - 1) / 8;
      house.position.y = 0.055;
      house.scale.setScalar(lot.kind === 'house' ? 1.34 : 1.45);
      plot.add(house);

      if (lot.status !== 'ready') {
        const postGeo = new THREE.BoxGeometry(0.065, 1.54, 0.065);
        const beamGeo = new THREE.BoxGeometry(2.74, 0.05, 0.07);
        for (const zSide of [-1.12, 1.12]) {
          for (const xSide of [-1.32, 1.32]) {
            const post = new THREE.Mesh(postGeo, materials.wood);
            post.position.set(xSide, 0.78, zSide);
            plot.add(post);
          }
          for (const elevation of [0.51, 1.22]) {
            const beam = new THREE.Mesh(beamGeo, materials.wood);
            beam.position.set(0, elevation, zSide);
            plot.add(beam);
          }
        }
      }
      scene.add(plot);
      models.set(index, { kind: lot.kind, status: lot.status, plot, house, fullHeight: house.scale.y });
    });
  }

  return {
    update(lots, project, time) {
      sync(lots);
      if (!project) return;
      const entry = models.get(project.lot);
      if (!entry) return;
      const progress = THREE.MathUtils.clamp((time - project.starts) / (project.ends - project.starts), 0, 1);
      if (entry.status === 'building') entry.house.scale.y = entry.fullHeight * (0.12 + progress * 0.88);
      if (entry.status === 'demolition') entry.house.scale.y = entry.fullHeight * (1 - progress * 0.9);
    },
    dispose() { for (const index of models.keys()) remove(index); }
  };
}

// Each doorway opens onto a short lane so figures can disappear behind a real wall.
export function makeDoorHouse(materials) {
  const house = new THREE.Group();
  const box = (width, height, depth, x, y, z, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    house.add(mesh);
  };
  for (const x of [-0.66, 0.66]) box(0.16, 0.82, 1.34, x, 0.41, 0, materials.adobe);
  box(1.32, 0.82, 0.14, 0, 0.41, -0.59, materials.darkAdobe);
  for (const x of [-0.49, 0.49]) box(0.46, 0.82, 0.14, x, 0.41, 0.59, materials.adobe);
  box(0.53, 0.19, 0.16, 0, 0.73, 0.59, materials.wood);
  box(1.52, 0.12, 1.44, 0, 0.88, 0, materials.darkAdobe);
  return house;
}

export function makeRouteHomes(scene, routes, materials, isClear) {
  const houses = [];
  const paths = routes.flatMap(({ curve }) => curve.getPoints(36));
  const bounds = (x, z) => houses.every(({ position }) => Math.hypot(x - position.x, z - position.z) > 1.7)
    && paths.every((point) => Math.hypot(x - point.x, z - point.z) > 1.0) && isClear(x, z);
  const doors = routes.map(({ curve }, routeIndex) => [0, 1].map((side) => {
    for (const inset of [0.05, 0.12, 0.2, 0.28, 0.35, 0.42]) {
      const progress = side === 0 ? inset : 1 - inset;
      const point = curve.getPointAt(progress);
      const tangent = curve.getTangentAt(progress);
      const first = (routeIndex + side) % 2 === 0 ? 1 : -1;
      for (const offset of [1.85 * first, -1.85 * first, 2.45 * first, -2.45 * first, 3.1 * first, -3.1 * first]) {
        const x = point.x + tangent.z * offset;
        const z = point.z - tangent.x * offset;
        if (!bounds(x, z)) continue;
        const house = makeDoorHouse(materials);
        house.position.set(x, 0.025, z);
        house.rotation.y = Math.atan2(point.x - x, point.z - z);
        scene.add(house);
        houses.push(house);
        return { progress, x, z };
      }
    }
    return null;
  }));
  return { doors, houses };
}

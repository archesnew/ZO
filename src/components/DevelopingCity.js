import { facade } from './OrdaDetails.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { plotAt, LOTS, districtBlock, FOUNDING_HOMES, PLOTS_PER_BLOCK } from '../world/catalog.js';
import { createUniqueBuilding } from './GoldenHordeArchitecture.js';
import { waterAt } from '../world/water.js';

const forms = { house: 8, granary: 5, workshop: 3, stage: 4, shrine: 1, gallery: 0, archive: 11, clinic: 11, nursery: 8, school: 11 };

export function disposeGroup(group, keepMaterials = []) {
  const geometries = new Set();
  const materials = new Set();
  group.traverse((child) => {
    if (child.isInstancedMesh) child.dispose();
    if (child.geometry && !child.userData.sharedCourt) geometries.add(child.geometry);
    if (child.userData.sharedCourt) return;
    if (child.material) {
      for (const material of [child.material].flat()) {
        if (!keepMaterials.includes(material)) materials.add(material);
      }
    }
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
}

function createWell(materials) {
  const well = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.105, 7, 16), materials.darkAdobe);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.24;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.56, 0.23, 16, 1, true), materials.adobe);
  rim.position.y = 0.115;
  const basin = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), materials.water);
  basin.rotation.x = -Math.PI / 2;
  basin.position.y = 0.08;
  for (const x of [-0.62, 0.62]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.93, 0.1), materials.wood);
    post.position.set(x, 0.46, 0);
    post.castShadow = true;
    well.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.11, 0.14), materials.wood);
  beam.position.y = 0.89;
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.38, 5), materials.wood);
  rope.position.y = 0.68;
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.065, 0.12, 8), materials.darkAdobe);
  bucket.position.y = 0.43;
  well.add(rim, basin, ring, beam, rope, bucket);
  return well;
}

function shadeTree(materials) {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.68, 7), materials.wood);
  trunk.position.y = 0.35;
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1), materials.foliage);
  crown.scale.set(0.87, 1.22, 0.86);
  crown.position.y = 0.85;
  trunk.castShadow = crown.castShadow = true;
  tree.add(trunk, crown);
  return tree;
}

function createPark(materials, gateAngle, trees) {
  const park = new THREE.Group();
  park.rotation.y = gateAngle;
  const lawn = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.85, 0.025, 22), materials.foliage);
  lawn.receiveShadow = true;
  const path = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.031, 3.55), materials.adobe);
  path.receiveShadow = true;
  const cross = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.032, 0.53), materials.adobe);
  cross.receiveShadow = true;
  park.add(lawn, path, cross);
  for (const z of [-1.0, 1.0]) {
    for (const x of [-0.99, 0.99]) {
      const tree = shadeTree(materials);
      tree.position.set(x, 0, z);
      trees.push(tree);
      park.add(tree);
    }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.77, 0.1, 0.24), materials.wood);
    bench.position.set(0.96, 0.17, z * 0.43);
    park.add(bench);
  }
  return park;
}

function createCaravanserai(materials) {
  const courtyard = new THREE.Group();
  const trough = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.2, 0.28), materials.darkAdobe);
  trough.position.set(0, 0.12, 0.6);
  const water = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.024, 0.16), materials.water);
  water.position.set(0, 0.224, 0.6);
  courtyard.add(trough, water);
  for (const x of [-0.91, 0.91]) {
    for (const z of [-0.62, 0.03]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.71, 0.085), materials.wood);
      post.position.set(x, 0.36, z);
      courtyard.add(post);
    }
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.07, 0.98), materials.stripeA);
  roof.position.set(0, 0.72, -0.29);
  roof.castShadow = true;
  courtyard.add(roof);
  return courtyard;
}

function createMill(materials, index) {
  const mill = createUniqueBuilding(5, materials, index + 601);
  const bed = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.43, 0.22, 12), materials.darkAdobe);
  bed.position.set(0.72, 0.13, 0.56);
  const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.36, 0.12, 12), materials.adobe);
  stone.position.set(0.72, 0.29, 0.56);
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.32, 6), materials.wood);
  axle.position.set(0.72, 0.43, 0.56);
  mill.add(bed, stone, axle);
  return mill;
}

function makeKitchenGarden(materials) {
  const garden = new THREE.Group();
  garden.position.z = -1.62;
  const beds = new THREE.InstancedMesh(new THREE.BoxGeometry(0.27, 0.045, 0.97), materials.darkAdobe, 4);
  const seedlings = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.1, 0), materials.foliage, 20);
  const dummy = new THREE.Object3D();
  for (let row = 0; row < 4; row++) {
    const x = (row - 1.5) * 0.37;
    dummy.position.set(x, 0.04, 0);
    dummy.updateMatrix();
    beds.setMatrixAt(row, dummy.matrix);
    for (let column = 0; column < 5; column++) {
      dummy.position.set(x, 0.13 + column % 2 * 0.018, (column - 2) * 0.2);
      dummy.updateMatrix();
      seedlings.setMatrixAt(row * 5 + column, dummy.matrix);
    }
  }
  beds.instanceMatrix.needsUpdate = seedlings.instanceMatrix.needsUpdate = true;
  garden.add(beds, seedlings);
  return garden;
}

function makeMonument(materials) {
  const group = new THREE.Group();
  const platform = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 0.23, 10), materials.darkAdobe);
  platform.position.y = 0.115;
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.43, 1.37, 6), materials.adobe);
  pillar.position.y = 0.91;
  const crest = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24), materials.turquoise);
  crest.position.y = 1.65;
  const tablet = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.04), materials.gold);
  tablet.position.set(0, 0.78, 0.36);
  for (const part of [platform, pillar, crest, tablet]) part.castShadow = true;
  group.add(platform, pillar, crest, tablet);
  return group;
}

function makeOrdaMonument(materials) {
  const group=new THREE.Group();
  const base=new THREE.Mesh(new THREE.CylinderGeometry(1.05,1.25,.35,12),materials.darkAdobe);
  base.position.y=.18;
  const column=new THREE.Mesh(new THREE.CylinderGeometry(.30,.55,7.1,12),materials.adobe);
  column.position.y=3.9;column.castShadow=true;
  const cap=new THREE.Mesh(new THREE.CylinderGeometry(.53,.4,.27,12),materials.gold);
  cap.position.y=7.55;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const texture=new THREE.CanvasTexture(canvas);
  const img=new Image();img.onload=()=>{const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,512,512);const pixels=ctx.getImageData(0,0,512,512);for(let i=0;i<pixels.data.length;i+=4){const alpha=pixels.data[i];pixels.data[i]=220;pixels.data[i+1]=185;pixels.data[i+2]=110;pixels.data[i+3]=alpha;}ctx.putImageData(pixels,0,0);texture.needsUpdate=true;};img.src='/logo-zo.png';
  const emblem=new THREE.Mesh(new THREE.PlaneGeometry(3,3),new THREE.MeshBasicMaterial({map:texture,transparent:true,side:THREE.DoubleSide,depthWrite:false}));
  emblem.position.y=9;group.add(base,column,cap,emblem);return group;
}

export function createDevelopingCity(scene, materials, surfaceHeight, parkEntrances, findEntrance) {
  const brick = materials.adobe.clone();
  brick.color.set(0xa8664d);
  const paleStone = materials.adobe.clone();
  paleStone.color.set(0xc7ad83);
  const finishes = {
    brick: { ...materials, adobe: brick },
    glazed: { ...materials, adobe: paleStone, roof: materials.turquoise }
  };
  const shared = [...Object.values(materials), brick, paleStone];
  const models = new Map();
  let currentLots = null;
  const streets = [];
  let blocksShown = 0;

  function layStreet(x, z, length, across, angle = 0, sidewalk = false) {
    const width = sidewalk ? 0.43 : 1.5;
    const geo = across
      ? new THREE.PlaneGeometry(length, width, Math.ceil(length * 4), 2)
      : new THREE.PlaneGeometry(width, length, 2, Math.ceil(length * 4));
    geo.rotateX(-Math.PI / 2);
    if (angle) geo.rotateY(-angle);
    geo.translate(x, 0, z);
    const vertices = geo.attributes.position;
    for (let i = 0; i < vertices.count; i++) vertices.setY(i, surfaceHeight(vertices.getX(i), vertices.getZ(i)) + 0.07);
    const indices = geo.index.array, dry = [];
    for (let i = 0; i < indices.length; i += 3) {
      const triangle = [indices[i], indices[i + 1], indices[i + 2]];
      if (triangle.every(v => !waterAt(vertices.getX(v), vertices.getZ(v), .2))) dry.push(...triangle);
    }
    geo.setIndex(dry);
    geo.computeVertexNormals();
    const street = new THREE.Mesh(geo, sidewalk ? materials.stone ?? materials.darkAdobe : materials.adobe);
    streets.push(street);
    scene.add(street);
    if (!sidewalk) for (const side of [-0.96,0.96]) {
      layStreet(x + side * (across ? -Math.sin(angle) : 1), z + side * (across ? Math.cos(angle) : 0), length, across, angle, true);
    }
  }

  function remove(index) {
    const entry = models.get(index);
    if (!entry) return;
    scene.remove(entry.plot);
    disposeGroup(entry.plot, shared);
    models.delete(index);
  }

  function sync(lots, districts, wells) {
    if (lots === currentLots) return;
    currentLots = lots;
    while (blocksShown < (lots.length - LOTS.length) / PLOTS_PER_BLOCK) {
      const { x, z, entryX, linkX, linkZ, hallX, hallZ, hallEntryX } = districtBlock(blocksShown, districts);
      layStreet(x + 4.5, z, 15, true);
      if (hallX!=null) layStreet((hallEntryX+hallX)/2,(z+hallZ)/2,Math.hypot(hallX-hallEntryX,hallZ-z),true,Math.atan2(hallZ-z,hallX-hallEntryX));
      const previous = blocksShown > 0 ? districtBlock(blocksShown - 1, districts) : null;
      if (linkX != null) {
        const dx = entryX - linkX, dz = z - linkZ;
        if (Math.hypot(dx,dz) > 0.05) layStreet((entryX+linkX)/2,(z+linkZ)/2,Math.hypot(dx,dz),true,Math.atan2(dz,dx));
      } else if (previous && z > previous.z) layStreet(x - 3, (z + previous.z) / 2, z - previous.z, false);
      blocksShown++;
    }
    const entries = lots.map((lot, index) => [lot, index, plotAt(index, districts)]);
    for (const well of wells) entries.push([well, 'well' + well.host, well]);
    entries.forEach(([lot, index, {x, z}]) => {
      const previous = models.get(index);
      const scale = 0.28 + 0.72 * Math.min(1, (lot?.treeGrowth ?? 730) / 730);
      const yardTree = lot?.kind === 'house' && lot.treeGrowth != null;
      if (previous && previous.kind === lot?.kind && previous.status === lot?.status && previous.yardTree === yardTree) {
        for (const tree of previous.trees) tree.scale.setScalar(scale);
        return;
      }
      remove(index);
      if (!lot) return;

      const plot = new THREE.Group();
      plot.position.set(x, surfaceHeight(x, z), z);
      const pad = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.09, 2.8), materials.darkAdobe);
      if (lot.kind === 'well') pad.scale.set(0.33, 0.55, 0.32);
      pad.receiveShadow = true;
      const openPark = lot.kind === 'park';
      const finish = finishes[lot.finish] ?? materials;
      if (openPark) pad.geometry.dispose();
      else plot.add(pad);

      const trees = [];
      const door = lot.kind === 'house' ? findEntrance(x, z, index) : null;
      const tent = !lot.estate && (lot.floors ?? 1) === 1 && lot.status !== 'upgrade' && (index % 5 === 1 || index % 7 === 3);
      const completedHome = lot.status === 'ready' && !lot.estate && (lot.floors ?? 1) === 1;
      const house = door ? makeDoorHouse(finish, tent, completedHome ? index : null)
        : openPark ? createPark(materials, parkEntrances.get(index)?.angle ?? 0, trees)
        : lot.kind === 'well' ? createWell(materials)
          : lot.kind === 'caravanserai' ? createCaravanserai(materials)
            : lot.kind === 'mill' ? createMill(materials, index)
              : lot.kind === 'monument' ? (lot.ordaMonument ? makeOrdaMonument(materials) : makeMonument(materials))
                : createUniqueBuilding(forms[lot.kind], finish, index + 601);
      if (!openPark) {
        house.rotation.y = lot.kind === 'well' ? 0 : door ? Math.atan2(door.streetX - x, door.streetZ - z) : Math.PI * (index % 3 - 1) / 8;
        if (lot.kind === 'well') house.scale.set(0.48, 0.65, 0.48);
        else house.scale.setScalar(lot.kind === 'house' ? 1.34 : 1.45);
      }
      house.position.y = openPark || lot.kind === 'well' ? 0.025 : 0.055;
      if (lot.garden) house.add(makeKitchenGarden(materials));
      if (lot.estate) {
        const cornice = new THREE.Mesh(new THREE.BoxGeometry(1.56,0.07,1.47), materials.turquoise);
        cornice.position.y=0.98;
        house.add(cornice);
        const court=new THREE.Group();
        court.rotation.y=house.rotation.y;
        const paving=new THREE.Mesh(new THREE.BoxGeometry(3.25,0.04,1.1),paleStone);
        paving.position.set(0,0.045,-1.7);
        court.add(paving);
        for (const side of [-1,1]) {
          const wall=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.45,1.5),paleStone);
          wall.position.set(side*1.65,0.23,-1.45);
          wall.castShadow=true;
          court.add(wall);
          const tree=shadeTree(materials);
          tree.position.set(side*1.2,0,-1.9);
          tree.scale.setScalar(0.7);
          court.add(tree);
        }
        const backWall=new THREE.Mesh(new THREE.BoxGeometry(3.4,0.45,0.12),paleStone);
        backWall.position.set(0,0.23,-2.2);
        court.add(backWall);
        plot.add(court);
      }
      plot.add(house);
      if (yardTree) {
        const tree = shadeTree(materials);
        const angle = house.rotation.y;
        const dx = 1.62 * Math.cos(angle), dz = -1.62 * Math.sin(angle);
        tree.position.set(dx, surfaceHeight(x + dx, z + dz) - plot.position.y, dz);
        plot.add(tree);
        trees.push(tree);
      }
      for (const tree of trees) tree.scale.setScalar(scale);
      if (door) {
        const dx = door.streetX - x;
        const dz = door.streetZ - z;
        const distance = Math.hypot(dx, dz);
        const geometry = new THREE.PlaneGeometry(0.36, distance, 1, Math.ceil(distance));
        geometry.rotateX(-Math.PI / 2);
        geometry.rotateY(Math.atan2(dx, dz));
        geometry.translate(dx / 2, 0, dz / 2);
        const vertices = geometry.attributes.position;
        for (let i = 0; i < vertices.count; i++) {
          vertices.setY(i, surfaceHeight(x + vertices.getX(i), z + vertices.getZ(i)) - plot.position.y + 0.055);
        }
        const path = new THREE.Mesh(geometry, materials.adobe);
        path.receiveShadow = true;
        plot.add(path);
      }
      const floors = lot.floors ?? 1;
      let addition;
      for (let level = 1; level < floors + Number(lot.status === 'upgrade'); level++) {
        const story = new THREE.Group();
        const wall = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.56, 1.15), materials.adobe);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.11, 1.28), materials.wood);
        const window = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.25, 0.025), materials.darkAdobe);
        story.position.y = 1.16 + (level - 1) * 0.62;
        roof.position.y = 0.325;
        window.position.z = 0.58;
        story.add(wall, roof, window);
        house.add(story);
        if (level === floors) addition = story;
      }

      if (lot.status !== 'ready' && lot.kind !== 'well') {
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
      const pieces = [...house.children].sort((a, b) => a.position.y - b.position.y);
      models.set(index, { kind: lot.kind, status: lot.status, plot, pieces, addition, door, trees, yardTree });
    });
  }

  return {
    doorAt(index) { return models.get(index)?.door; },
    update(lots, project, time, districts, wells = []) {
      sync(lots, districts, wells);
      if (!project) return;
      const entry = models.get(project.pocket ? 'well'+project.lot : project.lot);
      if (!entry) return;
      const progress = THREE.MathUtils.clamp((time - project.starts) / (project.ends - project.starts), 0, 1);
      if (entry.addition) { entry.addition.visible = progress > 0.1; entry.addition.scale.y = Math.max(0.05, progress); }
      if (entry.status === 'building' || entry.status === 'demolition') {
        const portion = entry.status === 'building' ? progress : 1 - progress;
        const visiblePieces = Math.floor(portion * entry.pieces.length + 0.0001);
        entry.pieces.forEach((piece, index) => { piece.visible = index < visiblePieces; });
      }
    },
    dispose() {
      for (const index of models.keys()) remove(index);
      for (const street of streets) { scene.remove(street); street.geometry.dispose(); }
      brick.dispose();
      paleStone.dispose();
    }
  };
}

// Each doorway opens onto a short lane so figures can disappear behind a real wall.
const facadeTemplate = facade();
let courts;
function courtyard(house, materials, variant) {
  const original = house.children.slice();
  courts ??= new GLTFLoader().loadAsync('/models/orda-courts.glb').then(({scene})=>{
    const surface = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.94});
    return [0,1,2].map(i=>{
      const geometry=scene.getObjectByName('Courtyard'+i).geometry;
      const mesh=new THREE.Mesh(geometry,surface);
      mesh.castShadow=mesh.receiveShadow=true;
      mesh.userData.sharedCourt=true;
      return mesh;
    });
  }).catch(error=>{ console.warn('Using procedural homes',error); return null; });
  courts.then(models=>{
    if (!models || !house.parent) return;
    for (const child of original) {
      house.remove(child);
      disposeGroup(child,Object.values(materials));
    }
    house.add(models[variant%3].clone());
  });
}

export function makeDoorHouse(materials, tent = false, variant = null) {
  const house = new THREE.Group();
  const box = (width, height, depth, x, y, z, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    house.add(mesh);
  };
  if (tent && materials.yurtWall) {
    const ring = (top,base,h,y,mat,gap=0) => {
      const part = new THREE.Mesh(new THREE.CylinderGeometry(top,base,h,24,1,true,gap,2*Math.PI-2*gap),mat);
      part.position.y=y;
      part.castShadow=part.receiveShadow=true;
      house.add(part);
    };
    ring(.71,.75,.73,.365,materials.yurtWall,.36);
    ring(.19,.79,.34,.90,materials.felt);
    ring(.19,.20,.09,1.10,materials.wood);
    ring(.79,.79,.055,.73,materials.wood);
    for (const x of [-.26,.26]) box(.065,.72,.10,x,.36,.67,materials.wood);
    box(.63,.09,.13,0,.68,.68,materials.wood);
    return house;
  }
  for (const x of [-0.66, 0.66]) box(0.16, 0.82, 1.34, x, 0.41, 0, materials.adobe);
  box(1.32, 0.82, 0.14, 0, 0.41, -0.59, materials.darkAdobe);
  for (const x of [-0.49, 0.49]) box(0.46, 0.82, 0.14, x, 0.41, 0.59, materials.adobe);
  box(0.53, 0.19, 0.16, 0, 0.73, 0.59, materials.wood);
  const detail = new THREE.Mesh(facadeTemplate.clone(), new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92}));
  detail.castShadow=detail.receiveShadow=true;
  house.add(detail);
  box(1.52, 0.12, 1.44, 0, 0.88, 0, materials.roof ?? materials.darkAdobe);
  if(variant !== null) courtyard(house, materials, variant);
  return house;
}

export function makeRouteHomes(scene, routes, materials, isClear) {
  const houses = [];
  const doors = [];
  const paths = routes.flatMap(({ curve }) => curve.getPoints(36));
  const bounds = (x, z) => houses.every(({ position }) => Math.hypot(x - position.x, z - position.z) > 1.7)
    && paths.every((point) => Math.hypot(x - point.x, z - point.z) > 1.0) && isClear(x, z);
  for (const distance of [1.85, 2.6, 3.4, 4.3, 5.1]) {
    for (const progress of [0.12, 0.85, 0.31, 0.66, 0.48, 0.05, 0.95, 0.23, 0.76, 0.39, 0.57]) {
      for (const [route, { curve }] of routes.entries()) {
        const point = curve.getPointAt(progress);
        const tangent = curve.getTangentAt(progress);
        for (const side of [-1, 1]) {
          const offset = distance * side;
          const x = point.x + tangent.z * offset;
          const z = point.z - tangent.x * offset;
          if (!bounds(x, z)) continue;
          const house = makeDoorHouse(materials,false,houses.length);
          house.position.set(x, 0.025, z);
          house.rotation.y = Math.atan2(point.x - x, point.z - z);
          scene.add(house);
          houses.push(house);
          doors.push({ route, progress, x, z, streetX: point.x, streetZ: point.z });
          if (doors.length === FOUNDING_HOMES) return { doors, houses };
        }
      }
    }
  }
  return { doors, houses };
}

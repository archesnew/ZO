import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

export const CITIES_CONFIG = [
  {
    id: 'vault',
    title: 'THE VAULT',
    subtitle: 'RELEASES',
    x: -15.5,
    z: -7.5,
    type: 'caravanserai',
    direction: 'right'
  },
  {
    id: 'citadel',
    title: 'THE CITADEL',
    subtitle: 'ABOUT & DEMO',
    x: 4.5,
    z: -9.5,
    type: 'citadel',
    direction: 'right'
  },
  {
    id: 'radio',
    title: 'ORDA RADIO',
    subtitle: '24/7 STREAM',
    x: -17.5,
    z: 6.0,
    type: 'oasis',
    direction: 'right'
  },
  {
    id: 'bazaar',
    title: 'NOMADS',
    subtitle: 'ARTISTS',
    x: -0.5,
    z: 7.2,
    type: 'bazaar',
    direction: 'right'
  },
  {
    id: 'dragon',
    title: 'RITUALS',
    subtitle: 'EVENTS & SHOWCASES',
    x: 15.5,
    z: 1.5,
    type: 'temple',
    direction: 'left'
  }
];

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Realistic ridged barchan dune heightfield with natural flat basins around cities.
 */
function getDuneHeight(x, z) {
  // Sharp wind-sculpted barchan ridges (1 - |sin|)
  const angle1 = x * 0.085 + z * 0.055;
  const ridge1 = Math.pow(1 - Math.abs(Math.sin(angle1)), 1.6) * 2.4;

  const angle2 = x * 0.048 - z * 0.072 + 1.3;
  const ridge2 = Math.pow(1 - Math.abs(Math.sin(angle2)), 1.8) * 1.45;

  // Broad rolling desert swells
  const swell = Math.sin(x * 0.028 + z * 0.022) * 1.15 + Math.cos(x * 0.019 - z * 0.03) * 0.75;

  let h = ridge1 + ridge2 + swell - 1.9;

  // Gently level terrain around each city so architecture sits naturally
  for (let i = 0; i < CITIES_CONFIG.length; i++) {
    const c = CITIES_CONFIG[i];
    const dist = Math.hypot(x - c.x, z - c.z);
    if (dist < 6.5) {
      const flatten = smoothstep(2.2, 6.5, dist);
      const baseLevel = c.type === 'oasis' ? -1.45 : -0.6;
      h = baseLevel + (h - baseLevel) * flatten;
    }
  }

  return h;
}

/**
 * Generates a high-frequency tangent-space RGB Normal Map for crisp wind-sculpted sand ripples.
 */
function createSandNormalMap(maxAnisotropy = 8) {
  const size = 512;
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      // Asymmetric wind ripples + fine sand grain
      const warp = Math.sin(u * 3 + Math.cos(v * 2)) * 0.45;
      const ripple = Math.sin(v * 26 + warp * 3.0);
      const sharpCrest = Math.pow((ripple + 1) * 0.5, 1.6);
      const grain = (Math.random() - 0.5) * 0.14;
      height[y * size + x] = sharpCrest * 0.85 + grain;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const imgData = ctx.createImageData(size, size);
  const data = imgData.data;
  const strength = 2.8;

  for (let y = 0; y < size; y++) {
    const yPrev = (y - 1 + size) % size;
    const yNext = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xPrev = (x - 1 + size) % size;
      const xNext = (x + 1) % size;

      const dx = (height[y * size + xNext] - height[y * size + xPrev]) * strength;
      const dy = (height[yNext * size + x] - height[yPrev * size + x]) * strength;

      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 28);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createSoftParticleTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 244, 214, 1)');
  grad.addColorStop(0.35, 'rgba(232, 194, 122, 0.45)');
  grad.addColorStop(1, 'rgba(212, 175, 55, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Builds authentic Golden Horde (Sarai-Batu / Silk Road) cities, oasis, and yurt camp.
 */
function buildCityMesh(city) {
  const group = new THREE.Group();
  const baseY = getDuneHeight(city.x, city.z);
  group.position.set(city.x, baseY, city.z);

  const adobeMat = new THREE.MeshStandardMaterial({
    color: 0xc29361,
    roughness: 0.92,
    metalness: 0.02
  });
  const darkAdobeMat = new THREE.MeshStandardMaterial({
    color: 0x8b6039,
    roughness: 0.94,
    metalness: 0.02
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x6f553b,
    roughness: 0.9,
    metalness: 0.04
  });
  // Iconic Golden Horde turquoise-glazed tile material
  const turquoiseMat = new THREE.MeshStandardMaterial({
    color: 0x1a7275,
    roughness: 0.28,
    metalness: 0.35
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe3b84c,
    roughness: 0.25,
    metalness: 0.85
  });
  const feltMat = new THREE.MeshStandardMaterial({
    color: 0xe6dac3,
    roughness: 0.9
  });
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: 0x8f1d1d,
    roughness: 0.82
  });
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xffc866 });

  const animatedParts = [];

  const addCrenellatedWall = (x1, z1, x2, z2, h = 0.85, thickness = 0.26) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const angle = Math.atan2(x2 - x1, z2 - z1);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(thickness, h, len), darkAdobeMat);
    wall.position.set((x1 + x2) / 2, h / 2, (z1 + z2) / 2);
    wall.rotation.y = angle;
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    // Battlement merlons along top of wall
    const steps = Math.max(2, Math.floor(len / 0.55));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const mx = x1 + (x2 - x1) * t;
      const mz = z1 + (z2 - z1) * t;
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(thickness * 1.05, 0.2, 0.22), adobeMat);
      merlon.position.set(mx, h + 0.1, mz);
      merlon.rotation.y = angle;
      merlon.castShadow = true;
      group.add(merlon);
    }
  };

  const addMinaret = (x, z, r, h, domeMat = turquoiseMat) => {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.15, r * 1.3, h * 0.22, 8), darkAdobeMat);
    base.position.set(x, h * 0.11, z);
    base.castShadow = true;
    group.add(base);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r, h * 0.78, 10), adobeMat);
    shaft.position.set(x, h * 0.22 + h * 0.39, z);
    shaft.castShadow = true;
    group.add(shaft);

    // Balcony ring
    const balcony = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.05, r * 0.85, 0.16, 10), turquoiseMat);
    balcony.position.set(x, h * 0.82, z);
    balcony.castShadow = true;
    group.add(balcony);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(r * 0.78, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6),
      domeMat
    );
    dome.position.set(x, h, z);
    dome.castShadow = true;
    group.add(dome);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.42, 6), goldMat);
    spire.position.set(x, h + r * 0.78 + 0.18, z);
    group.add(spire);
  };

  const addHouse = (x, z, w, d, h, rot = 0) => {
    const house = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), adobeMat);
    house.position.set(x, h / 2, z);
    house.rotation.y = rot;
    house.castShadow = true;
    house.receiveShadow = true;
    group.add(house);

    // Parapet roof rim
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.08, d * 0.86), darkAdobeMat);
    roof.position.set(x, h + 0.02, z);
    roof.rotation.y = rot;
    group.add(roof);
  };

  const addBanner = (x, z, h = 1.6) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, h, 6), goldMat);
    pole.position.set(x, h / 2, z);
    pole.castShadow = true;
    group.add(pole);

    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.24, 4, 1), crimsonMat);
    flag.material = crimsonMat.clone();
    flag.material.side = THREE.DoubleSide;
    flag.position.set(x + 0.28, h - 0.16, z);
    flag.castShadow = true;
    group.add(flag);
    animatedParts.push({ type: 'banner', mesh: flag, baseX: x + 0.28, phase: x + z });
  };

  if (city.type === 'citadel') {
    // Grand Sarai-Batu Capital: Octagonal Citadel + Turquoise Palace Dome + Minarets + City Quarter
    const r = 2.5;
    const corners = [
      [-r, -r],
      [r, -r],
      [r, r],
      [-r, r]
    ];
    corners.forEach(([cx, cz]) => {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 1.55, 10), darkAdobeMat);
      tower.position.set(cx, 0.775, cz);
      tower.castShadow = true;
      group.add(tower);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.35, 10), turquoiseMat);
      cap.position.set(cx, 1.72, cz);
      cap.castShadow = true;
      group.add(cap);
    });

    addCrenellatedWall(-r, -r, r, -r, 0.95);
    addCrenellatedWall(r, -r, r, r, 0.95);
    addCrenellatedWall(r, r, -r, r, 0.95);
    addCrenellatedWall(-r, r, -r, -r, 0.95);

    // Grand Pishtaq Gatehouse facing South-West
    const gate = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.45, 0.45), adobeMat);
    gate.position.set(0, 0.725, r);
    gate.castShadow = true;
    group.add(gate);
    const gateTrim = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.15, 0.48), turquoiseMat);
    gateTrim.position.set(0, 0.62, r);
    group.add(gateTrim);

    // Central Khan's Palace with ribbed Turquoise Dome & Golden Alam
    const palace = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.25, 2.0), adobeMat);
    palace.position.set(0, 0.625, -0.15);
    palace.castShadow = true;
    group.add(palace);

    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.94, 0.55, 16), darkAdobeMat);
    drum.position.set(0, 1.5, -0.15);
    drum.castShadow = true;
    group.add(drum);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.92, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
      turquoiseMat
    );
    dome.position.set(0, 1.75, -0.15);
    dome.castShadow = true;
    group.add(dome);

    // Gold meridian ribs on the main dome
    for (let rIdx = 0; rIdx < 4; rIdx++) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(0.93, 0.025, 6, 20, Math.PI * 1.05),
        goldMat
      );
      rib.position.set(0, 1.75, -0.15);
      rib.rotation.y = (rIdx / 4) * Math.PI;
      group.add(rib);
    }

    // Dark recessed window slits on palace facade
    const slitMat = new THREE.MeshBasicMaterial({ color: 0x1a120b });
    [-0.55, 0, 0.55].forEach((wx) => {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.06), slitMat);
      slit.position.set(wx, 0.85, 0.87);
      group.add(slit);
    });

    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.65, 8), goldMat);
    finial.position.set(0, 2.85, -0.15);
    group.add(finial);

    // Twin Flanking Minarets
    addMinaret(-1.55, -1.25, 0.24, 2.75, goldMat);
    addMinaret(1.55, -1.25, 0.24, 2.75, goldMat);

    // Outer Adobe City Quarters (makes it feel like a real Silk Road metropolis)
    addHouse(-3.3, 0.8, 0.9, 0.7, 0.55, 0.15);
    addHouse(-3.1, -0.9, 0.8, 0.9, 0.65, -0.1);
    addHouse(3.2, 0.5, 0.85, 0.75, 0.52, -0.2);
    addHouse(3.0, -1.1, 0.75, 0.85, 0.6, 0.1);
    addHouse(1.2, 3.2, 0.9, 0.65, 0.48, 0.08);
    addHouse(-1.4, 3.1, 0.8, 0.7, 0.5, -0.12);

    addBanner(-0.7, r + 0.1, 1.9);
    addBanner(0.7, r + 0.1, 1.9);
  } else if (city.type === 'caravanserai') {
    // Fortified Treasury & Grand Caravanserai (multiple domes + arcaded courtyard)
    const w = 2.8;
    const d = 2.1;
    addCrenellatedWall(-w, -d, w, -d, 0.92);
    addCrenellatedWall(w, -d, w, d, 0.92);
    addCrenellatedWall(w, d, -w, d, 0.92);
    addCrenellatedWall(-w, d, -w, -d, 0.92);

    [
      [-w, -d],
      [w, -d],
      [w, d],
      [-w, d]
    ].forEach(([cx, cz]) => {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.35, 8), darkAdobeMat);
      t.position.set(cx, 0.675, cz);
      t.castShadow = true;
      group.add(t);
    });

    // Vaulted Treasury Hall with 3 Turquoise-Gold Domes
    const hall = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.0, 1.35), adobeMat);
    hall.position.set(0, 0.5, -0.6);
    hall.castShadow = true;
    group.add(hall);

    [-1.05, 0, 1.05].forEach((dx, idx) => {
      const r = idx === 1 ? 0.62 : 0.46;
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(r, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
        idx === 1 ? goldMat : turquoiseMat
      );
      dome.position.set(dx, 1.0, -0.6);
      dome.castShadow = true;
      group.add(dome);
    });

    // Side warehouse wings
    addHouse(-1.7, 0.7, 0.9, 1.1, 0.65);
    addHouse(1.7, 0.7, 0.9, 1.1, 0.65);
    addBanner(0, d + 0.1, 1.75);
  } else if (city.type === 'oasis') {
    // Shimmering Desert Oasis + Realistic Multi-Frond Palms + Signal Minaret
    const stoneRim = new THREE.Mesh(new THREE.RingGeometry(2.05, 2.45, 28), stoneMat);
    stoneRim.rotation.x = -Math.PI / 2;
    stoneRim.scale.set(1.3, 0.9, 1);
    stoneRim.position.set(0.2, 0.06, 0.2);
    group.add(stoneRim);

    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x15656b,
      roughness: 0.1,
      metalness: 0.45
    });
    const pond = new THREE.Mesh(new THREE.CircleGeometry(2.15, 28), waterMat);
    pond.rotation.x = -Math.PI / 2;
    pond.scale.set(1.3, 0.9, 1);
    pond.position.set(0.2, 0.09, 0.2);
    pond.receiveShadow = true;
    group.add(pond);

    // Tall Signal Minaret of Orda Radio
    addMinaret(-2.2, -0.7, 0.34, 2.95, turquoiseMat);
    addHouse(-1.5, -1.6, 1.1, 0.85, 0.68, 0.2);

    // Realistic Curved Palm Trees with Arched Fronds (NOT cones!)
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3c22, roughness: 0.95 });
    const frondMat = new THREE.MeshStandardMaterial({
      color: 0x3b6127,
      roughness: 0.8,
      side: THREE.DoubleSide
    });
    const palmCoords = [
      [-1.3, 1.5, 1.35],
      [2.1, -1.1, 1.45],
      [2.5, 0.9, 1.25],
      [-0.3, -1.7, 1.3],
      [0.9, 1.8, 1.15]
    ];
    palmCoords.forEach(([px, pz, ph], idx) => {
      const palm = new THREE.Group();
      palm.position.set(px, 0, pz);
      palm.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.12;

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, ph, 6), trunkMat);
      trunk.position.y = ph / 2;
      trunk.castShadow = true;
      palm.add(trunk);

      for (let f = 0; f < 6; f++) {
        const frond = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.85, 2, 3), frondMat);
        frond.geometry.translate(0, 0.42, 0);
        const angle = (f / 6) * Math.PI * 2 + idx;
        frond.position.y = ph;
        frond.rotation.y = angle;
        frond.rotation.x = Math.PI / 2.6;
        frond.castShadow = true;
        palm.add(frond);
      }
      group.add(palm);
    });
  } else if (city.type === 'bazaar') {
    // Authentic Golden Horde Khan's Yurt Camp (Белая/Золотая Орда) + Market Stalls
    const addYurt = (yx, yz, r, isKhan = false) => {
      const wallH = r * 0.52;
      const wall = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r * 1.03, wallH, 14),
        isKhan ? feltMat : adobeMat
      );
      wall.position.set(yx, wallH / 2, yz);
      wall.castShadow = true;
      group.add(wall);

      // Decorative crimson/gold band
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.09, 14),
        isKhan ? goldMat : crimsonMat
      );
      band.position.set(yx, wallH * 0.85, yz);
      group.add(band);

      // Low conical yurt roof
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(r * 1.06, r * 0.48, 14),
        isKhan ? feltMat : darkAdobeMat
      );
      roof.position.set(yx, wallH + r * 0.24, yz);
      roof.castShadow = true;
      group.add(roof);

      // Shanyrak crown
      const crown = new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.18, 0.035, 6, 10),
        isKhan ? goldMat : stoneMat
      );
      crown.rotation.x = Math.PI / 2;
      crown.position.set(yx, wallH + r * 0.46, yz);
      group.add(crown);
    };

    // Grand Khan's Yurt in center
    addYurt(0, -0.2, 0.92, true);
    // Surrounding clan yurts
    addYurt(-1.65, -0.95, 0.56, false);
    addYurt(1.7, -0.8, 0.58, false);
    addYurt(-1.45, 1.15, 0.52, false);
    addYurt(1.4, 1.25, 0.54, false);
    addYurt(-0.1, -1.9, 0.5, false);

    // Market awning stalls
    const stall1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.6), crimsonMat);
    stall1.position.set(-0.75, 0.52, 1.6);
    stall1.rotation.y = 0.2;
    stall1.castShadow = true;
    group.add(stall1);

    const stall2 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.6), turquoiseMat);
    stall2.position.set(0.65, 0.52, 1.75);
    stall2.rotation.y = -0.15;
    stall2.castShadow = true;
    group.add(stall2);

    // Central Campfire
    const fireOrb = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.36, 6), emberMat);
    fireOrb.position.set(0.1, 0.18, 1.05);
    group.add(fireOrb);
    animatedParts.push({ type: 'flame', mesh: fireOrb, phase: 0.4 });

    addBanner(-0.95, -0.2, 1.8);
    addBanner(0.95, -0.2, 1.8);
  } else if (city.type === 'temple') {
    // Sacred Steppe Sanctuary: Stepped Stone Ziggurat + Tamga Obelisks + Fire Altar
    const step1 = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.55, 0.32, 8), stoneMat);
    step1.position.y = 0.16;
    step1.receiveShadow = true;
    step1.castShadow = true;
    group.add(step1);

    const step2 = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.7, 0.28, 8), darkAdobeMat);
    step2.position.y = 0.46;
    step2.receiveShadow = true;
    step2.castShadow = true;
    group.add(step2);

    // 8 Carved Sandstone Obelisks
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const px = Math.cos(a) * 2.1;
      const pz = Math.sin(a) * 2.1;
      const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.55, 4), stoneMat);
      obelisk.position.set(px, 0.775, pz);
      obelisk.rotation.y = a + Math.PI / 4;
      obelisk.castShadow = true;
      group.add(obelisk);
    }

    // Sacred Fire Brazier in center
    const altar = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.45, 8), turquoiseMat);
    altar.position.y = 0.82;
    altar.castShadow = true;
    group.add(altar);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.65, 7), emberMat);
    flame.position.y = 1.32;
    group.add(flame);
    animatedParts.push({ type: 'flame', mesh: flame, phase: 1.7 });

    addBanner(-1.3, 1.3, 1.85);
    addBanner(1.3, -1.3, 1.85);
  }

  // City warm beacon / brazier light
  const beaconOrb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), emberMat);
  beaconOrb.position.set(0, 2.15, 0);
  group.add(beaconOrb);

  const cityLight = new THREE.PointLight(0xffaa3d, 1.3, 15, 1.6);
  cityLight.position.set(0, 2.3, 0);
  group.add(cityLight);

  return { group, cityLight, baseY, animatedParts };
}

/**
 * Slender, realistic-proportioned aerial camel silhouette for high-altitude view.
 */
function createRealisticCamel({ scale = 0.48, hasRider = false, hasLantern = false, phaseOffset = 0 }) {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x6f4e31,
    roughness: 0.92,
    metalness: 0.02
  });
  const packMat = new THREE.MeshStandardMaterial({
    color: 0x4b2e1b,
    roughness: 0.9
  });
  const clothMat = new THREE.MeshStandardMaterial({
    color: 0x8b261d,
    roughness: 0.85
  });

  // Slender torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.95, 5, 10), bodyMat);
  torso.rotation.x = Math.PI / 2;
  torso.position.y = 1.08;
  torso.castShadow = true;
  group.add(torso);

  // Subtle humps & saddlebags
  const hump = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), bodyMat);
  hump.scale.set(0.75, 1.0, 1.3);
  hump.position.set(0, 1.32, 0);
  hump.castShadow = true;
  group.add(hump);

  const saddle = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.34, 8), packMat);
  saddle.rotation.z = Math.PI / 2;
  saddle.position.set(0, 1.15, 0);
  saddle.castShadow = true;
  group.add(saddle);

  if (hasRider) {
    const rider = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.55, 7), clothMat);
    rider.position.set(0, 1.62, 0);
    rider.castShadow = true;
    group.add(rider);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 7, 7),
      new THREE.MeshStandardMaterial({ color: 0xe8d5b5, roughness: 0.8 })
    );
    head.position.set(0, 1.92, 0);
    head.castShadow = true;
    group.add(head);
  }

  // Slender curved neck & head
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.16, 0.55);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.12, 0.72, 7), bodyMat);
  neck.rotation.x = Math.PI / 3.8;
  neck.position.set(0, 0.22, 0.22);
  neck.castShadow = true;
  headPivot.add(neck);

  const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.22, 4, 6), bodyMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 0.48, 0.52);
  snout.castShadow = true;
  headPivot.add(snout);

  group.add(headPivot);

  // 4 slender legs
  const legGeo = new THREE.CylinderGeometry(0.045, 0.03, 0.96, 6);
  legGeo.translate(0, -0.48, 0);
  const legDefs = [
    [-0.14, 0.42, 0],
    [0.14, 0.42, Math.PI],
    [-0.14, -0.42, Math.PI * 0.85],
    [0.14, -0.42, -Math.PI * 0.15]
  ];
  const legs = legDefs.map(([lx, lz, ph]) => {
    const mesh = new THREE.Mesh(legGeo, bodyMat);
    mesh.position.set(lx, 0.96, lz);
    mesh.castShadow = true;
    group.add(mesh);
    return { mesh, phase: ph };
  });

  let lanternLight = null;
  if (hasLantern) {
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xffd27a })
    );
    orb.position.set(0.24, 1.85, 0.25);
    group.add(orb);

    lanternLight = new THREE.PointLight(0xffa73b, 0.5, 8.5, 1.8);
    lanternLight.position.set(0.24, 1.9, 0.25);
    group.add(lanternLight);
  }

  group.scale.setScalar(scale);
  return { group, headPivot, legs, lanternLight, phaseOffset };
}

/**
 * Soaring steppe eagle / falcon with articulated flapping wings (casts ground shadows).
 */
function createSteppeEagle(scale = 0.42) {
  const group = new THREE.Group();
  const featherMat = new THREE.MeshStandardMaterial({
    color: 0x3b2a1c,
    roughness: 0.85
  });
  const tipMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.6
  });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.48, 4, 6), featherMat);
  body.rotation.x = Math.PI / 2;
  body.castShadow = true;
  group.add(body);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 4), featherMat);
  tail.rotation.x = -Math.PI / 2;
  tail.scale.set(1.2, 1, 0.2);
  tail.position.set(0, 0, -0.34);
  tail.castShadow = true;
  group.add(tail);

  const makeWing = (dir) => {
    const pivot = new THREE.Group();
    const inner = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.03, 0.26), featherMat);
    inner.position.set(dir * 0.31, 0, 0.04);
    inner.castShadow = true;
    pivot.add(inner);

    const outer = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.025, 0.16), tipMat);
    outer.position.set(dir * 0.78, 0, -0.02);
    outer.rotation.y = dir * -0.18;
    outer.castShadow = true;
    pivot.add(outer);

    return pivot;
  };

  const leftWing = makeWing(-1);
  const rightWing = makeWing(1);
  group.add(leftWing, rightWing);
  group.scale.setScalar(scale);

  return { group, leftWing, rightWing };
}

/**
 * Multi-segment desert sidewinder snake with sinusoidal S-wave slither.
 */
function createDesertSnake() {
  const group = new THREE.Group();
  const segCount = 10;
  const segments = [];
  const snakeMat = new THREE.MeshStandardMaterial({
    color: 0x9c7648,
    roughness: 0.75
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0x4d3319,
    roughness: 0.8
  });

  for (let i = 0; i < segCount; i++) {
    const t = i / (segCount - 1);
    const radius = 0.065 * (1 - t * 0.65) + (i === 0 ? 0.02 : 0);
    const seg = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 6, 5),
      i % 2 === 0 ? snakeMat : stripeMat
    );
    seg.scale.set(1, 0.65, 1.35);
    seg.castShadow = true;
    group.add(seg);
    segments.push(seg);
  }

  return { group, segments };
}

/**
 * Small desert monitor lizard / agama with wiggling tail & scurrying legs.
 */
function createDesertLizard() {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x806a44,
    roughness: 0.82
  });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.24, 4, 6), skinMat);
  body.rotation.x = Math.PI / 2;
  body.position.y = 0.06;
  body.castShadow = true;
  group.add(body);

  const head = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 5), skinMat);
  head.rotation.x = Math.PI / 2;
  head.position.set(0, 0.07, 0.22);
  head.castShadow = true;
  group.add(head);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.05, -0.14);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.34, 5), skinMat);
  tail.rotation.x = -Math.PI / 2;
  tail.position.z = -0.17;
  tail.castShadow = true;
  tailPivot.add(tail);
  group.add(tailPivot);

  const legGeo = new THREE.BoxGeometry(0.12, 0.025, 0.03);
  const legs = [
    [-0.08, 0.04, 0.09],
    [0.08, 0.04, 0.09],
    [-0.08, 0.04, -0.09],
    [0.08, 0.04, -0.09]
  ].map(([lx, ly, lz], idx) => {
    const leg = new THREE.Mesh(legGeo, skinMat);
    leg.position.set(lx, ly, lz);
    group.add(leg);
    return { mesh: leg, phase: idx * Math.PI * 0.5 };
  });

  return { group, tailPivot, legs };
}

export default function DesertCaravan3D({
  isNight = false,
  cursorNormRef,
  flyTarget = null,
  onCitiesProjected
}) {
  const containerRef = useRef(null);
  const isNightRef = useRef(isNight);
  const flyTargetRef = useRef(flyTarget);
  const onCitiesProjectedRef = useRef(onCitiesProjected);

  useEffect(() => {
    isNightRef.current = isNight;
  }, [isNight]);

  useEffect(() => {
    flyTargetRef.current = flyTarget;
  }, [flyTarget]);

  useEffect(() => {
    onCitiesProjectedRef.current = onCitiesProjected;
  }, [onCitiesProjected]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // 1. Scene & Atmospheric Haze
    const scene = new THREE.Scene();
    const dayFogColor = new THREE.Color(0x3a2616);
    const nightFogColor = new THREE.Color(0x060812);
    scene.background = dayFogColor.clone();
    scene.fog = new THREE.FogExp2(dayFogColor.getHex(), 0.011);

    // 2. High-Altitude Aerial Camera (shows full network of cities & caravans)
    const camera = new THREE.PerspectiveCamera(38, width / height, 1, 220);
    const baseCamPos = new THREE.Vector3(0, 44, 24);
    const baseLookAt = new THREE.Vector3(0, -0.5, 0);
    camera.position.copy(baseCamPos);
    camera.lookAt(baseLookAt);

    // 3. Renderer
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    // 4. Cinematic Low-Angle Sun & Moonlight (4K Shadow Map for crisp detail)
    const hemiLight = new THREE.HemisphereLight(0xffe4b5, 0x3b2110, 0.82);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffcf87, 3.0);
    sunLight.position.set(36, 13, -18);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 4096;
    sunLight.shadow.mapSize.height = 4096;
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 115;
    const d = 32;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0004;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x8c633b, 0.45);
    rimLight.position.set(-28, 12, 24);
    scene.add(rimLight);

    const cursorLight = new THREE.PointLight(0xf3d485, 1.4, 24, 1.5);
    cursorLight.position.set(0, 8, 0);
    scene.add(cursorLight);

    // 5. Realistic Ridged Sand Dunes Terrain (high-res mesh + crisp tangent-space normal map)
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const rippleNormalMap = createSandNormalMap(maxAniso);
    const terrainGeo = new THREE.PlaneGeometry(165, 125, 290, 210);
    terrainGeo.rotateX(-Math.PI / 2);

    const posAttr = terrainGeo.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);
    const valleySand = new THREE.Color(0x6e4422);
    const midSand = new THREE.Color(0xb68249);
    const crestSand = new THREE.Color(0xe3b878);
    const tempColor = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const vy = getDuneHeight(vx, vz);
      posAttr.setY(i, vy);

      const t = THREE.MathUtils.clamp((vy + 2.8) / 5.2, 0, 1);
      if (t < 0.5) {
        tempColor.copy(valleySand).lerp(midSand, t * 2);
      } else {
        tempColor.copy(midSand).lerp(crestSand, (t - 0.5) * 2);
      }
      colors[i * 3] = tempColor.r;
      colors[i * 3 + 1] = tempColor.g;
      colors[i * 3 + 2] = tempColor.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: rippleNormalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.86,
      metalness: 0.04
    });

    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.receiveShadow = true;
    scene.add(terrain);

    // 6. Build the 5 Silk Road Cities
    const cityObjects = CITIES_CONFIG.map((city) => {
      const built = buildCityMesh(city);
      scene.add(built.group);
      return { city, ...built };
    });

    // 7. Build Silk Road Trade Routes (City-to-City Splines + Subtle Worn Trails)
    const cityMap = Object.fromEntries(CITIES_CONFIG.map((c) => [c.id, c]));
    const routePairs = [
      ['vault', 'citadel'],
      ['citadel', 'dragon'],
      ['dragon', 'bazaar'],
      ['bazaar', 'radio'],
      ['radio', 'vault'],
      ['citadel', 'bazaar']
    ];

    const routeCurves = routePairs.map(([fromId, toId], idx) => {
      const a = cityMap[fromId];
      const b = cityMap[toId];
      const midX = (a.x + b.x) / 2 + (idx % 2 === 0 ? 1.8 : -1.8);
      const midZ = (a.z + b.z) / 2 + (idx % 2 === 0 ? -1.4 : 1.5);

      const pts = [
        new THREE.Vector3(a.x, getDuneHeight(a.x, a.z) + 0.08, a.z),
        new THREE.Vector3(midX, getDuneHeight(midX, midZ) + 0.08, midZ),
        new THREE.Vector3(b.x, getDuneHeight(b.x, b.z) + 0.08, b.z)
      ];
      const curve = new THREE.CatmullRomCurve3(pts);

      // Subtle dashed/worn caravan trail on the sand
      const trailPoints = curve.getPoints(48).map((p) => {
        p.y = getDuneHeight(p.x, p.z) + 0.06;
        return p;
      });
      const trailGeo = new THREE.BufferGeometry().setFromPoints(trailPoints);
      const trailMat = new THREE.LineDashedMaterial({
        color: 0xd4af37,
        dashSize: 0.55,
        gapSize: 0.45,
        transparent: true,
        opacity: 0.28
      });
      const trailLine = new THREE.Line(trailGeo, trailMat);
      trailLine.computeLineDistances();
      scene.add(trailLine);

      return { curve, trailGeo, trailMat };
    });

    // 8. Spawn 4 Inter-City Caravans traveling between cities
    const caravanConfigs = [
      { routeIdx: 0, startT: 0.15, speed: 0.032, dir: 1, count: 6 },
      { routeIdx: 1, startT: 0.55, speed: 0.028, dir: 1, count: 6 },
      { routeIdx: 3, startT: 0.3, speed: 0.03, dir: -1, count: 5 },
      { routeIdx: 5, startT: 0.7, speed: 0.035, dir: 1, count: 5 }
    ];

    const caravans = caravanConfigs.map((cfg, cIdx) => {
      const units = [];
      for (let i = 0; i < cfg.count; i++) {
        const unit = createRealisticCamel({
          scale: i === 0 ? 0.5 : 0.44 + (i % 2) * 0.03,
          hasRider: i === 0 || i === 2,
          hasLantern: i === 0 || i === cfg.count - 1,
          phaseOffset: i * 1.15 + cIdx * 2.1
        });
        scene.add(unit.group);
        units.push(unit);
      }
      return { ...cfg, progress: cfg.startT, units };
    });

    // 9. Wind-blown Desert Dust & Atmospheric Motes
    const particleTexture = createSoftParticleTexture();
    const dustCount = 360;
    const dustPositions = new Float32Array(dustCount * 3);
    const dustSpeeds = new Float32Array(dustCount);

    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3] = (Math.random() - 0.5) * 95;
      dustPositions[i * 3 + 1] = 0.4 + Math.random() * 8;
      dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 70;
      dustSpeeds[i] = 0.04 + Math.random() * 0.07;
    }

    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      size: 0.75,
      map: particleTexture,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0xf3d485
    });
    scene.add(new THREE.Points(dustGeo, dustMat));

    // 9b. Desert Micro-Details: Sandstone Boulders & Saxaul Scrub
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x7c5838,
      roughness: 0.95,
      flatShading: true
    });
    const scrubMat = new THREE.MeshStandardMaterial({
      color: 0x5c6338,
      roughness: 0.92
    });
    const detailGroup = new THREE.Group();
    for (let i = 0; i < 42; i++) {
      // Deterministic pseudo-random scatter avoiding city centers
      const rx = Math.sin(i * 12.9898) * 34;
      const rz = Math.cos(i * 78.233) * 22;
      const tooClose = CITIES_CONFIG.some((c) => Math.hypot(rx - c.x, rz - c.z) < 4.2);
      if (tooClose) continue;

      const ry = getDuneHeight(rx, rz);
      if (i % 3 === 0) {
        // Twisted desert saxaul scrub
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 + (i % 3) * 0.08, 0), scrubMat);
        bush.scale.set(1.2, 0.65, 1.1);
        bush.position.set(rx, ry + 0.08, rz);
        bush.castShadow = true;
        detailGroup.add(bush);
      } else {
        // Weathered sandstone boulder
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22 + (i % 4) * 0.11, 0), rockMat);
        rock.scale.set(1.4, 0.6, 1.1);
        rock.rotation.set(i * 0.4, i * 1.1, 0);
        rock.position.set(rx, ry + 0.04, rz);
        rock.castShadow = true;
        rock.receiveShadow = true;
        detailGroup.add(rock);
      }
    }
    scene.add(detailGroup);

    // 9c. Soaring Steppe Eagles (circling above Citadel, Oasis & Dunes)
    const eagleSpecs = [
      { cx: 4.5, cz: -8.0, rx: 6.5, rz: 4.8, alt: 7.5, speed: 0.36, phase: 0.0 },
      { cx: 5.2, cz: -7.5, rx: 5.8, rz: 4.2, alt: 8.2, speed: 0.33, phase: 2.1 },
      { cx: -14.0, cz: 3.0, rx: 7.5, rz: 5.5, alt: 7.8, speed: 0.29, phase: 1.2 },
      { cx: -13.5, cz: 3.5, rx: 6.8, rz: 5.0, alt: 8.6, speed: 0.31, phase: 4.0 },
      { cx: 11.0, cz: -1.0, rx: 8.0, rz: 6.0, alt: 9.0, speed: 0.26, phase: 3.3 },
      { cx: -2.0, cz: 1.5, rx: 9.0, rz: 6.2, alt: 8.4, speed: 0.24, phase: 5.1 }
    ];
    const eagles = eagleSpecs.map((spec) => {
      const eagle = createSteppeEagle(0.45);
      scene.add(eagle.group);
      return { ...eagle, ...spec };
    });

    // 9d. Desert Sidewinder Snakes
    const snakeSpecs = [
      { cx: -8.0, cz: -2.0, rx: 3.5, rz: 2.0, speed: 0.45, phase: 0.0 },
      { cx: 8.5, cz: 5.5, rx: 4.0, rz: 2.2, speed: 0.38, phase: 2.4 },
      { cx: -9.5, cz: 9.5, rx: 3.2, rz: 1.8, speed: 0.42, phase: 4.1 },
      { cx: 11.5, cz: -6.5, rx: 3.6, rz: 2.4, speed: 0.4, phase: 1.5 }
    ];
    const snakes = snakeSpecs.map((spec) => {
      const snake = createDesertSnake();
      scene.add(snake.group);
      return { ...snake, ...spec };
    });

    // 9e. Desert Lizards (scurrying & pausing on dunes)
    const lizardSpecs = [
      { cx: -5.5, cz: 3.5, rx: 2.4, rz: 1.8, speed: 0.75, phase: 0.3 },
      { cx: 6.5, cz: -2.5, rx: 2.6, rz: 1.6, speed: 0.68, phase: 1.9 },
      { cx: 12.0, cz: 4.5, rx: 2.2, rz: 1.9, speed: 0.8, phase: 3.4 },
      { cx: -12.5, cz: -2.5, rx: 2.5, rz: 1.5, speed: 0.72, phase: 4.8 },
      { cx: 1.5, cz: 11.0, rx: 2.8, rz: 1.4, speed: 0.65, phase: 2.6 }
    ];
    const lizards = lizardSpecs.map((spec) => {
      const lizard = createDesertLizard();
      scene.add(lizard.group);
      return { ...lizard, ...spec };
    });

    // 10. Day / Night & Projection Loop
    const daySunColor = new THREE.Color(0xffcf87);
    const nightMoonColor = new THREE.Color(0x708ec4);
    const dayHemiSky = new THREE.Color(0xffe4b5);
    const nightHemiSky = new THREE.Color(0x1f2d4d);
    const dayHemiGround = new THREE.Color(0x3b2110);
    const nightHemiGround = new THREE.Color(0x090a0f);

    let nightMix = isNightRef.current ? 1 : 0;
    let animId = null;
    const clock = new THREE.Clock();
    const currentCamOffset = new THREE.Vector3();
    const projVec = new THREE.Vector3();

    const animate = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      // Day <-> Night interpolation
      const targetNight = isNightRef.current ? 1 : 0;
      nightMix += (targetNight - nightMix) * Math.min(1, dt * 2.5);

      scene.background.copy(dayFogColor).lerp(nightFogColor, nightMix);
      scene.fog.color.copy(scene.background);
      scene.fog.density = THREE.MathUtils.lerp(0.011, 0.016, nightMix);

      sunLight.color.copy(daySunColor).lerp(nightMoonColor, nightMix);
      sunLight.intensity = THREE.MathUtils.lerp(2.85, 0.72, nightMix);
      hemiLight.color.copy(dayHemiSky).lerp(nightHemiSky, nightMix);
      hemiLight.groundColor.copy(dayHemiGround).lerp(nightHemiGround, nightMix);
      hemiLight.intensity = THREE.MathUtils.lerp(0.82, 0.42, nightMix);
      rimLight.intensity = THREE.MathUtils.lerp(0.45, 0.2, nightMix);

      // City beacon intensity & animated banners/flames
      cityObjects.forEach(({ cityLight, animatedParts }, idx) => {
        const pulse = 1 + Math.sin(elapsed * 2.4 + idx) * 0.12;
        cityLight.intensity = THREE.MathUtils.lerp(0.85, 5.2, nightMix) * pulse;

        animatedParts.forEach((part) => {
          if (part.type === 'banner') {
            part.mesh.rotation.y = Math.sin(elapsed * 4.2 + part.phase) * 0.22;
          } else if (part.type === 'flame') {
            const s = 0.9 + Math.sin(elapsed * 11 + part.phase) * 0.18;
            part.mesh.scale.set(1, s, 1);
          }
        });
      });

      // Advance all 4 inter-city caravans
      caravans.forEach((caravan) => {
        caravan.progress += dt * caravan.speed * caravan.dir;
        if (caravan.progress > 1) caravan.progress = 0;
        if (caravan.progress < 0) caravan.progress = 1;

        const curve = routeCurves[caravan.routeIdx].curve;

        caravan.units.forEach((unit, idx) => {
          // Space camels cleanly along the route (0.045 per camel)
          let u = caravan.progress - idx * 0.042 * caravan.dir;
          u = ((u % 1) + 1) % 1;

          const pos = curve.getPointAt(u);
          const uAhead = ((u + 0.015 * caravan.dir) % 1 + 1) % 1;
          const ahead = curve.getPointAt(uAhead);

          const y = getDuneHeight(pos.x, pos.z);
          const yAhead = getDuneHeight(ahead.x, ahead.z);

          const walkCycle = elapsed * 4.6 + unit.phaseOffset;
          const bob = Math.abs(Math.sin(walkCycle)) * 0.03;

          unit.group.position.set(pos.x, y + bob, pos.z);

          const yaw = Math.atan2(ahead.x - pos.x, ahead.z - pos.z);
          const slopePitch = -Math.atan2(yAhead - y, Math.hypot(ahead.x - pos.x, ahead.z - pos.z));
          unit.group.rotation.set(slopePitch * 0.7, yaw, 0);

          unit.legs.forEach((leg) => {
            leg.mesh.rotation.x = Math.sin(walkCycle + leg.phase) * 0.32;
          });
          unit.headPivot.rotation.x = Math.sin(walkCycle) * 0.06;

          if (unit.lanternLight) {
            unit.lanternLight.intensity = THREE.MathUtils.lerp(0.4, 3.8, nightMix);
          }
        });
      });

      // Wind-blown sand dust
      const dPos = dustGeo.attributes.position.array;
      for (let i = 0; i < dustCount; i++) {
        dPos[i * 3] += dustSpeeds[i] * (dt * 42);
        dPos[i * 3 + 2] += dustSpeeds[i] * 0.3 * (dt * 42);
        if (dPos[i * 3] > 48) dPos[i * 3] = -48;
        if (dPos[i * 3 + 2] > 35) dPos[i * 3 + 2] = -35;
      }
      dustGeo.attributes.position.needsUpdate = true;
      dustMat.opacity = THREE.MathUtils.lerp(0.36, 0.2, nightMix);

      // Soaring Steppe Eagles (circle, glide/flap wings, bank into turns)
      eagles.forEach((e) => {
        const a = elapsed * e.speed + e.phase;
        const nextA = a + 0.05;
        const ex = e.cx + Math.cos(a) * e.rx;
        const ez = e.cz + Math.sin(a) * e.rz;
        const nx = e.cx + Math.cos(nextA) * e.rx;
        const nz = e.cz + Math.sin(nextA) * e.rz;

        const ey = e.alt + Math.sin(elapsed * 0.9 + e.phase) * 0.6;
        e.group.position.set(ex, ey, ez);

        const yaw = Math.atan2(nx - ex, nz - ez);
        e.group.rotation.set(0, yaw, 0.22); // Gentle bank into circle

        // Alternate between soaring glide and slow wingbeats
        const flapCycle = Math.sin(elapsed * 1.1 + e.phase) > 0.2 ? Math.sin(elapsed * 7.5 + e.phase) * 0.42 : 0.08;
        e.leftWing.rotation.z = flapCycle;
        e.rightWing.rotation.z = -flapCycle;
      });

      // Desert Snakes (sinusoidal S-wave slither across sand)
      snakes.forEach((s) => {
        const baseA = elapsed * s.speed + s.phase;
        const headX = s.cx + Math.cos(baseA) * s.rx;
        const headZ = s.cz + Math.sin(baseA * 1.3) * s.rz;
        const aheadX = s.cx + Math.cos(baseA + 0.08) * s.rx;
        const aheadZ = s.cz + Math.sin((baseA + 0.08) * 1.3) * s.rz;
        const dirAngle = Math.atan2(aheadX - headX, aheadZ - headZ);

        s.segments.forEach((seg, idx) => {
          const lag = idx * 0.11;
          const sx = s.cx + Math.cos(baseA - lag) * s.rx + Math.sin(elapsed * 5 - idx * 0.7) * 0.14 * Math.cos(dirAngle);
          const sz = s.cz + Math.sin((baseA - lag) * 1.3) * s.rz - Math.sin(elapsed * 5 - idx * 0.7) * 0.14 * Math.sin(dirAngle);
          const sy = getDuneHeight(sx, sz) + 0.045;
          seg.position.set(sx, sy, sz);
        });
      });

      // Desert Lizards (scurry & brief sunbathe pauses)
      lizards.forEach((l) => {
        const t = elapsed * l.speed + l.phase;
        // Stop-and-dart motion using smoothed sawtooth
        const dart = t + Math.sin(t * 2) * 0.35;
        const lx = l.cx + Math.cos(dart) * l.rx;
        const lz = l.cz + Math.sin(dart * 1.4) * l.rz;
        const nx = l.cx + Math.cos(dart + 0.06) * l.rx;
        const nz = l.cz + Math.sin((dart + 0.06) * 1.4) * l.rz;
        const ly = getDuneHeight(lx, lz) + 0.03;

        l.group.position.set(lx, ly, lz);
        l.group.rotation.y = Math.atan2(nx - lx, nz - lz);

        const moveSpeed = Math.abs(Math.cos(t * 2));
        l.tailPivot.rotation.y = Math.sin(elapsed * 12 + l.phase) * 0.35 * moveSpeed;
        l.legs.forEach((leg) => {
          leg.mesh.rotation.y = Math.sin(elapsed * 18 + leg.phase) * 0.45 * moveSpeed;
        });
      });

      // Camera parallax & flyTarget focus
      const normX = cursorNormRef?.current?.x ?? 0.5;
      const normY = cursorNormRef?.current?.y ?? 0.5;
      const flyCity = flyTargetRef.current ? cityMap[flyTargetRef.current] : null;

      const targetOffsetX = (normX - 0.5) * 4.0 + (flyCity ? flyCity.x * 0.22 : 0);
      const targetOffsetZ = (normY - 0.5) * 3.0 + (flyCity ? flyCity.z * 0.22 : 0);
      currentCamOffset.x += (targetOffsetX - currentCamOffset.x) * 0.055;
      currentCamOffset.z += (targetOffsetZ - currentCamOffset.z) * 0.055;

      camera.position.set(
        baseCamPos.x + currentCamOffset.x,
        baseCamPos.y,
        baseCamPos.z + currentCamOffset.z
      );
      camera.lookAt(
        baseLookAt.x + currentCamOffset.x * 0.55,
        baseLookAt.y,
        baseLookAt.z + currentCamOffset.z * 0.55
      );
      camera.updateMatrixWorld();

      // Cursor Ray-of-Life light on sand
      const worldCursorX = (normX - 0.5) * 56;
      const worldCursorZ = (normY - 0.5) * 36;
      cursorLight.position.set(
        worldCursorX,
        getDuneHeight(worldCursorX, worldCursorZ) + 6,
        worldCursorZ
      );
      cursorLight.intensity = THREE.MathUtils.lerp(1.3, 2.8, nightMix);

      // Project 3D city positions to 2D screen coordinates for exact clickable links
      if (onCitiesProjectedRef.current) {
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        const projected = cityObjects.map(({ city, baseY }) => {
          projVec.set(city.x, baseY + 2.35, city.z);
          projVec.project(camera);
          return {
            ...city,
            screenX: (projVec.x * 0.5 + 0.5) * w,
            screenY: (-projVec.y * 0.5 + 0.5) * h
          };
        });
        onCitiesProjectedRef.current(projected);
      }

      renderer.render(scene, camera);
      animId = requestAnimationFrame(animate);
    };

    animId = requestAnimationFrame(animate);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      if (animId) cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      terrainGeo.dispose();
      terrainMat.dispose();
      rippleNormalMap.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      particleTexture.dispose();
      routeCurves.forEach(({ trailGeo, trailMat }) => {
        trailGeo.dispose();
        trailMat.dispose();
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [cursorNormRef]);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 w-full h-full pointer-events-none"
      aria-hidden="true"
    />
  );
}

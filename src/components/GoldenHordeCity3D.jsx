import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/examples/jsm/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FilmPass } from 'three/examples/jsm/postprocessing/FilmPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  createAdobeWallTexture,
  createMosaicDomeTexture,
  createStripedAwningTexture,
  createUniqueBuilding
} from './GoldenHordeArchitecture';
import { loadNormalizedGlb, instantiateGlb } from './GlbModelLoader';

export const CITIES_CONFIG = [
  {
    id: 'vault',
    title: 'THE VAULT',
    subtitle: 'RELEASES',
    x: -14.5,
    z: -7.5,
    type: 'vault',
    direction: 'right'
  },
  {
    id: 'citadel',
    title: 'THE CITADEL',
    subtitle: 'ABOUT & DEMO',
    x: 2.5,
    z: -9.0,
    type: 'citadel',
    direction: 'right'
  },
  {
    id: 'radio',
    title: 'ORDA RADIO',
    subtitle: '24/7 STREAM',
    x: -16.5,
    z: 6.5,
    type: 'harbor',
    direction: 'right'
  },
  {
    id: 'bazaar',
    title: 'NOMADS',
    subtitle: 'ARTISTS',
    x: -0.5,
    z: 7.0,
    type: 'bazaar',
    direction: 'right'
  },
  {
    id: 'dragon',
    title: 'RITUALS',
    subtitle: 'EVENTS & SHOWCASES',
    x: 15.5,
    z: 1.5,
    type: 'rituals',
    direction: 'left'
  }
];

/**
 * Deterministic pseudo-random helper so city layout is consistent every load.
 */
function seededRandom(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Smoothstep helper for blending city basin into surrounding desert dunes.
 */
function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Surrounding desert dune heightfield: flat inside the city basin, sweeping dunes outside.
 */
function getTerrainHeight(x, z) {
  const dist = Math.hypot(x, z);
  if (dist < 26) return 0;

  // Keep Volga river channel low all the way to the horizon
  const riverDist = Math.abs(x - getCanalX(z));
  const riverMask = smoothstep(3.8, 9.0, riverDist);

  const blend = smoothstep(26, 44, dist) * riverMask;
  const ridge1 = Math.pow(1 - Math.abs(Math.sin(x * 0.045 + z * 0.03)), 1.5) * 4.8;
  const ridge2 = Math.sin(x * 0.022 - z * 0.035) * 2.6;
  return (ridge1 + ridge2 - 0.8) * blend;
}

/**
 * Generates a panoramic sky gradient texture (Golden Hour or Starry Night).
 */
function createSkyTexture(isNight = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);

  if (isNight) {
    grad.addColorStop(0.0, '#04060d');
    grad.addColorStop(0.35, '#0b1224');
    grad.addColorStop(0.55, '#17233d');
    grad.addColorStop(1.0, '#060812');
  } else {
    grad.addColorStop(0.0, '#232030'); // Upper twilight zenith
    grad.addColorStop(0.28, '#5a3d36'); // Mid dusk
    grad.addColorStop(0.46, '#c87e42'); // Warm sunset band
    grad.addColorStop(0.54, '#f0b668'); // Bright golden horizon
    grad.addColorStop(1.0, '#5a3b22'); // Lower bounce
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Winding Volga river path on the western side of the city.
 */
function getCanalX(z) {
  return -10.8 + Math.sin(z * 0.12) * 2.4;
}

/**
 * Generates a tileable water ripple normal map for shimmering Volga waves.
 */
function createWaterNormalMap(maxAniso = 8) {
  const size = 256;
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const w1 = Math.sin(u * 4 + v * 3) * 0.45;
      const w2 = Math.cos(u * 7 - v * 5) * 0.3;
      const w3 = Math.sin(u * 11 + v * 9) * 0.15;
      height[y * size + x] = w1 + w2 + w3;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const imgData = ctx.createImageData(size, size);
  const data = imgData.data;
  const strength = 2.4;

  for (let y = 0; y < size; y++) {
    const yp = (y - 1 + size) % size;
    const yn = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xp = (x - 1 + size) % size;
      const xn = (x + 1) % size;
      const dx = (height[y * size + xn] - height[y * size + xp]) * strength;
      const dy = (height[yn * size + x] - height[yp * size + x]) * strength;
      const len = Math.hypot(-dx, -dy, 1);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 18);
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Builds an arched stone bridge with piers, parapets, and glowing lanterns.
 */
function createStoneBridge(x, z, angleY, stoneMat, darkStoneMat, emberMat) {
  const bridge = new THREE.Group();
  bridge.position.set(x, 0, z);
  bridge.rotation.y = angleY;

  const length = 7.4;
  const width = 1.9;

  // Main arched deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(length, 0.24, width), stoneMat);
  deck.position.y = 0.52;
  deck.castShadow = true;
  deck.receiveShadow = true;
  bridge.add(deck);

  // Ramps at both ends down to street level
  [-1, 1].forEach((side) => {
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.2, width), stoneMat);
    ramp.position.set(side * (length / 2 + 0.72), 0.28, 0);
    ramp.rotation.z = side * -0.26;
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    bridge.add(ramp);
  });

  // Stone piers standing in the river
  [-2.2, 0, 2.2].forEach((px) => {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, width + 0.24), darkStoneMat);
    pier.position.set(px, 0.22, 0);
    pier.castShadow = true;
    bridge.add(pier);
  });

  // Side parapets & bridge lanterns
  [-width / 2 + 0.08, width / 2 - 0.08].forEach((pz) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(length, 0.24, 0.14), darkStoneMat);
    rail.position.set(0, 0.74, pz);
    rail.castShadow = true;
    bridge.add(rail);

    [-2.8, 0, 2.8].forEach((lx) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.36, 0.2), darkStoneMat);
      post.position.set(lx, 0.88, pz);
      bridge.add(post);

      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 6), emberMat);
      orb.position.set(lx, 1.1, pz);
      bridge.add(orb);
    });
  });

  return bridge;
}

/**
 * Generates a pure wind-blown sand ripple normal map for the surrounding desert dunes.
 */
function createDesertSandNormalMap(maxAniso = 8) {
  const size = 256;
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const warp = Math.sin(u * 2 + Math.cos(v * 2)) * 0.4;
      const ripple = Math.sin(v * 22 + warp * 2.5) * 0.5 + 0.5;
      height[y * size + x] = ripple * 0.8 + (seededRandom(x * 19 + y * 43) - 0.5) * 0.12;
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const imgData = ctx.createImageData(size, size);
  const data = imgData.data;
  for (let y = 0; y < size; y++) {
    const yp = (y - 1 + size) % size;
    const yn = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xp = (x - 1 + size) % size;
      const xn = (x + 1) % size;
      const dx = (height[y * size + xn] - height[y * size + xp]) * 2.4;
      const dy = (height[yn * size + x] - height[yp * size + x]) * 2.4;
      const len = Math.hypot(-dx, -dy, 1);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(55, 55);
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Generates a crisp stone-paving & courtyard normal map.
 */
function createStoneNormalMap(maxAnisotropy = 8) {
  const size = 512;
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / 16);
    const offset = (row % 2) * 8;
    for (let x = 0; x < size; x++) {
      const gx = (x + offset) % 16;
      const gy = y % 16;
      const isGrout = gx === 0 || gy === 0 || gx === 15;
      const grain = (seededRandom(x * 13 + y * 37) - 0.5) * 0.18;
      height[y * size + x] = (isGrout ? 0.15 : 0.78) + grain;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const imgData = ctx.createImageData(size, size);
  const data = imgData.data;
  const strength = 2.2;

  for (let y = 0; y < size; y++) {
    const yp = (y - 1 + size) % size;
    const yn = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xp = (x - 1 + size) % size;
      const xn = (x + 1) % size;
      const dx = (height[y * size + xn] - height[y * size + xp]) * strength;
      const dy = (height[yn * size + x] - height[yp * size + x]) * strength;
      const len = Math.hypot(-dx, -dy, 1);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(34, 26);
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
 * Detailed articulated Golden Horde human figure (legs, swinging arms, kaftan, sash, authentic Eastern headwear).
 */
function createDetailedPerson({ robeColor = 0x7c2920, hatColor = 0xe8dcc4, scale = 1.0, headwear = 'turban' }) {
  const group = new THREE.Group();
  const robeMat = new THREE.MeshStandardMaterial({ color: robeColor, roughness: 0.86 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a77e, roughness: 0.8 });
  const sashMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.5 });
  const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.85 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x3a281a, roughness: 0.9 });

  // Torso (kaftan tunic) + waist sash
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.088, 0.23, 8), robeMat);
  torso.position.y = 0.27;
  torso.castShadow = true;
  group.add(torso);

  const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.082, 0.04, 8), sashMat);
  sash.position.y = 0.2;
  group.add(sash);

  // Head & Authentic Eastern Headwear (NO wide-brimmed hats!)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.054, 8, 7), skinMat);
  head.position.y = 0.43;
  head.castShadow = true;
  group.add(head);

  if (headwear === 'turban') {
    // Compact wrapped Eastern turban (snug oval wrap, no brim)
    const wrap = new THREE.Mesh(new THREE.SphereGeometry(0.066, 9, 7), hatMat);
    wrap.scale.set(1.06, 0.78, 1.12);
    wrap.position.set(0, 0.465, -0.005);
    wrap.castShadow = true;
    group.add(wrap);
  } else if (headwear === 'tyubeteika') {
    // Traditional Tatar/Golden Horde skullcap (тюбетейка)
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.055, 0.036, 8), hatMat);
    cap.position.y = 0.468;
    const goldBand = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.01, 8), sashMat);
    goldBand.position.y = 0.453;
    group.add(cap, goldBand);
  } else if (headwear === 'shawl') {
    // Draped Eastern headscarf / shawl
    const scarf = new THREE.Mesh(new THREE.SphereGeometry(0.061, 8, 7), hatMat);
    scarf.scale.set(1.02, 1.05, 1.08);
    scarf.position.set(0, 0.445, -0.012);
    const drape = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.14, 7), hatMat);
    drape.position.set(0, 0.36, -0.03);
    group.add(scarf, drape);
  } else {
    // Dark hair (for children)
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.6), pantsMat);
    hair.position.y = 0.435;
    group.add(hair);
  }

  // 2 Articulated Legs (pivoted at hip)
  const legGeo = new THREE.CylinderGeometry(0.024, 0.02, 0.18, 6);
  legGeo.translate(0, -0.09, 0);
  const legL = new THREE.Mesh(legGeo, pantsMat);
  legL.position.set(-0.032, 0.18, 0);
  legL.castShadow = true;
  const legR = new THREE.Mesh(legGeo, pantsMat);
  legR.position.set(0.032, 0.18, 0);
  legR.castShadow = true;
  group.add(legL, legR);

  // 2 Swinging Arms (pivoted at shoulder)
  const armGeo = new THREE.CylinderGeometry(0.02, 0.016, 0.17, 5);
  armGeo.translate(0, -0.085, 0);
  const armL = new THREE.Mesh(armGeo, robeMat);
  armL.position.set(-0.082, 0.35, 0);
  armL.castShadow = true;
  const armR = new THREE.Mesh(armGeo, robeMat);
  armR.position.set(0.082, 0.35, 0);
  armR.castShadow = true;
  group.add(armL, armR);

  group.scale.setScalar(scale);
  return { group, legL, legR, armL, armR };
}

/**
 * Detailed Silk Road Bactrian camel with S-curved neck, sculpted head, ears, humps, tail, and full rider.
 */
function createCamel(scale = 0.46, hasLantern = false, phaseOffset = 0, hasRider = false) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x94683e, roughness: 0.88 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d22, roughness: 0.92 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x8b261d, roughness: 0.85 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.35, metalness: 0.75 });

  // Sculpted chest + torso + haunches
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.88, 6, 12), bodyMat);
  torso.rotation.x = Math.PI / 2;
  torso.position.y = 1.05;
  torso.castShadow = true;
  group.add(torso);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), bodyMat);
  chest.position.set(0, 1.06, 0.38);
  chest.castShadow = true;
  group.add(chest);

  // Two Bactrian humps
  const hump1 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), darkMat);
  hump1.scale.set(0.82, 1.2, 1.0);
  hump1.position.set(0, 1.36, 0.22);
  hump1.castShadow = true;
  const hump2 = hump1.clone();
  hump2.position.set(0, 1.33, -0.22);
  group.add(hump1, hump2);

  // Tail
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.42, 5), darkMat);
  tail.position.set(0, 0.92, -0.62);
  tail.rotation.x = -0.35;
  group.add(tail);

  // Ornate saddle blanket & twin side cargo packs
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.72), packMat);
  blanket.position.set(0, 1.24, 0);
  blanket.castShadow = true;
  const sidePackL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.48), darkMat);
  sidePackL.position.set(-0.33, 1.1, 0);
  sidePackL.rotation.z = 0.14;
  sidePackL.castShadow = true;
  const sidePackR = sidePackL.clone();
  sidePackR.position.x = 0.33;
  sidePackR.rotation.z = -0.14;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.05, 0.12), goldMat);
  trim.position.set(0, 1.3, 0);
  group.add(blanket, sidePackL, sidePackR, trim);

  if (hasRider) {
    const rider = createDetailedPerson({ robeColor: 0x1e3f66, hatColor: 0xe3b84c, scale: 1.55 });
    rider.group.position.set(0, 1.15, 0.02);
    rider.legL.rotation.z = -0.45;
    rider.legR.rotation.z = 0.45;
    rider.armL.rotation.x = -0.6;
    rider.armR.rotation.x = -0.6;
    group.add(rider.group);
  }

  // S-Curved Neck + Sculpted Head + Muzzle + Ears
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.04, 0.48);

  const neckLower = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.46, 8), bodyMat);
  neckLower.rotation.x = Math.PI / 2.6;
  neckLower.position.set(0, -0.02, 0.18);
  neckLower.castShadow = true;
  headPivot.add(neckLower);

  const neckUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.52, 8), bodyMat);
  neckUpper.rotation.x = Math.PI / 8;
  neckUpper.position.set(0, 0.25, 0.38);
  neckUpper.castShadow = true;
  headPivot.add(neckUpper);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.12, 9, 8), bodyMat);
  skull.scale.set(0.85, 0.85, 1.35);
  skull.position.set(0, 0.52, 0.52);
  skull.castShadow = true;
  headPivot.add(skull);

  const muzzle = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.16, 4, 7), darkMat);
  muzzle.rotation.x = Math.PI / 2;
  muzzle.position.set(0, 0.49, 0.72);
  muzzle.castShadow = true;
  headPivot.add(muzzle);

  const earGeo = new THREE.ConeGeometry(0.035, 0.11, 5);
  const earL = new THREE.Mesh(earGeo, darkMat);
  earL.position.set(-0.07, 0.62, 0.45);
  const earR = earL.clone();
  earR.position.x = 0.07;
  headPivot.add(earL, earR);

  group.add(headPivot);

  // 4 Articulated Legs with hooves
  const legGeo = new THREE.CylinderGeometry(0.05, 0.032, 0.92, 7);
  legGeo.translate(0, -0.46, 0);
  const hoofGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.06, 6);
  const legs = [
    [-0.14, 0.38, 0],
    [0.14, 0.38, Math.PI],
    [-0.14, -0.38, Math.PI * 0.85],
    [0.14, -0.38, -Math.PI * 0.15]
  ].map(([lx, lz, ph]) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, 0.9, lz);
    const mesh = new THREE.Mesh(legGeo, bodyMat);
    mesh.castShadow = true;
    const hoof = new THREE.Mesh(hoofGeo, darkMat);
    hoof.position.y = -0.9;
    legPivot.add(mesh, hoof);
    group.add(legPivot);
    return { mesh: legPivot, phase: ph };
  });

  let lanternLight = null;
  if (hasLantern) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.78, 5), goldMat);
    pole.position.set(0.24, 1.65, 0.22);
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 7, 7),
      new THREE.MeshBasicMaterial({ color: 0xffd27a })
    );
    orb.position.set(0.24, 2.04, 0.22);
    group.add(pole, orb);
    lanternLight = new THREE.PointLight(0xffa73b, 0.6, 8, 1.8);
    lanternLight.position.set(0.24, 2.08, 0.22);
    group.add(lanternLight);
  }

  group.scale.setScalar(scale);
  return { group, headPivot, legs, lanternLight, phaseOffset };
}

/**
 * Detailed Silk Road Wooden River Dhow / Merchant Ship with curved hull, lateen sail, cargo & lantern.
 */
function createRiverShip(sailMat, woodMat, darkWoodMat, goldMat, crimsonMat) {
  const ship = new THREE.Group();

  // Tapered wooden hull (curved bow & stern using Lathe/Cylinder + stern castle)
  const hullMid = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.26, 1.35), darkWoodMat);
  hullMid.position.y = 0.13;
  hullMid.castShadow = true;
  ship.add(hullMid);

  const bow = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.78, 4), darkWoodMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1, 1, 0.52);
  bow.position.set(0, 0.14, 1.02);
  bow.castShadow = true;
  ship.add(bow);

  const stern = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.36, 0.52), woodMat);
  stern.position.set(0, 0.24, -0.78);
  stern.castShadow = true;
  ship.add(stern);

  // Planked deck & cargo crates/barrels
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.04, 1.25), woodMat);
  deck.position.set(0, 0.27, 0);
  ship.add(deck);

  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.24), crimsonMat);
  crate.position.set(-0.12, 0.38, -0.25);
  crate.castShadow = true;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 8), goldMat);
  barrel.position.set(0.14, 0.38, -0.18);
  ship.add(crate, barrel);

  // Cedar mast + lateen yardarm + wind-filled triangular sail + masthead pennant
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.85, 6), woodMat);
  mast.position.set(0, 1.15, 0.12);
  mast.castShadow = true;
  ship.add(mast);

  const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 1.65, 5), woodMat);
  yard.position.set(0, 1.45, 0.14);
  yard.rotation.x = 0.45;
  yard.rotation.z = 0.12;
  ship.add(yard);

  const sailGeo = new THREE.BufferGeometry();
  const sailVerts = new Float32Array([
    0, 0.55, 0.85,
    0, 1.95, -0.35,
    0.16, 0.62, -0.32
  ]);
  sailGeo.setAttribute('position', new THREE.BufferAttribute(sailVerts, 3));
  sailGeo.computeVertexNormals();
  const sailMeshMat = sailMat.clone();
  sailMeshMat.side = THREE.DoubleSide;
  const sail = new THREE.Mesh(sailGeo, sailMeshMat);
  sail.castShadow = true;
  ship.add(sail);

  const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 0.38), crimsonMat);
  pennant.position.set(0, 2.02, -0.05);
  ship.add(pennant);

  // Bow lantern
  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xffd27a })
  );
  lantern.position.set(0, 0.48, 1.18);
  ship.add(lantern);

  return ship;
}

/**
 * Soaring steppe eagle casting moving shadows across city rooftops.
 */
function createSteppeEagle(scale = 0.44) {
  const group = new THREE.Group();
  const featherMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1c, roughness: 0.85 });
  const tipMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.6 });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.46, 4, 6), featherMat);
  body.rotation.x = Math.PI / 2;
  body.castShadow = true;
  group.add(body);

  const makeWing = (dir) => {
    const pivot = new THREE.Group();
    const inner = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.03, 0.25), featherMat);
    inner.position.set(dir * 0.3, 0, 0.03);
    inner.castShadow = true;
    pivot.add(inner);
    const outer = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.15), tipMat);
    outer.position.set(dir * 0.76, 0, -0.02);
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
 * Volga river fish (sturgeon / sterlet) with animated tail fin.
 */
function createRiverFish(scale = 0.28) {
  const group = new THREE.Group();
  const fishMat = new THREE.MeshStandardMaterial({ color: 0x9eb8b6, roughness: 0.35, metalness: 0.4 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.55, 4, 8), fishMat);
  body.rotation.x = Math.PI / 2;
  group.add(body);

  const tailPivot = new THREE.Group();
  tailPivot.position.z = -0.35;
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.28, 3), fishMat);
  tail.rotation.x = Math.PI / 2;
  tail.scale.set(0.25, 1, 1);
  tail.position.z = -0.14;
  tailPivot.add(tail);
  group.add(tailPivot);

  group.scale.setScalar(scale);
  return { group, tailPivot };
}

/**
 * Graceful river swan / duck gliding on the Volga surface.
 */
function createWaterfowl() {
  const group = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.7 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xd9822b, roughness: 0.6 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), whiteMat);
  body.scale.set(0.85, 0.7, 1.35);
  body.position.y = 0.08;
  body.castShadow = true;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.2, 6), whiteMat);
  neck.position.set(0, 0.2, 0.14);
  neck.rotation.x = 0.25;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 6), whiteMat);
  head.position.set(0, 0.3, 0.17);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.06, 4), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.295, 0.22);
  group.add(body, neck, head, beak);
  return group;
}

/**
 * Steppe / Golden Horde horse grazing or standing near plazas & bazaar.
 */
function createHorse(color = 0x5c3820, scale = 0.38) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
  const maneMat = new THREE.MeshStandardMaterial({ color: 0x24160c, roughness: 0.9 });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.78, 5, 8), mat);
  torso.rotation.x = Math.PI / 2;
  torso.position.y = 0.82;
  torso.castShadow = true;
  group.add(torso);

  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.88, 0.42);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.55, 7), mat);
  neck.rotation.x = Math.PI / 4;
  neck.position.set(0, 0.2, 0.18);
  neck.castShadow = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.32), mat);
  head.position.set(0, 0.42, 0.4);
  head.rotation.x = 0.35;
  const mane = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.08), maneMat);
  mane.position.set(0, 0.25, 0.12);
  mane.rotation.x = Math.PI / 4;
  neckPivot.add(neck, head, mane);
  group.add(neckPivot);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.45, 5), maneMat);
  tail.position.set(0, 0.65, -0.52);
  tail.rotation.x = -0.25;
  group.add(tail);

  const legGeo = new THREE.CylinderGeometry(0.04, 0.03, 0.74, 6);
  [
    [-0.12, 0.32],
    [0.12, 0.32],
    [-0.12, -0.32],
    [0.12, -0.32]
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, mat);
    leg.position.set(lx, 0.37, lz);
    leg.castShadow = true;
    group.add(leg);
  });

  group.scale.setScalar(scale);
  return { group, neckPivot };
}

/**
 * Fluffy domestic sheep grazing in city outskirts & bazaar pens.
 */
function createSheep(scale = 0.26) {
  const group = new THREE.Group();
  const woolMat = new THREE.MeshStandardMaterial({ color: 0xefe7d6, roughness: 0.95 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.9 });

  const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 1), woolMat);
  body.scale.set(0.95, 0.85, 1.25);
  body.position.y = 0.38;
  body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 7, 6), darkMat);
  head.position.set(0, 0.44, 0.4);
  head.castShadow = true;
  group.add(body, head);

  const legGeo = new THREE.CylinderGeometry(0.035, 0.03, 0.26, 5);
  [
    [-0.14, 0.18],
    [0.14, 0.18],
    [-0.14, -0.18],
    [0.14, -0.18]
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, darkMat);
    leg.position.set(lx, 0.13, lz);
    group.add(leg);
  });

  group.scale.setScalar(scale);
  return group;
}

/**
 * Small domestic street dog trotting around plazas & bazaar.
 */
function createDog(scale = 0.22) {
  const group = new THREE.Group();
  const furMat = new THREE.MeshStandardMaterial({ color: 0xa67346, roughness: 0.88 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.42, 4, 6), furMat);
  body.rotation.x = Math.PI / 2;
  body.position.y = 0.34;
  body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 7, 6), furMat);
  head.position.set(0, 0.46, 0.28);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.22, 4), furMat);
  tail.position.set(0, 0.44, -0.28);
  tail.rotation.x = 0.6;
  group.add(body, head, tail);

  const legGeo = new THREE.CylinderGeometry(0.03, 0.025, 0.26, 5);
  [
    [-0.08, 0.15],
    [0.08, 0.15],
    [-0.08, -0.15],
    [0.08, -0.15]
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, furMat);
    leg.position.set(lx, 0.13, lz);
    group.add(leg);
  });

  group.scale.setScalar(scale);
  return group;
}

export default function GoldenHordeCity3D({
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

    // 1. Scene, Sky Dome, Sun & Atmospheric Horizon Fog
    const scene = new THREE.Scene();
    const dayFogColor = new THREE.Color(0xc9884c);
    const nightFogColor = new THREE.Color(0x0b1222);
    scene.background = dayFogColor.clone();
    scene.fog = new THREE.FogExp2(dayFogColor.getHex(), 0.0052);

    const daySkyTex = createSkyTexture(false);
    const nightSkyTex = createSkyTexture(true);
    const skyGeo = new THREE.SphereGeometry(230, 32, 20);
    const skyMat = new THREE.MeshBasicMaterial({
      map: isNightRef.current ? nightSkyTex : daySkyTex,
      side: THREE.BackSide,
      fog: false
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyDome);

    // Visible Glowing Sun / Moon Disc + Halo in the Sky
    const sunDiscMat = new THREE.MeshBasicMaterial({ color: 0xffe9b0, fog: false });
    const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(7.5, 20, 16), sunDiscMat);
    sunDisc.position.set(135, 36, -95);
    scene.add(sunDisc);

    const sunHaloTex = createSoftParticleTexture();
    const sunHaloMat = new THREE.SpriteMaterial({
      map: sunHaloTex,
      color: 0xffb85c,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      fog: false
    });
    const sunHalo = new THREE.Sprite(sunHaloMat);
    sunHalo.scale.set(52, 52, 1);
    sunHalo.position.copy(sunDisc.position);
    scene.add(sunHalo);

    // 2. High-Altitude Aerial Camera over the Great Golden Horde Metropolis
    const camera = new THREE.PerspectiveCamera(38, width / height, 1, 360);
    const baseCamPos = new THREE.Vector3(0, 44, 24);
    const baseLookAt = new THREE.Vector3(0, 0, -0.5);
    camera.position.copy(baseCamPos);
    camera.lookAt(baseLookAt);

    // 3. Renderer
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    container.appendChild(renderer.domElement);

    // 3a. IBL Environment Reflections generated from a warm Silk Road sky scene
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(
      new THREE.SphereGeometry(50, 16, 12),
      new THREE.MeshBasicMaterial({ map: daySkyTex, side: THREE.BackSide })
    );
    const envSun = new THREE.Mesh(
      new THREE.SphereGeometry(4, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xffe4a0 })
    );
    envSun.position.set(28, 10, -20);
    envScene.add(envSky, envSun);
    const envRT = pmremGenerator.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.65;
    pmremGenerator.dispose();

    // 3b. Post-Processing Pipeline (RenderPass -> SSAOPass -> UnrealBloomPass -> FilmPass -> OutputPass)
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    const ssaoPass = new SSAOPass(scene, camera, width, height);
    ssaoPass.kernelRadius = 1.6;
    ssaoPass.minDistance = 0.002;
    ssaoPass.maxDistance = 0.12;
    ssaoPass.output = SSAOPass.OUTPUT.Default;

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.3,  // subtle cinematic bloom strength
      0.55, // soft radius
      0.84  // high threshold so only sun, lanterns, fire & gold glints bloom
    );
    const filmPass = new FilmPass(0.16, false);
    const outputPass = new OutputPass();

    composer.addPass(renderPass);
    composer.addPass(ssaoPass);
    composer.addPass(bloomPass);
    composer.addPass(filmPass);
    composer.addPass(outputPass);

    // GLB Asset Pipeline: loads any .glb models listed in /models/manifest.json
    const glbMixers = [];
    let isDisposed = false;

    // 3b. Dota-style Zoom (Scroll) + Mouse Pan (Left-drag) + Rotate (Right-drag)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(baseLookAt);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.enableZoom = true;
    controls.zoomSpeed = 0.95;
    controls.minDistance = 16;
    controls.maxDistance = baseCamPos.distanceTo(baseLookAt);
    controls.minPolarAngle = 0.28;
    controls.maxPolarAngle = 1.18;
    controls.screenSpacePanning = false; // Pan parallel to ground plane (RTS / Dota feel)
    controls.panSpeed = 0.85;
    controls.rotateSpeed = 0.65;
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN
    };
    controls.update();

    // 4. Lighting (Low Golden-Hour Sun + Crisp 2048 Shadow Map)
    const hemiLight = new THREE.HemisphereLight(0xffe4b5, 0x3b2412, 0.88);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffcf87, 2.9);
    sunLight.position.set(36, 15, -18);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(4096, 4096);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 115;
    const d = 32;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x8c633b, 0.45);
    rimLight.position.set(-28, 12, 24);
    scene.add(rimLight);

    const cursorLight = new THREE.PointLight(0xf3d485, 1.5, 22, 1.5);
    cursorLight.position.set(0, 7, 0);
    scene.add(cursorLight);

    // Shared Textured City Materials
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const adobeWallTex = createAdobeWallTexture(maxAniso);
    const mosaicDomeTex = createMosaicDomeTexture(maxAniso);
    const stripeTexA = createStripedAwningTexture('#8f1d1d', '#e6d3ad', '#d4af37');
    const stripeTexB = createStripedAwningTexture('#1a5c63', '#e6d3ad', '#d4af37');

    const adobeMat = new THREE.MeshStandardMaterial({ map: adobeWallTex, roughness: 0.9 });
    const darkAdobeMat = new THREE.MeshStandardMaterial({ map: adobeWallTex, color: 0xb88b5e, roughness: 0.92 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x765a3f, roughness: 0.88 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x52341e, roughness: 0.92 });
    const turquoiseMat = new THREE.MeshStandardMaterial({
      map: mosaicDomeTex,
      roughness: 0.28,
      metalness: 0.35
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe3b84c,
      roughness: 0.25,
      metalness: 0.85
    });
    const crimsonMat = new THREE.MeshStandardMaterial({
      color: 0x8f1d1d,
      roughness: 0.8,
      side: THREE.DoubleSide
    });
    const stripeMatA = new THREE.MeshStandardMaterial({ map: stripeTexA, roughness: 0.85 });
    const stripeMatB = new THREE.MeshStandardMaterial({ map: stripeTexB, roughness: 0.85 });
    const foliageMat = new THREE.MeshStandardMaterial({ color: 0x3b6127, roughness: 0.85 });
    const feltMat = new THREE.MeshStandardMaterial({ color: 0xe8dcc4, roughness: 0.9 });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xffc866 });

    // 5. Endless Desert Dunes (pure sand normal map) + Circular City Stone Basin (stone normal map)
    const sandNormal = createDesertSandNormalMap(maxAniso);
    const stoneNormal = createStoneNormalMap(maxAniso);

    const groundGeo = new THREE.PlaneGeometry(420, 420, 200, 200);
    groundGeo.rotateX(-Math.PI / 2);

    const gPos = groundGeo.attributes.position;
    const gColors = new Float32Array(gPos.count * 3);
    const citySandCol = new THREE.Color(0xc48e54);
    const desertDuneCol = new THREE.Color(0xd69f60);
    const riverMeadowCol = new THREE.Color(0x4c6b36);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < gPos.count; i++) {
      const vx = gPos.getX(i);
      const vz = gPos.getZ(i);
      const vy = getTerrainHeight(vx, vz);
      gPos.setY(i, vy);

      const dist = Math.hypot(vx, vz);
      const blend = smoothstep(24, 38, dist);
      tmpCol.copy(citySandCol).lerp(desertDuneCol, blend);

      // Fertile green Volga river valley along both banks
      const riverDist = Math.abs(vx - getCanalX(vz));
      if (riverDist < 9.5) {
        const meadowFactor = (1 - smoothstep(3.2, 9.5, riverDist)) * 0.85;
        tmpCol.lerp(riverMeadowCol, meadowFactor);
      }

      gColors[i * 3] = tmpCol.r;
      gColors[i * 3 + 1] = tmpCol.g;
      gColors[i * 3 + 2] = tmpCol.b;
    }
    groundGeo.setAttribute('color', new THREE.BufferAttribute(gColors, 3));
    groundGeo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: sandNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.92,
      metalness: 0.02
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    scene.add(ground);

    // City Stone-Paved Basin (inner plaza ground, leaving green Volga valley visible!)
    const cityPlazaGeo = new THREE.CircleGeometry(24.5, 64);
    cityPlazaGeo.rotateX(-Math.PI / 2);
    const cityPlazaMat = new THREE.MeshStandardMaterial({
      color: 0xa87d4f,
      normalMap: stoneNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.88,
      metalness: 0.04,
      transparent: true,
      opacity: 0.72
    });
    const cityPlaza = new THREE.Mesh(cityPlazaGeo, cityPlazaMat);
    cityPlaza.position.y = 0.012;
    cityPlaza.receiveShadow = true;
    scene.add(cityPlaza);

    // 6. Realistic Volga River extending all the way to the distant horizon
    const waterNormal = createWaterNormalMap(maxAniso);
    const canalPoints = [];
    for (let z = -180; z <= 180; z += 4) {
      canalPoints.push(new THREE.Vector3(getCanalX(z), 0.02, z));
    }
    const canalCurve = new THREE.CatmullRomCurve3(canalPoints);
    const canalGeo = new THREE.TubeGeometry(canalCurve, 140, 3.2, 10, false);
    canalGeo.scale(1, 0.03, 1);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x154b54,
      normalMap: waterNormal,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.09,
      metalness: 0.62
    });
    const canalMesh = new THREE.Mesh(canalGeo, waterMat);
    canalMesh.receiveShadow = true;
    scene.add(canalMesh);

    // Sandy/stone riverbanks along the Volga
    const bankGeo = new THREE.TubeGeometry(canalCurve, 140, 3.7, 10, false);
    bankGeo.scale(1, 0.022, 1);
    const bankMesh = new THREE.Mesh(bankGeo, stoneMat);
    bankMesh.position.y = -0.015;
    bankMesh.receiveShadow = true;
    scene.add(bankMesh);

    // 3 Silk Road River Dhows gliding along the canal
    const boats = [0.15, 0.5, 0.82].map((t, idx) => {
      const ship = createRiverShip(
        idx % 2 === 0 ? feltMat : stripeMatA,
        woodMat,
        darkAdobeMat,
        goldMat,
        crimsonMat
      );
      scene.add(ship);
      return { group: ship, progress: t, speed: 0.014 + idx * 0.003 };
    });

    // 7. Paved Grand Avenues connecting City Gates & curving AROUND the Registan Fountain
    const cityMap = Object.fromEntries(CITIES_CONFIG.map((c) => [c.id, c]));
    const customRoutes = [
      // 0: Vault East Gate -> Citadel West Gate (via upper stone bridge)
      [
        new THREE.Vector3(-11.2, 0.04, -7.5),
        new THREE.Vector3(-6.2, 0.04, -8.4),
        new THREE.Vector3(-1.4, 0.04, -9.0)
      ],
      // 1: Citadel East Gate -> Rituals West Steps
      [
        new THREE.Vector3(6.2, 0.04, -8.6),
        new THREE.Vector3(10.5, 0.04, -4.2),
        new THREE.Vector3(12.4, 0.04, 1.0)
      ],
      // 2: Rituals South-West Steps -> Nomads Bazaar East Edge
      [
        new THREE.Vector3(12.6, 0.04, 2.4),
        new THREE.Vector3(7.2, 0.04, 5.4),
        new THREE.Vector3(2.2, 0.04, 6.8)
      ],
      // 3: Nomads Bazaar West Edge -> Orda Radio Pier (via lower stone bridge)
      [
        new THREE.Vector3(-3.2, 0.04, 6.8),
        new THREE.Vector3(-9.2, 0.04, 6.4),
        new THREE.Vector3(-14.2, 0.04, 6.4)
      ],
      // 4: Orda Radio North Pier -> Vault South Gate
      [
        new THREE.Vector3(-16.2, 0.04, 3.6),
        new THREE.Vector3(-15.8, 0.04, -0.5),
        new THREE.Vector3(-14.6, 0.04, -4.6)
      ],
      // 5: Citadel South Gate -> AROUND Registan Fountain -> Nomads Bazaar North Edge
      [
        new THREE.Vector3(2.5, 0.04, -5.2),
        new THREE.Vector3(-2.6, 0.04, -2.6),
        new THREE.Vector3(-2.6, 0.04, 1.4),
        new THREE.Vector3(-0.5, 0.04, 4.4)
      ]
    ];

    const routeCurves = customRoutes.map((pts) => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const roadGeo = new THREE.TubeGeometry(curve, 44, 0.72, 6, false);
      roadGeo.scale(1, 0.05, 1);
      const roadMesh = new THREE.Mesh(roadGeo, stoneMat);
      roadMesh.receiveShadow = true;
      scene.add(roadMesh);

      // Detect exact river crossing and build an arched stone bridge there!
      const samples = curve.getPoints(60);
      let bestDist = Infinity;
      let crossPt = null;
      let crossIdx = 0;
      samples.forEach((pt, sIdx) => {
        const dRiver = Math.abs(pt.x - getCanalX(pt.z));
        if (dRiver < bestDist) {
          bestDist = dRiver;
          crossPt = pt;
          crossIdx = sIdx;
        }
      });
      if (crossPt && bestDist < 1.0) {
        const prev = samples[Math.max(0, crossIdx - 2)];
        const next = samples[Math.min(samples.length - 1, crossIdx + 2)];
        const angleY = Math.atan2(-(next.z - prev.z), next.x - prev.x);
        const bridge = createStoneBridge(
          getCanalX(crossPt.z),
          crossPt.z,
          angleY,
          stoneMat,
          darkAdobeMat,
          emberMat
        );
        scene.add(bridge);
      }

      return { curve, roadGeo };
    });

    // 8. Unique Multi-Part Golden Horde Buildings (Zero plain cubes!)
    const buildingGroup = new THREE.Group();
    const buildingMats = {
      adobe: adobeMat,
      darkAdobe: darkAdobeMat,
      wood: woodMat,
      turquoise: turquoiseMat,
      gold: goldMat,
      water: waterMat,
      felt: feltMat,
      stripeA: stripeMatA,
      stripeB: stripeMatB,
      foliage: foliageMat
    };

    const lanternOrbGeo = new THREE.SphereGeometry(0.09, 6, 6);
    const lanternPositions = [];
    const dummy = new THREE.Object3D();
    let seed = 1;

    // Grand Central Registan Square (Площадь) with inlaid stone rings, bollards & fountain
    const plazaGroup = new THREE.Group();
    plazaGroup.position.set(1.2, 0.03, -1.2);
    const plazaBase = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.0, 0.1, 24), stoneMat);
    plazaBase.receiveShadow = true;
    plazaGroup.add(plazaBase);
    const plazaInlay = new THREE.Mesh(new THREE.RingGeometry(2.35, 2.55, 24), goldMat);
    plazaInlay.rotation.x = -Math.PI / 2;
    plazaInlay.position.y = 0.06;
    plazaGroup.add(plazaInlay);
    for (let b = 0; b < 8; b++) {
      const ba = (b / 8) * Math.PI * 2;
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.38, 6), darkAdobeMat);
      bollard.position.set(Math.cos(ba) * 3.55, 0.22, Math.sin(ba) * 3.55);
      bollard.castShadow = true;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), emberMat);
      orb.position.set(Math.cos(ba) * 3.55, 0.44, Math.sin(ba) * 3.55);
      plazaGroup.add(bollard, orb);
    }
    const fountainRim = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.48, 0.28, 16), darkAdobeMat);
    fountainRim.position.y = 0.16;
    fountainRim.castShadow = true;
    plazaGroup.add(fountainRim);
    const fountainWater = new THREE.Mesh(new THREE.CircleGeometry(1.18, 20), waterMat);
    fountainWater.rotation.x = -Math.PI / 2;
    fountainWater.position.y = 0.31;
    plazaGroup.add(fountainWater);
    const fountainSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, 0.72, 10), turquoiseMat);
    fountainSpire.position.y = 0.48;
    fountainSpire.castShadow = true;
    plazaGroup.add(fountainSpire);
    scene.add(plazaGroup);

    // Volga Riverfront Parks, Lush Leafy Trees, Cypresses & Wooden Mooring Docks
    const riverProps = new THREE.Group();
    const lushLeafMat = new THREE.MeshStandardMaterial({ color: 0x3b6928, roughness: 0.84 });
    const willowLeafMat = new THREE.MeshStandardMaterial({ color: 0x527d34, roughness: 0.86 });
    const lawnMat = new THREE.MeshStandardMaterial({ color: 0x456b32, roughness: 0.92 });

    // 3 Landscaped City Parks & Royal Gardens
    [
      { x: -15.5, z: 0.2, r: 2.5 },  // West-bank Riverside Park (between Vault & Orda Radio)
      { x: -6.2, z: -0.5, r: 2.2 },  // East-bank Volga Promenade Park
      { x: 7.4, z: -9.2, r: 2.3 }    // Citadel Royal Garden
    ].forEach((pk, pIdx) => {
      const lawn = new THREE.Mesh(new THREE.CylinderGeometry(pk.r, pk.r + 0.2, 0.06, 18), lawnMat);
      lawn.position.set(pk.x, 0.03, pk.z);
      lawn.receiveShadow = true;
      riverProps.add(lawn);

      // Cluster of leafy trees & cypresses inside each park
      for (let t = 0; t < 7; t++) {
        const ta = (t / 7) * Math.PI * 2 + pIdx;
        const tr = 0.5 + (t % 3) * 0.55;
        const tx = pk.x + Math.cos(ta) * tr;
        const tz = pk.z + Math.sin(ta) * tr;
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.9, 5), woodMat);
        trunk.position.set(tx, 0.45, tz);
        trunk.castShadow = true;
        riverProps.add(trunk);

        if (t % 2 === 0) {
          const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 1), t % 4 === 0 ? willowLeafMat : lushLeafMat);
          crown.scale.set(1.1, 0.9, 1.1);
          crown.position.set(tx, 1.05, tz);
          crown.castShadow = true;
          riverProps.add(crown);
        } else {
          const cypress = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.25, 7), lushLeafMat);
          cypress.position.set(tx, 1.1, tz);
          cypress.castShadow = true;
          riverProps.add(cypress);
        }
      }
    });

    // Dense Volga Riverside Trees along both banks from z = -22 to +22
    for (let rz = -22; rz <= 22; rz += 2.6) {
      [-1, 1].forEach((side, sIdx) => {
        const rx = getCanalX(rz) + side * (4.1 + seededRandom(rz * 13 + sIdx) * 1.4);
        const tooCloseToRoad = routeCurves.some((rc) =>
          rc.curve.getPoints(12).some((p) => Math.hypot(rx - p.x, rz - p.z) < 1.6)
        );
        if (tooCloseToRoad) return;

        const treeH = 0.9 + seededRandom(rz * 7 + sIdx) * 0.5;
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, treeH, 5), woodMat);
        trunk.position.set(rx, treeH / 2, rz);
        trunk.castShadow = true;
        riverProps.add(trunk);

        const crown = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.42 + seededRandom(rz * 19 + sIdx) * 0.18, 1),
          (Math.abs(Math.round(rz)) + sIdx) % 2 === 0 ? willowLeafMat : lushLeafMat
        );
        crown.position.set(rx, treeH + 0.25, rz);
        crown.castShadow = true;
        riverProps.add(crown);
      });
    }

    [-13.0, -2.5, 8.5, 14.5].forEach((rz, rIdx) => {
      const rx = getCanalX(rz) + (rIdx % 2 === 0 ? 3.9 : -3.9);
      // Curved date palm with radiating fronds
      const palm = new THREE.Group();
      palm.position.set(rx, 0, rz);
      palm.rotation.z = (rIdx % 2 === 0 ? -1 : 1) * 0.12;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 1.55, 6), woodMat);
      trunk.position.y = 0.77;
      trunk.castShadow = true;
      palm.add(trunk);
      for (let f = 0; f < 6; f++) {
        const frond = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.85, 2, 2), foliageMat);
        frond.geometry.translate(0, 0.42, 0);
        frond.material = foliageMat.clone();
        frond.material.side = THREE.DoubleSide;
        frond.position.y = 1.52;
        frond.rotation.y = (f / 6) * Math.PI * 2;
        frond.rotation.x = Math.PI / 2.5;
        frond.castShadow = true;
        palm.add(frond);
      }
      riverProps.add(palm);

      // Wooden mooring dock jutting into the Volga
      if (rIdx % 2 === 1) {
        const dock = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.9), woodMat);
        dock.position.set(getCanalX(rz) - 2.9, 0.14, rz + 1.2);
        dock.castShadow = true;
        riverProps.add(dock);
      }
    });
    scene.add(riverProps);

    // Organic radial/spiral city placement (no rectangular rows or square city edges!)
    const placedLots = [];
    const totalCandidates = 340;
    for (let idx = 0; idx < totalCandidates; idx++) {
      seed++;
      const angle = idx * 2.3999632 + (seededRandom(seed * 3) - 0.5) * 0.45;
      const baseR = 2.8 + Math.sqrt(idx / totalCandidates) * 24.5;
      // Organic wavy city perimeter (sprawls along roads & river, never a rectangle)
      const organicEdge = 24.5 + Math.sin(angle * 3) * 2.6 + Math.cos(angle * 5) * 1.8;
      if (baseR > organicEdge) continue;

      const jx = Math.cos(angle) * baseR + (seededRandom(seed * 5) - 0.5) * 1.4;
      const jz = Math.sin(angle) * (baseR * 0.72) + (seededRandom(seed * 7) - 0.5) * 1.4;

      // Skip Volga river water & banks
      if (Math.abs(jx - getCanalX(jz)) < 4.2) continue;
      // Skip Central Registan Square
      if (Math.hypot(jx - 1.2, jz + 1.2) < 4.8) continue;
      // Skip landmark plazas
      if (CITIES_CONFIG.some((c) => Math.hypot(jx - c.x, jz - c.z) < 4.5)) continue;

      // Skip main avenues
      let onRoad = false;
      for (let r = 0; r < routeCurves.length; r++) {
        const pts = routeCurves[r].curve.getPoints(16);
        if (pts.some((p) => Math.hypot(jx - p.x, jz - p.z) < 1.55)) {
          onRoad = true;
          break;
        }
      }
      if (onRoad) {
        if (seededRandom(seed * 11) > 0.65) {
          lanternPositions.push(new THREE.Vector3(jx + 0.9, 0.75, jz));
        }
        continue;
      }

      // Minimum organic spacing so buildings don't overlap
      if (placedLots.some((lot) => Math.hypot(jx - lot.x, jz - lot.z) < 2.25)) continue;
      placedLots.push({ x: jx, z: jz });

      const building = createUniqueBuilding(seed, buildingMats, seed);
      building.position.set(jx, 0, jz);
      buildingGroup.add(building);
    }
    scene.add(buildingGroup);

    // Collision obstacles (all buildings + major landmarks + Registan fountain) so citizens NEVER walk through walls
    const buildingObstacles = [
      ...placedLots.map((lot) => ({ x: lot.x, z: lot.z, r: 1.55 })),
      { x: 1.2, z: -1.2, r: 1.65 }, // Registan fountain center
      ...CITIES_CONFIG.map((c) => ({ x: c.x, z: c.z, r: c.type === 'citadel' ? 3.5 : 2.6 }))
    ];

    const lanternInst = new THREE.InstancedMesh(lanternOrbGeo, emberMat, Math.max(1, lanternPositions.length));
    lanternPositions.forEach((pos, i) => {
      dummy.position.copy(pos);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      lanternInst.setMatrixAt(i, dummy.matrix);
    });
    scene.add(lanternInst);

    // 9. Build the 5 Iconic Golden Horde Districts
    const animatedParts = [];
    const districtLights = [];

    CITIES_CONFIG.forEach((city) => {
      const g = new THREE.Group();
      g.position.set(city.x, 0, city.z);

      if (city.type === 'citadel') {
        // Elevated Royal Terrace + Grand Turquoise-Domed Palace + 4 Minarets
        const terrace = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.4, 6.4), stoneMat);
        terrace.position.y = 0.2;
        terrace.receiveShadow = true;
        terrace.castShadow = true;
        g.add(terrace);

        const palace = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.5, 2.6), adobeMat);
        palace.position.set(0, 1.15, -0.2);
        palace.castShadow = true;
        g.add(palace);

        const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.12, 0.6, 16), darkAdobeMat);
        drum.position.set(0, 2.2, -0.2);
        drum.castShadow = true;
        g.add(drum);

        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(1.08, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
          turquoiseMat
        );
        dome.position.set(0, 2.48, -0.2);
        dome.castShadow = true;
        g.add(dome);

        for (let r = 0; r < 4; r++) {
          const rib = new THREE.Mesh(new THREE.TorusGeometry(1.09, 0.03, 6, 20, Math.PI * 1.05), goldMat);
          rib.position.set(0, 2.48, -0.2);
          rib.rotation.y = (r / 4) * Math.PI;
          g.add(rib);
        }

        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.75, 8), goldMat);
        spire.position.set(0, 3.85, -0.2);
        g.add(spire);

        [
          [-2.6, -2.6],
          [2.6, -2.6],
          [-2.6, 2.6],
          [2.6, 2.6]
        ].forEach(([mx, mz]) => {
          const min = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 3.2, 10), adobeMat);
          min.position.set(mx, 1.8, mz);
          min.castShadow = true;
          g.add(min);
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), goldMat);
          cap.position.set(mx, 3.45, mz);
          g.add(cap);
        });
      } else if (city.type === 'vault') {
        // Grand Fortified Treasury & Caravanserai
        const wall = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.0, 4.6), darkAdobeMat);
        wall.position.y = 0.5;
        wall.castShadow = true;
        g.add(wall);
        const court = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.06, 3.4), stoneMat);
        court.position.y = 0.53;
        g.add(court);
        const hall = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.15, 1.5), adobeMat);
        hall.position.set(0, 1.05, -0.8);
        hall.castShadow = true;
        g.add(hall);
        [-1.15, 0, 1.15].forEach((dx, i) => {
          const dMesh = new THREE.Mesh(
            new THREE.SphereGeometry(i === 1 ? 0.68 : 0.48, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
            i === 1 ? goldMat : turquoiseMat
          );
          dMesh.position.set(dx, 1.62, -0.8);
          dMesh.castShadow = true;
          g.add(dMesh);
        });
      } else if (city.type === 'harbor') {
        // Waterfront Signal Minaret & Pier
        const pier = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.25, 2.4), stoneMat);
        pier.position.set(1.2, 0.12, 0);
        pier.castShadow = true;
        g.add(pier);
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.46, 3.6, 12), adobeMat);
        tower.position.set(-1.2, 1.8, -0.6);
        tower.castShadow = true;
        g.add(tower);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8), turquoiseMat);
        cap.position.set(-1.2, 3.65, -0.6);
        g.add(cap);
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), emberMat);
        orb.position.set(-1.2, 4.18, -0.6);
        g.add(orb);
      } else if (city.type === 'bazaar') {
        // Great Silk Bazaar: Khan's White Yurt + Colorful Market Canopies
        const yurt = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.15, 0.65, 14), feltMat);
        yurt.position.y = 0.325;
        yurt.castShadow = true;
        g.add(yurt);
        const yurtRoof = new THREE.Mesh(new THREE.ConeGeometry(1.18, 0.55, 14), feltMat);
        yurtRoof.position.y = 0.92;
        yurtRoof.castShadow = true;
        g.add(yurtRoof);
        const shanyrak = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 6, 10), goldMat);
        shanyrak.rotation.x = Math.PI / 2;
        shanyrak.position.y = 1.18;
        g.add(shanyrak);

        const canopyMats = [stripeMatA, stripeMatB];
        [
          [-2.0, -1.2],
          [2.0, -1.1],
          [-1.8, 1.4],
          [1.9, 1.3],
          [0, 2.1],
          [-2.3, 0.1],
          [2.3, 0.2]
        ].forEach(([mx, mz], i) => {
          const stallGroup = new THREE.Group();
          stallGroup.position.set(mx, 0, mz);
          stallGroup.rotation.y = i * 0.4;

          // 4 wooden posts + striped canopy + counter table + spice sack
          [
            [-0.48, -0.34],
            [0.48, -0.34],
            [-0.48, 0.34],
            [0.48, 0.34]
          ].forEach(([px, pz]) => {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.72, 5), woodMat);
            post.position.set(px, 0.36, pz);
            post.castShadow = true;
            stallGroup.add(post);
          });

          const awning = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.82), canopyMats[i % 2]);
          awning.position.y = 0.74;
          awning.rotation.x = 0.12;
          awning.castShadow = true;
          stallGroup.add(awning);

          const counter = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 0.38), woodMat);
          counter.position.set(0, 0.14, 0.12);
          stallGroup.add(counter);

          const jar = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 6), goldMat);
          jar.position.set(-0.2, 0.33, 0.12);
          stallGroup.add(jar);

          g.add(stallGroup);
        });
      } else if (city.type === 'rituals') {
        // Stepped Sacred Fire Plaza & Obelisks
        const s1 = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.9, 0.35, 8), stoneMat);
        s1.position.y = 0.175;
        s1.castShadow = true;
        g.add(s1);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const ob = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.75, 4), stoneMat);
          ob.position.set(Math.cos(a) * 2.3, 0.875, Math.sin(a) * 2.3);
          ob.castShadow = true;
          g.add(ob);
        }
        const altar = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.8, 0.5, 8), turquoiseMat);
        altar.position.y = 0.6;
        g.add(altar);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.78, 7), emberMat);
        flame.position.y = 1.2;
        g.add(flame);
        animatedParts.push({ type: 'flame', mesh: flame, phase: 0.9 });
      }

      const dLight = new THREE.PointLight(0xffaa3d, 1.4, 16, 1.6);
      dLight.position.set(0, 2.6, 0);
      g.add(dLight);
      districtLights.push(dLight);

      scene.add(g);
    });

    // 10. Articulated Living Population: Strolling Townsfolk, Walking Couples & Playing Children
    const robePalette = [0x7c2920, 0x1a5c63, 0x9e6f21, 0x264653, 0x6b2c3e];
    const hatPalette = [0xe8dcc4, 0xd4af37, 0x8b261d, 0xf3e5ab];

    const headwearTypes = ['turban', 'tyubeteika', 'shawl'];

    // 42 articulated strolling townsfolk
    const citizenCount = 42;
    const citizenData = Array.from({ length: citizenCount }, (_, i) => {
      const person = createDetailedPerson({
        robeColor: robePalette[i % robePalette.length],
        hatColor: hatPalette[i % hatPalette.length],
        scale: 0.95 + (i % 3) * 0.06,
        headwear: headwearTypes[i % headwearTypes.length]
      });
      scene.add(person.group);
      return {
        person,
        mode: i < 24 ? 'road' : 'plaza',
        routeIdx: i % routeCurves.length,
        progress: seededRandom(i * 17),
        speed: 0.015 + seededRandom(i * 23) * 0.016,
        dir: i % 2 === 0 ? 1 : -1,
        lateral: (seededRandom(i * 31) - 0.5) * 0.45,
        cx: (seededRandom(i * 41) - 0.5) * 32,
        cz: (seededRandom(i * 43) - 0.5) * 18,
        rx: 1.5 + seededRandom(i * 47) * 2.4,
        rz: 1.5 + seededRandom(i * 53) * 2.4
      };
    });

    // 10 Articulated Walking Couples (20 people walking side-by-side)
    const coupleCount = 10;
    const coupleData = Array.from({ length: coupleCount }, (_, i) => {
      const p1 = createDetailedPerson({
        robeColor: 0x1a5c63,
        hatColor: 0xe8dcc4,
        scale: 1.02,
        headwear: 'tyubeteika'
      });
      const p2 = createDetailedPerson({
        robeColor: 0x8f1d1d,
        hatColor: 0xf3e5ab,
        scale: 0.94,
        headwear: 'shawl'
      });
      scene.add(p1.group, p2.group);
      return {
        p1,
        p2,
        routeIdx: i % routeCurves.length,
        progress: seededRandom(i * 61 + 5),
        speed: 0.012 + seededRandom(i * 67) * 0.008,
        dir: i % 2 === 0 ? 1 : -1
      };
    });

    // 14 Articulated Playing Children
    const childCount = 14;
    const playZones = [
      { x: 1.2, z: -1.2, r: 2.3 },
      { x: -0.5, z: 7.0, r: 2.2 },
      { x: -16.5, z: 6.5, r: 1.8 },
      { x: 2.5, z: -9.0, r: 2.0 }
    ];
    const childData = Array.from({ length: childCount }, (_, i) => {
      const zone = playZones[i % playZones.length];
      const child = createDetailedPerson({
        robeColor: i % 2 === 0 ? 0xd4a23a : 0x2a7a78,
        hatColor: 0xf3e5ab,
        scale: 0.66,
        headwear: i % 2 === 0 ? 'tyubeteika' : 'hair'
      });
      scene.add(child.group);
      return {
        child,
        cx: zone.x,
        cz: zone.z,
        radius: 1.1 + seededRandom(i * 71) * zone.r,
        speed: 1.1 + seededRandom(i * 73) * 0.9,
        phase: seededRandom(i * 79) * Math.PI * 2
      };
    });

    // 11. Inter-District Silk Road Caravans
    const caravans = [
      { routeIdx: 0, startT: 0.2, speed: 0.026, dir: 1, count: 5 },
      { routeIdx: 1, startT: 0.6, speed: 0.024, dir: 1, count: 5 },
      { routeIdx: 3, startT: 0.35, speed: 0.025, dir: -1, count: 4 },
      { routeIdx: 5, startT: 0.75, speed: 0.028, dir: 1, count: 5 }
    ].map((cfg, cIdx) => {
      const units = [];
      for (let i = 0; i < cfg.count; i++) {
        const unit = createCamel(
          0.45,
          i === 0 || i === cfg.count - 1,
          i * 1.1 + cIdx * 2,
          i === 0 || i === 2
        );
        scene.add(unit.group);
        units.push(unit);
      }
      return { ...cfg, progress: cfg.startT, units };
    });

    // 12. Soaring Steppe Eagles Circling the City
    const eagles = [
      { cx: 2.5, cz: -7.5, rx: 6.5, rz: 4.8, alt: 8.5, speed: 0.34, phase: 0.0 },
      { cx: 3.2, cz: -7.0, rx: 5.5, rz: 4.0, alt: 9.2, speed: 0.31, phase: 2.1 },
      { cx: -12.0, cz: 2.0, rx: 7.0, rz: 5.2, alt: 8.8, speed: 0.28, phase: 1.4 },
      { cx: 9.5, cz: 0.5, rx: 7.5, rz: 5.5, alt: 9.4, speed: 0.26, phase: 3.8 }
    ].map((spec) => {
      const eagle = createSteppeEagle(0.44);
      scene.add(eagle.group);
      return { ...eagle, ...spec };
    });

    // 12b. Volga River Wildlife (16 Swimming Fish + 5 Gliding Swans)
    const riverFish = Array.from({ length: 16 }, (_, i) => {
      const fish = createRiverFish(0.24 + (i % 3) * 0.05);
      scene.add(fish.group);
      return {
        ...fish,
        progress: seededRandom(i * 83),
        speed: 0.008 + seededRandom(i * 89) * 0.008,
        dir: i % 2 === 0 ? 1 : -1,
        lateral: (seededRandom(i * 97) - 0.5) * 4.2,
        phase: i * 1.4
      };
    });

    const swans = Array.from({ length: 5 }, (_, i) => {
      const swan = createWaterfowl();
      scene.add(swan);
      return {
        mesh: swan,
        progress: 0.35 + seededRandom(i * 101) * 0.3,
        speed: 0.004 + seededRandom(i * 103) * 0.003,
        dir: i % 2 === 0 ? 1 : -1,
        lateral: (seededRandom(i * 107) - 0.5) * 3.6,
        phase: i * 2.1
      };
    });

    // 12c. Domestic Animals on Land (4 Horses, 8 Grazing Sheep, 3 Street Dogs)
    const horses = [
      { x: 5.5, z: -5.8, rot: 0.8, col: 0x5c3820 },
      { x: -3.2, z: 5.5, rot: -1.1, col: 0x2a1c14 },
      { x: -3.8, z: 6.2, rot: -0.7, col: 0x8a5a32 },
      { x: -11.5, z: -8.5, rot: 1.5, col: 0x4a2e1b }
    ].map((h, i) => {
      const horse = createHorse(h.col, 0.38);
      horse.group.position.set(h.x, 0.02, h.z);
      horse.group.rotation.y = h.rot;
      scene.add(horse.group);
      return { ...horse, phase: i * 1.7 };
    });

    const sheepFlock = Array.from({ length: 8 }, (_, i) => {
      const sheep = createSheep(0.25 + (i % 2) * 0.03);
      const baseX = i < 4 ? -3.4 : 4.2;
      const baseZ = i < 4 ? 8.8 : 8.2;
      const sx = baseX + Math.cos(i * 1.6) * 1.1;
      const sz = baseZ + Math.sin(i * 1.6) * 0.9;
      sheep.position.set(sx, 0.02, sz);
      sheep.rotation.y = i * 1.2;
      scene.add(sheep);
      return { mesh: sheep, bx: sx, bz: sz, phase: i * 1.3 };
    });

    const dogs = [
      { cx: 1.2, cz: -1.2, r: 2.6, speed: 0.9 },
      { cx: -0.5, cz: 7.0, r: 2.4, speed: 1.05 },
      { cx: -14.5, cz: -5.2, r: 1.8, speed: 0.85 }
    ].map((dSpec, i) => {
      const dog = createDog(0.22);
      scene.add(dog);
      return { mesh: dog, ...dSpec, phase: i * 2.4 };
    });

    // 13. Golden Atmospheric Dust Motes
    const particleTexture = createSoftParticleTexture();
    const dustCount = 260;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3] = (Math.random() - 0.5) * 85;
      dustPositions[i * 3 + 1] = 0.8 + Math.random() * 9;
      dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 60;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      size: 0.65,
      map: particleTexture,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0xf3d485
    });
    scene.add(new THREE.Points(dustGeo, dustMat));

    // Async GLB override loader (swaps procedural camels/ships/people if listed in /models/manifest.json)
    fetch('/models/manifest.json')
      .then((r) => (r.ok ? r.json() : null))
      .then(async (manifest) => {
        if (isDisposed || !manifest || !Array.isArray(manifest.available) || manifest.available.length === 0) {
          return;
        }
        const avail = new Set(manifest.available);

        if (avail.has('camel.glb')) {
          const camelAsset = await loadNormalizedGlb('/models/camel.glb', 0.92);
          if (camelAsset && !isDisposed) {
            caravans.forEach((c) => {
              c.units.forEach((u) => {
                u.group.clear();
                u.group.add(instantiateGlb(camelAsset, glbMixers));
                u.legs = [];
                u.headPivot = new THREE.Group();
              });
            });
          }
        }

        if (avail.has('ship.glb')) {
          const shipAsset = await loadNormalizedGlb('/models/ship.glb', 1.85);
          if (shipAsset && !isDisposed) {
            boats.forEach((b) => {
              b.group.clear();
              b.group.add(instantiateGlb(shipAsset, glbMixers));
            });
          }
        }

        if (avail.has('person.glb')) {
          const personAsset = await loadNormalizedGlb('/models/person.glb', 0.52);
          if (personAsset && !isDisposed) {
            citizenData.forEach((c) => {
              c.person.group.clear();
              c.person.group.add(instantiateGlb(personAsset, glbMixers));
            });
          }
        }

        if (avail.has('horse.glb')) {
          const horseAsset = await loadNormalizedGlb('/models/horse.glb', 0.52);
          const whiteHorseAsset = avail.has('horse_white.glb')
            ? await loadNormalizedGlb('/models/horse_white.glb', 0.54)
            : horseAsset;
          if (horseAsset && !isDisposed) {
            horses.forEach((h, idx) => {
              h.group.clear();
              h.group.add(instantiateGlb(idx === 0 && whiteHorseAsset ? whiteHorseAsset : horseAsset, glbMixers));
              h.neckPivot = new THREE.Group();
            });
          }
        }

        if (avail.has('dog.glb')) {
          const dogAsset = await loadNormalizedGlb('/models/dog.glb', 0.24);
          if (dogAsset && !isDisposed) {
            dogs.forEach((d) => {
              d.mesh.clear();
              d.mesh.add(instantiateGlb(dogAsset, glbMixers));
            });
          }
        }

        if (avail.has('stork.glb')) {
          const storkAsset = await loadNormalizedGlb('/models/stork.glb', 0.55);
          if (storkAsset && !isDisposed) {
            eagles.forEach((e) => {
              e.group.clear();
              e.group.add(instantiateGlb(storkAsset, glbMixers));
              e.leftWing = new THREE.Group();
              e.rightWing = new THREE.Group();
            });
          }
        }

        if (avail.has('cart.glb')) {
          const cartAsset = await loadNormalizedGlb('/models/cart.glb', 0.65);
          if (cartAsset && !isDisposed) {
            [
              { x: -11.4, z: -6.2, rot: 0.4 },
              { x: 3.4, z: -5.4, rot: -0.6 },
              { x: 1.6, z: 5.2, rot: 1.1 },
              { x: -2.2, z: 5.6, rot: 0.2 }
            ].forEach((pos) => {
              const cart = instantiateGlb(cartAsset);
              cart.position.set(pos.x, 0.02, pos.z);
              cart.rotation.y = pos.rot;
              scene.add(cart);
            });
          }
        }

        if (avail.has('market_stand.glb')) {
          const standAsset = await loadNormalizedGlb('/models/market_stand.glb', 0.95);
          if (standAsset && !isDisposed) {
            [
              { x: -1.8, z: 5.0, rot: 0.3 },
              { x: 1.1, z: 5.0, rot: -0.3 },
              { x: 2.8, z: -0.6, rot: 1.4 }
            ].forEach((pos) => {
              const stand = instantiateGlb(standAsset);
              stand.position.set(pos.x, 0.02, pos.z);
              stand.rotation.y = pos.rot;
              scene.add(stand);
            });
          }
        }

        if (avail.has('palm.glb')) {
          const palmAsset = await loadNormalizedGlb('/models/palm.glb', 2.4);
          if (palmAsset && !isDisposed) {
            [-14.5, -10.5, -4.5, 1.5, 9.5, 15.5].forEach((pz, pIdx) => {
              const px = getCanalX(pz) + (pIdx % 2 === 0 ? 4.3 : -4.3);
              const palm = instantiateGlb(palmAsset);
              palm.position.set(px, 0.02, pz);
              palm.rotation.y = pIdx * 1.1;
              scene.add(palm);
            });
          }
        }

        if (avail.has('berbertent.glb')) {
          const tentAsset = await loadNormalizedGlb('/models/berbertent.glb', 1.25);
          if (tentAsset && !isDisposed) {
            [
              { x: -3.2, z: 8.2, rot: 0.4 },
              { x: 2.8, z: 8.4, rot: -0.5 }
            ].forEach((pos) => {
              const tent = instantiateGlb(tentAsset);
              tent.position.set(pos.x, 0.02, pos.z);
              tent.rotation.y = pos.rot;
              scene.add(tent);
            });
          }
        }
      })
      .catch(() => {});

    // 14. Render & Animation Loop
    const daySunColor = new THREE.Color(0xffcf87);
    const nightMoonColor = new THREE.Color(0x708ec4);
    const dayHemiSky = new THREE.Color(0xffe4b5);
    const nightHemiSky = new THREE.Color(0x1f2d4d);
    const dayHemiGround = new THREE.Color(0x3b2412);
    const nightHemiGround = new THREE.Color(0x090a0f);

    let nightMix = isNightRef.current ? 1 : 0;
    let animId = null;
    const clock = new THREE.Clock();
    const projVec = new THREE.Vector3();

    const animate = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      for (let m = 0; m < glbMixers.length; m++) {
        glbMixers[m].update(dt);
      }

      const targetNight = isNightRef.current ? 1 : 0;
      nightMix += (targetNight - nightMix) * Math.min(1, dt * 2.5);

      skyMat.map = targetNight > 0.5 ? nightSkyTex : daySkyTex;
      sunDiscMat.color.setHex(targetNight > 0.5 ? 0xdbe8ff : 0xffe9b0);
      sunHaloMat.color.setHex(targetNight > 0.5 ? 0x6f8ec9 : 0xffb85c);
      sunHaloMat.opacity = THREE.MathUtils.lerp(0.72, 0.42, nightMix);
      scene.environmentIntensity = THREE.MathUtils.lerp(0.68, 0.25, nightMix);
      bloomPass.strength = THREE.MathUtils.lerp(0.32, 0.55, nightMix);

      scene.background.copy(dayFogColor).lerp(nightFogColor, nightMix);
      scene.fog.color.copy(scene.background);
      sunLight.color.copy(daySunColor).lerp(nightMoonColor, nightMix);
      sunLight.intensity = THREE.MathUtils.lerp(2.9, 0.72, nightMix);
      hemiLight.color.copy(dayHemiSky).lerp(nightHemiSky, nightMix);
      hemiLight.groundColor.copy(dayHemiGround).lerp(nightHemiGround, nightMix);
      hemiLight.intensity = THREE.MathUtils.lerp(0.88, 0.42, nightMix);
      rimLight.intensity = THREE.MathUtils.lerp(0.45, 0.2, nightMix);

      districtLights.forEach((dl, idx) => {
        dl.intensity = THREE.MathUtils.lerp(0.9, 5.5, nightMix) * (1 + Math.sin(elapsed * 2.5 + idx) * 0.1);
      });

      animatedParts.forEach((part) => {
        if (part.type === 'flame') {
          part.mesh.scale.set(1, 0.9 + Math.sin(elapsed * 11 + part.phase) * 0.18, 1);
        }
      });

      // Volga water flow & river boats gliding
      waterNormal.offset.y -= dt * 0.14;
      waterNormal.offset.x = Math.sin(elapsed * 0.25) * 0.04;

      boats.forEach((b, idx) => {
        b.progress = (b.progress + dt * b.speed) % 1;
        const pos = canalCurve.getPointAt(b.progress);
        const ahead = canalCurve.getPointAt((b.progress + 0.01) % 1);
        b.group.position.set(pos.x, 0.08 + Math.sin(elapsed * 2.2 + idx) * 0.025, pos.z);
        b.group.rotation.y = Math.atan2(ahead.x - pos.x, ahead.z - pos.z);
      });

      // 1. Articulated Strolling Townsfolk
      citizenData.forEach((c, i) => {
        let cx, cz, yaw = 0;
        if (c.mode === 'road') {
          c.progress = (c.progress + dt * c.speed * c.dir + 1) % 1;
          const curve = routeCurves[c.routeIdx].curve;
          const pos = curve.getPointAt(c.progress);
          const ahead = curve.getPointAt(((c.progress + 0.01 * c.dir) % 1 + 1) % 1);
          cx = pos.x + c.lateral;
          cz = pos.z + c.lateral * 0.4;
          yaw = Math.atan2(ahead.x - pos.x, ahead.z - pos.z);
        } else {
          const a = elapsed * (c.speed * 18) * c.dir + i;
          cx = c.cx + Math.cos(a) * c.rx;
          cz = c.cz + Math.sin(a * 0.8) * c.rz;
          yaw = -a;
          if (Math.abs(cx - getCanalX(cz)) < 3.6) {
            cx = getCanalX(cz) + (cx > getCanalX(cz) ? 3.8 : -3.8);
          }
          // Push plaza/alley walkers out of every building & landmark wall so nobody walks through walls!
          for (let o = 0; o < buildingObstacles.length; o++) {
            const obs = buildingObstacles[o];
            const dx = cx - obs.x;
            const dz = cz - obs.z;
            const dist = Math.hypot(dx, dz);
            if (dist < obs.r && dist > 0.001) {
              cx = obs.x + (dx / dist) * obs.r;
              cz = obs.z + (dz / dist) * obs.r;
            }
          }
        }
        const onBridge = c.mode === 'road' && Math.abs(cx - getCanalX(cz)) < 3.4;
        const baseY = onBridge ? 0.64 : 0.02;
        const walk = elapsed * 8.5 + i;
        c.person.group.position.set(cx, baseY + Math.abs(Math.sin(walk)) * 0.02, cz);
        c.person.group.rotation.y = yaw;
        const swing = Math.sin(walk) * 0.55;
        c.person.legL.rotation.x = swing;
        c.person.legR.rotation.x = -swing;
        c.person.armL.rotation.x = -swing * 0.8;
        c.person.armR.rotation.x = swing * 0.8;
      });

      // 2. Articulated Walking Couples (side-by-side)
      coupleData.forEach((cp, i) => {
        cp.progress = (cp.progress + dt * cp.speed * cp.dir + 1) % 1;
        const curve = routeCurves[cp.routeIdx].curve;
        const pos = curve.getPointAt(cp.progress);
        const ahead = curve.getPointAt(((cp.progress + 0.01 * cp.dir) % 1 + 1) % 1);
        const dirAngle = Math.atan2(ahead.x - pos.x, ahead.z - pos.z);
        const perpX = Math.cos(dirAngle) * 0.16;
        const perpZ = -Math.sin(dirAngle) * 0.16;

        const onBridge = Math.abs(pos.x - getCanalX(pos.z)) < 3.4;
        const baseY = onBridge ? 0.64 : 0.02;
        const walk = elapsed * 7.2 + i;
        const swing = Math.sin(walk) * 0.48;

        [cp.p1, cp.p2].forEach((p, idx) => {
          const side = idx === 0 ? -1 : 1;
          p.group.position.set(pos.x + perpX * side, baseY + Math.abs(Math.sin(walk)) * 0.018, pos.z + perpZ * side);
          p.group.rotation.y = dirAngle;
          p.legL.rotation.x = swing;
          p.legR.rotation.x = -swing;
          p.armL.rotation.x = -swing * 0.7;
          p.armR.rotation.x = swing * 0.7;
        });
      });

      // 3. Articulated Playing Children running around fountain & bazaar
      childData.forEach((ch) => {
        const a = elapsed * ch.speed + ch.phase;
        const x = ch.cx + Math.cos(a) * ch.radius + Math.sin(a * 2.3) * 0.35;
        const z = ch.cz + Math.sin(a) * ch.radius + Math.cos(a * 1.9) * 0.35;
        const run = elapsed * 14 + ch.phase;
        ch.child.group.position.set(x, 0.02 + Math.abs(Math.sin(run)) * 0.04, z);
        ch.child.group.rotation.y = -a;
        const swing = Math.sin(run) * 0.7;
        ch.child.legL.rotation.x = swing;
        ch.child.legR.rotation.x = -swing;
        ch.child.armL.rotation.x = -swing;
        ch.child.armR.rotation.x = swing;
      });

      // Caravans along avenues
      caravans.forEach((caravan) => {
        caravan.progress = (caravan.progress + dt * caravan.speed * caravan.dir + 1) % 1;
        const curve = routeCurves[caravan.routeIdx].curve;
        caravan.units.forEach((unit, idx) => {
          const u = ((caravan.progress - idx * 0.038 * caravan.dir) % 1 + 1) % 1;
          const pos = curve.getPointAt(u);
          const ahead = curve.getPointAt(((u + 0.015 * caravan.dir) % 1 + 1) % 1);
          const walkCycle = elapsed * 4.5 + unit.phaseOffset;
          const onBridge = Math.abs(pos.x - getCanalX(pos.z)) < 3.5;
          const groundY = onBridge ? 0.64 : 0.06;
          unit.group.position.set(pos.x, groundY + Math.abs(Math.sin(walkCycle)) * 0.03, pos.z);
          unit.group.rotation.y = Math.atan2(ahead.x - pos.x, ahead.z - pos.z);
          unit.legs.forEach((leg) => {
            leg.mesh.rotation.x = Math.sin(walkCycle + leg.phase) * 0.32;
          });
          unit.headPivot.rotation.x = Math.sin(walkCycle) * 0.06;
          if (unit.lanternLight) {
            unit.lanternLight.intensity = THREE.MathUtils.lerp(0.4, 3.8, nightMix);
          }
        });
      });

      // Eagles soaring overhead
      eagles.forEach((e) => {
        const a = elapsed * e.speed + e.phase;
        const ex = e.cx + Math.cos(a) * e.rx;
        const ez = e.cz + Math.sin(a) * e.rz;
        const nx = e.cx + Math.cos(a + 0.05) * e.rx;
        const nz = e.cz + Math.sin(a + 0.05) * e.rz;
        e.group.position.set(ex, e.alt + Math.sin(elapsed + e.phase) * 0.5, ez);
        e.group.rotation.set(0, Math.atan2(nx - ex, nz - ez), 0.22);
        const flap = Math.sin(elapsed * 1.1 + e.phase) > 0.2 ? Math.sin(elapsed * 7.5 + e.phase) * 0.42 : 0.08;
        e.leftWing.rotation.z = flap;
        e.rightWing.rotation.z = -flap;
      });

      // Volga River Fish & Swans
      riverFish.forEach((f) => {
        f.progress = (f.progress + dt * f.speed * f.dir + 1) % 1;
        const pos = canalCurve.getPointAt(f.progress);
        const ahead = canalCurve.getPointAt(((f.progress + 0.01 * f.dir) % 1 + 1) % 1);
        const wiggle = Math.sin(elapsed * 4 + f.phase) * 0.35;
        f.group.position.set(pos.x + f.lateral + wiggle, 0.045, pos.z);
        f.group.rotation.y = Math.atan2(ahead.x - pos.x, ahead.z - pos.z);
        f.tailPivot.rotation.y = Math.sin(elapsed * 12 + f.phase) * 0.38;
      });

      swans.forEach((s) => {
        s.progress = (s.progress + dt * s.speed * s.dir + 1) % 1;
        const pos = canalCurve.getPointAt(s.progress);
        const ahead = canalCurve.getPointAt(((s.progress + 0.01 * s.dir) % 1 + 1) % 1);
        s.mesh.position.set(pos.x + s.lateral, 0.05 + Math.sin(elapsed * 2 + s.phase) * 0.012, pos.z);
        s.mesh.rotation.y = Math.atan2(ahead.x - pos.x, ahead.z - pos.z);
      });

      // Domestic Horses, Grazing Sheep & Trotting Dogs
      horses.forEach((h) => {
        h.neckPivot.rotation.x = Math.sin(elapsed * 1.1 + h.phase) * 0.22 + 0.18;
      });

      sheepFlock.forEach((sh) => {
        const a = elapsed * 0.4 + sh.phase;
        sh.mesh.position.set(sh.bx + Math.cos(a) * 0.35, 0.02, sh.bz + Math.sin(a) * 0.35);
        sh.mesh.rotation.y = -a;
      });

      dogs.forEach((d) => {
        const a = elapsed * d.speed + d.phase;
        d.mesh.position.set(d.cx + Math.cos(a) * d.r, 0.02 + Math.abs(Math.sin(elapsed * 10 + d.phase)) * 0.02, d.cz + Math.sin(a) * d.r);
        d.mesh.rotation.y = -a;
      });

      // Smooth flyTarget focus when hovering bottom dock links
      const normX = cursorNormRef?.current?.x ?? 0.5;
      const normY = cursorNormRef?.current?.y ?? 0.5;
      const flyCity = flyTargetRef.current ? cityMap[flyTargetRef.current] : null;
      if (flyCity) {
        controls.target.x += (flyCity.x * 0.45 - controls.target.x) * 0.06;
        controls.target.z += (flyCity.z * 0.45 - controls.target.z) * 0.06;
      }

      controls.update();
      // Clamp pan target inside city bounds
      controls.target.x = THREE.MathUtils.clamp(controls.target.x, -20, 20);
      controls.target.z = THREE.MathUtils.clamp(controls.target.z, -14, 14);
      controls.target.y = 0;

      camera.updateMatrixWorld();

      cursorLight.position.set((normX - 0.5) * 52, 5.5, (normY - 0.5) * 34);
      cursorLight.intensity = THREE.MathUtils.lerp(1.3, 3.0, nightMix);

      if (onCitiesProjectedRef.current) {
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        const projected = CITIES_CONFIG.map((city) => {
          projVec.set(city.x, 2.8, city.z);
          projVec.project(camera);
          return {
            ...city,
            screenX: (projVec.x * 0.5 + 0.5) * w,
            screenY: (-projVec.y * 0.5 + 0.5) * h
          };
        });
        onCitiesProjectedRef.current(projected);
      }

      composer.render();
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
      composer.setSize(w, h);
      ssaoPass.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      isDisposed = true;
      if (animId) cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      groundGeo.dispose();
      groundMat.dispose();
      cityPlazaGeo.dispose();
      cityPlazaMat.dispose();
      sandNormal.dispose();
      skyGeo.dispose();
      skyMat.dispose();
      daySkyTex.dispose();
      nightSkyTex.dispose();
      sunHaloTex.dispose();
      stoneNormal.dispose();
      waterNormal.dispose();
      adobeWallTex.dispose();
      mosaicDomeTex.dispose();
      stripeTexA.dispose();
      stripeTexB.dispose();
      canalGeo.dispose();
      bankGeo.dispose();
      lanternOrbGeo.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      particleTexture.dispose();
      routeCurves.forEach(({ roadGeo }) => roadGeo.dispose());
      controls.dispose();
      composer.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [cursorNormRef]);

  return (
    <div
      ref={containerRef}
      onContextMenu={(e) => e.preventDefault()}
      className="absolute inset-0 w-full h-full pointer-events-auto cursor-grab active:cursor-grabbing"
      aria-hidden="true"
    />
  );
}

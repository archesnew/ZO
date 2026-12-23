import { surveyedHeight } from '../world/exploredTerrain';
import { createExplorationSites } from './ExplorationSites';
import { farmFieldAt } from '../world/farmland';
import { createResourceSites } from './ResourceSites';
import { createCemetery } from './Cemetery.js';
import { createFarmHerd } from './FarmHerd';
import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  createAdobeWallTexture,
  createMosaicDomeTexture,
  createStripedAwningTexture,
  createUniqueBuilding
} from './GoldenHordeArchitecture';
import { loadNormalizedGlb, instantiateGlb } from './GlbModelLoader';
import { createVolgaWaterMaterial, CinematicPostShader, createSkyDomeMaterial } from './GoldenHordeShaders';

import { DAY_MS, estimateCityTime } from '../world/calendar';
import { CONCERT_SQUARE, districtBlock, LOTS, pastureAt, plotAt, FESTIVAL_NIGHT, OUTPOSTS, PORT, PLOTS_PER_BLOCK } from '../world/catalog';
import { activeRoutine, concertRoutine, familyRoutine, planRoutine } from '../world/routine';
import { createResidentCrowd } from './ResidentCrowd';
import { createDevelopingCity, disposeGroup, makeDoorHouse, makeRouteHomes } from './DevelopingCity';
import { streetNetwork } from '../world/footpaths.js';

const portBankX = getCanalX(PORT.berthZ) - getCanalHalfWidth(PORT.berthZ);
const portBoatX = portBankX + 1.2;

export const CITIES_CONFIG = [
  { id: 'port', title: PORT.name, subtitle: 'Отправить демо', x: portBankX - 0.8, z: PORT.berthZ, direction: 'right' },
  {
    id: 'vault',
    title: 'THE VAULT',
    subtitle: 'RELEASES',
    x: -21.4,
    z: -14.2,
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
    subtitle: 'LABEL MUSIC',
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
function duneHeight(x, z) {
  const tributary = tributaryDistance(x, z);
  if (tributary < 3.4) return -0.13;
  const dist = Math.hypot(x, z);
  if (dist < 34) return 0;

  // Keep Volga river channel low all the way to the horizon
  const riverDist = Math.abs(x - getCanalX(z));
  const riverMask = smoothstep(3.8, 9.0, riverDist);

  const blend = smoothstep(34, 54, dist) * riverMask;
  const ridge1 = Math.pow(1 - Math.abs(Math.sin(x * 0.045 + z * 0.03)), 1.5) * 4.8;
  const ridge2 = Math.sin(x * 0.022 - z * 0.035) * 2.6;
  return (ridge1 + ridge2 - 0.8) * blend * smoothstep(3.4, 7.5, tributary);
}

function getCanalHalfWidth(z) {
  return 3.15 + 0.17 * Math.sin(z * 0.23) + 0.09 * Math.sin(z * 0.55);
}

function tributaryZ(x) {
  return -24 - Math.max(0, x + 11) * 0.56 - Math.sin((x + 11) * 0.09) * 3.8;
}

function tributaryDistance(x, z) {
  return x >= -15 ? Math.abs(z - tributaryZ(x)) : Infinity;
}

function createTributarySurface() {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let x = -12; x <= 280; x++) {
    const z = tributaryZ(x);
    const width = 1.62 + 0.24 * Math.sin(x * 0.16);
    positions.push(x, 0.04, z - width, x, 0.04, z + width);
    uvs.push((x + 12) / 292, 0, (x + 12) / 292, 1);
    const i = (x + 12) * 2;
    if (i > 0) indices.push(i - 2, i - 1, i, i - 1, i + 1, i);
  }
  const surface = new THREE.BufferGeometry();
  surface.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  surface.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  surface.setIndex(indices);
  return surface;
}

function createCanalSurface() {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let z = -280; z <= 280; z++) {
    const x = getCanalX(z);
    const halfWidth = getCanalHalfWidth(z);
    positions.push(x - halfWidth, 0.039, z, x + halfWidth, 0.039, z);
    const along = (z + 280) / 560;
    uvs.push(along, 0, along, 1);
    const i = (z + 280) * 2;
    if (i > 0) indices.push(i - 2, i, i - 1, i - 1, i, i + 1);
  }
  const surface = new THREE.BufferGeometry();
  surface.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  surface.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  surface.setIndex(indices);
  return surface;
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
    grad.addColorStop(0.0, '#2a3545'); // Natural slate-blue zenith
    grad.addColorStop(0.3, '#636d78'); // Misty mid sky
    grad.addColorStop(0.48, '#b5a898'); // Soft atmospheric horizon haze
    grad.addColorStop(0.55, '#c9baa5'); // Pale warm horizon
    grad.addColorStop(1.0, '#6e6052'); // Lower bounce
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
 * Builds a high-arch stone bridge with wide central navigation span so ships sail cleanly underneath.
 */
function createStoneBridge(x, z, angleY, stoneMat, darkStoneMat, emberMat) {
  const bridge = new THREE.Group();
  bridge.position.set(x, 0, z);
  bridge.rotation.y = angleY;

  const spanLength = 5.4;
  const width = 1.95;
  const deckY = 1.48;

  // High central bridge span over the river channel
  const deck = new THREE.Mesh(new THREE.BoxGeometry(spanLength, 0.24, width), stoneMat);
  deck.position.y = deckY;
  deck.castShadow = true;
  deck.receiveShadow = true;
  bridge.add(deck);

  // Sloped stone ramps connecting both banks up to the high arch
  [-1, 1].forEach((side) => {
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.24, width), stoneMat);
    ramp.position.set(side * (spanLength / 2 + 1.15), deckY * 0.52, 0);
    ramp.rotation.z = side * -0.52;
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    bridge.add(ramp);
  });

  // Stone piers flanking the wide central ship channel (never blocking the middle!)
  [-2.55, 2.55].forEach((px) => {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.55, deckY, width + 0.24), darkStoneMat);
    pier.position.set(px, deckY / 2, 0);
    pier.castShadow = true;
    bridge.add(pier);
  });

  // Side parapets & glowing lanterns along the high span
  [-width / 2 + 0.08, width / 2 - 0.08].forEach((pz) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(spanLength, 0.24, 0.14), darkStoneMat);
    rail.position.set(0, deckY + 0.22, pz);
    rail.castShadow = true;
    bridge.add(rail);

    [-2.2, 0, 2.2].forEach((lx) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.36, 0.2), darkStoneMat);
      post.position.set(lx, deckY + 0.36, pz);
      bridge.add(post);

      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 6), emberMat);
      orb.position.set(lx, deckY + 0.58, pz);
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
      const ripple = .03 * Math.sin(u*7+Math.sin(v*5)*3) * Math.cos(v*9+Math.sin(u*4)*4);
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
  const veil = new THREE.Mesh(new THREE.CylinderGeometry(0.048,0.072,0.15,7),hatMat);
  veil.position.set(0,0.36,-0.035);
  veil.visible = false;
  group.add(veil);
  function dress(sex) {
    veil.visible = sex === 'female';
    torso.scale.y = veil.visible ? 1.32 : 1;
    torso.position.y = veil.visible ? 0.247 : 0.27;
  }
  return { group, legL, legR, armL, armR, dress };
}

function addBuskerInstrument(player, instrument, wood, membrane) {
  if (instrument === 'lute') {
    const lute = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.083, 10, 8), wood);
    body.scale.set(0.88, 1.22, 0.38);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.22, 0.028), wood);
    neck.position.y = 0.15;
    const strings = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.26, 0.004), membrane);
    strings.position.set(0, 0.10, 0.018);
    lute.add(body, neck, strings);
    lute.position.set(0.03, 0.24, 0.107);
    lute.rotation.z = 1.02;
    player.add(lute);
  } else if (instrument === 'drum') {
    const frame = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.052, 14), [wood, membrane, membrane]);
    frame.rotation.x = Math.PI * 0.39;
    frame.position.set(-0.015, 0.25, 0.12);
    player.add(frame);
  } else {
    const flute = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.29, 8), wood);
    flute.rotation.z = 1.32;
    flute.position.set(0.055, 0.39, 0.105);
    player.add(flute);
  }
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
  world,
  cursorNormRef,
  flyTarget = null,
  onCitiesProjected,
  infoMarkers
}) {
  const containerRef = useRef(null);
  const worldRef = useRef(world);
  const flyTargetRef = useRef(flyTarget);
  const onCitiesProjectedRef = useRef(onCitiesProjected);
  const infoMarkersRef = useRef(infoMarkers);

  useEffect(() => {
    worldRef.current = world;
  }, [world]);

  useEffect(() => {
    flyTargetRef.current = flyTarget;
  }, [flyTarget]);

  useEffect(() => {
    onCitiesProjectedRef.current = onCitiesProjected;
    infoMarkersRef.current = infoMarkers;
  }, [onCitiesProjected, infoMarkers]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const compactQuality = width < 760 || window.matchMedia('(pointer: coarse)').matches;

    // 1. Scene, Sky Dome, Sun & Realistic Atmospheric Mist
    const scene = new THREE.Scene();
    const dayFogColor = new THREE.Color(0xb5a898);
    scene.background = dayFogColor.clone();
    scene.fog = new THREE.FogExp2(dayFogColor.getHex(), 0.0095);

    const daySkyTex = createSkyTexture(false);
    const skyGeo = new THREE.SphereGeometry(320, 32, 20);
    const skyMat = createSkyDomeMaterial();
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyDome);

    // Visible Glowing Sun / Moon Disc + Halo in the Sky
    const sunDiscMat = new THREE.MeshBasicMaterial({ color: 0xffe9b0, fog: false });
    const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(2.5, 20, 16), sunDiscMat);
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
    const camera = new THREE.PerspectiveCamera(42, width / height, .055, 460);
    const baseCamPos = new THREE.Vector3(-18, 12.5, 23);
    const baseLookAt = new THREE.Vector3(-3, 0, -0.5);
    camera.position.copy(baseCamPos);
    camera.lookAt(baseLookAt);

    // 3. Renderer
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: compactQuality ? 'default' : 'high-performance'
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, compactQuality ? 1.3 : 1.5));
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

    // 3b. Post-Processing Pipeline (RenderPass -> UnrealBloomPass -> OutputPass -> CinematicPostShader)
    const composer = compactQuality ? null : new EffectComposer(renderer);
    const bloomPass = composer ? new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.26, // subtle cinematic bloom strength
      0.55, // soft radius
      0.84  // high threshold so only sun, lanterns, fire & gold glints bloom
    ) : null;
    const cinematicPass = composer ? new ShaderPass(CinematicPostShader) : null;
    const outputPass = composer ? new OutputPass() : null;
    if (composer) {
      cinematicPass.uniforms.uResolution.value.set(width, height);
      composer.addPass(new RenderPass(scene, camera));
      composer.addPass(bloomPass);
      composer.addPass(outputPass);
      composer.addPass(cinematicPass);
    }

    // GLB Asset Pipeline: loads any .glb models listed in /models/manifest.json
    const glbMixers = [];
    let isDisposed = false;

    // 3b. Dota-style Mouse Rotate (LMB) + Pan (RMB), Zoom disabled
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(baseLookAt);
    let boundedWorld;
    const panBounds = { minX: -30, maxX: 34, minZ: -34, maxZ: 31 };
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.enableZoom = true;

    controls.minDistance = 1.65;
    controls.maxDistance = 200;
    controls.zoomSpeed = 0.85;
    controls.minPolarAngle = 0.28;
    controls.maxPolarAngle = 1.39;
    controls.screenSpacePanning = false; // Pan parallel to ground plane (RTS / Dota feel)
    controls.panSpeed = 1.15;
    controls.rotateSpeed = 0.65;
    controls.touches.ONE = THREE.TOUCH.PAN;
    controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN
    };
    controls.update();

    // 4. Natural Daylight Sun & Cool Sky Hemisphere (no artificial yellow cast)
    const hemiLight = new THREE.HemisphereLight(0xdbe6f2, 0x5c4938, 0.95);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff0d8, 2.35);
    sunLight.position.set(36, 15, -18);
    sunLight.castShadow = true;
    const shadowSize = compactQuality ? 1024 : 2048;
    sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 115;
    const d = 32;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0002;
    sunLight.shadow.normalBias = 0.045;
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
    // One woven border shared by all dwellings, including the distant ones.
    const cloth = document.createElement('canvas');
    cloth.width = 1024;
    cloth.height = 256;
    const weave = cloth.getContext('2d');
    weave.fillStyle = '#efe1bf';
    weave.fillRect(0,0,1024,256);
    for (let x=0;x<1024;x+=32) {
      const fold=weave.createLinearGradient(x,0,x+32,0);
      fold.addColorStop(0,'#55302555');
      fold.addColorStop(.12,'#fff6dc44');
      fold.addColorStop(1,'#75513422');
      weave.fillStyle=fold;
      weave.fillRect(x,0,32,256);
    }
    for(const [y,h,color] of [[0,52,'#802c24'],[5,4,'#dfa858'],[43,4,'#dfa858'],[57,6,'#244445'],[194,9,'#80301e'],[219,37,'#664733']]){
      weave.fillStyle=color;
      weave.fillRect(0,y,1024,h);
    }
    for(let x=16;x<1024;x+=32){
      weave.save();
      weave.translate(x,26);
      weave.rotate(Math.PI/4);
      for(const [r,color] of [[11,'#ffdea1'],[8,'#1c5557'],[4,'#f3b456']]){
        weave.fillStyle=color;
        weave.fillRect(-r,-r,r*2,r*2);
      }
      weave.restore();
    }
    const textile = new THREE.CanvasTexture(cloth);
    textile.colorSpace=THREE.SRGBColorSpace;
    textile.anisotropy=Math.min(4,maxAniso);
    const yurtWall = new THREE.MeshStandardMaterial({map:textile,side:THREE.DoubleSide,roughness:.98});
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xffc866 });

    // 5. Endless Desert Dunes (pure sand normal map) + Circular City Stone Basin (stone normal map)
    const sandNormal = createDesertSandNormalMap(maxAniso);
    const stoneNormal = createStoneNormalMap(maxAniso);

    const groundSegments = compactQuality ? 220 : 280;
    const groundGeo = new THREE.PlaneGeometry(640, 640, groundSegments, groundSegments);
    groundGeo.rotateX(-Math.PI / 2);

    const gPos = groundGeo.attributes.position;
    const gColors = new Float32Array(gPos.count * 3);
    const citySandCol = new THREE.Color(0xb59a71);
    const desertDuneCol = new THREE.Color(0x928853);
    const riverMeadowCol = new THREE.Color(0x536137);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < gPos.count; i++) {
      const vx = gPos.getX(i);
      const vz = gPos.getZ(i);
      const vy = surveyedHeight(vx,vz,duneHeight(vx,vz),worldRef.current?.exploration?.features,duneHeight);
      gPos.setY(i, vy);

      const dist = Math.hypot(vx, vz);
      const blend = smoothstep(32, 48, dist);
      tmpCol.copy(citySandCol).lerp(desertDuneCol, blend);

      // Fertile green Volga river valley along both banks
      const riverDist = Math.min(Math.abs(vx - getCanalX(vz)), tributaryDistance(vx, vz) + 1.3);
      if (riverDist < 9.5) {
        const meadowFactor = (1 - smoothstep(3.2, 9.5, riverDist)) * 0.85;
        tmpCol.lerp(riverMeadowCol, meadowFactor);
      }

      const grass = .5+.21*Math.sin(vx*.43+Math.cos(vz*.37)*2)+.18*Math.sin(vz*.61+vx*.25)+.11*Math.cos(vz*1.7-vx*.9);
      tmpCol.lerp(riverMeadowCol,grass*(.43+.32*blend));
      tmpCol.multiplyScalar(.84+.23*seededRandom(i+22));
      gColors[i * 3] = tmpCol.r;
      gColors[i * 3 + 1] = tmpCol.g;
      gColors[i * 3 + 2] = tmpCol.b;
    }
    // Match the two rendered triangles in each sand cell, including on mobile.
    function getTerrainHeight(x, z) {
      const gx = THREE.MathUtils.clamp((x + 320) * groundSegments / 640, 0, groundSegments);
      const gz = THREE.MathUtils.clamp((z + 320) * groundSegments / 640, 0, groundSegments);
      const col = Math.min(groundSegments - 1, Math.floor(gx));
      const row = Math.min(groundSegments - 1, Math.floor(gz));
      const u = gx - col, v = gz - row;
      const a = row * (groundSegments + 1) + col;
      const b = a + groundSegments + 1;
      return u + v <= 1
        ? gPos.getY(a) * (1 - u - v) + gPos.getY(a + 1) * u + gPos.getY(b) * v
        : gPos.getY(b + 1) * (u + v - 1) + gPos.getY(a + 1) * (1 - v) + gPos.getY(b) * (1 - u);
    }
    groundGeo.setAttribute('color', new THREE.BufferAttribute(gColors, 3));
    groundGeo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: sandNormal,
      normalScale: new THREE.Vector2(0.23, 0.23),
      roughness: 0.92,
      metalness: 0.02
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    scene.add(ground);

    // 6. Realistic Volga River with Custom GLSL Fresnel & Wave Shader
    const waterNormal = createWaterNormalMap(maxAniso);
    const canalPoints = [];
    for (let z = -280; z <= 280; z += 5) {
      canalPoints.push(new THREE.Vector3(getCanalX(z), 0.02, z));
    }
    const canalCurve = new THREE.CatmullRomCurve3(canalPoints);
    const canalGeo = createCanalSurface();
    const volgaShaderMat = createVolgaWaterMaterial();
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x154b54,
      normalMap: waterNormal,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.09,
      metalness: 0.62
    });
    const tributaryGeo = createTributarySurface();
    scene.add(new THREE.Mesh(canalGeo, volgaShaderMat), new THREE.Mesh(tributaryGeo, volgaShaderMat));

    const cargoBoat = createRiverShip(stripeMatA, woodMat, darkAdobeMat, goldMat, crimsonMat);
    cargoBoat.scale.set(1.55, 0.53, 1.77);
    cargoBoat.visible = false;
    const wake = volgaShaderMat.uniforms.uBoats.value;
    wake.forEach((item) => item.set(0, 0, 0, 0));
    scene.add(cargoBoat);

    const port = new THREE.Group();
    port.position.set(portBankX, 0, PORT.berthZ);
    const dock = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.18, 4.75), woodMat);
    dock.position.set(-0.8, 0.15, 0);
    dock.receiveShadow = true;
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 1.3), woodMat);
    ramp.position.set(-3.0, 0.12, 0);
    port.add(dock, ramp);
    for (let i = 0; i < 7; i++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 0.61, 7), darkAdobeMat);
      post.position.set(i < 4 ? 0.48 : -2.04, 0.29, -2 + (i < 4 ? i : i - 4) * 1.3);
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.25, 0.33), i % 2 ? woodMat : darkAdobeMat);
      crate.position.set(-1.65 - (i % 2) * 0.39, 0.36, -1.78 + i * 0.58);
      crate.rotation.y = i * 0.28;
      port.add(post, crate);
    }
    const portWorkers = Array.from({ length: 3 }, (_, index) => {
      const person = createDetailedPerson({ robeColor: [0x76583d, 0x506860, 0x863c32][index], scale: 1.2 });
      const load = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.14, 0.17), darkAdobeMat);
      load.position.set(0, 0.28, 0.13);
      person.group.add(load);
      port.add(person.group);
      return { person, load };
    });
    scene.add(port);

    // 7. Grand Central Avenues sculpted to echo the ZOLOTAYA ORDA (ZO) Dragon Emblem from above!
    const cityMap = Object.fromEntries(CITIES_CONFIG.map((c) => [c.id, c]));
    const customRoutes = [
      // 0: Z Top Bar (Vault East Gate -> over upper bridge -> Citadel)
      [
        new THREE.Vector3(-15.2, 0.04, -7.6),
        new THREE.Vector3(-6.0, 0.04, -7.8),
        new THREE.Vector3(6.6, 0.04, -6.15)
      ],
      // 1: Z Diagonal Spine (Citadel -> diagonally down-left across city -> lower-left)
      [
        new THREE.Vector3(6.6, 0.04, -6.15),
        new THREE.Vector3(-2.5, 0.04, -1.6),
        new THREE.Vector3(-12.5, 0.04, 5.8)
      ],
      // 2: O Outer Dragon Curve (Citadel -> Rituals East -> Nomads South)
      [
        new THREE.Vector3(6.6, 0.04, -6.15),
        new THREE.Vector3(15.8, 0.04, -3.6),
        new THREE.Vector3(19.5, 0.04, 1.2),
        new THREE.Vector3(16.7, 0.04, 5.7),
        new THREE.Vector3(10.8, 0.04, 8.0),
        new THREE.Vector3(-0.25, 0.04, 10.65)
      ],
      // 3: O Lower Tail Sweep (Nomads -> over lower bridge -> Orda Radio Pier)
      [
        new THREE.Vector3(-0.25, 0.04, 10.65),
        new THREE.Vector3(-7.4, 0.04, 6.2),
        new THREE.Vector3(-14.2, 0.04, 6.4)
      ],
      // 4: West Bank Promenade (Orda Radio -> Vault South Gate)
      [
        new THREE.Vector3(-16.8, 0.04, 3.6),
        new THREE.Vector3(-17.8, 0.04, -0.5),
        new THREE.Vector3(-18.0, 0.04, -4.8)
      ],
      // 5: O Inner Dragon Spiral Curl around the Registan Fountain
      [
        new THREE.Vector3(4.5, 0.04, -5.2),
        new THREE.Vector3(7.4, 0.04, -1.0),
        new THREE.Vector3(4.8, 0.04, 3.2),
        new THREE.Vector3(0.2, 0.04, 2.8),
        new THREE.Vector3(-2.2, 0.04, -0.4)
      ]
    ];

    const zoAvenueMat = new THREE.MeshStandardMaterial({
      color: 0xc29e74,
      normalMap: stoneNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.85
    });

    const bridgeDecks = [];
    const routeCurves = customRoutes.map((pts) => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const roadGeo = new THREE.TubeGeometry(curve, 52, 0.84, 6, false);
      roadGeo.scale(1, 0.05, 1);
      const roadMesh = new THREE.Mesh(roadGeo, zoAvenueMat);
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
        bridge.updateMatrixWorld(true);
        bridgeDecks.push(...bridge.children.slice(0, 3));
      }

      return { curve, roadGeo };
    });

    const tradeLinks = [
      { avenue: 0, entry: [[-71, -19], [-39, -14], [-27, -10.5], [-15.2, -7.6]],
        exit: [[6.6, -6.15], [8.4, -8.6], [13.5, -13.5], [41, -23], [72, -27]] },
      { avenue: 3, entry: [[69, 24], [42, 20.5], [24, 18.8], [8, 17.6], [-0.25, 10.65]],
        exit: [[-14.2, 6.4], [-17, 10.2], [-26, 13.5], [-44, 18], [-68, 21]] }
    ];
    const tradeCurve = (points) => new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const approachRoutes = tradeLinks.map(({ entry, exit }) => [tradeCurve(entry), tradeCurve(exit)]);
    const avenueSamples = routeCurves.flatMap(({ curve }) => curve.getSpacedPoints(Math.ceil(curve.getLength() / 0.45)));
    const tradeSamples = approachRoutes.flat().flatMap((curve) => curve.getSpacedPoints(Math.ceil(curve.getLength() / 0.45)));
    const parkEntrances = new Map();
    const parkSpurs = [];
    LOTS.forEach((lot, index) => {
      if (lot.reserved !== 'park') return;
      const center = new THREE.Vector3(lot.x, 0, lot.z);
      let nearest;
      routeCurves.forEach(({ curve }, route) => {
        for (let i = 0; i <= 100; i++) {
          const progress = i / 100;
          const point = curve.getPointAt(progress);
          const distance = Math.hypot(point.x - lot.x, point.z - lot.z);
          if (!nearest || distance < nearest.distance) nearest = { route, progress, point, distance };
        }
      });
      const angle = Math.atan2(nearest.point.x - lot.x, nearest.point.z - lot.z);
      parkEntrances.set(index, { ...nearest, center, angle, lot: index });
      const spur = new THREE.LineCurve3(nearest.point, center);
      parkSpurs.push(...spur.getPoints(Math.ceil(nearest.distance / 0.45)));
    });
    const roadSamples = [...avenueSamples, ...tradeSamples, ...parkSpurs];

    const surfaceRay = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
    const bridgeHits = [];
    function streetHeight(x, z) {
      const ground = getTerrainHeight(x, z);
      const plazaDistance = Math.hypot(x - 1.2, z + 1.2);
      const groundWithPlaza = plazaDistance <= 3.8 ? Math.max(ground, 0.08) : ground;
      if (Math.abs(x - getCanalX(z)) > 6.2 && tributaryDistance(x,z)>10) return groundWithPlaza;
      bridgeHits.length = 0;
      surfaceRay.ray.origin.set(x, 6, z);
      surfaceRay.intersectObjects(bridgeDecks, false, bridgeHits);
      return Math.max(groundWithPlaza, bridgeHits[0]?.point.y ?? ground);
    }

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
      yurtWall,
      stripeA: stripeMatA,
      stripeB: stripeMatB,
      foliage: foliageMat
    };

    let pathSignature='';
    const footmarks=new THREE.Group();
    scene.add(footmarks);
    function showTrails(paths) {
      const signature=JSON.stringify(paths);
      if(signature===pathSignature) return;
      pathSignature=signature;
      for(const mesh of footmarks.children) {mesh.geometry.dispose();mesh.material.dispose();}
      footmarks.clear();
      for(const paved of [false,true]) {
        const coordinates=[],seen=new Set();
        for(const path of paths) {
          if(path.paved!==paved) continue;
          const [x,z,X,Z]=path.segment, length=Math.hypot(X-x,Z-z);
          const key=[[x,z],[X,Z]].map(pair=>pair.map(Math.round).join(',')).sort().join('|');
          if(seen.has(key) || length<0.15) continue;
          seen.add(key);
          const width=paved?.17:.105, dx=(Z-z)/length*width,dz=(x-X)/length*width;
          const count=Math.ceil(length);
          for(let i=0;i<count;i++) for(const [step,side] of [[0,-1],[0,1],[1,-1],[1,-1],[0,1],[1,1]]) {
            const t=(i+step)/count, px=x+(X-x)*t+dx*side,pz=z+(Z-z)*t+dz*side;
            coordinates.push(px,getTerrainHeight(px,pz)+.053,pz);
          }
        }
        const geo=new THREE.BufferGeometry();
        geo.setAttribute('position',new THREE.Float32BufferAttribute(coordinates,3));
        footmarks.add(new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:paved?0xa59b89:0xa88963,side:THREE.DoubleSide})));
      }
    }
    let waterSignature='';
    const explorationModel=createExplorationSites(scene,getTerrainHeight,duneHeight,createCamel);
    const resourceModel=createResourceSites(scene,{...buildingMats,stone:stoneMat},getTerrainHeight);
    let riverBridgeModel,riverBridgeRoad;
    const cemeteryModel=createCemetery(scene,{...buildingMats,stone:stoneMat},getTerrainHeight);
    const councilHall = new THREE.Group();
    scene.add(councilHall);
    function hallPart(geometry,mat,x,y,z) {
      const mesh=new THREE.Mesh(geometry,mat);
      mesh.position.set(x,y,z);
      mesh.castShadow=mesh.receiveShadow=true;
      councilHall.add(mesh);
    }
    hallPart(new THREE.BoxGeometry(5.3,0.32,4.5),stoneMat,0,0.16,0);
    hallPart(new THREE.BoxGeometry(4.5,1.5,3.6),adobeMat,0,1.04,0);
    for (const side of [-1,1]) for (const end of [-1,1]) {
      hallPart(new THREE.CylinderGeometry(.34,.41,2.05,10),darkAdobeMat,side*2.12,1.28,end*1.66);
      hallPart(new THREE.ConeGeometry(.48,.68,10),turquoiseMat,side*2.12,2.59,end*1.66);
    }
    for (let i=-2;i<=2;i++) hallPart(new THREE.CylinderGeometry(.12,.16,1.15,8),stoneMat,i*.79,.9,2.04);
    hallPart(new THREE.BoxGeometry(4.55,.2,.72),woodMat,0,1.55,2.04);
    hallPart(new THREE.CylinderGeometry(1.42,1.51,.54,20),stoneMat,0,1.98,0);
    hallPart(new THREE.SphereGeometry(1.45,24,12,0,Math.PI*2,0,Math.PI/2),turquoiseMat,0,2.25,0);
    hallPart(new THREE.SphereGeometry(.14,10,8),goldMat,0,3.78,0);
    const districtRoutes = new Map();
    function findEntrance(x, z, lot, preferredRoute) {
      if (lot >= LOTS.length) {
        const block = Math.floor((lot - LOTS.length) / PLOTS_PER_BLOCK);
        const district = districtBlock(block, worldRef.current?.districts);
        if (!districtRoutes.has(block)) districtRoutes.set(block, new THREE.LineCurve3(
          new THREE.Vector3(district.x - 2.6, 0, district.z), new THREE.Vector3(district.x + 12, 0, district.z)
        ));
        return { x, z, streetX: x, streetZ: district.z, route: routeCurves.length + block,
          progress: (x - district.x + 2.6) / 14.6 };
      }
      const westBank = x < getCanalX(z);
      let closest;
      let best = Infinity;
      for (const [route, { curve }] of routeCurves.entries()) {
        if (preferredRoute !== undefined && route !== preferredRoute) continue;
        for (let i = 1; i < 49; i++) {
          const progress = i / 50;
          const point = curve.getPointAt(progress);
          if ((point.x < getCanalX(point.z)) !== westBank || Math.abs(point.x - getCanalX(point.z)) < 4) continue;
          const distance = Math.hypot(x - point.x, z - point.z);
          if (distance >= best) continue;
          best = distance;
          closest = { x, z, streetX: point.x, streetZ: point.z, route, progress };
        }
      }
      return closest;
    }
    const eventEntrances = routeCurves.map((_, route) => {
      const entrance = findEntrance(CONCERT_SQUARE.x, CONCERT_SQUARE.z, -1, route);
      return entrance && Math.hypot(entrance.streetX - CONCERT_SQUARE.x, entrance.streetZ - CONCERT_SQUARE.z) < 5
        ? entrance : null;
    });
    const developingCity = createDevelopingCity(scene, buildingMats, getTerrainHeight, parkEntrances, findEntrance);
    const lanternOrbGeo = new THREE.SphereGeometry(0.09, 6, 6);
    const lanternPositions = [];
    parkEntrances.forEach(({ point, center, angle, distance }) => {
      const access = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.024, distance), zoAvenueMat);
      access.position.set((point.x + center.x) / 2, 0.014, (point.z + center.z) / 2);
      access.rotation.y = angle;
      access.receiveShadow = true;
      scene.add(access);
    });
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

    const festivalLights = new THREE.Group();
    const festivalGarlands = new THREE.Group();
    const ropeSegments = [];
    const pennants = [];
    for (let i = 0; i < 14; i++) {
      const angle = i / 14 * Math.PI * 2;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 1.42, 6), woodMat);
      const x = 1.2 + Math.cos(angle) * 3.1;
      const z = -1.2 + Math.sin(angle) * 3.1;
      pole.position.set(x, 0.79, z);
      const lantern = new THREE.Mesh(new THREE.DodecahedronGeometry(0.145), emberMat);
      lantern.position.set(x, 1.52, z);
      festivalLights.add(pole, lantern);

      if (i % 4 >= 2) continue;
      const nextAngle = (i + 1) / 14 * Math.PI * 2;
      const nextX = 1.2 + Math.cos(nextAngle) * 3.1;
      const nextZ = -1.2 + Math.sin(nextAngle) * 3.1;
      const points = [0, 0.25, 0.5, 0.75, 1].map((progress) => [
        THREE.MathUtils.lerp(x, nextX, progress), 1.37 - 0.19 * Math.sin(progress * Math.PI),
        THREE.MathUtils.lerp(z, nextZ, progress)
      ]);
      points.slice(1).forEach((end, slot) => ropeSegments.push(...points[slot], ...end));
      points.slice(1, -1).forEach(([px, py, pz], slot) => {
        const dx = (nextX - x) * 0.065;
        const dz = (nextZ - z) * 0.065;
        const triangle = [px - dx, py, pz - dz, px + dx, py, pz + dz, px, py - 0.22, pz];
        pennants.push(...triangle, ...triangle.slice(6), ...triangle.slice(3, 6), ...triangle.slice(0, 3));
        if (slot === 1) {
          const wick = new THREE.Mesh(new THREE.SphereGeometry(0.067, 6, 4), emberMat);
          wick.position.set(px, py - 0.26, pz);
          festivalGarlands.add(wick);
        }
      });
    }
    const ropeGeometry = new THREE.BufferGeometry();
    ropeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(ropeSegments, 3));
    const pennantGeometry = new THREE.BufferGeometry();
    pennantGeometry.setAttribute('position', new THREE.Float32BufferAttribute(pennants, 3));
    pennantGeometry.computeVertexNormals();
    festivalGarlands.add(new THREE.LineSegments(ropeGeometry, new THREE.LineBasicMaterial({ color: 0xa47d41 })),
      new THREE.Mesh(pennantGeometry, crimsonMat));
    festivalLights.add(festivalGarlands);
    festivalLights.visible = false;
    scene.add(festivalLights);
    const sparks = new Float32Array(64 * 3);
    const sparkGeometry = new THREE.BufferGeometry();
    sparkGeometry.setAttribute('position', new THREE.BufferAttribute(sparks, 3));
    const fireworks = new THREE.Points(sparkGeometry, new THREE.PointsMaterial({
      color: 0xffce78, size: 0.14, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    fireworks.frustumCulled = false;
    fireworks.visible = false;
    festivalLights.add(fireworks);

    const outpostModels = OUTPOSTS.map(({ x, z }, outpost) => {
      const site = new THREE.Group();
      site.position.set(x, getTerrainHeight(x, z), z);
      const hearth = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.34, 0.18, 8), darkAdobeMat);
      hearth.position.y = 0.10;
      site.add(hearth);
      const route = -outpost - 1;
      const left = x - 3.1;
      const right = x + 3.1;
      const curve = new THREE.LineCurve3(new THREE.Vector3(left, 0, z), new THREE.Vector3(right, 0, z));
      const doors = [];
      const houses = Array.from({ length: 4 }, (_, i) => {
        const house = makeDoorHouse(buildingMats);
        const dx = (i % 2 ? 1 : -1) * 1.55;
        const dz = i < 2 ? -1.55 : 1.55;
        house.position.set(dx, getTerrainHeight(x + dx, z + dz) - site.position.y, dz);
        house.rotation.y = dz < 0 ? 0 : Math.PI;
        doors.push({ x: x + dx, z: z + dz, route, progress: (x + dx - left) / (right - left) });
        house.visible = false;
        site.add(house);
        return house;
      });
      site.visible = false;
      scene.add(site);
      return { site, houses, doors, curve };
    });
    let shownOutposts = null;

    const farmModels = OUTPOSTS.map(({ x, z }) => {
      const group = new THREE.Group();
      const fieldX = x + Math.sign(x) * 6.4;
      const fieldZ = z - 2;
      const positions = [];
      const indices = [];
      for (let row = 0; row <= 6; row++) {
        for (let col = 0; col <= 8; col++) {
          const px = fieldX - 3.2 + col * 0.8;
          const pz = fieldZ - 2.4 + row * 0.8;
          positions.push(px, getTerrainHeight(px, pz) + 0.038, pz);
          if (row && col) {
            const vertex = row * 9 + col;
            indices.push(vertex - 10, vertex - 1, vertex - 9, vertex - 1, vertex, vertex - 9);
          }
        }
      }
      const soilGeometry = new THREE.BufferGeometry();
      soilGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      soilGeometry.setIndex(indices);
      soilGeometry.computeVertexNormals();
      const soilMaterial = new THREE.MeshStandardMaterial({ color: 0x65452b, roughness: 1 });
      const plots = [];
      function ensureFields(count,farm) {
       while (plots.length<count) {
        const index=plots.length;
        const geometry = soilGeometry.clone();
        const coords = geometry.attributes.position;
        for (let i = 0; i < coords.count; i++) {
          const p=farmFieldAt(farm,index);
          const px = coords.getX(i)+p.x-fieldX,pz=coords.getZ(i)+p.z-fieldZ;
          coords.setXYZ(i, px, getTerrainHeight(px,pz)+0.038,pz);
        }
        geometry.computeVertexNormals();
        const mesh = new THREE.Mesh(geometry, soilMaterial);
        group.add(mesh);
        plots.push(mesh);
       }
      }
      const channelGeometry = new THREE.BufferGeometry();
      const channelPositions = [];
      for (let i = 0; i <= 8; i++) {
        const px = fieldX - 3.2 + i * 0.8;
        for (const pz of [fieldZ - 2.75, fieldZ - 2.44]) {
          channelPositions.push(px, getTerrainHeight(px, pz) + 0.052, pz);
        }
      }
      channelGeometry.setAttribute('position', new THREE.Float32BufferAttribute(channelPositions, 3));
      channelGeometry.setIndex(Array.from({ length: 8 }, (_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]).flat());
      const channel = new THREE.Mesh(channelGeometry, new THREE.MeshBasicMaterial({ color: 0x557e76 }));
      group.add(channel);

      const cropMaterial = new THREE.MeshStandardMaterial({ color: 0x7d6240, roughness: 1 });
      let rows = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 1, 0.69), cropMaterial, 60);
      const crop = new THREE.Object3D();
      let seedlings = [];
      let parcelSignature='';
      function growSeedlings(count,farm) {
       if (seedlings.length>=count) return;
       group.remove(rows);rows.dispose();rows.geometry.dispose();
       rows=new THREE.InstancedMesh(new THREE.BoxGeometry(0.34,1,0.69),cropMaterial,count);
       group.add(rows);
       seedlings = Array.from({ length: count }, (_, index) => {
        const p=farmFieldAt(farm,Math.floor(index/60));
        const px = p.x - 2.85 + (index % 10) * 0.63;
        const pz = p.z - 1.95 + Math.floor(index % 60 / 10) * 0.78;
        return [px, getTerrainHeight(px, pz), pz];
       });
      }
      group.add(rows);

      soilGeometry.dispose();
      const herd = createFarmHerd(group, getTerrainHeight);
      group.visible = false;
      scene.add(group);
      return {
        group,
        animateHerd: herd.animate,
        update(farm, day) {
          group.visible = Boolean(farm);
          if (!farm) return;
          const signature=JSON.stringify(Array.from({length:farm.fields??1},(_,i)=>farmFieldAt(farm,i)));
          if(signature!==parcelSignature){
            parcelSignature=signature;
            for(const plot of plots){group.remove(plot);plot.geometry.dispose();}
            plots.length=0;seedlings=[];
          }
          ensureFields(farm.fields ?? 1,farm);
          growSeedlings((farm.fields ?? 1)*60,farm);
          plots.forEach((plot, index) => { plot.visible = index < (farm.fields ?? 1); });
          rows.count = (farm.fields ?? 1) * 60;
          channel.visible = farm.channels;
          const growth = farm.planted ? THREE.MathUtils.clamp((day - farm.planted.day) / (farm.planted.ripe - farm.planted.day), 0, 1) : 0;
          const height = farm.planted ? 0.065 + growth * 0.37 : 0.044;
          cropMaterial.color.setHex(farm.planted ? (growth > 0.74 ? 0xc89941 : 0x778645) : 0x8d6742);
          seedlings.forEach(([px, py, pz], index) => {
            crop.position.set(px, py + height / 2 + 0.024, pz);
            crop.scale.set(1, height, 1);
            crop.updateMatrix();
            rows.setMatrixAt(index, crop.matrix);
          });
          rows.instanceMatrix.needsUpdate = true;
          rows.computeBoundingSphere();
          herd.update(farm);
        }
      };
    });
    let shownFarms;
    let farmDay;
    let lastHerdFrame = -1;

    // Volga Riverfront Parks, Lush Leafy Trees, Cypresses & Wooden Mooring Docks
    const riverProps = new THREE.Group();
    function canopy(radius,seed){
      const shape = new THREE.IcosahedronGeometry(radius,3);
      const p=shape.attributes.position;
      for(let j=0;j<p.count;j++){
        const x=p.getX(j),y=p.getY(j),z=p.getZ(j);
        const k=1+.22*Math.sin(13*x+seed)*Math.cos(14*z+6*y)+.12*Math.cos(23*y+11*x);
        p.setXYZ(j,k*x,k*y*1.35,k*z*.89);
      }
      shape.computeVertexNormals();
      return shape;
    }
    const lushLeafMat = new THREE.MeshStandardMaterial({ color: 0x455524, roughness: 0.84 });
    const willowLeafMat = new THREE.MeshStandardMaterial({ color: 0x697139, roughness: 0.86 });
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
          const crown = new THREE.Mesh(canopy(.53,t), t % 4 === 0 ? willowLeafMat : lushLeafMat);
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
          canopy(.56+seededRandom(rz*19+sIdx)*.24,rz),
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
      if (rIdx === 3) {
        const dock = new THREE.Group();
        const dockZ = rz + 1.2;
        dock.position.set(getCanalX(dockZ) - getCanalHalfWidth(dockZ) - 0.15, 0, dockZ);
        const plankGeo = new THREE.BoxGeometry(1.68, 0.065, 0.126);
        for (let board = 0; board < 7; board++) {
          const plank = new THREE.Mesh(plankGeo, board % 3 === 0 ? darkAdobeMat : woodMat);
          plank.position.set(Math.sin(board * 19) * 0.035, 0.19, (board - 3) * 0.138);
          plank.castShadow = true;
          plank.receiveShadow = true;
          dock.add(plank);
        }
        const postGeo = new THREE.CylinderGeometry(0.047, 0.059, 0.37, 6);
        for (const x of [-0.65, 0.67]) {
          for (const z of [-0.37, 0.37]) {
            const post = new THREE.Mesh(postGeo, woodMat);
            post.position.set(x, 0.18, z);
            post.castShadow = true;
            dock.add(post);
          }
        }
        const cargo = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.26), woodMat);
        cargo.position.set(-0.44, 0.33, 0.14);
        cargo.rotation.y = 0.17;
        cargo.castShadow = true;
        dock.add(cargo);
        riverProps.add(dock);
      }
    });
    // Keep the reed beds clear of bridges, docks and neighboring streets.
    const reedSites = [];
    const reedRoadSamples = routeCurves.flatMap(({ curve }) => curve.getPoints(30));
    for (let patch = 0; patch < 105; patch++) {
      const side = patch % 2 === 0 ? -1 : 1;
      const centerZ = (seededRandom(2017 + patch) - 0.5) * 98;
      for (let blade = 0; blade < 8; blade++) {
        const seed = 3701 + patch * 8 + blade;
        const z = centerZ + (seededRandom(seed) - 0.5) * 1.45;
        const x = getCanalX(z) + side * (getCanalHalfWidth(z) + 0.12 + seededRandom(seed * 3) * 0.72);
        if (side < 0 && (Math.abs(z + 1.3) < 0.7 || Math.abs(z - 15.7) < 0.7)) continue;
        if (reedRoadSamples.some((point) => Math.hypot(x - point.x, z - point.z) < 1.55)) continue;
        reedSites.push({ x, z, seed });
      }
    }
    const reedGeo = new THREE.ConeGeometry(0.047, 1, 4);
    reedGeo.translate(0, 0.48, 0);
    const reedMat = new THREE.MeshStandardMaterial({ roughness: 1 });
    const reeds = new THREE.InstancedMesh(reedGeo, reedMat, reedSites.length);
    const reedTransform = new THREE.Object3D();
    const reedColors = [0x51603c, 0x667047, 0x79734b, 0x94805c].map((color) => new THREE.Color(color));
    reedSites.forEach(({ x, z, seed }, index) => {
      reedTransform.position.set(x, getTerrainHeight(x, z) + 0.01, z);
      reedTransform.rotation.set(0.12, seed, (seededRandom(seed * 5) - 0.5) * 0.6, 'YXZ');
      reedTransform.scale.set(1, 0.21 + seededRandom(seed * 7) * 0.57, 1);
      reedTransform.updateMatrix();
      reeds.setMatrixAt(index, reedTransform.matrix);
      reeds.setColorAt(index, reedColors[seed % reedColors.length]);
    });
    reeds.receiveShadow = true;
    riverProps.add(reeds);
    scene.add(riverProps);

    // Organic radial/spiral city placement (expanded metropolis with small footpaths to every house!)
    const routeHomes = makeRouteHomes(scene, routeCurves, buildingMats, (x, z) =>
      Math.abs(x - getCanalX(z)) > 4.65
      && Math.hypot(x - 1.2, z + 1.2) > 4.8
      && CITIES_CONFIG.every((city) => Math.hypot(x - city.x, z - city.z) > (city.type === 'citadel' ? 4.7 : 3.5))
      && LOTS.every((lot) => Math.hypot(x - lot.x, z - lot.z) > 2.4)
      && tradeSamples.every((point) => Math.hypot(x - point.x, z - point.z) > 2.1)
    );
    const musicSpots = [
      { x: 2.9, z: 0.9, angle: -0.35, rug: stripeMatA },
      { x: 2.0, z: 10.8, angle: 0.25, rug: stripeMatB },
      { x: -19.3, z: 7.9, angle: -0.3, rug: stripeMatA }
    ];
    const placedLots = [];
    const totalCandidates = 680;
    const roadSamplesAll = roadSamples;
    const footpathMat = new THREE.MeshStandardMaterial({
      color: 0x947452,
      roughness: 0.94
    });

    for (let idx = 0; idx < totalCandidates; idx++) {
      seed++;
      const angle = idx * 2.3999632 + (seededRandom(seed * 3) - 0.5) * 0.45;
      const baseR = 2.8 + Math.sqrt(idx / totalCandidates) * 33.5;
      const organicEdge = 33.2 + Math.sin(angle * 3) * 3.2 + Math.cos(angle * 5) * 2.2;
      if (baseR > organicEdge) continue;

      const jx = Math.cos(angle) * baseR + (seededRandom(seed * 5) - 0.5) * 1.3;
      const jz = Math.sin(angle) * (baseR * 0.74) + (seededRandom(seed * 7) - 0.5) * 1.3;

      if (Math.abs(jx - getCanalX(jz)) < 4.2) continue;
      if (Math.hypot(jx - 1.2, jz + 1.2) < 4.8) continue;
      if (musicSpots.some(({ x, z }) => Math.hypot(jx - x, jz - z) < 2.5)) continue;
      if (CITIES_CONFIG.some((c) => Math.hypot(jx - c.x, jz - c.z) < 4.5)) continue;

      let onRoad = false;
      let nearestRoadPt = roadSamplesAll[0];
      let nearestDist = Infinity;
      for (let s = 0; s < roadSamplesAll.length; s++) {
        const p = roadSamplesAll[s];
        const distToRoad = Math.hypot(jx - p.x, jz - p.z);
        if (distToRoad < 2.65) {
          onRoad = true;
          break;
        }
        if (distToRoad < nearestDist) {
          nearestDist = distToRoad;
          nearestRoadPt = p;
        }
      }
      if (onRoad) {
        if (seededRandom(seed * 11) > 0.62) {
          lanternPositions.push(new THREE.Vector3(jx + 0.9, 0.75, jz));
        }
        continue;
      }

      if (LOTS.some(({ x, z }) => Math.hypot(jx - x, jz - z) < 2.8)) continue;
      if (routeHomes.houses.some(({ position }) => Math.hypot(jx - position.x, jz - position.z) < 2)) continue;
      if (placedLots.some((lot) => Math.hypot(jx - lot.x, jz - lot.z) < 1.92)) continue;
      placedLots.push({ x: jx, z: jz });

      const building = createUniqueBuilding(seed, buildingMats, seed);
      building.position.set(jx, 0, jz);
      buildingGroup.add(building);

      // Small cobblestone/packed-earth footpath connecting this house toward the nearest avenue
      if (nearestRoadPt && nearestDist < 8.5) {
        const targetX = jx + ((nearestRoadPt.x - jx) / nearestDist) * Math.min(nearestDist, 3.2);
        const targetZ = jz + ((nearestRoadPt.z - jz) / nearestDist) * Math.min(nearestDist, 3.2);
        const pathLen = Math.hypot(targetX - jx, targetZ - jz);
        if (pathLen > 0.6) {
          const pathMesh = new THREE.Mesh(
            new THREE.BoxGeometry(0.28, 0.025, pathLen),
            footpathMat
          );
          pathMesh.position.set((jx + targetX) / 2, 0.02, (jz + targetZ) / 2);
          pathMesh.rotation.y = Math.atan2(targetX - jx, targetZ - jz);
          pathMesh.receiveShadow = true;
          buildingGroup.add(pathMesh);
        }
      }
    }
    scene.add(buildingGroup);

    const buskers = musicSpots.map(({ x, z, angle, rug }, index) => {
      const ensemble = new THREE.Group();
      ensemble.position.set(x, index === 0 ? 0.13 : 0.045, z);
      ensemble.rotation.y = angle;
      const greenRoom = makeDoorHouse(buildingMats);
      greenRoom.position.set(0, 0, -1.78);
      ensemble.add(greenRoom);
      scene.add(ensemble);
      ensemble.updateMatrixWorld(true);
      scene.attach(greenRoom);

      const carpet = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.022, 1.4), rug);
      carpet.receiveShadow = true;
      ensemble.add(carpet);
      const lanterns = new THREE.Group();
      for (const side of [-1, 1]) {
        const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.07, 0.72, 6), woodMat);
        stand.position.set(side * 1.2, 0.36, -0.52);
        const wick = new THREE.Mesh(new THREE.SphereGeometry(0.073, 8, 6), emberMat);
        wick.position.set(side * 1.2, 0.76, -0.52);
        ensemble.add(stand);
        lanterns.add(wick);
      }
      ensemble.add(lanterns);
      const musicians = [
        { x: -0.72, z: -0.04, turn: 0.26, color: 0x8a3c30, instrument: 'lute' },
        { x: 0, z: -0.31, turn: 0, color: 0x315963, instrument: 'drum' },
        { x: 0.72, z: -0.04, turn: -0.26, color: 0x705237, instrument: 'flute' }
      ].map((part) => {
        const musician = createDetailedPerson({
          robeColor: part.color,
          hatColor: 0xe3cfa8,
          scale: 1.42,
          headwear: 'tyubeteika'
        });
        musician.group.position.set(part.x, 0.025, part.z);
        musician.group.rotation.y = part.turn;
        addBuskerInstrument(musician.group, part.instrument, woodMat, feltMat);
        ensemble.add(musician.group);
        return { ...musician, instrument: part.instrument, seat: { x: part.x, z: part.z, turn: part.turn } };
      });
      return { ensemble, lanterns, musicians };
    });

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
    const marketVendors = [];
    const marketCrafts = [];
    const marketGeometries = [];
    const districtLights = [];

    CITIES_CONFIG.forEach((city) => {
      if (city.id === 'port') return;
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
        const yurt = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.15, 0.65, 32), yurtWall);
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
        const jarProfile = [
          [0.0, 0.0], [0.065, 0.0], [0.089, 0.05], [0.082, 0.11],
          [0.043, 0.15], [0.047, 0.18], [0.031, 0.18], [0.030, 0.12]
        ];
        const jarGeo = new THREE.LatheGeometry(jarProfile.map(([x, y]) => new THREE.Vector2(x, y)), 10);
        const sackGeo = new THREE.SphereGeometry(0.135, 8, 6);
        const fabricGeo = new THREE.BoxGeometry(0.28, 0.038, 0.19);
        marketGeometries.push(jarGeo, sackGeo, fabricGeo);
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

          if (i % 3 === 0) {
            for (let jarIndex = 0; jarIndex < 3; jarIndex++) {
              const glaze = jarIndex === 2;
              const jar = new THREE.Mesh(jarGeo, glaze ? turquoiseMat : adobeMat);
              jar.position.set((jarIndex - 1) * 0.22, 0.28, 0.12 + (jarIndex % 2) * 0.07);
              jar.scale.setScalar(0.82 + jarIndex * 0.12);
              stallGroup.add(jar);
              marketCrafts.push({ mesh: jar, id: glaze ? 'glaze' : 'pottery' });
            }
          } else if (i % 3 === 1) {
            for (let bale = 0; bale < 4; bale++) {
              const fabric = new THREE.Mesh(fabricGeo, canopyMats[bale % 2]);
              fabric.position.set((bale % 2 - 0.5) * 0.29, 0.30 + Math.floor(bale / 2) * 0.039, 0.12);
              fabric.rotation.y = (bale - 2) * 0.045;
              stallGroup.add(fabric);
            }
            const hammer = new THREE.Group();
            const handle = new THREE.Mesh(fabricGeo, woodMat);
            handle.scale.set(1, 0.82, 0.26);
            const head = new THREE.Mesh(fabricGeo, stoneMat);
            head.scale.set(0.24, 1.25, 0.67);
            head.position.x = 0.1;
            hammer.add(handle, head);
            hammer.position.set(0.11, 0.36, 0.25);
            stallGroup.add(hammer);
            marketCrafts.push({ mesh: hammer, id: 'tools' });
          } else {
            for (let sackIndex = 0; sackIndex < 3; sackIndex++) {
              const sack = new THREE.Mesh(sackGeo, sackIndex % 2 === 0 ? feltMat : adobeMat);
              sack.position.set((sackIndex - 1) * 0.22, 0.34, 0.12);
              sack.scale.set(0.68, 0.65 + sackIndex * 0.11, 0.65);
              stallGroup.add(sack);
            }
          }

          if (i % 2 === 0) {
            const vendor = createDetailedPerson({
              robeColor: i % 4 === 0 ? 0x516468 : 0x624d37,
              scale: 0.84,
              headwear: i % 4 === 0 ? 'turban' : 'tyubeteika'
            });
            vendor.group.position.set(0, 0, -0.22);
            const curtain = new THREE.Mesh(new THREE.BoxGeometry(0.87, 0.57, 0.025), canopyMats[i % 2]);
            curtain.position.set(0, 0.35, -0.38);
            stallGroup.add(curtain, vendor.group);
            marketVendors.push(vendor);
          }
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

    const robeColors = [0x7c2920, 0x1a5c63, 0x9e6f21, 0x264653, 0x6b2c3e, 0x4b6b3c, 0xb88635];
    const workshopCrew = [];
    let activeWorkshopLot = null;
    const workshopTools = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.34), woodMat);
      bench.position.set((i - 1) * 0.77, 0.12, 0.43);
      const figure = createDetailedPerson({ robeColor: [0x64817a, 0x8d533f, 0x9a7d49, 0x48687c][i], scale: 1.17 });
      figure.group.position.set((i - 1) * 0.77, 0.02, 0.10);
      const tool = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.18), darkAdobeMat);
      tool.position.set(0, -0.16, 0.05);
      figure.armR.add(tool);
      workshopTools.add(bench, figure.group);
      workshopCrew.push(figure);
    }
    workshopTools.visible = false;
    scene.add(workshopTools);

    const constructionCrew = Array.from({ length: 5 }, (_, index) => {
      const worker = createDetailedPerson({ robeColor: index >= 3 ? 0x48687c : 0x997454, scale: 1.13 });
      const tool = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.21), darkAdobeMat);
      tool.position.set(0, -0.14, 0.06);
      worker.armR.add(tool);
      worker.group.visible = false;
      scene.add(worker.group);
      return worker;
    });
    const people = new Map();
    const crowd = createResidentCrowd(scene, 300, camera);
    let roster = null;
    let performerCount = 0;
    let vendorCount = 0;
    let performerIds = [];
    let vendorIds = [];
    let porterIds = [];
    let artisanIds = [];
    const workplaces = {
      grower: ['granary'], trader: ['caravanserai', 'granary'], artisan: ['workshop', 'gallery'],
      scholar: ['archive'], musician: ['stage'], keeper: ['well', 'shrine', 'archive'], miller: ['mill'], mason: ['workshop'],
      child: ['park', 'archive']
    };

    let roadKey, commute;
    const syncPopulation = ({ citizens, lots, learning, economy, districts, day, project, reliefShelters=[] }) => {
      if (citizens === roster) return;
      roster = citizens;
      showTrails(worldRef.current?.paths ?? []);
      for (const { mesh, id } of marketCrafts) {
        mesh.visible = Boolean(economy?.crafts?.some((entry) => entry.id === id && entry.quantity > 0));
      }
      const adults = citizens.filter(({ role, outpost, intent, extractionJob, classLot }) => !extractionJob && classLot==null && (!intent || intent==='work') && outpost === undefined && role !== 'child' && role !== 'watch');
      const performers = adults.filter(({ role }) => role === 'musician');
      const extras = adults.filter(({ role }) => role === 'artisan' || role === 'keeper');
      const performersAndGuests = [...performers, ...extras].slice(0, 9);
      const vendors = adults.filter(({ role }) => role === 'trader').slice(0, marketVendors.length);
      performerCount = performersAndGuests.length;
      vendorCount = vendors.length;
      performerIds = performersAndGuests.map(({ id }) => id);
      vendorIds = vendors.map(({ id }) => id);
      porterIds = adults.filter(({ role, id }) => role === 'trader' && !vendorIds.includes(id))
        .slice(0, portWorkers.length).map(({ id }) => id);
      artisanIds = adults.filter(({ role, id }) => role === 'artisan' && !performerIds.includes(id)).slice(0, 3).map(({ id }) => id);
      const ids = new Set(citizens.filter(p=>!p.expedition).map(({ id }) => id));
      const households = new Map(citizens.map((person) => [person.id, person]));
      const projectLot = project?.pocket ? null : project?.lot;
      const destinations = lots.flatMap((lot, index) => {
        if (!lot || (lot.status !== 'ready' && index !== projectLot) || lot.kind === 'house' && index !== projectLot) return [];
        const site = plotAt(index, worldRef.current?.districts);
        const entrance = findEntrance(site.x, site.z, index);
        if (!entrance) return [];
        const distance = Math.hypot(entrance.streetX - site.x, entrance.streetZ - site.z);
        if (distance < 1.35) return [];
        const setback = (lot.kind === 'park' ? 0.2 : 1.35) / distance;
        return [{ ...entrance, index, kind: index === projectLot ? 'construction' : lot.kind, center: {
          x: THREE.MathUtils.lerp(site.x, entrance.streetX, setback),
          z: THREE.MathUtils.lerp(site.z, entrance.streetZ, setback)
        } }];
      });
      for (const well of worldRef.current.streetWells ?? []) {
        const entrance = findEntrance(well.x, well.z, well.host);
        destinations.push({...entrance, id:'well'+well.host, kind:well.status==='ready'?'well':'construction',
          center:{x:well.x,z:well.z+Math.sign(entrance.streetZ-well.z)*0.46}});
      }
      for (const group of worldRef.current.educationGroups ?? []) {
        const home=citizens.find(p=>p.home===group.index && p.outpost==null);
        const entrance=home && routeHomes.doors?.[-group.index-1];
        if (entrance) destinations.push({...entrance,index:group.index,kind:group.kind,center:{x:entrance.x,z:entrance.z}});
      }
      const topology = JSON.stringify([lots.length,districts,worldRef.current.cemetery?.grounds,worldRef.current.riverBridge?.opens<=day]);
      if (topology !== roadKey) {
        roadKey = topology;
        const curves = new Map(routeCurves.map(({curve},i) => [i,curve]));
        approachRoutes.flat().forEach((curve,i) => curves.set('trade'+i,curve));
        outpostModels.forEach(({curve},i) => curves.set(-1-i,curve));
        for (let i=0; i<(lots.length-LOTS.length)/PLOTS_PER_BLOCK; i++) {
          const block = districtBlock(i,districts);
          findEntrance(block.x, block.z, LOTS.length+i*PLOTS_PER_BLOCK);
          curves.set(routeCurves.length+i,districtRoutes.get(i));
          if (block.hallX!=null) curves.set('hall'+i,new THREE.LineCurve3(new THREE.Vector3(block.hallEntryX,0,block.z),new THREE.Vector3(block.hallX,0,block.hallZ)));
          if (block.linkX != null) curves.set('link'+i,new THREE.LineCurve3(
            new THREE.Vector3(block.entryX ?? block.x-3,0,block.z),new THREE.Vector3(block.linkX,0,block.linkZ)));
          else if (i && block.z > districtBlock(i-1,districts).z) curves.set('link'+i,new THREE.LineCurve3(
            new THREE.Vector3(block.x-3,0,block.z),new THREE.Vector3(block.x-3,0,districtBlock(i-1,districts).z)));
        }
        for (const ground of worldRef.current.cemetery?.grounds ?? []) curves.set('cemetery'+ground.id,new THREE.LineCurve3(new THREE.Vector3(ground.road.x,0,ground.road.z),new THREE.Vector3(ground.entry.x,0,ground.entry.z)));
        if (worldRef.current.riverBridge?.opens<=day) {
          const b=worldRef.current.riverBridge;
          curves.set('river-south',new THREE.LineCurve3(new THREE.Vector3(b.source.x,0,b.source.z),new THREE.Vector3(b.south.x,0,b.south.z)));
          curves.set('river-crossing',new THREE.LineCurve3(new THREE.Vector3(b.south.x,0,b.south.z),new THREE.Vector3(b.north.x,0,b.north.z)));
        }
        commute = streetNetwork(curves,(a,b) => (a.x < getCanalX(a.z)) === (b.x < getCanalX(b.z)));
      }


      for (const id of people.keys()) {
        if (!ids.has(id)) people.delete(id);
      }
      for (const person of citizens) {
        if(person.expedition)continue;
        const existing = people.get(person.id);
        const figure = existing?.plan.role === person.role ? existing.figure : crowd.figure({
          color: robeColors[person.id % robeColors.length],
          scale: person.role === 'child' ? 0.62 : 1.03,
          child: person.role === 'child', sex: person.sex
        });
        const plan = planRoutine(person);
        const shelter=reliefShelters.find(s=>s.index===person.home);
        const door = shelter ? findEntrance(shelter.x,shelter.z,shelter.venue) : person.outpost !== undefined ? outpostModels[person.outpost].doors[person.home]
          : person.home >= 0 ? developingCity.doorAt(person.home) : routeHomes.doors[-person.home - 1];
        if (door) {
          plan.route = door.route;
          plan.home = door.progress;
          plan.distance = Math.abs(plan.distance) * (door.progress < 0.5 ? 1 : -1);
        }
        const age = (day-person.born)/365;
        const practical = person.role === 'child' && age >= 14 && person.apprentice && day % 3 === 0;
        const classSite = person.classLot != null && destinations.find(s => s.index === person.classLot);
        const schoolDay = day % 7 !== 6;
        let choices = [];
        if (person.intent==='water' || person.intent==='food' || person.intent==='social' || person.intent==='culture') choices=destinations.filter(s=>({water:['well'],food:['granary'],social:['park','well'],culture:['stage','gallery']})[person.intent].includes(s.kind));
        else if (classSite && schoolDay && !practical) choices = [classSite];
        else if (person.intent==='research' || learning?.experiment?.researcherId === person.id) choices = destinations.filter(s => s.kind === 'archive');
        else if (practical) choices = destinations.filter(s => workplaces[person.trade]?.includes(s.kind));
        else if (person.role === 'grower' && person.journey?.work) choices = [person.journey.work];
        else if (person.role === 'mason' && project) choices = destinations.filter(s => s.kind === 'construction');
        else if (person.role !== 'child') choices = destinations.filter(s => workplaces[person.role]?.includes(s.kind));
        const helping=['care','funeral'].includes(person.intent) || Boolean(person.extractionJob) || person.classLot!=null;
        const performer = helping ? -1 : performerIds.indexOf(person.id), vendor = helping ? -1 : vendorIds.indexOf(person.id);
        const porter = helping ? -1 : porterIds.indexOf(person.id), artisan = helping ? -1 : artisanIds.indexOf(person.id);
        if (performer >= 0) {
          const band = Math.floor(performer/3);
          buskers[band].musicians[performer%3].dress(person.sex);
          choices = [{...musicSpots[band],kind:'performance'}];
        } else if (vendor >= 0) {
          const actor = marketVendors[vendor];
          actor.dress(person.sex);
          const stall = actor.group.getWorldPosition(new THREE.Vector3());
          choices = [{x:stall.x,z:stall.z,kind:'market'}];
        } else if (porter >= 0) {
          portWorkers[porter].person.dress(person.sex);
          choices = [{x:portBankX-3,z:PORT.berthZ,kind:'port'}];
        } else if (artisan >= 0) {
          constructionCrew[artisan].dress(person.sex);
          workshopCrew[artisan].dress(person.sex);
          const site = destinations.find(s => s.kind === (project ? 'construction' : 'workshop'));
          if (site) choices = [site];
        }
        if (worldRef.current?.councilHall?.opens<=day && worldRef.current.council.some(m=>m.personId===person.id) && person.intent==='work' && (day%7===0 || worldRef.current.councilDecision?.day===day)) {
          const hall=worldRef.current.councilHall;
          choices=[{kind:'council',x:hall.x,z:hall.z+2.3}];
        }
        const planned=person.journey?.work;
        if(planned && performer<0 && vendor<0 && porter<0 && artisan<0) {
          const actual=destinations.find(d=>(planned.index!=null && d.index===planned.index) || (d.id && d.id===planned.id));
          choices=[actual ?? planned];
        }
        const outing = !choices.length || ['social','culture'].includes(person.intent) || (person.role==='child' && !classSite && !practical);
        if (outing && !planned) choices = destinations.filter(s => s.kind === 'park');
        if (!choices.length) choices = [{...CONCERT_SQUARE, x:CONCERT_SQUARE.x+2.6, kind:'square'}];
        const origin = door ?? {...routeCurves[plan.route].curve.getPointAt(plan.home),route:plan.route,progress:plan.home};
        const byDistance = (s) => Math.hypot(origin.x-(s.center ?? s).x,origin.z-(s.center ?? s).z);
        choices = choices.slice().sort((a,b) => byDistance(a)-byDistance(b));
        const offset = person.id % Math.min(3,choices.length);
        let itinerary, destination;
        for (let i=0; i<choices.length && !itinerary; i++) {
          destination = choices[(offset+i)%choices.length];
          if (destination.kind === 'field') destination = {...destination,x:destination.x+(plan.seed-0.5)*5};
          itinerary = commute(origin,destination);
        }
        const via=(stop,from,to)=>{
          if(!stop) return null;
          const middle=destinations.find(s=>(stop.index!=null && s.index===stop.index) || (s.id && s.id===stop.id)) ?? stop;
          const first=commute(from,middle),second=commute({...middle,...middle.center},to);
          if(!first || !second) return null;
          const length=first.length+second.length,split=first.length/length;
          return {length,sample(f){return f<split?first.sample(f/split):second.sample((f-split)/(1-split));}};
        };
        const inbound=itinerary && via(person.journey?.evening,origin,destination);
        if(itinerary) itinerary=via(person.journey?.water,origin,destination) ?? itinerary;
        if (person.role === 'child' && age < 3) itinerary = null;
        const entrance = eventEntrances[plan.route];
        const slotAngle = entrance && Math.atan2(entrance.streetZ - CONCERT_SQUARE.z, entrance.streetX - CONCERT_SQUARE.x)
          + (plan.seed - 0.5) * 1.32;
        const radius = 2.05 + (person.id % 8) * 0.14;
        const eventSeat = entrance && {
          progress: entrance.progress, kind: 'concert',
          center: { x: CONCERT_SQUARE.x + Math.cos(slotAngle) * radius, z: CONCERT_SQUARE.z + Math.sin(slotAngle) * radius }
        };
        const adult = person.role === 'child' ? households.get(person.parent) : person;
        const spouse = households.get(adult?.partner);
        const family = adult && spouse && adult.home === spouse.home && person.home === adult.home
          && adult.outpost === spouse.outpost && adult.outpost === person.outpost ? Math.min(adult.id, spouse.id) : null;
        const trip = itinerary ? Math.min(0.24,Math.max(0.035,itinerary.length/300),(plan.ends-plan.starts)*0.55) : plan.trip;
        people.set(person.id, { plan, figure, door, destination, itinerary, inbound, tired:person.needs?.energy<30, trip, outing, infant:person.intent==='rest' || person.role==='child' && age<3, eventSeat, family, district: person.district, outpost: person.outpost });
      }
    };

    // Trade roads continue into the steppe, beyond the city and camera.
    const approachGeometries = [];
    function tradeRoad(route, taper = false) {
      const pointsOnRoad = route.getPoints(Math.ceil(route.getLength() / 0.65));
      const vertices = [];
      const indices = [];
      pointsOnRoad.forEach((point, index) => {
        const progress = index / (pointsOnRoad.length - 1);
        const tangent = route.getTangent(progress);
        const width = 0.68 * (taper ? 1 - 0.85 * smoothstep(0.9, 1, progress) : 1);
        for (const side of [-1, 1]) {
          const x = point.x + side * tangent.z * width;
          const z = point.z - side * tangent.x * width;
          vertices.push(x, getTerrainHeight(x, z) + 0.045, z);
        }
        const i = index * 2;
        if (index > 0) indices.push(i - 2, i, i - 1, i - 1, i, i + 1);
      });
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geometry.setIndex(indices);
      // Face the sky regardless of which bank the road begins on.
      const normal = tangentForRoad().y;
      if (normal < 0) {
        for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
        geometry.setIndex(indices);
      }
      function tangentForRoad() {
        const a = new THREE.Vector3().fromArray(vertices, 0);
        const b = new THREE.Vector3().fromArray(vertices, 6);
        const c = new THREE.Vector3().fromArray(vertices, 3);
        return b.sub(a).cross(c.sub(a));
      }
      geometry.computeVertexNormals();
      const road = new THREE.Mesh(geometry, footpathMat);
      road.receiveShadow = true;
      scene.add(road);
      approachGeometries.push(geometry);
      return route;
    }

    const distantRoads = [
      [[[-99, -25], [-158, -31], [-227, -24], [-319, -38]], [[108, -30], [169, -43], [233, -37], [319, -60]]],
      [[[104, 24], [164, 27], [242, 29], [319, 33]], [[-105, 27], [-169, 46], [-224, 57], [-319, 74]]]
    ];
    const [northTrade, southTrade] = tradeLinks.map(({ avenue }, index) => {
      const [entry, exit] = approachRoutes[index];
      const [west, east] = distantRoads[index];
      const start = entry.getPoint(0);
      const end = exit.getPoint(1);
      tradeRoad(tradeCurve([[start.x, start.z], ...west]), true);
      tradeRoad(tradeCurve([[end.x, end.z], ...east]), true);
      const route = new THREE.CurvePath();
      route.add(tradeRoad(entry));
      route.add(routeCurves[avenue].curve);
      route.add(tradeRoad(exit));
      return route;
    });
    const restingLot = LOTS.findIndex(({ reserved }) => reserved === 'caravanserai');
    const restingSite = LOTS[restingLot];
    let closestRest = { distance: Infinity, progress: 0 };
    for (let index = 0; index <= 200; index++) {
      const progress = index / 200;
      const point = southTrade.getPoint(progress);
      const distance = Math.hypot(restingSite.x - point.x, restingSite.z - point.z);
      if (distance < closestRest.distance) closestRest = { distance, progress };
    }
    const caravans = [
      { curve: northTrade, start: 0.06, duration: 0.71, direction: 1, count: 6 },
      { curve: southTrade, start: 0.18, duration: 0.70, direction: 1, count: 5 },
      { curve: northTrade, start: 0.29, duration: 0.63, direction: -1, count: 4 }
    ].map((trip, groupIndex) => ({
      ...trip,
      units: Array.from({ length: trip.count }, (_, index) => {
        const unit = createCamel(0.45, index === 0, index * 1.1 + groupIndex * 2);
        unit.group.visible = false;
        scene.add(unit.group);
        return unit;
      })
    }));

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
              { x: -16.7, z: -5.1, rot: 0.4 },
              { x: 3.4, z: -5.4, rot: -0.6 },
              { x: 1.6, z: 5.2, rot: 1.1 },
              { x: -2.2, z: 5.6, rot: 0.2 }
            ].forEach((pos) => {
              const cart = instantiateGlb(cartAsset);
              cart.position.set(pos.x, getTerrainHeight(pos.x, pos.z) + 0.02, pos.z);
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

    // 13b. Realistic Drifting Low Mist over Volga & Valley
    const mistCount = 55;
    const mistPositions = new Float32Array(mistCount * 3);
    for (let i = 0; i < mistCount; i++) {
      const mz = (Math.random() - 0.5) * 70;
      mistPositions[i * 3] = getCanalX(mz) + (Math.random() - 0.5) * 28;
      mistPositions[i * 3 + 1] = 0.6 + Math.random() * 1.4;
      mistPositions[i * 3 + 2] = mz;
    }
    const mistGeo = new THREE.BufferGeometry();
    mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPositions, 3));
    const mistMat = new THREE.PointsMaterial({
      size: 7.5,
      map: particleTexture,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      color: 0xe2ddd5
    });
    const mistPoints = new THREE.Points(mistGeo, mistMat);
    scene.add(mistPoints);

    // 14. Render & Animation Loop with Continuous 4-Phase Cycle (Dawn -> Day -> Dusk -> Night)
    const phaseKeyframes = [
      {
        t: 0.0,
        name: 'dawn',
        fog: new THREE.Color(0xc9b2a2),
        sun: new THREE.Color(0xffd6b8),
        sunInt: 2.0,
        hemiSky: new THREE.Color(0xdbe4f0),
        hemiGround: new THREE.Color(0x826d5c),
        hemiInt: 1.05,
        nightMix: 0.12,
        fogDens: 0.0105,
        mistOp: 0.2
      },
      {
        t: 0.28,
        name: 'day',
        fog: new THREE.Color(0xb8c0c8),
        sun: new THREE.Color(0xfff5e4),
        sunInt: 2.45,
        hemiSky: new THREE.Color(0xdce9f7),
        hemiGround: new THREE.Color(0x8a7866),
        hemiInt: 1.15,
        nightMix: 0.0,
        fogDens: 0.007,
        mistOp: 0.08
      },
      {
        t: 0.58,
        name: 'dusk',
        fog: new THREE.Color(0xb5896b),
        sun: new THREE.Color(0xffb878),
        sunInt: 2.15,
        hemiSky: new THREE.Color(0xc8b2c4),
        hemiGround: new THREE.Color(0x755a49),
        hemiInt: 1.0,
        nightMix: 0.3,
        fogDens: 0.0095,
        mistOp: 0.14
      },
      {
        t: 0.82,
        name: 'night',
        fog: new THREE.Color(0x0b1222),
        sun: new THREE.Color(0x7c9ad1),
        sunInt: 0.85,
        hemiSky: new THREE.Color(0x32466e),
        hemiGround: new THREE.Color(0x1b2130),
        hemiInt: 0.62,
        nightMix: 1.0,
        fogDens: 0.012,
        mistOp: 0.08
      }
    ];

    let animId = null;
    const clock = new THREE.Clock();
    const projVec = new THREE.Vector3();

    const samplePhase = (tVal) => {
      const t = ((tVal % 1) + 1) % 1;
      let a = phaseKeyframes[phaseKeyframes.length - 1];
      let b = phaseKeyframes[0];
      for (let i = 0; i < phaseKeyframes.length; i++) {
        const curr = phaseKeyframes[i];
        const next = phaseKeyframes[(i + 1) % phaseKeyframes.length];
        const nextT = i === phaseKeyframes.length - 1 ? 1.0 : next.t;
        if (t >= curr.t && t <= nextT) {
          a = curr;
          b = next;
          const span = Math.max(0.001, nextT - curr.t);
          const alpha = (t - curr.t) / span;
          return { a, b, alpha, t };
        }
      }
      return { a, b, alpha: 0, t };
    };

    let frames = 0;
    let lastFrameAt = -Infinity;
    renderer.shadowMap.autoUpdate = !compactQuality;
    const animate = (frameAt) => {
      if (compactQuality && frameAt - lastFrameAt < 32) {
        animId = requestAnimationFrame(animate);
        return;
      }
      lastFrameAt = frameAt;
      frames++;
      if (compactQuality && frames % 3 === 1) renderer.shadowMap.needsUpdate = true;
      const frameSeconds = clock.getDelta();
      const dt = Math.min(frameSeconds, 0.05);
      const elapsed = clock.elapsedTime;
      for (let m = 0; m < glbMixers.length; m++) {
        glbMixers[m].update(dt);
      }

      const world = worldRef.current;
      if (world && world !== boundedWorld) {
        boundedWorld = world;
        const positions = (world.cemetery?.grounds ?? []).map(g=>({x:g.x,z:g.z}));
        positions.push(...(world.exploration?.features??[]),...(world.economy?.extraction?.deposits??[]));
        if(world.exploration?.active)positions.push(world.exploration.active.target);
        positions.push(...world.lots.flatMap((lot, index) => lot ? [plotAt(index, worldRef.current?.districts)] : []));
        for (const { site } of world.economy?.outposts ?? []) positions.push(OUTPOSTS[site]);
        for (const farm of world.economy?.farms ?? []) {
          const {site,move,fields}=farm;
          const { x, z } = OUTPOSTS[site];
          positions.push({ x: x + Math.sign(x) * 6.4, z: z - 2 });
          positions.push(pastureAt(site,move),...Array.from({length:fields??1},(_,i)=>farmFieldAt(farm,i)));
        }
        panBounds.minX = -30;
        panBounds.maxX = 34;
        panBounds.minZ = -34;
        panBounds.maxZ = 31;
        for (const { x, z } of positions) {
          panBounds.minX = Math.min(panBounds.minX, x - 9);
          panBounds.maxX = Math.max(panBounds.maxX, x + 9);
          panBounds.minZ = Math.min(panBounds.minZ, z - 9);
          panBounds.maxZ = Math.max(panBounds.maxZ, z + 9);
        }
      }
      const dayTime = world ? Math.max(0, (estimateCityTime(world) - world.epoch) / DAY_MS) : 0;
      const t = dayTime % 1;
      const { a, b, alpha } = samplePhase(t - 0.21);
      const nightMix = THREE.MathUtils.lerp(a.nightMix, b.nightMix, alpha);
      if (world) {
        const signature=JSON.stringify((world.exploration?.features??[]).map(f=>f.id));
        if(signature!==waterSignature){
          waterSignature=signature;
          for(let i=0;i<gPos.count;i++){const x=gPos.getX(i),z=gPos.getZ(i);gPos.setY(i,surveyedHeight(x,z,duneHeight(x,z),world.exploration?.features,duneHeight));}
          gPos.needsUpdate=true;groundGeo.computeVertexNormals();
        }
        explorationModel.update(world.exploration?.features,world.exploration?.active);
        explorationModel.animate(world.day,t,elapsed,world.exploration?.active);
        resourceModel.update(world.economy?.extraction?.deposits);
        const bridge=world.riverBridge;
        if (bridge && !riverBridgeModel) {
          riverBridgeModel=createStoneBridge(bridge.x,bridge.z,Math.PI/2,stoneMat,darkAdobeMat,emberMat);
          riverBridgeModel.scale.x=1.48;
          scene.add(riverBridgeModel);
          riverBridgeModel.updateMatrixWorld(true);
          const points=[];
          for(let i=0;i<=24;i++) {
            const t=i/24,x=bridge.source.x+(bridge.south.x-bridge.source.x)*t,z=bridge.source.z+(bridge.south.z-bridge.source.z)*t;
            points.push(new THREE.Vector3(x,getTerrainHeight(x,z)+.07,z));
          }
          riverBridgeRoad=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),24,.4,4,false),adobeMat);
          scene.add(riverBridgeRoad);
        }
        if (bridge && riverBridgeModel) {
          const progress=Math.min(1,Math.max(0,(dayTime-bridge.starts)/(bridge.opens-bridge.starts)));
          riverBridgeModel.children.forEach((piece,i)=>{piece.visible=i<=progress*riverBridgeModel.children.length;});
          if (world.day>=bridge.opens && !bridgeDecks.includes(riverBridgeModel.children[0])) bridgeDecks.push(...riverBridgeModel.children.slice(0,3));
        }
        cemeteryModel.update(world.cemetery);
        const hall=world.councilHall;
        councilHall.visible=Boolean(hall);
        if (hall) {
          councilHall.position.set(hall.x,getTerrainHeight(hall.x,hall.z),hall.z);
          const progress=Math.max(0,Math.min(1,(dayTime-hall.starts)/(hall.opens-hall.starts)));
          councilHall.children.forEach((part,i)=>{part.visible=i<=progress*councilHall.children.length;});
        }
        developingCity.update(world.lots, world.project, dayTime, world.districts, world.streetWells);
        syncPopulation(world);
        cemeteryModel.animate(world.cemetery,dayTime,commute);
      }

      // Arc sun / moon smoothly across the sky
      const sunAngle = t * Math.PI * 2;
      const sx = Math.cos(sunAngle) * 38;
      const sy = Math.max(9, Math.sin(sunAngle) * 32 + 16);
      const sz = -18 + Math.sin(sunAngle * 0.5) * 6;
      sunLight.position.set(sx, sy, sz);
      sunDisc.position.copy(sunLight.position).normalize().multiplyScalar(170);
      sunHalo.position.copy(sunDisc.position);
      volgaShaderMat.uniforms.uSunDir.value.copy(sunLight.position).normalize();

      const zenithDay = new THREE.Color(0x2d3b4e);
      const zenithDusk = new THREE.Color(0x3a2a38);
      const zenithNight = new THREE.Color(0x040712);
      const targetZenith = nightMix > 0.45
        ? zenithDusk.clone().lerp(zenithNight, (nightMix - 0.45) / 0.55)
        : zenithDay.clone().lerp(zenithDusk, nightMix / 0.45);

      sunDiscMat.color.setHex(nightMix > 0.55 ? 0xdbe8ff : 0xfff0c8);
      sunHaloMat.color.setHex(nightMix > 0.55 ? 0x6f8ec9 : 0xffc67d);
      sunHaloMat.opacity = THREE.MathUtils.lerp(0.68, 0.42, nightMix);
      scene.environmentIntensity = THREE.MathUtils.lerp(0.72, 0.25, nightMix);
      if (bloomPass) bloomPass.strength = THREE.MathUtils.lerp(0.24, 0.52, nightMix);

      volgaShaderMat.uniforms.uTime.value = elapsed;
      volgaShaderMat.uniforms.uNightMix.value = nightMix;
      if (cinematicPass) {
        cinematicPass.uniforms.uTime.value = elapsed;
        cinematicPass.uniforms.uNightMix.value = nightMix;
      }

      scene.background.copy(a.fog).lerp(b.fog, alpha);
      scene.fog.color.copy(scene.background);
      const narrowView = 1 - smoothstep(0.70, 1.06, camera.aspect);
      const fogScale = THREE.MathUtils.lerp(0.60, 0.42, narrowView);
      scene.fog.density = THREE.MathUtils.lerp(a.fogDens, b.fogDens, alpha) * fogScale;
      volgaShaderMat.uniforms.uFogColor.value.copy(scene.fog.color);
      volgaShaderMat.uniforms.uFogDensity.value = scene.fog.density;
      skyMat.uniforms.uHorizonColor.value.copy(scene.fog.color);
      skyMat.uniforms.uZenithColor.value.copy(targetZenith);
      mistMat.opacity = THREE.MathUtils.lerp(a.mistOp, b.mistOp, alpha) * (0.12 - narrowView * 0.07);

      // Drift low river mist gently
      const mPos = mistGeo.attributes.position.array;
      for (let i = 0; i < mistCount; i++) {
        mPos[i * 3 + 2] += dt * 0.45;
        if (mPos[i * 3 + 2] > 35) mPos[i * 3 + 2] = -35;
      }
      mistGeo.attributes.position.needsUpdate = true;
      sunLight.color.copy(a.sun).lerp(b.sun, alpha);
      sunLight.intensity = THREE.MathUtils.lerp(a.sunInt, b.sunInt, alpha);
      hemiLight.color.copy(a.hemiSky).lerp(b.hemiSky, alpha);
      hemiLight.groundColor.copy(a.hemiGround).lerp(b.hemiGround, alpha);
      hemiLight.intensity = THREE.MathUtils.lerp(a.hemiInt, b.hemiInt, alpha);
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

      const call = world?.portCall;
      const delivery = world?.economy?.delivery;
      const craftShipment = world?.economy?.craftShipment;
      const craftDeparting = craftShipment?.day === Math.floor(dayTime) && craftShipment.via === 'river';
      const harborDelivery = delivery?.day === Math.floor(dayTime) && delivery.via === 'river';
      const loadingExport = craftDeparting || (call?.kind === 'export' && call.via !== 'land');
      const portHandlesCargo = craftDeparting || harborDelivery || (call?.kind !== 'service' && call?.via !== 'land');
      const scheduled = call?.day === Math.floor(dayTime);
      const moored = scheduled && t >= PORT.docked && t <= PORT.departure;
      const docking = scheduled && t >= PORT.arrival && t <= PORT.clear;
      function atPost(id) {
        const worker = people.get(id);
        return worker && t >= worker.plan.starts + worker.trip && t <= worker.plan.ends;
      }

      portWorkers.forEach(({ person, load }, index) => {
        const working = moored && portHandlesCargo && atPost(porterIds[index]);
        person.group.visible = working;
        if (!working) return;
        const cycle = ((t - PORT.docked) * 17 + index / 3) % 1;
        const across = 1 - Math.abs(cycle * 2 - 1);
        person.group.position.set(-2.02 + across * 2.2, 0.245, -1.0 + index * 0.68);
        const movingToWater = cycle < 0.5;
        person.group.rotation.y = movingToWater ? Math.PI / 2 : -Math.PI / 2;
        const step = Math.sin(elapsed * 10 + index) * 0.33;
        person.legL.rotation.x = step;
        person.legR.rotation.x = -step;
        person.armL.rotation.x = person.armR.rotation.x = -1.05;
        load.visible = loadingExport ? movingToWater : !movingToWater;
      });

      const workshopIndex = world?.lots.findIndex((lot) => lot?.kind === 'workshop' && lot.status === 'ready') ?? -1;
      if (workshopIndex !== activeWorkshopLot) {
        activeWorkshopLot = workshopIndex;
        if (workshopIndex >= 0) {
          const { x, z } = plotAt(workshopIndex, worldRef.current?.districts);
          workshopTools.position.set(x, streetHeight(x, z), z + 1.95);
        }
      }
      const job = world?.project;
      const site = job?.pocket ? world.streetWells.find(w=>w.host===job.lot) : job ? plotAt(job.lot, world.districts) : null;
      const workHours = Boolean(site && t >= 0.26 && t < 0.72);
      const localBuilders = workHours ? artisanIds.length : 0;
      constructionCrew.forEach((worker, index) => {
        worker.group.visible = workHours && (index < localBuilders && atPost(artisanIds[index]) || (index >= 3 && index - 3 < (job.specialists ?? 0)));
        if (!worker.group.visible) return;
        const angle = index * Math.PI * 0.4 + 0.28;
        const x = site.x + Math.cos(angle) * 1.82;
        const z = site.z + Math.sin(angle) * 1.56;
        worker.group.position.set(x, streetHeight(x, z) + 0.015, z);
        worker.group.rotation.y = Math.atan2(site.x - x, site.z - z);
        worker.armL.rotation.x = -0.83;
        worker.armR.rotation.x = -0.95 + Math.sin(elapsed * (6.3 + index * 0.24) + index) * 0.56;
        worker.group.rotation.x = 0.07;
      });

      const mentorOnDuty = Boolean(world?.mentor && world.mentor.ends > Math.floor(dayTime));
      workshopTools.visible = workshopIndex >= 0 && t > 0.25 && t < 0.68
        && ((!workHours && artisanIds.length > 0) || mentorOnDuty);
      if (workshopTools.visible) workshopCrew.forEach((figure, index) => {
        figure.group.visible = index === 3 ? mentorOnDuty : !workHours && atPost(artisanIds[index]);
        figure.armL.rotation.x = -1.12;
        figure.armR.rotation.x = -1.05 + Math.sin(elapsed * (5.4 + index * 0.82) + index) * 0.54;
        figure.group.rotation.x = 0.09 + Math.sin(elapsed * 2.3 + index) * 0.04;
      });

      cargoBoat.visible = docking;
      if (docking) {
        const movingIn = t < PORT.docked;
        const movingOut = t > PORT.departure;
        const leg = movingIn ? smoothstep(PORT.arrival, PORT.docked, t) : smoothstep(PORT.departure, PORT.clear, t);
        const z = movingIn ? THREE.MathUtils.lerp(-108, PORT.berthZ, leg)
          : movingOut ? THREE.MathUtils.lerp(PORT.berthZ, 115, leg) : PORT.berthZ;
        const channelX = (at) => getCanalX(at) + (portBoatX - getCanalX(PORT.berthZ))
          * (1 - smoothstep(0, 5, Math.abs(at - PORT.berthZ)));
        const x = channelX(z);
        const yaw = Math.atan2(channelX(z + 0.14) - channelX(z - 0.14), 0.28);
        cargoBoat.position.set(x, 0.067 + Math.sin(elapsed * 2) * 0.012, z);
        cargoBoat.rotation.set(0, yaw, Math.sin(elapsed * 1.8) * 0.022);
        wake[0].set(x, z, moored ? 0 : Math.sin(yaw), moored ? 0 : Math.cos(yaw));
      } else {
        wake[0].set(0, 0, 0, 0);
      }

      const day = Math.floor(dayTime);
      const festival = world?.economy?.festival;
      const decorated = Boolean(festival && day >= festival.start && day < festival.end);
      const celebrating = decorated && ((day === festival.celebration - 1 && t >= FESTIVAL_NIGHT.opens)
        || (day === festival.celebration && t < FESTIVAL_NIGHT.closes));
      fireworks.visible = celebrating;
      if (celebrating) {
        const clock = dayTime * 24;
        const burst = Math.floor(clock);
        const age = clock - burst;
        fireworks.position.set(1 + Math.sin(burst * 7) * 8, 5 + Math.cos(burst * 3), -3);
        fireworks.material.color.setHSL((burst * 0.618) % 1, 0.86, 0.68);
        fireworks.material.opacity = Math.sin(Math.PI * age) * (1 - age);
        for (let i = 0; i < 64; i++) {
          const h = (i + 0.5) / 32 - 1;
          const radius = Math.sqrt(1 - h * h) * age * 3.4;
          sparks[i * 3] = Math.cos(i * 2.4) * radius;
          sparks[i * 3 + 1] = h * age * 3.4 - age * age * 1.4;
          sparks[i * 3 + 2] = Math.sin(i * 2.4) * radius;
        }
        sparkGeometry.attributes.position.needsUpdate = true;
      }
      const scheduledConcert = world?.economy?.concert;
      const concert = scheduledConcert?.day === day ? scheduledConcert : null;
      const holidayConcert = decorated && (day === festival.celebration - 1 && t >= 0.63 || day === festival.celebration && t < 0.30)
        ? { day: festival.celebration - 1, opens: FESTIVAL_NIGHT.opens, closes: 1 + FESTIVAL_NIGHT.closes } : null;
      const event = holidayConcert ?? concert;
      const onStage = concert && t >= concert.opens && t < concert.closes;
      buskers.forEach(({ ensemble, lanterns, musicians }, index) => {
        const atFestival = (celebrating || onStage) && index === 0;
        const { x, z, angle } = musicSpots[index];
        ensemble.position.set(atFestival ? 1.2 : x, atFestival ? 0.09 : index === 0 ? 0.13 : 0.045,
          atFestival ? -4.62 : z);
        ensemble.rotation.y = atFestival ? 0 : angle;
        const startTime = 0.24 + index * 0.028;
        const endTime = 0.69 - index * 0.025;
        const playing = atFestival || t >= startTime && t <= endTime;
        lanterns.visible = playing || nightMix > 0.48;
        const beat = elapsed * (7.2 + index * 0.8);
        musicians.forEach((musician, slot) => {
          const delay = slot * 0.009;
          const leaving = t > endTime;
          const entrance = atFestival ? 1 : THREE.MathUtils.clamp(Math.min(
            (t - startTime + 0.048 - delay) / (0.048 - delay),
            (endTime + 0.048 + delay - t) / (0.048 + delay)
          ), 0, 1);
          musician.group.visible = entrance > 0 && (atFestival && concert?.guest || index * 3 + slot < performerCount && (atFestival || atPost(performerIds[index*3+slot])));
          if (!musician.group.visible) return;
          const { seat } = musician;
          const step = playing ? 0 : Math.sin(elapsed * 8 + slot) * 0.44;
          const across = smoothstep(0.36, 1, entrance);
          musician.group.position.set(seat.x * across, 0.025 + Math.abs(step) * 0.028,
            THREE.MathUtils.lerp(-1.78, seat.z, entrance));
          musician.group.rotation.y = playing ? seat.turn : Math.atan2(seat.x, seat.z + 1.78) + (leaving ? Math.PI : 0);
          musician.legL.rotation.x = step;
          musician.legR.rotation.x = -step;
          if (!playing) {
            musician.armL.rotation.set(-step, 0, 0);
            musician.armR.rotation.set(step, 0, 0);
            musician.group.rotation.z = 0;
            return;
          }
          const stroke = Math.sin(beat);
          if (musician.instrument === 'lute') {
            musician.armL.rotation.set(-1.15, 0, 0.26);
            musician.armR.rotation.set(-0.94 + stroke * 0.22, 0, -0.34);
          } else if (musician.instrument === 'drum') {
            musician.armL.rotation.set(-0.94 + stroke * 0.43, 0, 0.22);
            musician.armR.rotation.set(-0.94 - stroke * 0.43, 0, -0.22);
          } else {
            musician.armL.rotation.set(-1.84, 0, 0.29);
            musician.armR.rotation.set(-1.95 + stroke * 0.045, 0, -0.23);
          }
          musician.group.rotation.z = Math.sin(beat * 0.24) * 0.055;
        });
      });

      marketVendors.forEach((vendor, index) => {
        const start = 0.17 + index * 0.023;
        const close = 0.66 - index * 0.012;
        const arrival = Math.min(smoothstep(start, start + 0.035, t), 1 - smoothstep(close, close + 0.036, t));
        vendor.group.visible = index < vendorCount && arrival > 0 && atPost(vendorIds[index]);
        if (!vendor.group.visible) return;
        vendor.group.position.z = THREE.MathUtils.lerp(-0.52, -0.22, arrival);
        const walking = arrival < 0.99;
        const step = walking ? Math.sin(elapsed * 10 + index) * 0.34 : 0;
        vendor.legL.rotation.x = step;
        vendor.legR.rotation.x = -step;
        const gesture = Math.pow(Math.max(0, Math.sin(elapsed * 0.63 + index * 1.7)), 4);
        vendor.armR.rotation.x = -0.22 - gesture * 0.65;
        vendor.armL.rotation.x = -0.1 + Math.sin(elapsed * 0.9 + index) * 0.04;
        vendor.group.rotation.y = Math.sin(elapsed * 0.53 + index * 1.1) * 0.20;
      });

      crowd.beginFrame();
      festivalLights.visible = decorated || Boolean(onStage);
      festivalGarlands.visible = decorated && festival.cost > 0;
      const meeting = world?.economy?.meeting;
      const meetingSite = meeting?.day === day && t >= 0.61 && t < 0.72 ? plotAt(meeting.lot, worldRef.current?.districts) : null;
      const outposts = world?.economy?.outposts;
      if (outposts !== shownOutposts) {
        shownOutposts = outposts;
        outpostModels.forEach(({ site, houses }, index) => {
          const saved = outposts?.find(({ site: id }) => id === index);
          site.visible = Boolean(saved);
          houses.forEach((house, slot) => { house.visible = slot < (saved?.homes ?? 0); });
        });
      }
      const farms = world?.economy?.farms;
      if (day !== farmDay || farms !== shownFarms) {
        farmDay = day;
        shownFarms = farms;
        farmModels.forEach(({ update }, site) => update(farms?.find((farm) => farm.site === site), day));
      }
      const herdFrame = Math.floor(dayTime * 60 * (compactQuality ? 12 : 20));
      if (herdFrame !== lastHerdFrame) {
        lastHerdFrame = herdFrame;
        for (const farmModel of farmModels) farmModel.animateHerd(dayTime * 60);
      }
      for (const [id, { plan, figure, door, destination, itinerary, inbound, tired, outing, infant, eventSeat, family, district, outpost }] of people) {
        if (infant) continue;
        const escort=cemeteryModel.escort(id,dayTime);
        if (escort) {
          figure.hoe.visible=false;figure.group.rotation.x=0;
          figure.group.position.set(escort.x,streetHeight(escort.x,escort.z)+.035,escort.z);
          figure.group.rotation.y=escort.heading;
          figure.armL.rotation.x=figure.armR.rotation.x=-.7;
          figure.legL.rotation.x=Math.sin(elapsed*4+id)*.25;
          figure.legR.rotation.x=-figure.legL.rotation.x;
          crowd.add(figure);continue;
        }
        figure.hoe.visible=false;
        figure.group.rotation.x=0;
        if (performerIds.includes(id) && buskers.some(({ musicians }, index) =>
          musicians[performerIds.indexOf(id) - index * 3]?.group.visible)) continue;
        if (vendorIds.includes(id) && marketVendors[vendorIds.indexOf(id)]?.group.visible) continue;
        const porter = porterIds.indexOf(id), artisan = artisanIds.indexOf(id);
        if (porter >= 0 && portWorkers[porter].person.group.visible || artisan >= 0 && (constructionCrew[artisan].group.visible || workshopTools.visible && workshopCrew[artisan].group.visible)) continue;
        const visitingConcert = holidayConcert || (concert && outpost === undefined
          && eventSeat && !['watch', 'musician'].includes(plan.role) && ((id * 19 + concert.day) % 9 < 4));
        const attending = !visitingConcert && outpost === undefined && id % 5 === 0 && meetingSite && meeting.district === district;
        if (attending) {
          const angle = id * 2.399963 + Math.sin(elapsed * 0.7 + id) * 0.08;
          const radius = 2.3 + (id % 7) * 0.11;
          const x = (celebrating ? 1.2 : meetingSite.x) + Math.cos(angle) * radius;
          const z = (celebrating ? -1.2 : meetingSite.z) + Math.sin(angle) * radius;
          figure.group.position.set(x, streetHeight(x, z) + 0.02, z);
          figure.group.rotation.y = -angle - Math.PI / 2;
          figure.armR.rotation.x = -0.3 + Math.sin(elapsed * 2 + id) * 0.25;
          figure.armL.rotation.x = figure.legL.rotation.x = figure.legR.rotation.x = 0;
          crowd.add(figure);
          continue;
        }
        const familyDay = !event && family && (day + family) % 5 === 0 && !plan.nightWatch;
        const ordinary = !holidayConcert && !visitingConcert && !(familyDay && t >= 0.72);
        if (ordinary && itinerary && !plan.nightWatch) {
          const start = plan.starts, end = familyDay ? Math.min(plan.ends,0.52) : plan.ends;
          const trip = Math.min(0.24,Math.max(0.035,itinerary.length/(tired?195:300)), (end-start)*0.55);
          if (t <= start || t >= end+trip) continue;
          const returning = t > end;
          const atWork = t >= start+trip && !returning;
          let progress = returning ? 1-(t-end)/trip : Math.min(1,(t-start)/trip);
          const strolling = outing || plan.role === 'watch';
          if (atWork && strolling) progress = 1-0.55*(1-Math.cos((t-start-trip)/(end-start-trip)*Math.PI*4))*0.5;
          if (atWork && !strolling && !['field','well','construction','park','cemetery','care','extraction'].includes(destination.kind)) continue;
          const pos = (returning && inbound ? inbound : itinerary).sample(progress);
          const working = atWork && !strolling;
          const beat = elapsed*6+id;
          const farming = working && destination.kind==='field';
          const digging=working && destination.kind==='extraction';
          const step = !working || farming ? Math.sin(beat)*0.5 : 0;
          const lane = pos.onStreet ? Math.sign(plan.lane || 1)*0.95 : plan.lane*Math.sin(Math.PI*progress);
          let x = pos.x+Math.cos(pos.heading)*lane, z = pos.z-Math.sin(pos.heading)*lane;
          let fieldHeading=0;
          if (farming) {
            const phase=(t-start-trip)/(end-start-trip);
            const pass=phase*(2+(id%3))*Math.PI*2;
            const reach=(1-Math.cos(pass))/2;
            x += Math.sin(pass)*0.22;
            z -= reach*4.75;
            fieldHeading=Math.sin(pass)>=0?Math.PI:0;
          }
          if (digging) {x+=(id%3-1)*.65;z+=(Math.floor(id/3)%3-1)*.6;}
          figure.hoe.visible=farming || digging;
          figure.group.rotation.x=farming ? 0.3+0.25*Math.sin(beat*0.7) : 0;
          figure.group.position.set(x,streetHeight(x,z)+0.04-(1-Math.cos(step))*0.18*figure.group.scale.y,z);
          const backwards = returning || (atWork && strolling && Math.sin((t-start-trip)/(end-start-trip)*Math.PI*4)>0);
          figure.group.rotation.y = farming ? fieldHeading : pos.heading + (backwards ? Math.PI : 0);
          figure.legL.rotation.x = step;
          figure.legR.rotation.x = -step;
          figure.armL.rotation.x = working ? -0.65 : -step*0.8;
          figure.armR.rotation.x = working ? -0.8+Math.sin(beat)*0.4 : step*0.8;
          crowd.add(figure);
          continue;
        }
        const target = holidayConcert ? null : visitingConcert ? eventSeat : null;
        const schedule = holidayConcert ? { ...concertRoutine(plan, event), starts: 0.65 + plan.seed * 0.025, trip: 0.09, nightWatch: false, stroll: true }
          : visitingConcert ? concertRoutine(plan, event) : familyDay ? familyRoutine(plan, family, t) : { ...plan, stroll:true };
        const tripPlan = target ? { ...schedule, destination: target.progress } : schedule;
        const routine = activeRoutine(tripPlan, t, day, world?.shortage);
        if (!routine) continue;
        const curve = plan.route < 0 ? outpostModels[outpost].curve
          : routeCurves[plan.route]?.curve ?? districtRoutes.get(plan.route - routeCurves.length);
        const position = curve.getPointAt(routine.progress);
        const tangent = curve.getTangentAt(routine.progress);
        const stride = Math.sin(elapsed * 7.1 + id);
        const step = routine.moving ? stride * 0.55 : 0;
        const streetX = position.x + tangent.z * plan.lane;
        const streetZ = position.z - tangent.x * plan.lane;
        const doorway = door && routine.doorway < 1;
        let x = doorway ? THREE.MathUtils.lerp(door.x, streetX, routine.doorway) : streetX;
        let z = doorway ? THREE.MathUtils.lerp(door.z, streetZ, routine.doorway) : streetZ;
        if (target && routine.branch > 0) {
          const approach = target.kind === 'park' ? routine.branch * (0.74 + Math.sin(elapsed * 0.42 + id) * 0.16) : routine.branch;
          x = THREE.MathUtils.lerp(streetX, target.center.x, approach);
          z = THREE.MathUtils.lerp(streetZ, target.center.z, approach);
        }
        const fountainDistance = Math.hypot(x - 1.2, z + 1.2);
        if (fountainDistance < 1.82) {
          const angle = fountainDistance > 0.001 ? Math.atan2(z + 1.2, x - 1.2) : 0;
          x = 1.2 + Math.cos(angle) * 1.82;
          z = -1.2 + Math.sin(angle) * 1.82;
        }
        const ritual = cityMap.dragon;
        const ritualDistance = Math.hypot(x - ritual.x, z - ritual.z);
        if (ritualDistance < 3.14) {
          const angle = ritualDistance > 0.001 ? Math.atan2(z - ritual.z, x - ritual.x) : 0;
          x = ritual.x + Math.cos(angle) * 3.14;
          z = ritual.z + Math.sin(angle) * 3.14;
        }
        const returning = routine.returning;
        const heading = doorway
          ? Math.atan2(streetX - door.x, streetZ - door.z) + (returning ? Math.PI : 0)
          : Math.atan2(tangent.x, tangent.z) + (routine.forward ? 0 : Math.PI);
        const soleRise = (1 - Math.cos(step)) * 0.18 * figure.group.scale.y;
        figure.group.position.set(x, streetHeight(x, z) + (plan.route >= routeCurves.length ? 0.07 : 0.036) - soleRise, z);
        figure.group.rotation.y = heading
          + (routine.moving ? 0 : Math.sin(elapsed * 0.8 + id) * 0.35);
        figure.legL.rotation.x = step;
        figure.legR.rotation.x = -step;
        figure.armL.rotation.x = routine.moving ? -step * 0.8 : -0.18 + stride * 0.03;
        figure.armR.rotation.x = routine.moving ? step * 0.8 : -0.25 + Math.sin(elapsed * 1.8 + id) * 0.15;
        crowd.add(figure);
      }
      crowd.endFrame();

      // Each camel follows the same road from beyond one horizon to the other.
      caravans.forEach(({ units, curve, start, duration, direction }) => {
        units.forEach((unit, index) => {
          const travel = (t - start - index * 0.009) / duration;
          unit.group.visible = travel >= 0 && travel <= 1;
          if (!unit.group.visible) return;
          let routeProgress = travel;
          let restAmount = 0;
          let waiting = false;
          if (curve === southTrade && world?.lots[restingLot]?.status === 'ready') {
            const dwell = 0.18;
            const stop = closestRest.progress;
            const restStart = stop * (1 - dwell);
            const restEnd = restStart + dwell;
            const phase = (travel - restStart) / dwell;
            if (travel < restStart) routeProgress = travel / (1 - dwell);
            else if (travel > restEnd) routeProgress = (travel - dwell) / (1 - dwell);
            else routeProgress = stop;
            restAmount = smoothstep(-0.09, 0.25, phase) * (1 - smoothstep(0.76, 1.09, phase));
            waiting = phase > 0.25 && phase < 0.76;
          }
          const u = direction === 1 ? routeProgress : 1 - routeProgress;
          const pos = curve.getPoint(u);
          pos.x = THREE.MathUtils.lerp(pos.x, restingSite.x + (index % 3 - 1) * 0.83, restAmount);
          pos.z = THREE.MathUtils.lerp(pos.z, restingSite.z + 1.25 + Math.floor(index / 3) * 0.93, restAmount);
          const tangent = curve.getTangent(u);
          const walkCycle = waiting ? 0 : elapsed * 5.8 + unit.phaseOffset;
          const groundY = streetHeight(pos.x, pos.z) + 0.02;
          unit.group.position.set(pos.x, groundY, pos.z);
          unit.group.rotation.y = Math.atan2(tangent.x * direction, tangent.z * direction);
          unit.legs.forEach((leg) => {
            leg.mesh.rotation.x = Math.sin(walkCycle + leg.phase) * 0.32;
          });
          unit.headPivot.rotation.x = Math.sin(walkCycle) * 0.06;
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
      const target = flyTargetRef.current;
      const flyCity = typeof target === 'object' ? target : cityMap[target];
      if (flyCity) {
        controls.target.x += (flyCity.x - controls.target.x) * 0.06;
        controls.target.z += (flyCity.z - controls.target.z) * 0.06;
      }

      controls.update();
      const targetX = THREE.MathUtils.clamp(controls.target.x, panBounds.minX, panBounds.maxX);
      const targetZ = THREE.MathUtils.clamp(controls.target.z, panBounds.minZ, panBounds.maxZ);
      camera.position.x += targetX - controls.target.x;
      camera.position.y -= controls.target.y;
      camera.position.z += targetZ - controls.target.z;
      controls.target.set(targetX, 0, targetZ);

      camera.updateMatrixWorld();

      cursorLight.position.set((normX - 0.5) * 52, 5.5, (normY - 0.5) * 34);
      cursorLight.intensity = THREE.MathUtils.lerp(1.3, 3.0, nightMix);

      if (onCitiesProjectedRef.current) {
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        const projected = [...CITIES_CONFIG, ...(infoMarkersRef.current ?? [])].map((city) => {
          projVec.set(city.x, (city.height ?? 2.8)+(city.id.startsWith('info-')?getTerrainHeight(city.x,city.z):0), city.z);
          projVec.project(camera);
          return {
            ...city,
            screenX: (projVec.x * 0.5 + 0.5) * w,
            screenY: (-projVec.y * 0.5 + 0.5) * h
          };
        });
        onCitiesProjectedRef.current(projected);
      }

      if (compactQuality) renderer.render(scene, camera);
      else composer.render();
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
      composer?.setSize(w, h);
      cinematicPass?.uniforms.uResolution.value.set(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      isDisposed = true;
      if (animId) cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      groundGeo.dispose();
      groundMat.dispose();
      sandNormal.dispose();
      skyGeo.dispose();
      skyMat.dispose();
      daySkyTex.dispose();
      sunHaloTex.dispose();
      stoneNormal.dispose();
      waterNormal.dispose();
      volgaShaderMat.dispose();
      adobeWallTex.dispose();
      mosaicDomeTex.dispose();
      textile.dispose();
      yurtWall.dispose();
      stripeTexA.dispose();
      stripeTexB.dispose();
      canalGeo.dispose();
      tributaryGeo.dispose();
      reeds.dispose();
      reedGeo.dispose();
      reedMat.dispose();
      marketGeometries.forEach((geometry) => geometry.dispose());
      lanternOrbGeo.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      mistGeo.dispose();
      mistMat.dispose();
      particleTexture.dispose();
      routeCurves.forEach(({ roadGeo }) => roadGeo.dispose());
      disposeGroup(port, [woodMat, darkAdobeMat]);
      disposeGroup(workshopTools, [woodMat, darkAdobeMat]);
      constructionCrew.forEach(({ group }) => disposeGroup(group, [darkAdobeMat]));
      disposeGroup(cargoBoat, [woodMat, darkAdobeMat, stripeMatA, goldMat, crimsonMat]);
      disposeGroup(festivalLights, [woodMat, emberMat, crimsonMat]);
      outpostModels.forEach(({ site }) => disposeGroup(site, Object.values(buildingMats)));
      farmModels.forEach(({ group }) => disposeGroup(group));
      explorationModel.dispose();
      resourceModel.dispose();
      if (riverBridgeModel) disposeGroup(riverBridgeModel,[stoneMat,darkAdobeMat,emberMat]);
      if (riverBridgeRoad) riverBridgeRoad.geometry.dispose();
      cemeteryModel.dispose();
      developingCity.dispose();
      approachGeometries.forEach((geometry) => geometry.dispose());
      routeHomes.houses.forEach((house) => disposeGroup(house, Object.values(buildingMats)));
      disposeGroup(footmarks);
      disposeGroup(councilHall,Object.values(buildingMats).concat(stoneMat));
      crowd.dispose();
      controls.dispose();
      bloomPass?.dispose();
      outputPass?.dispose();
      cinematicPass?.dispose();
      composer?.dispose();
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

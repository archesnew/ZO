import * as THREE from 'three';

function seeded(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Generates weathered mudbrick / adobe wall texture with arched windows & timber beam ends.
 */
export function createAdobeWallTexture(maxAniso = 8) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Warm sun-baked plaster base
  ctx.fillStyle = '#c49664';
  ctx.fillRect(0, 0, size, size);

  // Fine brick courses & weathered plaster patches
  for (let y = 0; y < size; y += 12) {
    const rowShift = ((y / 12) % 2) * 16;
    for (let x = -16; x < size; x += 32) {
      const shade = 172 + Math.floor(seeded(x * 7 + y * 13) * 38);
      const r = Math.min(255, shade + 20);
      const g = Math.min(255, Math.round(shade * 0.78));
      const b = Math.min(255, Math.round(shade * 0.52));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x + rowShift + 1, y + 1, 30, 10);
    }
  }

  // Ornamental terracotta frieze band
  ctx.fillStyle = '#7a4d29';
  ctx.fillRect(0, 88, size, 12);
  ctx.fillStyle = '#d4af37';
  for (let gx = 0; gx < size; gx += 24) {
    ctx.fillRect(gx + 6, 91, 12, 6);
  }

  // Dark recessed arched windows with wooden latticework
  const winPositions = [96, 256, 416];
  winPositions.forEach((wx) => {
    ctx.fillStyle = '#1e130b';
    ctx.fillRect(wx - 16, 210, 32, 68);
    ctx.beginPath();
    ctx.arc(wx, 210, 16, Math.PI, 0);
    ctx.fill();

    // Warm interior lantern glow
    ctx.fillStyle = 'rgba(255, 190, 90, 0.32)';
    ctx.fillRect(wx - 11, 224, 22, 46);

    // Mashrabiya lattice bars
    ctx.fillStyle = '#3c2514';
    ctx.fillRect(wx - 2, 198, 4, 78);
    ctx.fillRect(wx - 15, 240, 30, 4);
  });

  // Protruding cedar beam ends near roofline
  ctx.fillStyle = '#3d2616';
  for (let bx = 24; bx < size; bx += 48) {
    ctx.beginPath();
    ctx.arc(bx, 58, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates Golden Horde turquoise & gold geometric mosaic tile texture for domes.
 */
export function createMosaicDomeTexture(maxAniso = 8) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#156c70';
  ctx.fillRect(0, 0, size, size);

  // Geometric diamond & gold filigree bands
  for (let y = 0; y < size; y += 16) {
    for (let x = 0; x < size; x += 16) {
      const alt = ((x + y) / 16) % 2 === 0;
      ctx.fillStyle = alt ? '#1c8589' : '#0f5458';
      ctx.beginPath();
      ctx.moveTo(x + 8, y);
      ctx.lineTo(x + 16, y + 8);
      ctx.lineTo(x + 8, y + 16);
      ctx.lineTo(x, y + 8);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Gold horizontal ornamental collar bands
  ctx.fillStyle = '#d9b043';
  ctx.fillRect(0, 180, size, 10);
  ctx.fillRect(0, 200, size, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates woven striped Silk Road bazaar awning texture.
 */
export function createStripedAwningTexture(c1 = '#8f1d1d', c2 = '#e6d3ad', c3 = '#d4af37') {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  for (let x = 0; x < size; x += 16) {
    ctx.fillStyle = (x / 16) % 2 === 0 ? c1 : c2;
    ctx.fillRect(x, 0, 16, size);
    ctx.fillStyle = c3;
    ctx.fillRect(x + 14, 0, 2, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a sculpted pointed Eastern / Golden Horde onion dome using LatheGeometry.
 */
function createEasternDomeGeometry(radius = 0.5, height = 0.72) {
  const pts = [];
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    // Bulge slightly above base, then taper smoothly to a pointed tip
    const r = radius * Math.sin(t * Math.PI * 0.85 + 0.28) * (1 - Math.pow(t, 2.2) * 0.85);
    const y = t * height;
    pts.push(new THREE.Vector2(Math.max(0.001, r), y));
  }
  return new THREE.LatheGeometry(pts, 14);
}

/**
 * Builds 8 distinct, non-boxy Golden Horde architectural buildings with curved domes,
 * rounded corner towers, arches, and organic silhouettes.
 */
export function createUniqueBuilding(archetype, mats, seedVal) {
  const g = new THREE.Group();
  const { adobe, darkAdobe, wood, turquoise, gold, water, felt, stripeA, stripeB, foliage } = mats;

  // Helper: adds rounded mudbrick corner buttresses so walls never look like sharp cubes
  const addRoundedCorners = (w, d, h, mat = darkAdobe) => {
    const r = 0.14;
    const cGeo = new THREE.CylinderGeometry(r * 0.85, r, h, 8);
    [
      [-w / 2, -d / 2],
      [w / 2, -d / 2],
      [-w / 2, d / 2],
      [w / 2, d / 2]
    ].forEach(([cx, cz]) => {
      const c = new THREE.Mesh(cGeo, mat);
      c.position.set(cx, h / 2, cz);
      c.castShadow = true;
      g.add(c);
    });
  };

  switch (archetype % 12) {
    case 0: {
      // 1. Rounded Courtyard Riad with curved archways, inner pool & palm
      const back = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.95, 12, 1, false, -Math.PI * 0.5, Math.PI), adobe);
      back.position.set(0, 0.475, -0.25);
      back.castShadow = true;
      const wingL = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.82, 10), darkAdobe);
      wingL.position.set(-0.78, 0.41, 0.45);
      wingL.castShadow = true;
      const wingR = wingL.clone();
      wingR.position.set(0.78, 0.41, 0.45);
      const pool = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 12), water);
      pool.position.set(0, 0.04, 0.25);
      const tree = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3, 1), foliage);
      tree.position.set(0.25, 0.58, 0.55);
      tree.castShadow = true;
      g.add(back, wingL, wingR, pool, tree);
      break;
    }
    case 1: {
      // 2. Octagonal Wind-Catcher Rotunda + Pointed Eastern Dome
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.96, 0.92, 8), adobe);
      base.position.y = 0.46;
      base.castShadow = true;
      g.add(base);

      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.45, 12), darkAdobe);
      drum.position.y = 1.12;
      drum.castShadow = true;
      const cornice = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.045, 6, 8), gold);
      cornice.rotation.x = Math.PI / 2;
      cornice.rotation.z = Math.PI / 8;
      cornice.position.y = 0.92;
      const dome = new THREE.Mesh(createEasternDomeGeometry(0.58, 0.78), turquoise);
      dome.position.y = 1.32;
      dome.castShadow = true;
      const finial = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.35, 6), gold);
      finial.position.y = 2.15;
      g.add(drum, cornice, dome, finial);
      break;
    }
    case 2: {
      // 3. Multi-Domed Hammam (rounded octagonal hall + 4 pointed turquoise domes)
      const hall = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.15, 0.68, 10), darkAdobe);
      hall.position.y = 0.34;
      hall.castShadow = true;
      g.add(hall);
      [
        [-0.4, -0.35, 0.36],
        [0.4, -0.35, 0.34],
        [-0.4, 0.35, 0.34],
        [0.4, 0.35, 0.36]
      ].forEach(([dx, dz, r]) => {
        const dome = new THREE.Mesh(createEasternDomeGeometry(r, r * 1.35), turquoise);
        dome.position.set(dx, 0.66, dz);
        dome.castShadow = true;
        g.add(dome);
      });
      break;
    }
    case 3: {
      // 4. Rounded-Corner Merchant Arcade with Striped Awning & Crates
      const lower = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.72, 1.3), darkAdobe);
      lower.position.y = 0.36;
      lower.castShadow = true;
      addRoundedCorners(1.5, 1.3, 0.85, adobe);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.65, 10), adobe);
      upper.position.set(0, 1.04, -0.1);
      upper.castShadow = true;
      const dome = new THREE.Mesh(createEasternDomeGeometry(0.55, 0.65), felt);
      dome.position.set(0, 1.34, -0.1);
      dome.castShadow = true;
      const awning = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.06, 0.56), stripeB);
      awning.position.set(0, 0.68, 0.86);
      awning.rotation.x = 0.28;
      awning.castShadow = true;
      g.add(lower, upper, dome, awning);
      break;
    }
    case 4: {
      // 5. Circular Columned Chaikhana (Tea Pavilion) with Flared Turquoise Roof
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.08, 0.2, 14), darkAdobe);
      plinth.position.y = 0.1;
      g.add(plinth);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.76, 6), wood);
        col.position.set(Math.cos(a) * 0.72, 0.56, Math.sin(a) * 0.72);
        col.castShadow = true;
        g.add(col);
      }
      const roof = new THREE.Mesh(createEasternDomeGeometry(1.05, 0.75), turquoise);
      roof.position.y = 0.92;
      roof.castShadow = true;
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), gold);
      finial.position.y = 1.68;
      g.add(roof, finial);
      break;
    }
    case 5: {
      // 6. Twin Barrel-Vaulted Caravanserai Annex (curved cylindrical roofs)
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.55, 1.3), adobe);
      base.position.y = 0.275;
      base.castShadow = true;
      addRoundedCorners(1.65, 1.3, 0.65, darkAdobe);
      g.add(base);
      [-0.42, 0.42].forEach((bx) => {
        const vault = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.34, 12, 1, false, 0, Math.PI), darkAdobe);
        vault.rotation.z = Math.PI / 2;
        vault.rotation.y = Math.PI / 2;
        vault.position.set(bx, 0.55, 0);
        vault.castShadow = true;
        g.add(vault);
      });
      break;
    }
    case 6: {
      // 7. Tapered Cylindrical Watchtower & Domed Annex (classic Sarai-Batu Keshk)
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.74, 1.35, 12), adobe);
      tower.position.set(-0.28, 0.675, -0.15);
      tower.castShadow = true;
      const dome = new THREE.Mesh(createEasternDomeGeometry(0.56, 0.68), turquoise);
      dome.position.set(-0.28, 1.33, -0.15);
      dome.castShadow = true;
      const annex = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.54, 0.68, 8), darkAdobe);
      annex.position.set(0.45, 0.34, 0.32);
      annex.castShadow = true;
      const carpet = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.03, 0.65), stripeA);
      carpet.position.set(0.45, 0.7, 0.32);
      g.add(tower, dome, annex, carpet);
      break;
    }
    case 7: {
      // 8. Circular Walled Garden Courtyard with Cypresses & White Felt Yurt
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.1, 0.35, 14, 1, true), darkAdobe);
      wall.material = darkAdobe.clone();
      wall.material.side = THREE.DoubleSide;
      wall.position.y = 0.175;
      wall.castShadow = true;
      const pavilion = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.56, 0.4, 12), felt);
      pavilion.position.y = 0.2;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.42, 12), felt);
      roof.position.y = 0.61;
      roof.castShadow = true;
      const cy1 = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.95, 7), foliage);
      cy1.position.set(-0.62, 0.55, -0.4);
      cy1.castShadow = true;
      const cy2 = cy1.clone();
      cy2.position.set(0.6, 0.5, 0.42);
      g.add(wall, pavilion, roof, cy1, cy2);
      break;
    }
    default: {
      // Everyday mudbrick homes give the monumental buildings room to stand out.
      const variety = archetype % 4;
      const width = 1.26 + seeded(seedVal * 43) * 0.52;
      const depth = 0.90 + seeded(seedVal * 53) * 0.45;
      const height = 0.55 + variety * 0.12;
      const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), variety % 2 === 0 ? adobe : darkAdobe);
      body.position.y = height / 2;
      body.castShadow = true;
      body.receiveShadow = true;

      const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 0.07, 0.09, depth + 0.07), darkAdobe);
      roof.position.y = height;
      roof.castShadow = true;
      roof.receiveShadow = true;

      const door = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.35, 0.045), wood);
      door.position.set(-width * 0.23, 0.177, depth / 2);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.053, 0.07), wood);
      lintel.position.set(door.position.x, 0.36, depth / 2);

      const vents = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.11, 0.026), wood, 3);
      const ventMatrix = new THREE.Matrix4();
      for (let i = 0; i < 3; i++) {
        ventMatrix.makeTranslation(width * (0.05 + 0.17 * i), height * 0.72, depth / 2);
        vents.setMatrixAt(i, ventMatrix);
      }
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(width - 0.05, 0.10, 0.075), adobe);
      parapet.position.set(0, height + 0.045, (variety % 2 === 0 ? -1 : 1) * (depth / 2 - 0.04));
      parapet.castShadow = true;
      g.add(body, roof, door, lintel, vents, parapet);
      break;
    }
  }

  g.rotation.y = seeded(seedVal * 11) * Math.PI * 2;
  const s = 0.9 + seeded(seedVal * 29) * 0.26;
  g.scale.setScalar(s);
  return g;
}

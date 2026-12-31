import * as THREE from '../vendor/three.module.js';

// Original merged ugly bottle meshes in shop_interior.glb (hidden non-destructively at runtime)
const HIDDEN_BOTTLE_NODES = new Set([
  'Stock_01348', 'Stock_01349', // Hexagonal pink sakura-cola body + sticker
  'Stock_00086', 'Stock_00139', 'Stock_01351', 'Stock_01352', 'Stock_01353', // Ramune
  'Stock_00097', 'Stock_00129', 'Stock_01341', // Minato Reicha 500ml
  'Stock_00104', 'Stock_00144', 'Stock_00179', // Yamanose Water 1500ml
  'Stock_00113', 'Stock_01346', 'Stock_01347', // Seto Mikan 450ml
  'Stock_00127', 'Stock_00154', 'Stock_00170', // Kuro Oolong 2L
  'Stock_00150', 'Stock_01344', 'Stock_01345', // Sanpin Cha 500ml
]);

// Cell coordinates inside 2x4 shop_bottle_labels.webp (flipY=true -> row 0 is top v=[0.75,1.0])
const LABEL_CELLS = {
  showa_cider:     [0, 0],
  kuroshio_shochu: [1, 0],
  craft_cola:      [0, 1],
  ramune:          [1, 1],
  reicha_500:      [0, 2],
  mikan_450:       [1, 2],
  oolong_2000:     [0, 3],
  water_1500:      [1, 3],
  sanpin_500:      [0, 2], // shares refined tea botanical label with distinct teal cap & golden liquid
};

// Visual & physical recipe per SKU (normalized radius=1, height=1 profiles scaled per instance)
const SKU_DEFS = {
  showa_cider: {
    profile: 'tall_glass',
    bodyColor: 0x1a5e4b, // deep coastal emerald glass
    liquidColor: 0x2a7a62,
    neckColor: 0x6ba697,
    fillFrac: 0.78,
    capColor: 0xd0a246,  // brushed brass crown cap
    capMetal: 0.72, capRough: 0.28,
    collarColor: 0x1d4d7a,
    labelY: [0.22, 0.56],
    labelArc: 2.05,
    labelTint: 0xebe8e0,
    refH: 0.242, refR: 0.033,
    rough: 0.055, envI: 1.80,
  },
  kuroshio_shochu: {
    profile: 'tall_glass',
    bodyColor: 0x45240f, // rich Showa amber brown glass
    liquidColor: 0x6b3a16,
    neckColor: 0x9b6e44,
    fillFrac: 0.76,
    capColor: 0xc2b298,  // cream/gold foil screw cap
    capMetal: 0.58, capRough: 0.30,
    collarColor: 0x8f221e,
    labelY: [0.18, 0.57],
    labelArc: 2.15,
    labelTint: 0xe6e0d4,
    refH: 0.252, refR: 0.035,
    rough: 0.055, envI: 1.75,
  },
  craft_cola: {
    profile: 'tall_glass',
    bodyColor: 0x2d0f13, // dark ruby-cola glass
    liquidColor: 0x4a181f,
    neckColor: 0x7e4246,
    fillFrac: 0.79,
    capColor: 0xb98a38,  // antique gold crown cap
    capMetal: 0.75, capRough: 0.26,
    collarColor: 0x761b20,
    labelY: [0.20, 0.54],
    labelArc: 2.05,
    labelTint: 0xeae2d8,
    refH: 0.238, refR: 0.033,
    rough: 0.05, envI: 1.85,
  },
  ramune: {
    profile: 'ramune',
    bodyColor: 0x5db9cb, // classic translucent aqua Codd-neck glass
    liquidColor: 0x7fd2e2,
    neckColor: 0xd0eef4,
    fillFrac: 0.70,
    capColor: 0x1e6eb8,  // cobalt plastic marble stopper ring
    capMetal: 0.05, capRough: 0.34,
    collarColor: 0x1e6eb8,
    labelY: [0.16, 0.45],
    labelArc: 2.65,
    labelTint: 0xe6ecef,
    refH: 0.206, refR: 0.029,
    rough: 0.045, envI: 1.90,
  },
  reicha_500: {
    profile: 'pet_500',
    bodyColor: 0x3b6326, // crisp iced green tea
    liquidColor: 0x548532,
    neckColor: 0xbfd4b4,
    fillFrac: 0.80,
    capColor: 0x195e2d,
    capMetal: 0.02, capRough: 0.38,
    collarColor: 0x195e2d,
    labelY: [0.19, 0.56],
    labelArc: 2.95,
    labelTint: 0xe8e8df,
    refH: 0.196, refR: 0.029,
    rough: 0.075, envI: 1.55,
  },
  sanpin_500: {
    profile: 'pet_500',
    bodyColor: 0x9e7a28, // golden jasmine oolong
    liquidColor: 0xc29838,
    neckColor: 0xe0d6bc,
    fillFrac: 0.80,
    capColor: 0x1f7682,  // Okinawa teal cap
    capMetal: 0.02, capRough: 0.38,
    collarColor: 0x1f7682,
    labelY: [0.19, 0.56],
    labelArc: 2.95,
    labelTint: 0xf5e2a4, // warm golden-tea tint distinguishes from green tea
    refH: 0.196, refR: 0.029,
    rough: 0.075, envI: 1.55,
  },
  mikan_450: {
    profile: 'pet_500',
    bodyColor: 0xd97318, // rich Seto mandarin juice
    liquidColor: 0xf08f28,
    neckColor: 0xeed9c2,
    fillFrac: 0.77,
    capColor: 0xd45b0e,
    capMetal: 0.02, capRough: 0.36,
    collarColor: 0xd45b0e,
    labelY: [0.18, 0.56],
    labelArc: 2.95,
    labelTint: 0xefe8dc,
    refH: 0.184, refR: 0.029,
    rough: 0.07, envI: 1.65,
  },
  water_1500: {
    profile: 'pet_large',
    bodyColor: 0x8cc2d8, // clean mountain spring aqua
    liquidColor: 0xb6dfee,
    neckColor: 0xe2f1f7,
    fillFrac: 0.83,
    capColor: 0x1e6bb8,
    capMetal: 0.02, capRough: 0.36,
    collarColor: 0x1e6bb8,
    labelY: [0.22, 0.54],
    labelArc: 3.10,
    labelTint: 0xe4eaed,
    refH: 0.258, refR: 0.039,
    rough: 0.045, envI: 1.88,
  },
  oolong_2000: {
    profile: 'pet_large',
    bodyColor: 0x2d1409, // deep roasted Kuro Oolong tea
    liquidColor: 0x4c2410,
    neckColor: 0x9b8272,
    fillFrac: 0.82,
    capColor: 0x3b2214,
    capMetal: 0.02, capRough: 0.40,
    collarColor: 0x3b2214,
    labelY: [0.20, 0.55],
    labelArc: 3.10,
    labelTint: 0xe8e2d8,
    refH: 0.268, refR: 0.042,
    rough: 0.07, envI: 1.62,
  },
};

// Lightweight 1x64 vertical liquid-to-glass meniscus gradient (CSM-safe, zero alpha sorting!)
function createLiquidGlassTex(baseHex, liquidHex, neckHex, fillFrac = 0.78) {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 64;
  const ctx = c.getContext('2d');
  const toRgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
  const lerp = (a, b, t) => [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
  const cBase = toRgb(baseHex);
  const cLiq = toRgb(liquidHex);
  const cNeck = toRgb(neckHex);
  const cMen = lerp(cLiq, [242, 248, 252], 0.62);

  for (let py = 0; py < 64; py++) {
    const v = 1.0 - py / 63; // v=0 bottom, v=1 top (Three.js flipY=true)
    let rgb;
    if (v < fillFrac - 0.04) {
      const t = Math.min(1, v / Math.max(0.01, fillFrac - 0.04));
      rgb = lerp(cBase, cLiq, Math.pow(t, 0.72));
    } else if (v <= fillFrac + 0.025) {
      // Bright crisp liquid meniscus ring
      const d = 1.0 - Math.abs(v - fillFrac) / 0.045;
      rgb = lerp(cLiq, cMen, Math.max(0, Math.min(1, d)));
    } else {
      // Clear/tinted airy glass neck above liquid level
      const t = Math.min(1, (v - fillFrac - 0.025) / 0.16);
      rgb = lerp(lerp(cLiq, cNeck, 0.55), cNeck, t);
    }
    ctx.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
    ctx.fillRect(0, py, 4, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function makeLatheNormalized(points, segs = 18) {
  const vecs = points.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r), y));
  const geo = new THREE.LatheGeometry(vecs, segs);
  // Remap uv.y linearly to world-normalized height [0..1] for accurate liquid meniscus line!
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  if (pos && uv) {
    for (let i = 0; i < pos.count; i++) {
      uv.setY(i, THREE.MathUtils.clamp(pos.getY(i), 0, 1));
    }
    uv.needsUpdate = true;
  }
  geo.computeVertexNormals();
  return geo;
}

function buildBottleGeometries() {
  // Normalized: max body radius = 1.0, base y = 0.0, top of neck (under cap) ~0.95..1.0
  const tallGlassBody = makeLatheNormalized([
    [0.0, 0.015], [0.76, 0.0], [0.94, 0.018], [1.0, 0.06],
    [1.0, 0.58], [0.96, 0.65], [0.80, 0.72], [0.54, 0.78],
    [0.37, 0.84], [0.35, 0.94], [0.40, 0.96], [0.35, 0.97], [0.0, 0.97],
  ], 20);
  const tallGlassCap = makeLatheNormalized([
    [0.0, 0.945], [0.42, 0.945], [0.44, 0.97], [0.43, 1.01], [0.39, 1.022], [0.0, 1.022],
  ], 18);
  const tallGlassCollar = makeLatheNormalized([
    [0.365, 0.835], [0.405, 0.86], [0.385, 0.915], [0.358, 0.92],
  ], 16);

  // Classic Codd-neck Ramune bottle with pinched marble waist
  const ramuneBody = makeLatheNormalized([
    [0.0, 0.015], [0.76, 0.0], [0.95, 0.02], [1.0, 0.08],
    [1.0, 0.48], [0.93, 0.54], [0.64, 0.59], [0.58, 0.64],
    [0.74, 0.70], [0.78, 0.78], [0.62, 0.86], [0.54, 0.93], [0.0, 0.93],
  ], 20);
  const ramuneCap = makeLatheNormalized([
    [0.0, 0.915], [0.60, 0.915], [0.64, 0.96], [0.62, 1.015], [0.46, 1.02], [0.0, 1.02],
  ], 18);

  // Ribbed 450-500ml Japanese PET bottle
  const pet500Body = makeLatheNormalized([
    [0.0, 0.015], [0.78, 0.0], [0.97, 0.03], [1.0, 0.09],
    [0.95, 0.14], [1.0, 0.19], [1.0, 0.55], [0.94, 0.60],
    [1.0, 0.65], [0.90, 0.73], [0.64, 0.82], [0.42, 0.88], [0.40, 0.93], [0.0, 0.93],
  ], 18);
  const pet500Cap = makeLatheNormalized([
    [0.0, 0.91], [0.44, 0.91], [0.45, 0.935], [0.42, 0.94],
    [0.43, 0.948], [0.43, 1.015], [0.40, 1.025], [0.0, 1.025],
  ], 16);

  // Tall 1.5L / 2.0L Japanese Family PET bottle with grip ribs
  const petLargeBody = makeLatheNormalized([
    [0.0, 0.02], [0.76, 0.0], [0.96, 0.03], [1.0, 0.10],
    [0.93, 0.16], [1.0, 0.22], [1.0, 0.34], [0.91, 0.39],
    [1.0, 0.44], [1.0, 0.56], [0.92, 0.62], [0.97, 0.68],
    [0.86, 0.77], [0.62, 0.85], [0.36, 0.90], [0.34, 0.945], [0.0, 0.945],
  ], 18);
  const petLargeCap = makeLatheNormalized([
    [0.0, 0.93], [0.38, 0.93], [0.39, 0.95], [0.37, 0.955],
    [0.37, 1.015], [0.34, 1.025], [0.0, 1.025],
  ], 16);

  return {
    tall_glass: { body: tallGlassBody, cap: tallGlassCap, collar: tallGlassCollar },
    ramune:     { body: ramuneBody, cap: ramuneCap, collar: null },
    pet_500:    { body: pet500Body, cap: pet500Cap, collar: null },
    pet_large:  { body: petLargeBody, cap: petLargeCap, collar: null },
  };
}

function makeLabelGeometry(cellCol, cellRow, y0, y1, arcRad) {
  const h = y1 - y0;
  const r = 1.018;
  // CylinderGeometry with thetaStart=-arcRad/2 faces +Z cleanly, U goes 0->1 left-to-right!
  const geo = new THREE.CylinderGeometry(r, r, h, 16, 1, true, -arcRad * 0.5, arcRad);
  geo.translate(0, (y0 + y1) * 0.5, 0);

  // Remap [0..1] UVs to exact 2x4 atlas cell (with slight inset margin to eliminate bleed)
  const padU = 0.012;
  const padV = 0.012;
  const u0 = cellCol * 0.5 + padU;
  const u1 = (cellCol + 1) * 0.5 - padU;
  const vTop = 1.0 - cellRow * 0.25 - padV;
  const vBot = 1.0 - (cellRow + 1) * 0.25 + padV;

  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, u0 + u * (u1 - u0), vBot + v * (vTop - vBot));
  }
  uv.needsUpdate = true;
  return geo;
}

// Deterministic seeded jitter for authentic hand-stocked look
function hashIdx(i, seed) {
  let x = (i * 374761393 + seed * 668265263) >>> 0;
  x = ((x ^ (x >> 13)) * 1274126177) >>> 0;
  return ((x ^ (x >> 16)) >>> 0) / 4294967296;
}

// Strip ONLY bottle-matching triangles from merged Stock_00066 (preserves all 576 cooler bento/sando clear lids!)
function stripBottleTrianglesFromPetMesh(obj, bottles) {
  const geo = obj.geometry;
  if (!geo || !geo.attributes?.position) return 0;
  const pos = geo.attributes.position;
  const idx = geo.index;

  // Build spatial grid (0.15m cells on XZ) for fast O(tris) lookup
  const cellSz = 0.15;
  const grid = new Map();
  for (let i = 0; i < bottles.length; i++) {
    const b = bottles[i];
    const gx0 = Math.floor((b[0] - 0.075) / cellSz);
    const gx1 = Math.floor((b[0] + 0.075) / cellSz);
    const gz0 = Math.floor((b[2] - 0.075) / cellSz);
    const gz1 = Math.floor((b[2] + 0.075) / cellSz);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const k = `${gx},${gz}`;
        let arr = grid.get(k);
        if (!arr) { arr = []; grid.set(k, arr); }
        arr.push(b);
      }
    }
  }

  obj.updateMatrixWorld(true);
  // Note: compute in local shop_interior space (same space as shop_bottles.json!)
  const mat = obj.matrix;
  const v = new THREE.Vector3();
  const isBottleTri = (ia, ib, ic) => {
    v.set(
      (pos.getX(ia) + pos.getX(ib) + pos.getX(ic)) / 3,
      (pos.getY(ia) + pos.getY(ib) + pos.getY(ic)) / 3,
      (pos.getZ(ia) + pos.getZ(ib) + pos.getZ(ic)) / 3
    ).applyMatrix4(mat);
    const k = `${Math.floor(v.x / cellSz)},${Math.floor(v.z / cellSz)}`;
    const arr = grid.get(k);
    if (!arr) return false;
    for (let i = 0; i < arr.length; i++) {
      const b = arr[i];
      const dx = v.x - b[0];
      const dz = v.z - b[2];
      if (dx * dx + dz * dz < 0.072 * 0.072 && v.y >= b[1] - 0.04 && v.y <= b[1] + b[3] + 0.07) {
        return true;
      }
    }
    return false;
  };

  let removed = 0;
  if (idx) {
    const src = idx.array;
    const kept = [];
    for (let i = 0; i < src.length; i += 3) {
      if (isBottleTri(src[i], src[i + 1], src[i + 2])) removed++;
      else kept.push(src[i], src[i + 1], src[i + 2]);
    }
    const newGeo = geo.clone();
    newGeo.setIndex(kept);
    obj.geometry = newGeo;
    geo.dispose();
  } else {
    const count = pos.count;
    const arr = new Float32Array(pos.array.length);
    let w = 0;
    for (let i = 0; i < count; i += 3) {
      if (isBottleTri(i, i + 1, i + 2)) { removed++; continue; }
      for (let j = 0; j < 3; j++) {
        arr[w++] = pos.getX(i + j);
        arr[w++] = pos.getY(i + j);
        arr[w++] = pos.getZ(i + j);
      }
    }
    const newGeo = geo.clone();
    newGeo.setAttribute('position', new THREE.BufferAttribute(arr.subarray(0, w), 3));
    obj.geometry = newGeo;
    geo.dispose();
  }
  return removed;
}

export async function buildShopIndividualBottles(interiorModel, parentGroup, renderer) {
  let data = null;
  let labelTex = null;
  try {
    const res = await fetch('./assets/data/shop_bottles.json');
    if (!res.ok) return { count: 0, strippedPetTris: 0 };
    data = await res.json();
    const loader = new THREE.TextureLoader();
    labelTex = await loader.loadAsync('./assets/textures/shop/shop_bottle_labels.webp');
    labelTex.colorSpace = THREE.SRGBColorSpace;
    labelTex.anisotropy = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
    labelTex.wrapS = labelTex.wrapT = THREE.ClampToEdgeWrapping;
    labelTex.needsUpdate = true;
  } catch (err) {
    console.warn('[ATR] Individual bottles load failed:', err);
    return { count: 0, strippedPetTris: 0 };
  }

  const bottles = data?.bottles || [];
  if (!bottles.length) return { count: 0, strippedPetTris: 0 };

  // 1. Hide merged ugly bottle nodes & strip ONLY bottle triangles from Stock_00066
  let hiddenNodes = 0;
  let strippedPetTris = 0;
  interiorModel.traverse((obj) => {
    if (!obj.isMesh) return;
    if (HIDDEN_BOTTLE_NODES.has(obj.name)) {
      obj.visible = false;
      obj.castShadow = false;
      obj.receiveShadow = false;
      hiddenNodes++;
    } else if (obj.name === 'Stock_00066') {
      strippedPetTris = stripBottleTrianglesFromPetMesh(obj, bottles);
    }
  });

  // 2. Group bottles by SKU
  const bySku = new Map();
  for (let i = 0; i < bottles.length; i++) {
    const b = bottles[i];
    const sku = b[6];
    if (!bySku.has(sku)) bySku.set(sku, []);
    bySku.get(sku).push({ data: b, idx: i });
  }

  const geos = buildBottleGeometries();
  const group = new THREE.Group();
  group.name = 'Shop_Individual_Bottles';
  const dummy = new THREE.Object3D();

  let totalPlaced = 0;
  for (const [sku, list] of bySku.entries()) {
    const def = SKU_DEFS[sku];
    if (!def || !list.length) continue;
    const pGeo = geos[def.profile];
    const [cellCol, cellRow] = LABEL_CELLS[sku] || [0, 0];

    // CSM-safe glossy opaque MeshPhysicalMaterial with vertical liquid-to-glass meniscus gradient (zero alpha sorting bugs!)
    const liquidTex = createLiquidGlassTex(def.bodyColor, def.liquidColor || def.bodyColor, def.neckColor || 0xdbe6ec, def.fillFrac ?? 0.78);
    const bodyMat = new THREE.MeshPhysicalMaterial({
      map: liquidTex,
      color: 0xffffff,
      roughness: def.rough,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.035,
      reflectivity: 1.0,
      envMapIntensity: def.envI,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: def.capColor,
      roughness: def.capRough,
      metalness: def.capMetal,
      envMapIntensity: 0.95,
    });
    const labelGeo = makeLabelGeometry(cellCol, cellRow, def.labelY[0], def.labelY[1], def.labelArc);
    const labelMat = new THREE.MeshStandardMaterial({
      map: labelTex,
      color: def.labelTint,
      roughness: 0.62,
      metalness: 0.02,
      envMapIntensity: 0.42,
      side: THREE.FrontSide,
    });

    const bodyIM = new THREE.InstancedMesh(pGeo.body, bodyMat, list.length);
    const capIM = new THREE.InstancedMesh(pGeo.cap, capMat, list.length);
    const labelIM = new THREE.InstancedMesh(labelGeo, labelMat, list.length);
    const collarIM = pGeo.collar
      ? new THREE.InstancedMesh(
          pGeo.collar,
          new THREE.MeshStandardMaterial({ color: def.collarColor, roughness: 0.56, metalness: 0.08, envMapIntensity: 0.45 }),
          list.length
        )
      : null;

    bodyIM.name = `Bottles_${sku}_Body`;
    capIM.name = `Bottles_${sku}_Cap`;
    labelIM.name = `Bottles_${sku}_Label`;
    bodyIM.receiveShadow = true;
    bodyIM.castShadow = false;
    capIM.castShadow = false;
    labelIM.castShadow = false;

    for (let k = 0; k < list.length; k++) {
      const { data: b, idx } = list[k];
      const [x, yBase, z, hRaw, rRaw, yaw] = b;

      // Subtle human-stocked jitter: ±1.2mm XZ in cooler (±2.5mm on open shelves), ±6° yaw
      const inCooler = x < 1.35;
      const jitterSpan = inCooler ? 0.0024 : 0.005;
      const jx = (hashIdx(idx, 11) - 0.5) * jitterSpan + (inCooler ? -0.012 : 0); // clear front cooler acrylic dividers
      const jz = (hashIdx(idx, 23) - 0.5) * jitterSpan;
      const jy = (hashIdx(idx, 37) - 0.5) * 0.21; // ~±6 deg

      // Clamp dimensions cleanly around reference proportions so every bottle looks authentic
      const sx = THREE.MathUtils.clamp(rRaw, def.refR * 0.86, def.refR * 1.18);
      const sy = THREE.MathUtils.clamp(hRaw, def.refH * 0.88, def.refH * 1.12);

      dummy.position.set(x + jx, yBase, z + jz);
      dummy.rotation.set(0, yaw + jy, 0);
      dummy.scale.set(sx, sy, sx);
      dummy.updateMatrix();

      bodyIM.setMatrixAt(k, dummy.matrix);
      capIM.setMatrixAt(k, dummy.matrix);
      labelIM.setMatrixAt(k, dummy.matrix);
      if (collarIM) collarIM.setMatrixAt(k, dummy.matrix);
      totalPlaced++;
    }

    bodyIM.instanceMatrix.needsUpdate = true;
    capIM.instanceMatrix.needsUpdate = true;
    labelIM.instanceMatrix.needsUpdate = true;
    group.add(bodyIM, capIM, labelIM);
    if (collarIM) {
      collarIM.instanceMatrix.needsUpdate = true;
      group.add(collarIM);
    }
  }

  parentGroup.add(group);
  return { count: totalPlaced, hiddenNodes, strippedPetTris, drawCallsAdded: group.children.length };
}

import * as THREE from '../vendor/three.module.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mergeGeos(list) {
  let vertCount = 0;
  let idxCount = 0;
  const hasColors = list.some((g) => Boolean(g.attributes.color));
  for (const g of list) {
    vertCount += g.attributes.position.count;
    idxCount += g.index ? g.index.count : g.attributes.position.count;
  }
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = hasColors ? new Float32Array(vertCount * 3) : null;
  const indices = new Uint32Array(idxCount);

  let vOff = 0;
  let iOff = 0;
  for (const g of list) {
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const u = g.attributes.uv;
    const c = g.attributes.color;
    positions.set(p.array, vOff * 3);
    if (n) normals.set(n.array, vOff * 3);
    if (u) uvs.set(u.array, vOff * 2);
    if (colors) {
      if (c) colors.set(c.array, vOff * 3);
      else colors.fill(1.0, vOff * 3, (vOff + p.count) * 3);
    }
    if (g.index) {
      const ia = g.index.array;
      for (let i = 0; i < ia.length; i++) indices[iOff + i] = ia[i] + vOff;
      iOff += ia.length;
    } else {
      for (let i = 0; i < p.count; i++) indices[iOff + i] = i + vOff;
      iOff += p.count;
    }
    vOff += p.count;
    g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (colors) out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  out.setIndex(new THREE.BufferAttribute(indices, 1));
  out.computeBoundingSphere();
  return out;
}

// Build a smooth curved tapered branch/trunk along control points
function makeCurvedBranch(points, rBase, rTip, radialSegs = 7, tubularSegs = 7, uvVScale = 1.0) {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const pos = [];
  const nrm = [];
  const uv = [];
  const idx = [];
  const vTmp = new THREE.Vector3();
  const nTmp = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const p = curve.getPointAt(t);
    const r = rBase + (rTip - rBase) * Math.pow(t, 0.78);
    // Subtle root flare near trunk base
    const flare = t < 0.14 ? 1.0 + Math.pow(1.0 - t / 0.14, 2.0) * 0.34 : 1.0;
    const rad = r * flare;
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      nTmp.set(
        N.x * ca + B.x * sa,
        N.y * ca + B.y * sa,
        N.z * ca + B.z * sa
      ).normalize();
      vTmp.copy(p).addScaledVector(nTmp, rad);
      pos.push(vTmp.x, vTmp.y, vTmp.z);
      nrm.push(nTmp.x, nTmp.y, nTmp.z);
      uv.push(j / radialSegs, t * uvVScale);
    }
  }
  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      idx.push(a, b, d, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

// Slightly arched/domed 2×2 botanical foliage card (8 tris!) with baked canopy AO vertex colors
function makeArchedCard(w, h, archDepth, droop, pos, euler, baseAO = 0.62, tipBright = 1.12, tintShift = [1, 1, 1]) {
  const geo = new THREE.PlaneGeometry(w, h, 2, 2);
  // Shift pivot to base center (y = 0..h) so card grows naturally from its twig!
  geo.translate(0, h * 0.5, 0);
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const nx = x / Math.max(0.01, w * 0.5); // -1..+1
    const ny = y / Math.max(0.01, h);       // 0..1
    const cupZ = -nx * nx * archDepth - ny * ny * droop;
    p.setZ(i, cupZ);
    const shade = baseAO + (tipBright - baseAO) * (ny * 0.72 + (1 - Math.abs(nx) * 0.35) * 0.28);
    col[i * 3] = Math.min(1.25, shade * tintShift[0]);
    col[i * 3 + 1] = Math.min(1.25, shade * tintShift[1]);
    col[i * 3 + 2] = Math.min(1.25, shade * tintShift[2]);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Matrix4().compose(
    pos,
    new THREE.Quaternion().setFromEuler(euler),
    new THREE.Vector3(1, 1, 1)
  );
  geo.applyMatrix4(m);
  // Blend normals softly upward/outward like real sunlit tree crowns (no harsh flat-card lighting!)
  const n = geo.attributes.normal;
  const nv = new THREE.Vector3();
  const crownDir = new THREE.Vector3();
  const centerY = pos.y * 0.75;
  for (let i = 0; i < n.count; i++) {
    crownDir.set(p.getX(i), Math.max(0.4, p.getY(i) - centerY + 1.5), p.getZ(i)).normalize();
    nv.fromBufferAttribute(n, i).lerp(crownDir, 0.76).normalize();
    n.setXYZ(i, nv.x, nv.y, nv.z);
  }
  return geo;
}

function applyWindShader(mat, windUniforms, isFoliage = true) {
  mat.customProgramCacheKey = () => (isFoliage ? 'atr-wind-foliage-r06' : 'atr-wind-bark-r06');
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.uniforms.uWindStrength = windUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
uniform float uWindStrength;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float _atrPhase = 0.0;
#ifdef USE_INSTANCING
  _atrPhase = instanceMatrix[3].x * 0.17 + instanceMatrix[3].z * 0.23;
#endif
float _atrH = smoothstep(1.6, 11.5, position.y);
float _atrSway = sin(uTime * 1.15 + _atrPhase) * 0.18 + sin(uTime * 2.1 + _atrPhase * 1.7 + position.y * 0.25) * 0.06;
transformed.x += _atrSway * _atrH * uWindStrength;
transformed.z += cos(uTime * 0.92 + _atrPhase * 1.3) * 0.11 * _atrH * uWindStrength;
${isFoliage ? `
float _atrFlutter = sin(uTime * 3.4 + position.x * 2.1 + position.z * 2.3 + _atrPhase) * 0.045;
transformed.y += _atrFlutter * _atrH * uWindStrength;
transformed.x += _atrFlutter * 0.65 * _atrH * uWindStrength;
` : ''}`
      );
  };
  mat.needsUpdate = true;
}

function buildJapaneseBlackPine(rng) {
  const barkParts = [];
  const leafParts = [];
  // Gently windswept S-curved trunk (~11.6 m tall)
  const trunkPts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.18, 2.2, -0.08),
    new THREE.Vector3(-0.14, 4.8, 0.18),
    new THREE.Vector3(0.22, 7.6, 0.10),
    new THREE.Vector3(0.08, 10.1, -0.05),
  ];
  barkParts.push(makeCurvedBranch(trunkPts, 0.34, 0.09, 8, 8, 2.6));

  // 7 organic spreading horizontal Kuromatsu limbs including lower boughs for fuller silhouette!
  const limbs = [
    { y: 3.1, yaw: 1.5, len: 2.9, lift: 0.4, padScale: 1.04 },
    { y: 4.1, yaw: 4.6, len: 3.2, lift: 0.5, padScale: 1.08 },
    { y: 5.0, yaw: 0.3, len: 3.1, lift: 0.6, padScale: 1.05 },
    { y: 5.9, yaw: 2.5, len: 2.9, lift: 0.7, padScale: 1.00 },
    { y: 6.9, yaw: 4.1, len: 2.7, lift: 0.8, padScale: 0.96 },
    { y: 7.9, yaw: 1.2, len: 2.5, lift: 0.7, padScale: 0.92 },
    { y: 8.9, yaw: 3.6, len: 2.1, lift: 0.8, padScale: 0.86 },
  ];
  const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
  for (const lb of limbs) {
    const t = Math.min(0.95, lb.y / 10.1);
    const rootP = trunkCurve.getPointAt(t);
    const dirX = Math.cos(lb.yaw);
    const dirZ = Math.sin(lb.yaw);
    const midP = rootP.clone().add(new THREE.Vector3(dirX * lb.len * 0.52, lb.lift * 0.35, dirZ * lb.len * 0.52));
    const tipP = rootP.clone().add(new THREE.Vector3(dirX * lb.len, lb.lift, dirZ * lb.len));
    barkParts.push(makeCurvedBranch([rootP, midP, tipP], 0.13, 0.04, 6, 4, 1.0));

    // Clustered layered arched pine pads around each limb tip + mid fork (3–4 crossed cards per pad!)
    const padCenters = [
      tipP.clone().add(new THREE.Vector3(0, -0.35, 0)),
      midP.clone().add(new THREE.Vector3(dirX * 0.35, 0.12, dirZ * 0.35)),
    ];
    for (let pi = 0; pi < padCenters.length; pi++) {
      const pc = padCenters[pi];
      const sc = lb.padScale * (pi === 0 ? 1.0 : 0.84);
      const count = pi === 0 ? 3 : 2;
      for (let k = 0; k < count; k++) {
        const yaw = lb.yaw + (k - 1) * 1.05 + (rng() - 0.5) * 0.35;
        const tilt = 0.72 + (rng() - 0.5) * 0.28; // tilted wide like windswept Japanese pine pads!
        const w = (2.85 + rng() * 0.55) * sc;
        const h = (2.55 + rng() * 0.45) * sc;
        const pos = pc.clone().add(new THREE.Vector3((rng() - 0.5) * 0.5, (rng() - 0.5) * 0.25, (rng() - 0.5) * 0.5));
        leafParts.push(makeArchedCard(w, h, 0.42, 0.36, pos, new THREE.Euler(tilt, yaw, (rng() - 0.5) * 0.22, 'YXZ'), 0.58 + (lb.y / 10.5) * 0.16, 1.14));
      }
    }
  }
  // Crown crest pads (asymmetric soft flat dome)
  const apex = trunkPts[trunkPts.length - 1];
  for (let k = 0; k < 5; k++) {
    const yaw = (k / 5) * Math.PI * 2 + rng() * 0.4;
    const tilt = 0.55 + (rng() - 0.5) * 0.25;
    const pos = apex.clone().add(new THREE.Vector3(Math.cos(yaw) * 0.45, -0.5 + rng() * 0.5, Math.sin(yaw) * 0.45));
    leafParts.push(makeArchedCard(2.9 + rng() * 0.4, 2.7 + rng() * 0.4, 0.46, 0.32, pos, new THREE.Euler(tilt, yaw, (rng() - 0.5) * 0.18, 'YXZ'), 0.78, 1.22));
  }

  return { trunkGeo: mergeGeos(barkParts), foliageGeo: mergeGeos(leafParts), nominalHeight: 11.8 };
}

function buildCoastalCedar(rng) {
  const barkParts = [];
  const leafParts = [];
  // Tall slightly curving Japanese coastal cedar (~13.0 m)
  const trunkPts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.08, 3.8, -0.05),
    new THREE.Vector3(-0.07, 7.6, 0.06),
    new THREE.Vector3(0.04, 11.6, -0.03),
  ];
  barkParts.push(makeCurvedBranch(trunkPts, 0.32, 0.06, 7, 8, 3.2));

  // Organic spiraling whorls of drooping feathery Sugi fronds (fuller lower skirt down to y=1.5m!)
  const tiers = 11;
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1); // 0 bottom .. 1 crown
    const y = 1.5 + f * 9.8;
    const cardsInTier = f > 0.72 ? 3 : 4;
    const radius = THREE.MathUtils.lerp(3.05, 0.95, Math.pow(f, 0.92)) * (0.86 + rng() * 0.30);
    const cardW = radius * 1.15;
    const cardH = radius * 1.48;
    const baseYaw = t * 1.18 + rng() * 0.4;
    for (let k = 0; k < cardsInTier; k++) {
      const yaw = baseYaw + (k / cardsInTier) * Math.PI * 2 + (rng() - 0.5) * 0.32;
      // Droop outward (~1.12 rad) at bottom, steeper upright near crown (~0.42 rad)
      const tilt = THREE.MathUtils.lerp(1.10, 0.38, f) + (rng() - 0.5) * 0.16;
      const pos = new THREE.Vector3(Math.cos(yaw) * 0.14, y + (rng() - 0.5) * 0.35, Math.sin(yaw) * 0.14);
      const ao = 0.54 + f * 0.28;
      leafParts.push(makeArchedCard(cardW, cardH, 0.34, 0.52, pos, new THREE.Euler(tilt, yaw + Math.PI * 0.5, (rng() - 0.5) * 0.2, 'YXZ'), ao, ao + 0.42));
    }
  }
  // Pointed soft feathery leader tuft
  for (let k = 0; k < 2; k++) {
    leafParts.push(makeArchedCard(1.75, 2.55, 0.22, 0.18, new THREE.Vector3(0, 10.6, 0), new THREE.Euler(0.18, k * Math.PI * 0.52, 0, 'YXZ'), 0.85, 1.24));
  }
  return { trunkGeo: mergeGeos(barkParts), foliageGeo: mergeGeos(leafParts), nominalHeight: 13.0 };
}

function buildCoastalBroadleaf(rng) {
  const barkParts = [];
  const leafParts = [];
  // Forked coastal Tabunoki trunk (~10.4 m)
  const lower = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.12, 1.9, -0.06),
    new THREE.Vector3(-0.04, 3.6, 0.08),
  ];
  barkParts.push(makeCurvedBranch(lower, 0.34, 0.22, 8, 5, 1.4));
  const fork = lower[lower.length - 1];

  const boughs = [
    { yaw: 0.4, reach: 2.5, rise: 3.8 },
    { yaw: 2.0, reach: 2.3, rise: 4.3 },
    { yaw: 3.7, reach: 2.6, rise: 3.5 },
    { yaw: 5.1, reach: 2.2, rise: 4.0 },
  ];
  const crownNodes = [];
  for (const b of boughs) {
    const mid = fork.clone().add(new THREE.Vector3(Math.cos(b.yaw) * b.reach * 0.48, b.rise * 0.52, Math.sin(b.yaw) * b.reach * 0.48));
    const tip = fork.clone().add(new THREE.Vector3(Math.cos(b.yaw) * b.reach, b.rise, Math.sin(b.yaw) * b.reach));
    barkParts.push(makeCurvedBranch([fork, mid, tip], 0.16, 0.05, 6, 4, 1.2));
    crownNodes.push({ pos: tip, sc: 1.05 });
    crownNodes.push({ pos: mid.clone().add(new THREE.Vector3(0, 0.6, 0)), sc: 0.90 });
  }
  crownNodes.push({ pos: new THREE.Vector3(0, 7.9, 0), sc: 1.12 });

  // Intersecting arched broadleaf sprays for airy multi-lobed canopy (sky filters naturally between leaves!)
  for (let ni = 0; ni < crownNodes.length; ni++) {
    const cn = crownNodes[ni];
    const cards = ni === crownNodes.length - 1 ? 5 : 4;
    for (let k = 0; k < cards; k++) {
      const yaw = (k / cards) * Math.PI * 2 + rng() * 0.7;
      const tilt = 0.48 + rng() * 0.55;
      const w = (2.6 + rng() * 0.7) * cn.sc;
      const h = (2.7 + rng() * 0.6) * cn.sc;
      const off = new THREE.Vector3(Math.cos(yaw) * 0.45, -0.55 + (rng() - 0.5) * 0.4, Math.sin(yaw) * 0.45);
      const ao = 0.54 + Math.min(0.28, (cn.pos.y - 4.0) * 0.055);
      leafParts.push(makeArchedCard(w, h, 0.42, 0.34, cn.pos.clone().add(off), new THREE.Euler(tilt, yaw, (rng() - 0.5) * 0.35, 'YXZ'), ao, ao + 0.42));
    }
  }
  return { trunkGeo: mergeGeos(barkParts), foliageGeo: mergeGeos(leafParts), nominalHeight: 10.4 };
}

export function buildCoastalTreePrototypes(mats, windUniforms) {
  const rng = mulberry32(4206);
  const barkMat = new THREE.MeshStandardMaterial({
    map: mats.baked.barkDiff,
    normalMap: mats.baked.barkNor,
    normalScale: new THREE.Vector2(0.85, 0.85),
    color: 0xcfc4b8,
    roughness: 0.94,
    metalness: 0.0,
  });
  applyWindShader(barkMat, windUniforms, false);

  const mkFoliageMat = (tex, tint) => {
    const m = new THREE.MeshStandardMaterial({
      map: tex,
      color: tint,
      alphaTest: 0.38,
      transparent: false,
      depthWrite: true,
      side: THREE.DoubleSide,
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.0,
    });
    applyWindShader(m, windUniforms, true);
    return m;
  };

  const pine = buildJapaneseBlackPine(rng);
  const cedar = buildCoastalCedar(rng);
  const broadleaf = buildCoastalBroadleaf(rng);

  return [
    { name: 'Kuromatsu_Pine', ...pine, barkMat, foliageMat: mkFoliageMat(mats.baked.foliagePine, 0xd8e4d4) },
    { name: 'Sugi_Cedar', ...cedar, barkMat, foliageMat: mkFoliageMat(mats.baked.foliageCedar, 0xd2e2cf) },
    { name: 'Tabunoki_Broadleaf', ...broadleaf, barkMat, foliageMat: mkFoliageMat(mats.baked.foliageBroadleaf, 0xdbe6cf) },
  ];
}

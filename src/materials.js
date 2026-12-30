import * as THREE from '../vendor/three.module.js';
import { RGBELoader } from '../vendor/RGBELoader.js';

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// Convert grayscale height canvas into tangent-space normal map DataTexture/CanvasTexture
function heightToNormalCanvas(hCanvas, strength = 2.0) {
  const w = hCanvas.width;
  const h = hCanvas.height;
  const src = hCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const out = makeCanvas(w, h);
  const ctx = out.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const sample = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const nx = -dx;
      const ny = dy; // OpenGL +Y up
      const nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      const o = (y * w + x) * 4;
      d[o] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      d[o + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      d[o + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function wrapCanvasTex(canvas, isSRGB, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ── Procedural PBR Brick Masonry (for rebuilt West_Brick_Warehouse) ──
function makeBrickPBR(maxAniso = 8) {
  const S = 512;
  const rng = mulberry(4112);
  const diff = makeCanvas(S, S);
  const hgt = makeCanvas(S, S);
  const rough = makeCanvas(S, S);
  const dc = diff.getContext('2d');
  const hc = hgt.getContext('2d');
  const rc = rough.getContext('2d');

  // Mortar base
  dc.fillStyle = '#6c6862';
  dc.fillRect(0, 0, S, S);
  hc.fillStyle = '#383838';
  hc.fillRect(0, 0, S, S);
  rc.fillStyle = '#dcdcdc';
  rc.fillRect(0, 0, S, S);

  const rows = 16;
  const cols = 8;
  const rowH = S / rows;
  const colW = S / cols;
  const gap = 3;

  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + off + gap * 0.5;
      const by = r * rowH + gap * 0.5;
      const bw = colW - gap;
      const bh = rowH - gap;
      const tone = rng();
      const rr = Math.round(92 + tone * 52 + (rng() - 0.5) * 18);
      const gg = Math.round(52 + tone * 26 + (rng() - 0.5) * 12);
      const bb = Math.round(44 + tone * 20 + (rng() - 0.5) * 10);
      dc.fillStyle = `rgb(${rr},${gg},${bb})`;
      dc.fillRect(bx, by, bw, bh);

      // Subtle brick surface grain
      for (let g = 0; g < 6; g++) {
        const sp = Math.round(rng() * 45 - 22);
        dc.fillStyle = sp > 0 ? `rgba(220,180,150,${rng() * 0.14})` : `rgba(30,18,14,${rng() * 0.22})`;
        dc.fillRect(bx + rng() * bw * 0.7, by + rng() * bh * 0.7, bw * 0.35, bh * 0.35);
      }

      const hv = Math.round(165 + rng() * 65);
      hc.fillStyle = `rgb(${hv},${hv},${hv})`;
      hc.fillRect(bx, by, bw, bh);
      const rv = Math.round(175 + rng() * 55);
      rc.fillStyle = `rgb(${rv},${rv},${rv})`;
      rc.fillRect(bx, by, bw, bh);
    }
  }

  // Coastal damp streaking
  for (let s = 0; s < 26; s++) {
    const sx = rng() * S;
    const sw = 10 + rng() * 34;
    const grad = dc.createLinearGradient(0, 0, 0, S);
    grad.addColorStop(0, `rgba(28,32,26,${0.12 + rng() * 0.14})`);
    grad.addColorStop(0.55, 'rgba(32,34,28,0.02)');
    grad.addColorStop(1, `rgba(24,28,22,${0.18 + rng() * 0.16})`);
    dc.fillStyle = grad;
    dc.fillRect(sx, 0, sw, S);
  }

  const nor = heightToNormalCanvas(hgt, 2.5);
  const map = wrapCanvasTex(diff, true, 1, 1);
  const normalMap = wrapCanvasTex(nor, false, 1, 1);
  const roughnessMap = wrapCanvasTex(rough, false, 1, 1);
  map.anisotropy = normalMap.anisotropy = maxAniso;
  return { map, normalMap, roughnessMap };
}

// ── Procedural Board-Formed Harbour Concrete (for Co-op, Seawall, Curbs) ──
function makeConcretePBR(baseRGB = [122, 120, 114], seed = 7711, maxAniso = 8) {
  const S = 512;
  const rng = mulberry(seed);
  const diff = makeCanvas(S, S);
  const hgt = makeCanvas(S, S);
  const rough = makeCanvas(S, S);
  const dc = diff.getContext('2d');
  const hc = hgt.getContext('2d');
  const rc = rough.getContext('2d');

  dc.fillStyle = `rgb(${baseRGB[0]},${baseRGB[1]},${baseRGB[2]})`;
  dc.fillRect(0, 0, S, S);
  hc.fillStyle = '#909090';
  hc.fillRect(0, 0, S, S);
  rc.fillStyle = '#cfcfcf';
  rc.fillRect(0, 0, S, S);

  // Subtle blotches
  for (let i = 0; i < 650; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const rad = 6 + rng() * 28;
    const v = rng() > 0.5 ? 20 : -24;
    dc.fillStyle = v > 0 ? `rgba(215,212,202,${0.03 + rng() * 0.05})` : `rgba(38,40,36,${0.04 + rng() * 0.07})`;
    dc.beginPath();
    dc.arc(x, y, rad, 0, Math.PI * 2);
    dc.fill();
    const hv = 128 + Math.round((rng() - 0.5) * 60);
    hc.fillStyle = `rgba(${hv},${hv},${hv},0.22)`;
    hc.fillRect(x - rad * 0.5, y - rad * 0.5, rad, rad);
  }

  // Formwork seams & tie-rod holes
  dc.strokeStyle = 'rgba(42,40,36,0.35)';
  dc.lineWidth = 2;
  hc.strokeStyle = '#3c3c3c';
  hc.lineWidth = 3;
  for (let y = 0; y <= S; y += 128) {
    dc.beginPath(); dc.moveTo(0, y); dc.lineTo(S, y); dc.stroke();
    hc.beginPath(); hc.moveTo(0, y); hc.lineTo(S, y); hc.stroke();
  }
  for (let x = 0; x <= S; x += 256) {
    dc.beginPath(); dc.moveTo(x, 0); dc.lineTo(x, S); dc.stroke();
    hc.beginPath(); hc.moveTo(x, 0); hc.lineTo(x, S); hc.stroke();
  }
  for (let y = 64; y < S; y += 128) {
    for (let x = 64; x < S; x += 128) {
      dc.fillStyle = 'rgba(32,30,28,0.55)';
      dc.beginPath(); dc.arc(x, y, 4.5, 0, Math.PI * 2); dc.fill();
      hc.fillStyle = '#181818';
      hc.beginPath(); hc.arc(x, y, 5, 0, Math.PI * 2); hc.fill();
      // Faint rust drip
      const g = dc.createLinearGradient(0, y, 0, y + 36);
      g.addColorStop(0, 'rgba(92,58,36,0.22)');
      g.addColorStop(1, 'rgba(92,58,36,0)');
      dc.fillStyle = g;
      dc.fillRect(x - 3, y, 6, 36);
    }
  }

  // Fine mineral grain
  for (let i = 0; i < 4200; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const bright = rng() > 0.5;
    dc.fillStyle = bright ? 'rgba(220,218,210,0.08)' : 'rgba(28,30,28,0.10)';
    dc.fillRect(x, y, 2, 2);
    const rv = bright ? 190 : 230;
    rc.fillStyle = `rgba(${rv},${rv},${rv},0.22)`;
    rc.fillRect(x, y, 3, 3);
  }

  const nor = heightToNormalCanvas(hgt, 1.8);
  const map = wrapCanvasTex(diff, true, 1, 1);
  const normalMap = wrapCanvasTex(nor, false, 1, 1);
  const roughnessMap = wrapCanvasTex(rough, false, 1, 1);
  map.anisotropy = normalMap.anisotropy = maxAniso;
  return { map, normalMap, roughnessMap };
}

// ── Procedural Corrugated Galvanized Steel (Shutters, Roofs, Shelter) ──
function makeCorrugatedSteelPBR(baseRGB = [104, 112, 118], vertical = false, maxAniso = 8) {
  const S = 512;
  const rng = mulberry(9021);
  const diff = makeCanvas(S, S);
  const hgt = makeCanvas(S, S);
  const rough = makeCanvas(S, S);
  const dc = diff.getContext('2d');
  const hc = hgt.getContext('2d');
  const rc = rough.getContext('2d');

  const bands = 24;
  for (let p = 0; p < S; p++) {
    const t = (p / S) * bands * Math.PI * 2;
    const wave = 0.5 + 0.5 * Math.sin(t);
    const shade = 0.80 + wave * 0.34;
    const rr = Math.min(255, Math.round(baseRGB[0] * shade));
    const gg = Math.min(255, Math.round(baseRGB[1] * shade));
    const bb = Math.min(255, Math.round(baseRGB[2] * shade));
    const hv = Math.round(wave * 255);
    const rv = Math.round(115 + (1 - wave) * 65);
    dc.fillStyle = `rgb(${rr},${gg},${bb})`;
    hc.fillStyle = `rgb(${hv},${hv},${hv})`;
    rc.fillStyle = `rgb(${rv},${rv},${rv})`;
    if (vertical) {
      dc.fillRect(p, 0, 1, S); hc.fillRect(p, 0, 1, S); rc.fillRect(p, 0, 1, S);
    } else {
      dc.fillRect(0, p, S, 1); hc.fillRect(0, p, S, 1); rc.fillRect(0, p, S, 1);
    }
  }
  // Light rust & grime weathering
  for (let i = 0; i < 120; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const w = 4 + rng() * 26;
    const h = 8 + rng() * 44;
    dc.fillStyle = rng() > 0.45 ? `rgba(88,52,30,${0.05 + rng() * 0.08})` : `rgba(28,32,36,${0.06 + rng() * 0.08})`;
    dc.fillRect(x, y, w, h);
    rc.fillStyle = 'rgba(220,220,220,0.22)';
    rc.fillRect(x, y, w, h);
  }
  const nor = heightToNormalCanvas(hgt, 2.8);
  const map = wrapCanvasTex(diff, true, 1, 1);
  const normalMap = wrapCanvasTex(nor, false, 1, 1);
  const roughnessMap = wrapCanvasTex(rough, false, 1, 1);
  map.anisotropy = normalMap.anisotropy = maxAniso;
  return { map, normalMap, roughnessMap };
}

// ── Procedural Harbour Window Mullion Glass ──
function makeIndustrialWindowTex() {
  const S = 256;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, '#3a4f5e');
  g.addColorStop(0.5, '#25343f');
  g.addColorStop(1, '#1a232a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  // Subtle grime & sky reflection diagonal
  ctx.fillStyle = 'rgba(190,210,224,0.14)';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(140, 0); ctx.lineTo(50, S); ctx.lineTo(0, S);
  ctx.closePath(); ctx.fill();
  // Steel frame mullions
  ctx.strokeStyle = '#33383e';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, S - 10, S - 10);
  ctx.lineWidth = 6;
  for (let x = S / 4; x < S; x += S / 4) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, S); ctx.stroke();
  }
  for (let y = S / 2; y < S; y += S / 2) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y); ctx.stroke();
  }
  return wrapCanvasTex(c, true, 1, 1);
}

// ── Procedural Seawall with Wet Tidal Waterline Stain ──
function makeSeawallPBR(maxAniso = 8) {
  const base = makeConcretePBR([112, 114, 110], 5531, maxAniso);
  const srcCanvas = base.map.image;
  const S = srcCanvas.width;
  const ctx = srcCanvas.getContext('2d');
  const g = ctx.createLinearGradient(0, S * 0.45, 0, S);
  g.addColorStop(0, 'rgba(30,42,36,0.0)');
  g.addColorStop(0.55, 'rgba(26,38,30,0.42)');
  g.addColorStop(1, 'rgba(18,28,22,0.72)');
  ctx.fillStyle = g;
  ctx.fillRect(0, S * 0.45, S, S * 0.55);
  base.map.needsUpdate = true;
  return base;
}

export async function createMaterialLibrary(renderer) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const texLoader = new THREE.TextureLoader();

  const loadTex = (url, isSRGB, repeatX = 1, repeatY = 1) =>
    new Promise((resolve) => {
      texLoader.load(
        url,
        (t) => {
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.repeat.set(repeatX, repeatY);
          t.anisotropy = maxAniso;
          t.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          resolve(t);
        },
        undefined,
        () => resolve(null)
      );
    });

  const loadClampTex = (url, isSRGB = true) =>
    new Promise((resolve) => {
      texLoader.load(
        url,
        (t) => {
          t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
          t.anisotropy = maxAniso;
          t.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          resolve(t);
        },
        undefined,
        () => resolve(null)
      );
    });

  const [
    asphaltDiff, asphaltNor, asphaltRough,
    planksDiff, planksNor, planksRough,
    plasterDiff, plasterNor, plasterRough,
    mossDiff, grassDiff, grassNor, cliffDiff, cliffNor,
    coopSign, ferrySign, fuelSign, akichiSign,
    decalPuddle, decalCrack, decalGrime,
  ] = await Promise.all([
    loadTex('./assets/textures/pbr/asphalt_diff.webp', true, 1, 1),
    loadTex('./assets/textures/pbr/asphalt_nor.webp', false, 1, 1),
    loadTex('./assets/textures/pbr/asphalt_rough.webp', false, 1, 1),
    loadTex('./assets/textures/pbr/planks_diff.webp', true, 2, 2),
    loadTex('./assets/textures/pbr/planks_nor.webp', false, 2, 2),
    loadTex('./assets/textures/pbr/planks_rough.webp', false, 2, 2),
    loadTex('./assets/textures/pbr/plaster_diff.webp', true, 2, 2),
    loadTex('./assets/textures/pbr/plaster_nor.webp', false, 2, 2),
    loadTex('./assets/textures/pbr/plaster_rough.webp', false, 2, 2),
    loadTex('./assets/textures/env/terrain_forest_moss.webp', true, 26, 26),
    loadTex('./assets/textures/env/terrain_grass_diff.webp', true, 3, 3),
    loadTex('./assets/textures/env/terrain_grass_nor.webp', false, 26, 26),
    loadTex('./assets/textures/env/terrain_cliff_diff.webp', true, 20, 20),
    loadTex('./assets/textures/env/terrain_cliff_nor.webp', false, 20, 20),
    loadClampTex('./assets/textures/signs/harbour_coop_sign.webp', true),
    loadClampTex('./assets/textures/signs/ferry_quay_sign.png', true),
    loadClampTex('./assets/textures/signs/fuel_berth_sign.png', true),
    loadClampTex('./assets/textures/signs/akichi_lot_sign.png', true),
    loadClampTex('./assets/textures/decals/decal_puddle_mask.png', true),
    loadClampTex('./assets/textures/decals/decal_asphalt_crack.png', true),
    loadClampTex('./assets/textures/decals/decal_grime_strip.webp', true),
  ]);

  const brick = makeBrickPBR(maxAniso);
  const concrete = makeConcretePBR([118, 117, 111], 7711, maxAniso);
  const concreteDark = makeConcretePBR([84, 86, 82], 3199, maxAniso);
  const seawallTex = makeSeawallPBR(maxAniso);
  const shutter = makeCorrugatedSteelPBR([132, 138, 142], false, maxAniso);
  const roofMetal = makeCorrugatedSteelPBR([82, 92, 100], true, maxAniso);
  const winTex = makeIndustrialWindowTex();

  const cloneRep = (tex, rx, ry) => {
    if (!tex) return null;
    const c = tex.clone();
    c.repeat.set(rx, ry);
    c.needsUpdate = true;
    return c;
  };

  return {
    raw: { mossDiff, grassDiff, grassNor, cliffDiff, cliffNor, plasterDiff },
    asphaltWet: new THREE.MeshStandardMaterial({
      map: cloneRep(asphaltDiff, 24, 2.2),
      normalMap: cloneRep(asphaltNor, 24, 2.2),
      roughnessMap: cloneRep(asphaltRough, 24, 2.2),
      color: 0xadb2b8,
      roughness: 0.56,
      metalness: 0.05,
    }),
    asphaltCurve: new THREE.MeshStandardMaterial({
      map: asphaltDiff,
      normalMap: asphaltNor,
      roughnessMap: asphaltRough,
      color: 0xb2b6bc,
      roughness: 0.58,
      metalness: 0.04,
    }),
    asphaltDry: new THREE.MeshStandardMaterial({
      map: cloneRep(asphaltDiff, 20, 6),
      normalMap: cloneRep(asphaltNor, 20, 6),
      roughnessMap: cloneRep(asphaltRough, 20, 6),
      color: 0xc2c2be,
      roughness: 0.80,
      metalness: 0.0,
    }),
    wharfConcrete: new THREE.MeshStandardMaterial({
      map: cloneRep(concrete.map, 14, 1),
      normalMap: cloneRep(concrete.normalMap, 14, 1),
      roughnessMap: cloneRep(concrete.roughnessMap, 14, 1),
      color: 0xd0d0cc,
      roughness: 0.82,
      metalness: 0.0,
    }),
    quayConcrete: new THREE.MeshStandardMaterial({
      map: cloneRep(concrete.map, 2, 3.5),
      normalMap: cloneRep(concrete.normalMap, 2, 3.5),
      roughnessMap: cloneRep(concrete.roughnessMap, 2, 3.5),
      color: 0xd0d0cc,
      roughness: 0.82,
      metalness: 0.0,
    }),
    concreteWall: new THREE.MeshStandardMaterial({
      map: cloneRep(concrete.map, 3, 2),
      normalMap: cloneRep(concrete.normalMap, 3, 2),
      roughnessMap: cloneRep(concrete.roughnessMap, 3, 2),
      color: 0xc8c7c1,
      roughness: 0.88,
      metalness: 0.0,
    }),
    concreteDark: new THREE.MeshStandardMaterial({
      map: cloneRep(concreteDark.map, 2, 1),
      normalMap: cloneRep(concreteDark.normalMap, 2, 1),
      roughnessMap: cloneRep(concreteDark.roughnessMap, 2, 1),
      color: 0xc6c8c6,
      roughness: 0.90,
      metalness: 0.0,
    }),
    seawall: new THREE.MeshStandardMaterial({
      map: cloneRep(seawallTex.map, 18, 1),
      normalMap: cloneRep(seawallTex.normalMap, 18, 1),
      roughnessMap: cloneRep(seawallTex.roughnessMap, 18, 1),
      color: 0xcfd2ce,
      roughness: 0.72,
      metalness: 0.0,
    }),
    brickWall: new THREE.MeshStandardMaterial({
      map: cloneRep(brick.map, 4, 2),
      normalMap: cloneRep(brick.normalMap, 4, 2),
      roughnessMap: cloneRep(brick.roughnessMap, 4, 2),
      color: 0xe6dcd4,
      roughness: 0.90,
      metalness: 0.0,
    }),
    plasterWall: new THREE.MeshStandardMaterial({
      map: plasterDiff,
      normalMap: plasterNor,
      roughnessMap: plasterRough,
      color: 0xcfc9be,
      roughness: 0.92,
      metalness: 0.0,
    }),
    shutterSteel: new THREE.MeshStandardMaterial({
      map: cloneRep(shutter.map, 1, 1.5),
      normalMap: cloneRep(shutter.normalMap, 1, 1.5),
      roughnessMap: cloneRep(shutter.roughnessMap, 1, 1.5),
      color: 0xd0d6da,
      roughness: 0.56,
      metalness: 0.62,
    }),
    roofMetal: new THREE.MeshStandardMaterial({
      map: cloneRep(roofMetal.map, 5, 3),
      normalMap: cloneRep(roofMetal.normalMap, 5, 3),
      roughnessMap: cloneRep(roofMetal.roughnessMap, 5, 3),
      color: 0xbac4cc,
      roughness: 0.52,
      metalness: 0.55,
    }),
    galvSteel: new THREE.MeshStandardMaterial({
      color: 0x7a8085,
      roughness: 0.45,
      metalness: 0.78,
    }),
    oldSteel: new THREE.MeshStandardMaterial({
      color: 0x484d52,
      roughness: 0.62,
      metalness: 0.68,
    }),
    marineDoor: new THREE.MeshStandardMaterial({
      color: 0x4f687a,
      roughness: 0.55,
      metalness: 0.45,
    }),
    rubberBlack: new THREE.MeshStandardMaterial({
      color: 0x1d1f21,
      roughness: 0.88,
      metalness: 0.05,
    }),
    fuelTankPaint: new THREE.MeshStandardMaterial({
      color: 0xd4dad6,
      roughness: 0.48,
      metalness: 0.35,
    }),
    dumpsterGreen: new THREE.MeshStandardMaterial({
      color: 0x2d4e3b,
      roughness: 0.68,
      metalness: 0.35,
    }),
    industrialWindow: new THREE.MeshStandardMaterial({
      map: winTex,
      roughness: 0.22,
      metalness: 0.45,
      emissive: 0x1f2b33,
      emissiveIntensity: 0.15,
    }),
    woodCrate: new THREE.MeshStandardMaterial({
      map: planksDiff,
      normalMap: planksNor,
      roughnessMap: planksRough,
      color: 0xc2ab8e,
      roughness: 0.88,
      metalness: 0.0,
    }),
    roadLineWhite: new THREE.MeshStandardMaterial({
      color: 0xd8d8d0,
      roughness: 0.82,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    rope: new THREE.MeshStandardMaterial({
      color: 0x7a6440,
      roughness: 0.94,
      metalness: 0.0,
    }),
    wireDark: new THREE.MeshStandardMaterial({
      color: 0x121315,
      roughness: 0.65,
      metalness: 0.25,
    }),
    akichiEarth: new THREE.MeshStandardMaterial({
      map: grassDiff,
      normalMap: cloneRep(grassNor, 0.2, 0.2),
      color: 0xcab892,
      roughness: 0.96,
      metalness: 0.0,
    }),
    lampBulb: new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffc670,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    }),
    signCoop: new THREE.MeshStandardMaterial({ map: coopSign, roughness: 0.58, metalness: 0.05 }),
    signFerry: new THREE.MeshStandardMaterial({ map: ferrySign, roughness: 0.58, metalness: 0.05 }),
    signFuel: new THREE.MeshStandardMaterial({ map: fuelSign, roughness: 0.58, metalness: 0.05 }),
    signAkichi: new THREE.MeshStandardMaterial({ map: akichiSign, roughness: 0.66, metalness: 0.0 }),
    decalPuddle: new THREE.MeshStandardMaterial({
      map: decalPuddle,
      alphaMap: decalPuddle,
      color: 0x3b4550,
      transparent: true,
      opacity: 0.68,
      roughness: 0.06,
      metalness: 0.18,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    decalCrack: new THREE.MeshStandardMaterial({
      map: decalCrack,
      transparent: true,
      opacity: 0.72,
      roughness: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    decalGrime: new THREE.MeshStandardMaterial({
      map: decalGrime,
      transparent: true,
      opacity: 0.55,
      roughness: 0.90,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  };
}

const _envCache = { overcast: null, dusk: null, overcastP: null, duskP: null };

function loadHdrEnv(renderer, url) {
  return new Promise((resolve) => {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const rgbe = new RGBELoader();
    rgbe.load(
      url,
      (tex) => {
        const rt = pmrem.fromEquirectangular(tex);
        pmrem.dispose();
        resolve({ bg: tex, env: rt.texture });
      },
      undefined,
      (err) => {
        pmrem.dispose();
        console.warn('[ATR-ENV] HDR load failed:', url, err);
        resolve(null);
      }
    );
  });
}

export function loadOvercastEnvMap(renderer) {
  if (_envCache.overcast) return Promise.resolve(_envCache.overcast);
  if (!_envCache.overcastP) {
    _envCache.overcastP = loadHdrEnv(renderer, './assets/textures/env/sky_overcast_1k.hdr').then((em) => {
      _envCache.overcast = em;
      return em;
    });
  }
  return _envCache.overcastP;
}

export function loadDuskEnvMap(renderer) {
  if (_envCache.dusk) return Promise.resolve(_envCache.dusk);
  if (!_envCache.duskP) {
    _envCache.duskP = loadHdrEnv(renderer, './assets/textures/env/sky_dusk_1k.hdr').then((em) => {
      _envCache.dusk = em;
      return em;
    });
  }
  return _envCache.duskP;
}

export async function loadEnvironmentMaps(renderer) {
  const [overcast, dusk] = await Promise.all([
    loadOvercastEnvMap(renderer),
    loadDuskEnvMap(renderer),
  ]);
  return { overcast, dusk };
}

/**
 * Fix URP->Three.js material fidelity on loaded GLBs:
 *  - Thuan_Hair_Cards: strict cutout alphaTest=0.34, double-sided, depthWrite=true (zero translucent halo!)
 *  - Natural matte cloth & skin roughness (non-plastic!)
 *  - Clear glass transparency on shop, R-WASH & vending machines
 *  - Preserve vertex colors where geometry provides COLOR_0
 */
export function enhanceGltfMaterials(root, label = '', castShadow = true, receiveShadow = true) {
  const isActor = /thuan|ruta/i.test(label);
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = castShadow;
    obj.receiveShadow = receiveShadow;
    const hasVCol = Boolean(obj.geometry?.attributes?.color);
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!m) continue;
      const mn = `${m.name || ''} ${obj.name || ''}`.toLowerCase();

      // Fix Thuan feathered cutout silk hair cards (Pass 13B rule!)
      if (mn.includes('thuan_hair_cards') || mn.includes('hair_card')) {
        m.alphaTest = 0.34;
        m.transparent = false;
        m.depthWrite = true;
        m.side = THREE.DoubleSide;
        if (m.roughness !== undefined) m.roughness = 0.56;
        if (m.metalness !== undefined) m.metalness = 0.04;
        m.needsUpdate = true;
        continue;
      }

      if (mn.includes('hair') || mn.includes('plait') || mn.includes('braid')) {
        if (m.roughness !== undefined) m.roughness = 0.58;
        if (m.metalness !== undefined) m.metalness = 0.04;
        m.side = THREE.DoubleSide;
        m.needsUpdate = true;
        continue;
      }

      if (hasVCol && !m.map && m.vertexColors !== undefined) {
        m.vertexColors = true;
      }

      if (mn.includes('glass') || mn.includes('vending_glass') || mn.includes('doorglass')) {
        m.transparent = true;
        m.opacity = mn.includes('vending') ? 0.16 : 0.24;
        m.roughness = 0.08;
        m.metalness = 0.1;
        m.depthWrite = false;
        obj.castShadow = false;
        m.needsUpdate = true;
        continue;
      }

      if (isActor) {
        if (mn.includes('skin') || mn.includes('face') || mn.includes('arm') || mn.includes('leg') || mn.includes('body')) {
          m.roughness = 0.78;
          m.metalness = 0.0;
        } else if (mn.includes('jumper') || mn.includes('roll neck') || mn.includes('pleated') || mn.includes('dress') || mn.includes('collar') || mn.includes('sash') || mn.includes('bow')) {
          m.roughness = 0.90;
          m.metalness = 0.0;
          m.side = THREE.DoubleSide;
        } else if (mn.includes('boot')) {
          m.roughness = 0.42;
          m.metalness = 0.08;
        } else if (mn.includes('eye') || mn.includes('cornea')) {
          m.roughness = 0.08;
          m.metalness = 0.0;
        }
        m.needsUpdate = true;
      }

      // Forest foliage cutout cards
      if (mn.includes('leaf') || mn.includes('leaves') || mn.includes('needle') || mn.includes('fern') || mn.includes('shrub') || mn.includes('branch') || mn.includes('twig') || mn.includes('foliage')) {
        if (m.map || m.alphaMap) {
          m.alphaTest = 0.36;
          m.transparent = false;
          m.depthWrite = true;
          m.side = THREE.DoubleSide;
          if (m.roughness !== undefined) m.roughness = 0.85;
        }
        m.needsUpdate = true;
      }
    }
  });
}

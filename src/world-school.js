import * as THREE from '../vendor/three.module.js';

/**
 * Marine Electrical Engineering & Navigation School (V4.1) — R03 Limehouse-Level Polish Pass
 *
 * Placement (W2 — Main Street west of West_Brick_Warehouse, unchanged from R02):
 *   Three.js world root: (-36.50, 0.12, -11.90)  [Unity: uX=-36.50, Y=+0.12, uZ=+11.90]
 *   Rotation: identity, Scale: 1.0 (metres, Y-up)
 *   Unmodified V4.1 GLB SHA-256: 4ffa80b36d6c5c7d4a76620307b33328ba9993f5e2e897c40590810aae19ee8c
 *
 * R03 Refinement Highlights:
 *  - World-scale fair-faced architectural concrete panel PBR (1024px albedo + normal + roughness)
 *  - Standing-seam 3D ribbed fjord-blue fascia band + overhanging water-table plinth & drip caps
 *  - Structurally connected steel canopy: wall ledger beam, C-channel frame, purlins, cedar soffits,
 *    and vector-computed diagonal steel struts bolted flush into wall gussets & canopy clevis brackets
 *  - Deeply recessed (0.18m) multi-part South windows with beveled sills, mullions & dusk blind glow
 *  - Brushed-steel framed signboard on 4 standoffs + linear overhead dusk sign-wash light bar
 *  - Zero-cost indoor contact-shadow decals under desks, benches, credenza & storage shelves S-03..S-05
 *  - Balanced natural window daylight fill vs. warm luminaire contrast (Day & Dusk)
 *  - Exact indoor occupancy helper isInsideSchool() with 1.0m doorway hysteresis for exterior culling
 */

export const SCHOOL_WORLD_POS = new THREE.Vector3(-36.50, 0.12, -11.90);
export const SCHOOL_EXT_BOUNDS = {
  minX: -11.55,
  maxX: 5.16,
  minZ: -5.68,
  maxZ: 5.68,
};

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

function heightToNormalCanvas(hCanvas, strength = 1.9) {
  const w = hCanvas.width;
  const h = hCanvas.height;
  const src = hCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const out = makeCanvas(w, h);
  const ctx = out.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const s = (x, y) => src[((((y % h) + h) % h) * w + (((x % w) + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (s(x + 1, y) - s(x - 1, y)) * strength;
      const dy = (s(x, y + 1) - s(x, y - 1)) * strength;
      const nx = -dx, ny = dy, nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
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

function wrapTex(canvas, isSRGB, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  t.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

// ── Fair-faced Japanese coastal architectural concrete panels (1024px, crisp 1:1 metre joints) ──
function makeArchConcretePBR(baseRGB = [188, 186, 179], seed = 2041, panelCols = 2, panelRows = 1) {
  const S = 1024;
  const rng = mulberry(seed);
  const diff = makeCanvas(S, S);
  const hgt = makeCanvas(S, S);
  const rough = makeCanvas(S, S);
  const dc = diff.getContext('2d');
  const hc = hgt.getContext('2d');
  const rc = rough.getContext('2d');

  dc.fillStyle = `rgb(${baseRGB[0]},${baseRGB[1]},${baseRGB[2]})`;
  dc.fillRect(0, 0, S, S);
  hc.fillStyle = '#a0a0a0';
  hc.fillRect(0, 0, S, S);
  rc.fillStyle = '#d8d8d8';
  rc.fillRect(0, 0, S, S);

  const pw = S / panelCols;
  const ph = S / panelRows;

  // Per-panel subtle tone variation (authentic poured concrete lift panels!)
  for (let r = 0; r < panelRows; r++) {
    for (let c = 0; c < panelCols; c++) {
      const shift = Math.round((rng() - 0.5) * 14);
      dc.fillStyle = `rgb(${baseRGB[0] + shift},${baseRGB[1] + shift},${baseRGB[2] + shift - 1})`;
      dc.fillRect(c * pw, r * ph, pw, ph);
    }
  }

  // Soft aggregate clouding (low contrast — realistic, never blotchy!)
  for (let i = 0; i < 900; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const rad = 10 + rng() * 44;
    const light = rng() > 0.5;
    dc.fillStyle = light ? `rgba(225,223,216,${0.015 + rng() * 0.025})` : `rgba(88,90,86,${0.015 + rng() * 0.028})`;
    dc.beginPath(); dc.arc(x, y, rad, 0, Math.PI * 2); dc.fill();
  }

  // Subtle vertical coastal rain runoff near top edge of each panel
  for (let x = 0; x < S; x += 6) {
    const len = 30 + rng() * 140;
    const alpha = 0.02 + rng() * 0.045;
    const grad = dc.createLinearGradient(0, 0, 0, len);
    grad.addColorStop(0, `rgba(62,66,62,${alpha})`);
    grad.addColorStop(1, 'rgba(62,66,62,0)');
    dc.fillStyle = grad;
    dc.fillRect(x, 0, 5, len);
  }

  // Crisp chamfered panel joint reveals & tie-rod cone holes
  for (let c = 0; c <= panelCols; c++) {
    const jx = Math.round(c * pw);
    dc.fillStyle = 'rgba(72,72,68,0.42)'; dc.fillRect(jx - 3, 0, 6, S);
    dc.fillStyle = 'rgba(215,213,206,0.25)'; dc.fillRect(jx + 3, 0, 3, S);
    hc.fillStyle = '#383838'; hc.fillRect(jx - 4, 0, 8, S);
  }
  for (let r = 0; r <= panelRows; r++) {
    const jy = Math.round(r * ph);
    dc.fillStyle = 'rgba(72,72,68,0.42)'; dc.fillRect(0, jy - 3, S, 6);
    hc.fillStyle = '#383838'; hc.fillRect(0, jy - 4, S, 8);
  }
  // Tie-rod dimples (2×3 architectural grid per panel)
  for (let r = 0; r < panelRows; r++) {
    for (let c = 0; c < panelCols; c++) {
      for (const fx of [0.2, 0.8]) {
        for (const fy of [0.22, 0.5, 0.78]) {
          const tx = c * pw + pw * fx;
          const ty = r * ph + ph * fy;
          dc.fillStyle = 'rgba(76,76,72,0.52)';
          dc.beginPath(); dc.arc(tx, ty, 6.5, 0, Math.PI * 2); dc.fill();
          dc.fillStyle = 'rgba(48,48,46,0.65)';
          dc.beginPath(); dc.arc(tx, ty, 3.5, 0, Math.PI * 2); dc.fill();
          hc.fillStyle = '#202020';
          hc.beginPath(); hc.arc(tx, ty, 6.5, 0, Math.PI * 2); hc.fill();
          // Tiny rust/moisture sigh under tie hole
          const g = dc.createLinearGradient(0, ty, 0, ty + 34);
          g.addColorStop(0, 'rgba(92,82,66,0.16)');
          g.addColorStop(1, 'rgba(92,82,66,0)');
          dc.fillStyle = g;
          dc.fillRect(tx - 3, ty, 6, 34);
        }
      }
    }
  }

  // Fine mineral tooth
  for (let i = 0; i < 6500; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const bright = rng() > 0.5;
    dc.fillStyle = bright ? 'rgba(235,233,228,0.06)' : 'rgba(54,54,50,0.06)';
    dc.fillRect(x, y, 2, 2);
    const rv = bright ? 205 : 238;
    rc.fillStyle = `rgba(${rv},${rv},${rv},0.22)`;
    rc.fillRect(x, y, 3, 3);
  }

  const nor = heightToNormalCanvas(hgt, 2.0);
  return {
    baseDiff: diff,
    baseNor: nor,
    baseRough: rough,
    makeMat(rx, ry, tint = 0xffffff, roughVal = 0.86) {
      return new THREE.MeshStandardMaterial({
        color: tint,
        map: wrapTex(diff, true, rx, ry),
        normalMap: wrapTex(nor, false, rx, ry),
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: wrapTex(rough, false, rx, ry),
        roughness: roughVal,
        metalness: 0.0,
      });
    },
  };
}

// ── Soft rounded-rect contact shadow decal (zero real-time shadow cost!) ──
function makeContactShadowTex() {
  const S = 256;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  const g = ctx.createRadialGradient(S * 0.5, S * 0.5, S * 0.14, S * 0.5, S * 0.5, S * 0.5);
  g.addColorStop(0, 'rgba(10, 14, 18, 0.42)');
  g.addColorStop(0.55, 'rgba(10, 14, 18, 0.24)');
  g.addColorStop(1, 'rgba(10, 14, 18, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ── Recessed blind interior backing texture for South facade windows ──
function makeWindowInteriorTex() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#364959');
  g.addColorStop(0.45, '#253542');
  g.addColorStop(1, '#19232b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  // Subtle horizontal venetian blind slats in upper half
  for (let y = 10; y < 130; y += 9) {
    ctx.fillStyle = y % 18 === 0 ? 'rgba(182,196,208,0.22)' : 'rgba(120,136,148,0.12)';
    ctx.fillRect(0, y, 256, 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeSchoolSignTexture() {
  const c = makeCanvas(1024, 256);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#1d374e');
  g.addColorStop(1, '#15293b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#cfa152';
  ctx.fillRect(22, 22, c.width - 44, 5);
  ctx.fillRect(22, c.height - 27, c.width - 44, 5);
  ctx.strokeStyle = 'rgba(235, 240, 245, 0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(22, 22, c.width - 44, c.height - 44);
  ctx.save();
  ctx.translate(104, 128);
  ctx.strokeStyle = '#e7c57c';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(0, 0, 42, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -32); ctx.lineTo(0, 32); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-22, -6); ctx.lineTo(22, -6); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 4, 24, 0.25 * Math.PI, 0.75 * Math.PI); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#f4f7fa';
  ctx.font = '700 44px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('MARINE ELECTRICAL SCHOOL', 176, 98);
  ctx.fillStyle = '#bfd8eb';
  ctx.font = '600 32px "Hiragino Sans", "Noto Sans JP", sans-serif';
  ctx.fillText('港町舶用電気学校  •  CLASSROOM & WORKSHOP', 178, 156);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeDoorLabelTexture(text, sub) {
  const c = makeCanvas(512, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1b3145';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#c8d9e6';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = '#f2f5f8';
  ctx.font = '700 34px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 48);
  ctx.fillStyle = '#b8d0e4';
  ctx.font = '500 22px "Hiragino Sans", sans-serif';
  ctx.fillText(sub, 256, 90);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Vector-computed steel strut guaranteed flush at BOTH endpoints (a and b)!
function addStrutBetween(parent, a, b, radius, mat, name = '') {
  const diff = new THREE.Vector3().subVectors(b, a);
  const len = diff.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 10), mat);
  if (name) m.name = name;
  m.position.addVectors(a, b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
  m.castShadow = true;
  parent.add(m);
  return m;
}

function makeACUnit(mats) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.62, 0.34), mats.concreteWall);
  body.castShadow = true;
  g.add(body);
  const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 16), mats.rubberBlack);
  fan.rotation.x = Math.PI / 2;
  fan.position.set(-0.14, 0.02, 0.16);
  g.add(fan);
  const grille = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.23, 16), mats.galvSteel);
  grille.position.set(-0.14, 0.02, 0.185);
  g.add(grille);
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.38), mats.oldSteel);
  bracket.position.set(0, -0.33, 0);
  g.add(bracket);
  return g;
}

export class MarineElectricalSchool {
  constructor(scene, gltfLoader, mats, colliders, interactables, lampLights, buildingLights, callbacks = {}) {
    this.scene = scene;
    this.gltfLoader = gltfLoader;
    this.mats = mats;
    this.colliders = colliders;
    this.interactables = interactables;
    this.lampLights = lampLights;
    this.buildingLights = buildingLights;
    this.cb = callbacks;

    this.root = new THREE.Group();
    this.root.name = 'Marine_Electrical_School_W2';
    this.root.position.copy(SCHOOL_WORLD_POS);
    scene.add(this.root);
    this.root.updateMatrixWorld(true);

    this.exteriorGroup = new THREE.Group();
    this.exteriorGroup.name = 'School_Exterior_Shell';
    this.root.add(this.exteriorGroup);

    this.interiorGroup = new THREE.Group();
    this.interiorGroup.name = 'School_Interior_V4_1';
    this.interiorGroup.visible = false;
    this.root.add(this.interiorGroup);

    this.interiorLoaded = false;
    this.loadingPromise = null;
    this.interiorLights = [];
    this.windowDayLights = [];
    this.duskWindowBacks = [];
    this.signWashLight = null;
    this.sconceBulbs = [];
    this.wasInside = false;

    // Authored door state (open +83° authored, closed -90° intended)
    this.workshopDoor = null;
    this.doorOpen = true;
    this.doorTargetYaw = THREE.MathUtils.degToRad(83);
    this.doorCurrentYaw = THREE.MathUtils.degToRad(83);
    this.doorClosedCollider = null;
    this.doorInteractable = null;

    this.anchors = {
      spawn: this.localToWorld(0, 0.006, 4.65),
      portalThreshold: this.localToWorld(-4.75, 0.006, -2.21),
      portalInside: this.localToWorld(-5.18, 0.006, -2.21),
      meter: this.localToWorld(-7.92, 1.118, -1.91),
      tp: [],
    };
    this.inspectedPoint = null;

    this.buildExteriorShell();
    this.buildContactShadows();
    this.buildColliders();
    this.root.updateMatrixWorld(true);
  }

  localToWorld(lx, ly, lz) {
    return new THREE.Vector3(lx, ly, lz).add(SCHOOL_WORLD_POS);
  }

  isInsideSchool(playerPos) {
    // 1.0 m hysteresis zone at South doorway (threeZ = -7.2 .. -6.2) so town restores before exiting!
    return (
      playerPos.x >= -47.9 &&
      playerPos.x <= -31.5 &&
      playerPos.z >= -17.4 &&
      playerPos.z <= -7.2
    );
  }

  addLocalBox(parent, w, h, d, lx, ly, lz, mat, cast = true, receive = true, name = '') {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    if (name) m.name = name;
    m.position.set(lx, ly, lz);
    m.castShadow = cast;
    m.receiveShadow = receive;
    parent.add(m);
    return m;
  }

  addLocalCollider(name, x0, x1, y0, y1, z0, z1) {
    const c = {
      name,
      box: new THREE.Box3(
        new THREE.Vector3(
          SCHOOL_WORLD_POS.x + Math.min(x0, x1),
          SCHOOL_WORLD_POS.y + y0,
          SCHOOL_WORLD_POS.z + Math.min(z0, z1)
        ),
        new THREE.Vector3(
          SCHOOL_WORLD_POS.x + Math.max(x0, x1),
          SCHOOL_WORLD_POS.y + y1,
          SCHOOL_WORLD_POS.z + Math.max(z0, z1)
        )
      ),
    };
    this.colliders.push(c);
    return c;
  }

  // Deeply recessed (0.18 m) multi-part architectural window bay on South facade
  addRecessedWindow(parent, wx, wy, zOuter, w, h, surroundMat, frameMat, glassMat, backingTex) {
    const recessD = 0.20;
    const wg = new THREE.Group();
    wg.position.set(wx, wy, zOuter);

    // Splayed concrete surround frame proud of wall face
    this.addLocalBox(wg, w + 0.24, 0.14, 0.12, 0, h * 0.5 + 0.07, 0.04, surroundMat); // lintel
    this.addLocalBox(wg, 0.12, h + 0.08, 0.11, -(w * 0.5 + 0.06), 0, 0.035, surroundMat); // jamb L
    this.addLocalBox(wg, 0.12, h + 0.08, 0.11, w * 0.5 + 0.06, 0, 0.035, surroundMat); // jamb R
    // Beveled overhanging sill with drip edge
    this.addLocalBox(wg, w + 0.36, 0.09, 0.24, 0, -(h * 0.5 + 0.045), 0.10, surroundMat);
    this.addLocalBox(wg, w + 0.32, 0.04, 0.12, 0, -(h * 0.5 + 0.10), 0.14, surroundMat);

    // Dark recessed reveal jambs inside opening
    const innerBackMat = new THREE.MeshStandardMaterial({
      map: backingTex,
      roughness: 0.72,
      metalness: 0.08,
      emissive: 0xffe4b8,
      emissiveIntensity: 0.04,
    });
    this.duskWindowBacks.push(innerBackMat);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.06, h - 0.06), innerBackMat);
    back.position.set(0, 0, 0.008);
    wg.add(back);

    // Outer graphite aluminum frame + inner transoms + vertical mullions (recessed behind surround!)
    this.addLocalBox(wg, w, 0.07, 0.08, 0, h * 0.5 - 0.035, 0.055, frameMat, false, false);
    this.addLocalBox(wg, w, 0.07, 0.08, 0, -h * 0.5 + 0.035, 0.055, frameMat, false, false);
    this.addLocalBox(wg, 0.07, h, 0.08, -w * 0.5 + 0.035, 0, 0.055, frameMat, false, false);
    this.addLocalBox(wg, 0.07, h, 0.08, w * 0.5 - 0.035, 0, 0.055, frameMat, false, false);
    // Vertical mullions (3 bays) + horizontal transom
    for (const mx of [-w * 0.17, w * 0.17]) {
      this.addLocalBox(wg, 0.045, h - 0.08, 0.06, mx, 0, 0.055, frameMat, false, false);
    }
    this.addLocalBox(wg, w - 0.08, 0.045, 0.06, 0, h * 0.14, 0.055, frameMat, false, false);

    // Crisp reflective double-glazing pane seated inside frame
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.08, h - 0.08), glassMat);
    glass.position.set(0, 0, 0.068);
    wg.add(glass);

    // Subtle metallic flashing over lintel
    this.addLocalBox(wg, w + 0.28, 0.03, 0.14, 0, h * 0.5 + 0.15, 0.06, this.mats.galvSteel, false, false);
    parent.add(wg);
  }

  buildExteriorShell() {
    const g = this.exteriorGroup;
    const { minX, maxX, minZ, maxZ } = SCHOOL_EXT_BOUNDS;
    const wallT = 0.28;
    const wallH = 4.18;
    const totalW = maxX - minX;   // 16.71 m
    const totalD = maxZ - minZ;   // 11.36 m
    const midX = (minX + maxX) * 0.5;
    const midZ = (minZ + maxZ) * 0.5;

    // Dedicated world-scale fair-faced architectural concrete PBR (1:1 metre scale!)
    const archConc = makeArchConcretePBR([196, 193, 185], 2041, 2, 1);
    const southWMat = archConc.makeMat(3.5, 1.4, 0xf6f4ef, 0.88);
    const southEMat = archConc.makeMat(1.4, 1.4, 0xf6f4ef, 0.88);
    const sideWallMat = archConc.makeMat(3.8, 1.4, 0xf2f0eb, 0.88);
    const northWallMat = archConc.makeMat(5.2, 1.4, 0xeeece6, 0.89);

    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x464a4c,
      map: this.mats.concreteDark.map,
      normalMap: this.mats.concreteDark.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.90,
      metalness: 0.0,
    });
    const fjordBandMat = new THREE.MeshStandardMaterial({
      color: 0x1e384e,
      roughness: 0.56,
      metalness: 0.28,
    });
    const cedarMat = new THREE.MeshStandardMaterial({
      map: this.mats.woodCrate.map,
      normalMap: this.mats.woodCrate.normalMap,
      color: 0xa67a50,
      roughness: 0.72,
      metalness: 0.0,
    });
    const frameDarkMat = new THREE.MeshStandardMaterial({
      color: 0x262c32,
      roughness: 0.42,
      metalness: 0.68,
    });
    const brushedSteelMat = new THREE.MeshStandardMaterial({
      color: 0x9aa4ac,
      roughness: 0.34,
      metalness: 0.82,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc8a454,
      roughness: 0.38,
      metalness: 0.78,
    });
    const surroundMat = new THREE.MeshStandardMaterial({
      color: 0x868a8a,
      roughness: 0.84,
      metalness: 0.0,
    });
    const winGlassMat = new THREE.MeshStandardMaterial({
      color: 0xa8c8dc,
      roughness: 0.06,
      metalness: 0.22,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    const canopyGlassMat = new THREE.MeshStandardMaterial({
      color: 0x9cbdd0,
      roughness: 0.12,
      metalness: 0.24,
      transparent: true,
      opacity: 0.46,
      side: THREE.DoubleSide,
    });
    const winBackTex = makeWindowInteriorTex();

    // ── Concrete foundation water-table plinth + overhanging beveled drip cap ──
    this.addLocalBox(g, totalW + 0.18, 0.22, 0.42, midX, -0.05, maxZ - 0.12, plinthMat, false, true);
    this.addLocalBox(g, totalW + 0.18, 0.22, 0.42, midX, -0.05, minZ + 0.12, plinthMat, false, true);
    this.addLocalBox(g, 0.42, 0.22, totalD + 0.18, minX + 0.12, -0.05, midZ, plinthMat, false, true);
    this.addLocalBox(g, 0.42, 0.22, totalD + 0.18, maxX - 0.12, -0.05, midZ, plinthMat, false, true);

    // ── SOUTH WALL (Z = +5.40 .. +5.68) facing Main Street & harbour — real open doorway X[-1.15..+1.15] ──
    const sZ = maxZ - wallT * 0.5;
    this.addLocalBox(g, 10.40, wallH, wallT, -6.35, wallH * 0.5, sZ, southWMat, true, true, 'School_Wall_SouthW');
    this.addLocalBox(g, 4.01, wallH, wallT, 3.155, wallH * 0.5, sZ, southEMat, true, true, 'School_Wall_SouthE');
    this.addLocalBox(g, 2.30, wallH - 2.52, wallT, 0, 2.52 + (wallH - 2.52) * 0.5, sZ, southEMat, true, true);

    // Charcoal water-table plinth + overhanging drip cap along South facade
    this.addLocalBox(g, 10.44, 0.62, 0.08, -6.35, 0.31, maxZ + 0.04, plinthMat);
    this.addLocalBox(g, 10.48, 0.06, 0.13, -6.35, 0.64, maxZ + 0.065, surroundMat);
    this.addLocalBox(g, 4.05, 0.62, 0.08, 3.155, 0.31, maxZ + 0.04, plinthMat);
    this.addLocalBox(g, 4.09, 0.06, 0.13, 3.155, 0.64, maxZ + 0.065, surroundMat);

    // Upper fjord-blue standing-seam cladding band with REAL 3D raised vertical ribs + drip flashing!
    this.addLocalBox(g, totalW + 0.08, 0.72, 0.06, midX, 3.74, maxZ + 0.03, fjordBandMat);
    this.addLocalBox(g, totalW + 0.14, 0.045, 0.12, midX, 3.38, maxZ + 0.06, frameDarkMat);
    this.addLocalBox(g, totalW + 0.14, 0.045, 0.12, midX, 4.10, maxZ + 0.06, frameDarkMat);
    for (let rx = minX + 0.35; rx <= maxX - 0.25; rx += 0.55) {
      if (rx > -2.7 && rx < 2.7) continue; // clear behind signboard!
      this.addLocalBox(g, 0.032, 0.70, 0.04, rx, 3.74, maxZ + 0.075, fjordBandMat, false, false);
    }

    // 3 Deeply recessed multi-part South windows with sills, surrounds, mullions & dusk glow
    this.addRecessedWindow(g, -8.85, 2.02, maxZ, 2.10, 1.48, surroundMat, frameDarkMat, winGlassMat, winBackTex);
    this.addRecessedWindow(g, -6.20, 2.02, maxZ, 2.10, 1.48, surroundMat, frameDarkMat, winGlassMat, winBackTex);
    this.addRecessedWindow(g, 3.15, 2.02, maxZ, 2.10, 1.48, surroundMat, frameDarkMat, winGlassMat, winBackTex);

    // Open South entrance steel portal surround + flush concrete step with tactile brass/charcoal nosing
    this.addLocalBox(g, 0.16, 2.56, wallT + 0.14, -1.14, 1.28, sZ, frameDarkMat);
    this.addLocalBox(g, 0.16, 2.56, wallT + 0.14, 1.14, 1.28, sZ, frameDarkMat);
    this.addLocalBox(g, 2.44, 0.16, wallT + 0.14, 0, 2.56, sZ, frameDarkMat);

    this.addLocalBox(g, 3.80, 0.08, 1.68, 0, -0.02, maxZ + 0.78, this.mats.concreteWall, false, true);
    this.addLocalBox(g, 2.34, 0.02, 0.09, 0, 0.025, maxZ + 1.56, brassMat, false, true); // tactile step nosing
    this.addLocalBox(g, 1.98, 0.018, 0.92, 0, 0.024, maxZ + 0.34, this.mats.rubberBlack, false, true); // entry mat

    // Flanged brushed-galvanized handrails with curved top return anchored firmly into threshold slab
    for (const hx of [-1.62, 1.62]) {
      for (const hz of [maxZ + 0.25, maxZ + 1.38]) {
        this.addLocalBox(g, 0.14, 0.025, 0.14, hx, 0.032, hz, frameDarkMat); // bolted base flange
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.94, 10), brushedSteelMat);
        post.position.set(hx, 0.50, hz); post.castShadow = true; g.add(post);
      }
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.22, 10), brushedSteelMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(hx, 0.97, maxZ + 0.815); rail.castShadow = true; g.add(rail);
    }

    // Twin open oak-and-glass double entrance doors (swung wide clear for walk-in!)
    const oakFrameMat = new THREE.MeshStandardMaterial({
      map: this.mats.woodCrate.map,
      color: 0x9b7952,
      roughness: 0.65,
      metalness: 0.0,
    });
    for (const side of [-1, 1]) {
      const hinge = new THREE.Group();
      hinge.position.set(side * 1.06, 0.0, maxZ + 0.02);
      hinge.rotation.y = side * -Math.PI * 0.56;
      const panelW = 1.00;
      const px = -side * (panelW * 0.5);
      this.addLocalBox(hinge, panelW, 0.34, 0.055, px, 0.17, 0, oakFrameMat);
      this.addLocalBox(hinge, panelW, 0.24, 0.055, px, 2.34, 0, oakFrameMat);
      this.addLocalBox(hinge, 0.16, 2.0, 0.055, px - side * 0.42, 1.28, 0, oakFrameMat);
      this.addLocalBox(hinge, 0.16, 2.0, 0.055, px + side * 0.42, 1.28, 0, oakFrameMat);
      this.addLocalBox(hinge, 0.68, 1.88, 0.02, px, 1.28, 0, winGlassMat, false, false);
      this.addLocalBox(hinge, 0.032, 0.48, 0.045, px + side * 0.32, 1.05, 0.05, brushedSteelMat);
      g.add(hinge);
    }

    // ── STRUCTURALLY CONNECTED MARITIME ENTRANCE CANOPY (100% bolted at both ends!) ──
    const canY = 2.88;
    const canD = 1.46;
    const canW = 3.92;
    const canFrontZ = maxZ + canD;
    // 1. Bolted wall ledger beam flush against South facade
    this.addLocalBox(g, canW + 0.08, 0.16, 0.10, 0, canY, maxZ + 0.05, frameDarkMat);
    for (const bx of [-1.72, -0.60, 0.60, 1.72]) {
      this.addLocalBox(g, 0.12, 0.22, 0.04, bx, canY, maxZ + 0.11, brushedSteelMat);
    }
    // 2. Perimeter C-channel canopy frame + front gutter fascia + transverse steel purlins
    this.addLocalBox(g, canW, 0.12, 0.09, 0, canY, canFrontZ - 0.045, frameDarkMat); // front beam
    this.addLocalBox(g, canW + 0.04, 0.07, 0.08, 0, canY - 0.03, canFrontZ + 0.02, brushedSteelMat); // gutter lip
    for (const sx of [-canW * 0.5 + 0.045, canW * 0.5 - 0.045]) {
      this.addLocalBox(g, 0.09, 0.12, canD, sx, canY, maxZ + canD * 0.5, frameDarkMat); // side beams
    }
    for (const px of [-1.15, -0.38, 0.38, 1.15]) {
      this.addLocalBox(g, 0.055, 0.08, canD - 0.10, px, canY - 0.01, maxZ + canD * 0.5, frameDarkMat); // purlins
    }
    // Cedar soffit trim slats inside rear underside edge + frosted skylight glazing above
    for (let sz = maxZ + 0.16; sz <= maxZ + 0.58; sz += 0.14) {
      this.addLocalBox(g, canW - 0.22, 0.025, 0.09, 0, canY - 0.048, sz, cedarMat, false, false);
    }
    const cg = new THREE.Mesh(new THREE.PlaneGeometry(canW - 0.22, canD - 0.22), canopyGlassMat);
    cg.rotation.x = -Math.PI / 2;
    cg.position.set(0, canY + 0.045, maxZ + canD * 0.5);
    g.add(cg);

    // 3. Vector-computed diagonal steel compression struts bolted flush to wall gussets & canopy clevises!
    for (const tx of [-1.72, 1.72]) {
      // Wall gusset plate bolted flush to South facade
      this.addLocalBox(g, 0.18, 0.24, 0.04, tx, 2.22, maxZ + 0.02, frameDarkMat);
      this.addLocalBox(g, 0.04, 0.16, 0.10, tx, 2.22, maxZ + 0.07, brushedSteelMat); // wall ear fin
      // Canopy underside clevis bracket welded flush to side beam
      const clevisPos = new THREE.Vector3(tx, canY - 0.06, canFrontZ - 0.32);
      this.addLocalBox(g, 0.14, 0.04, 0.20, tx, canY - 0.055, clevisPos.z, frameDarkMat);
      this.addLocalBox(g, 0.04, 0.10, 0.10, tx, clevisPos.y - 0.03, clevisPos.z, brushedSteelMat); // clevis ear
      // Exact pin-to-pin diagonal compression strut (guaranteed zero gap at BOTH ends!)
      const wallPin = new THREE.Vector3(tx, 2.22, maxZ + 0.09);
      const canopyPin = new THREE.Vector3(tx, clevisPos.y - 0.03, clevisPos.z);
      addStrutBetween(g, wallPin, canopyPin, 0.028, frameDarkMat, `Canopy_Strut_${tx < 0 ? 'W' : 'E'}`);
    }

    // ── Twin Architectural Bulkhead Wall Sconces flanking entrance ──
    for (const sx of [-1.42, 1.42]) {
      this.addLocalBox(g, 0.16, 0.30, 0.09, sx, 2.18, maxZ + 0.045, frameDarkMat);
      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xfff5e0,
        emissive: 0xffc878,
        emissiveIntensity: 0.25,
        roughness: 0.22,
      });
      this.sconceBulbs.push(bulbMat);
      this.addLocalBox(g, 0.11, 0.22, 0.04, sx, 2.18, maxZ + 0.095, bulbMat, false, false);
    }

    // ── Brushed-Steel Box Signboard on 4 visible standoff brackets + linear dusk wash bar ──
    const signTex = makeSchoolSignTexture();
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.44, metalness: 0.08 });
    this.addLocalBox(g, 5.26, 1.32, 0.11, 0, 3.74, maxZ + 0.20, brushedSteelMat);
    this.addLocalBox(g, 5.14, 1.20, 0.04, 0, 3.74, maxZ + 0.245, frameDarkMat);
    const signFace = new THREE.Mesh(new THREE.PlaneGeometry(4.96, 1.12), signMat);
    signFace.position.set(0, 3.74, maxZ + 0.27);
    g.add(signFace);
    for (const bx of [-2.2, 2.2]) {
      for (const by of [3.34, 4.10]) {
        this.addLocalBox(g, 0.07, 0.07, 0.16, bx, by, maxZ + 0.09, brushedSteelMat);
      }
    }
    // Overhead linear sign-wash light bar
    this.addLocalBox(g, 3.80, 0.045, 0.06, 0, 4.46, maxZ + 0.56, frameDarkMat);
    for (const bx of [-1.45, 1.45]) {
      this.addLocalBox(g, 0.035, 0.035, 0.52, bx, 4.46, maxZ + 0.29, frameDarkMat);
    }
    this.signWashLight = new THREE.PointLight(0xffdfb0, 0.4, 9.5, 1.5);
    this.signWashLight.position.set(0, 4.38, maxZ + 0.72);
    g.add(this.signWashLight);

    // Entrance room badge centered below canopy lip
    const entryTag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.52, 0.36),
      new THREE.MeshStandardMaterial({ map: makeDoorLabelTexture('ENTRANCE', '入口  •  CLASSROOM'), roughness: 0.46 })
    );
    entryTag.position.set(0, 2.66, maxZ + 0.09);
    g.add(entryTag);

    // Warm exterior dusk entrance sconce PointLight
    const extLight = new THREE.PointLight(0xffcb82, 0, 14, 1.6);
    extLight.position.set(0, 2.74, maxZ + 0.85);
    g.add(extLight);
    this.lampLights.push({ light: extLight, baseIntensity: 24 });

    // Stone-capped concrete planter boxes flanking entrance (populated with real PolyHaven shrubs!)
    this.planterAnchors = [];
    for (const px of [-2.48, 2.48]) {
      this.addLocalBox(g, 0.84, 0.44, 0.64, px, 0.22, maxZ + 0.46, plinthMat);
      this.addLocalBox(g, 0.90, 0.06, 0.70, px, 0.45, maxZ + 0.46, surroundMat); // stone cap
      this.addLocalBox(g, 0.74, 0.05, 0.54, px, 0.46, maxZ + 0.46, this.mats.akichiEarth);
      this.planterAnchors.push(this.localToWorld(px, 0.46, maxZ + 0.46));
    }

    // ── WEST WALL (solid workshop exterior + twin AC condensers) ──
    const wX = minX + wallT * 0.5;
    this.addLocalBox(g, wallT, wallH, totalD, wX, wallH * 0.5, midZ, sideWallMat, true, true, 'School_Wall_West');
    this.addLocalBox(g, 0.08, 0.62, totalD + 0.04, minX - 0.04, 0.31, midZ, plinthMat);
    this.addLocalBox(g, 0.06, 0.72, totalD + 0.08, minX - 0.03, 3.74, midZ, fjordBandMat);
    const ac1 = makeACUnit(this.mats);
    ac1.position.set(minX - 0.22, 1.8, -1.6); ac1.rotation.y = -Math.PI / 2; g.add(ac1);
    const ac2 = makeACUnit(this.mats);
    ac2.position.set(minX - 0.22, 1.8, -0.5); ac2.rotation.y = -Math.PI / 2; g.add(ac2);

    // ── NORTH WALL (wide clear Workshop window opening X[-10.65..-5.30], Y[1.08..3.12]) ──
    const nZ = minZ + wallT * 0.5;
    this.addLocalBox(g, 5.35, 1.08, wallT, -7.975, 0.54, nZ, northWallMat);
    this.addLocalBox(g, 5.35, wallH - 3.12, wallT, -7.975, 3.12 + (wallH - 3.12) * 0.5, nZ, northWallMat);
    this.addLocalBox(g, 0.90, wallH, wallT, -11.10, wallH * 0.5, nZ, northWallMat);
    this.addLocalBox(g, 10.46, wallH, wallT, -0.07, wallH * 0.5, nZ, northWallMat);
    this.addLocalBox(g, totalW + 0.08, 0.72, 0.06, midX, 3.74, minZ - 0.03, fjordBandMat);
    this.addLocalBox(g, 5.56, 0.12, 0.44, -7.975, 1.04, nZ - 0.04, surroundMat);
    this.addLocalBox(g, 5.56, 0.10, 0.36, -7.975, 3.14, nZ, frameDarkMat);

    // ── EAST WALL (wide clear Classroom window band Z[-4.0..+4.0], Y[0.92..3.12]) ──
    const eX = maxX - wallT * 0.5;
    this.addLocalBox(g, wallT, 0.92, 8.00, eX, 0.46, 0, sideWallMat);
    this.addLocalBox(g, wallT, wallH - 3.12, 8.00, eX, 3.12 + (wallH - 3.12) * 0.5, 0, sideWallMat);
    this.addLocalBox(g, wallT, wallH, 1.68, eX, wallH * 0.5, -4.84, sideWallMat);
    this.addLocalBox(g, wallT, wallH, 1.68, eX, wallH * 0.5, 4.84, sideWallMat);
    this.addLocalBox(g, 0.06, 0.72, totalD + 0.08, maxX + 0.03, 3.74, midZ, fjordBandMat);
    this.addLocalBox(g, 0.44, 0.12, 8.20, eX + 0.04, 0.90, 0, surroundMat);
    this.addLocalBox(g, 0.36, 0.10, 8.20, eX, 3.14, 0, frameDarkMat);
    // Exterior mullion shadow casters across East classroom glazing
    for (const mz of [-2.4, 0.0, 2.4]) {
      this.addLocalBox(g, 0.10, 2.18, 0.06, eX + 0.06, 2.02, mz, frameDarkMat, true, false);
    }

    // Chamfered corner pilasters + galvanized downspouts
    for (const px of [minX, -4.75, maxX]) {
      for (const pz of [minZ, maxZ]) {
        this.addLocalBox(g, 0.40, wallH + 0.06, 0.40, px, wallH * 0.5, pz, plinthMat);
      }
    }
    for (const dx of [minX + 0.36, maxX - 0.36]) {
      const dp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, wallH, 8), brushedSteelMat);
      dp.position.set(dx, wallH * 0.5, maxZ + 0.16);
      g.add(dp);
    }

    // Low-pitched standing-seam corrugated maritime roof + overhanging fascia + vents
    this.addLocalBox(g, totalW + 0.92, 0.28, totalD + 0.92, midX, wallH + 0.12, midZ, frameDarkMat);
    const roofW = totalW + 0.74;
    const roofHalfD = (totalD + 0.74) * 0.5;
    for (const s of [-1, 1]) {
      const rPlane = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.12, roofHalfD + 0.12), this.mats.roofMetal);
      rPlane.position.set(midX, wallH + 0.48, midZ + s * roofHalfD * 0.5);
      rPlane.rotation.x = s * 0.09;
      rPlane.castShadow = true;
      rPlane.receiveShadow = true;
      g.add(rPlane);
    }
    this.addLocalBox(g, roofW + 0.06, 0.18, 0.26, midX, wallH + 0.74, midZ, cedarMat);
    for (const vx of [-8.2, -1.8, 2.4]) {
      this.addLocalBox(g, 1.35, 0.58, 0.95, vx, wallH + 0.82, -1.2, brushedSteelMat);
      this.addLocalBox(g, 1.52, 0.14, 1.12, vx, wallH + 1.14, -1.2, frameDarkMat);
    }

    // ── Natural Directional Indoor Lighting (cool window daylight vs. warm ceiling fixtures!) ──
    const windowEast = new THREE.PointLight(0xdceeff, 8.5, 13.5, 1.5);
    windowEast.position.set(4.15, 2.35, 0.0);
    this.interiorGroup.add(windowEast);
    this.windowDayLights.push(windowEast);

    const windowNorth = new THREE.PointLight(0xdceeff, 9.0, 12.5, 1.5);
    windowNorth.position.set(-7.95, 2.45, -4.55);
    this.interiorGroup.add(windowNorth);
    this.windowDayLights.push(windowNorth);

    const warmSpecs = [
      [-1.8, 3.38, -2.0, 5.2], [2.2, 3.38, -2.0, 5.2],
      [-1.8, 3.38, 2.2, 4.8],  [2.2, 3.38, 2.2, 4.8],
      [-7.9, 3.38, -2.0, 6.2], [-7.9, 3.38, 2.2, 4.8],
    ];
    for (const [lx, ly, lz, baseI] of warmSpecs) {
      const pl = new THREE.PointLight(0xfff1d8, baseI, 11.5, 1.6);
      pl.position.set(lx, ly, lz);
      this.interiorGroup.add(pl);
      this.interiorLights.push({ light: pl, dayI: baseI, duskI: baseI * 1.95 });
    }
  }

  // Zero-cost soft contact-shadow decals grounding desks, benches, credenza & shelves!
  buildContactShadows() {
    const tex = makeContactShadowTex();
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const addPad = (lx, lz, w, d) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(lx, 0.005, lz);
      this.interiorGroup.add(m);
    };
    // Classroom student desks & front credenza / instructor panel bench
    for (const rx of [-2.35, 1.75]) {
      for (const rz of [-0.55, 1.45, 3.25]) addPad(rx, rz, 2.45, 1.25);
    }
    addPad(-0.2, -4.45, 6.8, 1.15);   // Front presentation credenza
    addPad(2.15, -2.75, 2.65, 1.35);  // Instructor SIM panel table
    // Workshop central demonstration bench, north bench & shelving S-03..S-05
    addPad(-7.85, -1.95, 2.85, 1.75); // Central demo bench
    addPad(-7.95, -4.65, 6.20, 1.25); // North instrumentation bench
    addPad(-10.55, -1.0, 1.25, 4.95); // Storage racks S-03..S-05
    addPad(-5.65, 2.2, 1.85, 1.65);   // East workshop side bench/rack
  }

  buildColliders() {
    const { minX, maxX, minZ, maxZ } = SCHOOL_EXT_BOUNDS;
    this.addLocalCollider('School_SouthW', minX, -1.10, 0, 4.0, 5.30, maxZ);
    this.addLocalCollider('School_SouthE', 1.10, maxX, 0, 4.0, 5.30, maxZ);
    this.addLocalCollider('School_North', minX, maxX, 0, 4.0, minZ, -5.30);
    this.addLocalCollider('School_West', minX, -11.15, 0, 4.0, minZ, maxZ);
    this.addLocalCollider('School_East', 4.78, maxX, 0, 4.0, minZ, maxZ);
    this.addLocalCollider('School_Partition_North', -4.90, -4.60, 0, 4.0, -5.35, -2.86);
    this.addLocalCollider('School_Partition_South', -4.90, -4.60, 0, 4.0, -1.56, 5.35);

    this.doorClosedCollider = {
      name: 'School_WorkshopDoor_Closed',
      box: new THREE.Box3(
        new THREE.Vector3(SCHOOL_WORLD_POS.x - 5.00, SCHOOL_WORLD_POS.y, SCHOOL_WORLD_POS.z - 2.92),
        new THREE.Vector3(SCHOOL_WORLD_POS.x - 4.50, SCHOOL_WORLD_POS.y + 2.3, SCHOOL_WORLD_POS.z - 1.50)
      ),
    };
  }

  enhanceSchoolMaterials(root) {
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = false;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        const nm = `${m.name || ''} ${obj.name || ''}`.toLowerCase();
        if (nm.includes('glass') || nm.includes('anti-glare')) {
          m.transparent = true;
          m.opacity = Math.min(m.opacity ?? 1, 0.28);
          m.roughness = 0.12;
          m.depthWrite = false;
        } else if (nm.includes('carpet') || nm.includes('woven') || nm.includes('fabric') || nm.includes('plaster') || nm.includes('vinyl')) {
          m.roughness = Math.max(m.roughness ?? 0.88, 0.88);
          if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.35;
        } else if (nm.includes('stainless') || nm.includes('aluminium') || nm.includes('oak') || nm.includes('abs')) {
          if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.72;
        }
        m.needsUpdate = true;
      }
    });
  }

  ensureInteriorLoaded() {
    if (this.interiorLoaded) return Promise.resolve(true);
    if (this.loadingPromise) return this.loadingPromise;

    this.cb.onStatus?.('Streaming Marine Electrical School (V4.1)…');
    this.loadingPromise = new Promise((resolve) => {
      this.gltfLoader.load(
        './assets/models/marine_electrical_school_v4_1.glb',
        (gltf) => {
          const model = gltf.scene;
          model.name = 'Marine_Electrical_School_GLB';
          this.enhanceSchoolMaterials(model);
          this.interiorGroup.add(model);
          this.interiorGroup.visible = true;
          this.interiorLoaded = true;
          this.root.updateMatrixWorld(true);

          const findWorldPos = (name) => {
            const o = model.getObjectByName(name);
            return o ? o.getWorldPosition(new THREE.Vector3()) : null;
          };

          this.anchors.spawn = findWorldPos('Classroom_Safe_Spawn') || this.anchors.spawn;
          this.anchors.portalThreshold = findWorldPos('Workshop_Portal_Threshold') || this.anchors.portalThreshold;
          this.anchors.portalInside = findWorldPos('Workshop_Portal_Inside') || this.anchors.portalInside;
          this.anchors.meter = findWorldPos('SIM24V_MULTIMETER_PICKUP_ANCHOR') || this.anchors.meter;

          this.anchors.tp = [];
          for (let i = 1; i <= 6; i++) {
            const p = findWorldPos(`SIM24V_TP${i}`);
            if (p) this.anchors.tp.push({ id: `TP${i}`, pos: p });
          }

          model.traverse((o) => {
            if (o.userData && Math.abs((o.userData.entry_clear_width_m || 0) - 1.272) < 0.01) {
              this.workshopDoor = o;
            }
          });
          if (!this.workshopDoor) {
            this.workshopDoor = model.getObjectByName('WORKSHOP_PORTAL_-_hinged_oak_door') || model.getObjectByName('WORKSHOP PORTAL - hinged oak door');
          }
          if (this.workshopDoor) {
            this.doorCurrentYaw = this.workshopDoor.rotation.y;
            this.doorTargetYaw = THREE.MathUtils.degToRad(83);
            this.doorOpen = true;
          }

          this.doorInteractable = {
            id: 'Workshop_Portal_Door',
            kind: 'custom',
            prompt: 'Close Workshop Door (oak portal)',
            pos: this.anchors.portalThreshold.clone().add(new THREE.Vector3(0, 1.15, 0)),
            range: 2.6,
            onInteract: () => this.toggleWorkshopDoor(),
          };
          this.interactables.push(this.doorInteractable);

          this.interactables.push({
            id: 'SIM24V_Multimeter',
            kind: 'custom',
            prompt: 'Inspect SIM24V Multimeter (de-energised demo)',
            pos: this.anchors.meter.clone(),
            range: 2.4,
            onInteract: () => this.inspectSimBench('meter'),
          });
          for (const tp of this.anchors.tp) {
            this.interactables.push({
              id: `SIM24V_${tp.id}`,
              kind: 'custom',
              prompt: `Inspect ${tp.id} (24 V DC demo point)`,
              pos: tp.pos.clone(),
              range: 1.4,
              onInteract: () => this.inspectSimBench(tp.id),
            });
          }

          this.cb.onLoaded?.(this);
          resolve(true);
        },
        undefined,
        (err) => {
          console.error('[ATR-SCHOOL] Failed to load V4.1 GLB:', err);
          this.loadingPromise = null;
          resolve(false);
        }
      );
    });
    return this.loadingPromise;
  }

  toggleWorkshopDoor() {
    this.doorOpen = !this.doorOpen;
    this.doorTargetYaw = THREE.MathUtils.degToRad(this.doorOpen ? 83 : -90);
    if (this.doorInteractable) {
      this.doorInteractable.prompt = this.doorOpen
        ? 'Close Workshop Door (oak portal)'
        : 'Open Workshop Door (1.27 m clear)';
    }
    const idx = this.colliders.indexOf(this.doorClosedCollider);
    if (this.doorOpen && idx >= 0) this.colliders.splice(idx, 1);
    else if (!this.doorOpen && idx < 0) this.colliders.push(this.doorClosedCollider);

    this.cb.onSubtitle?.(
      this.doorOpen ? 'Workshop oak door opened (1.272 m clear passage).' : 'Workshop oak door closed.',
      2.4
    );
    return this.doorOpen;
  }

  inspectSimBench(targetId = 'meter') {
    this.inspectedPoint = targetId;
    const msg = targetId === 'meter'
      ? 'SIM24V Multimeter (de-energised Johansson World demonstration model — scenery only, not live electrical instruction).'
      : `Simulation test point ${targetId} (isolated 24 V DC navigation-light mock-up — scenery only, not live power).`;
    this.cb.onSubtitle?.(msg, 4.2);
    return msg;
  }

  setDusk(dusk) {
    for (const il of this.interiorLights) il.light.intensity = dusk ? il.duskI : il.dayI;
    for (const wl of this.windowDayLights) {
      wl.color.setHex(dusk ? 0x526e99 : 0xdceeff);
      wl.intensity = dusk ? 2.2 : 8.8;
    }
    for (const wm of this.duskWindowBacks) {
      wm.emissiveIntensity = dusk ? 0.52 : 0.04;
    }
    for (const sb of this.sconceBulbs) {
      sb.emissiveIntensity = dusk ? 2.2 : 0.25;
    }
    if (this.signWashLight) this.signWashLight.intensity = dusk ? 10.5 : 0.4;
  }

  update(dt, playerPos) {
    const dist = Math.hypot(playerPos.x - SCHOOL_WORLD_POS.x, playerPos.z - (SCHOOL_WORLD_POS.z + 4.0));
    if (!this.interiorLoaded && !this.loadingPromise && dist < 28) {
      this.ensureInteriorLoaded();
    }
    if (this.interiorLoaded) {
      this.interiorGroup.visible = dist < 42;
    }
    const inside = this.isInsideSchool(playerPos);
    if (inside !== this.wasInside) {
      this.wasInside = inside;
      this.cb.onInsideChange?.(inside);
    }
    if (this.workshopDoor && Math.abs(this.doorCurrentYaw - this.doorTargetYaw) > 0.004) {
      this.doorCurrentYaw = THREE.MathUtils.lerp(this.doorCurrentYaw, this.doorTargetYaw, Math.min(1, dt * 8.5));
      this.workshopDoor.rotation.y = this.doorCurrentYaw;
    }
  }

  getState() {
    return {
      interiorLoaded: this.interiorLoaded,
      interiorVisible: this.interiorGroup.visible,
      insideSchool: this.wasInside,
      doorOpen: this.doorOpen,
      doorYawDeg: Number(THREE.MathUtils.radToDeg(this.doorCurrentYaw).toFixed(1)),
      inspectedPoint: this.inspectedPoint,
      worldPos: SCHOOL_WORLD_POS.toArray(),
      anchors: {
        spawn: this.anchors.spawn.toArray(),
        portalThreshold: this.anchors.portalThreshold.toArray(),
        portalInside: this.anchors.portalInside.toArray(),
        meter: this.anchors.meter.toArray(),
        tpCount: this.anchors.tp.length,
      },
    };
  }
}

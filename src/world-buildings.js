import * as THREE from '../vendor/three.module.js';
import {
  SEA_LEVEL_Y,
  u2t,
  uYaw,
  evaluateApproachRoad,
} from './coords.js';
import { enhanceGltfMaterials } from './materials.js';
import { buildVendingBankAndCanopy } from './world-vending.js';
import { buildShopIndividualBottles } from './shop-bottles.js';
import { polishShopExterior, polishShopInterior, updateShopSteam } from './shop-polish.js';

function makeBoxU(w, h, d, ux, uy, uz, mat, name = '', cast = true, receive = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  if (name) m.name = name;
  m.position.copy(u2t(ux, uy, uz));
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

function addWallColliderU(colliders, name, x0, x1, y0, y1, z0, z1) {
  colliders.push({
    name,
    box: new THREE.Box3(
      new THREE.Vector3(Math.min(x0, x1), y0, Math.min(-z0, -z1)),
      new THREE.Vector3(Math.max(x0, x1), y1, Math.max(-z0, -z1))
    ),
  });
}

function addRopeBetween(parent, name, a, b, radius, mat) {
  const diff = new THREE.Vector3().subVectors(b, a);
  const len = diff.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, 6);
  const m = new THREE.Mesh(geo, mat);
  m.name = name;
  m.position.addVectors(a, b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
  parent.add(m);
  return m;
}

function addCatenaryWire(parent, name, a, b, sag, radius, mat, segs = 12) {
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = new THREE.Vector3().lerpVectors(a, b, t);
    p.y -= 4 * sag * t * (1 - t);
    pts.push(p);
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 5, false), mat);
  m.name = name;
  parent.add(m);
  return m;
}

// ── Procedural Galvanized Harbour Guardrail Module (replaces paid SM_Rails.fbx) ──
function makeGuardrail(len, mats, h = 1.05) {
  const g = new THREE.Group();
  const posts = Math.max(2, Math.round(len / 1.4) + 1);
  const postGeo = new THREE.CylinderGeometry(0.032, 0.036, h, 8);
  const footGeo = new THREE.BoxGeometry(0.14, 0.03, 0.14);
  for (let i = 0; i < posts; i++) {
    const x = -len * 0.5 + (i / (posts - 1)) * len;
    const p = new THREE.Mesh(postGeo, mats.galvSteel);
    p.position.set(x, h * 0.5, 0);
    p.castShadow = true;
    g.add(p);
    const f = new THREE.Mesh(footGeo, mats.oldSteel);
    f.position.set(x, 0.015, 0);
    g.add(f);
  }
  for (const ry of [h * 0.94, h * 0.52]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, len, 8), mats.galvSteel);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, ry, 0);
    bar.castShadow = true;
    g.add(bar);
  }
  return g;
}

// ── Procedural Coastal Gooseneck Streetlamp (replaces paid SM_StreetLight.fbx) ──
function makeStreetLamp(mats) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.19, 0.55, 10), mats.concreteDark);
  base.position.y = 0.275;
  base.castShadow = true;
  g.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.09, 5.4, 10), mats.oldSteel);
  pole.position.y = 3.25;
  pole.castShadow = true;
  g.add(pole);

  // Curved gooseneck arm pointing +Z in local space
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 5.85, 0),
    new THREE.Vector3(0, 6.22, 0.28),
    new THREE.Vector3(0, 6.25, 0.92),
    new THREE.Vector3(0, 6.08, 1.32),
  ]);
  const arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 12, 0.04, 8, false), mats.oldSteel);
  arm.castShadow = true;
  g.add(arm);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.10, 0.50), mats.oldSteel);
  hood.position.set(0, 6.08, 1.36);
  g.add(hood);

  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.40), mats.lampBulb);
  bulb.position.set(0, 6.02, 1.36);
  g.add(bulb);
  return { group: g, bulbPosLocal: new THREE.Vector3(0, 5.88, 1.36) };
}

// ── Procedural Concrete Road Barrier (replaces SM_Barrier.fbx) ──
function makeConcreteBarrier(mats) {
  const shape = new THREE.Shape();
  shape.moveTo(-0.32, 0);
  shape.lineTo(0.32, 0);
  shape.lineTo(0.24, 0.22);
  shape.lineTo(0.11, 0.90);
  shape.lineTo(-0.11, 0.90);
  shape.lineTo(-0.24, 0.22);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 2.2, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 });
  geo.center();
  const m = new THREE.Mesh(geo, mats.concreteWall);
  m.castShadow = true;
  m.receiveShadow = true;
  m.position.y = 0.45;
  return m;
}

export function addGlowPool(parent, glowTex, pos, groundY, colorHex, haloSize, poolSize, duskAlpha, dayAlpha, lampGlows) {
  if (!glowTex) return;
  const hMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: colorHex,
    transparent: true,
    opacity: dayAlpha,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sprite = new THREE.Sprite(hMat);
  sprite.position.copy(pos);
  sprite.scale.set(haloSize, haloSize, 1);
  parent.add(sprite);
  lampGlows.push({ obj: sprite, mat: hMat, duskAlpha, dayAlpha });

  if (poolSize > 0.1) {
    const pMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: colorHex,
      transparent: true,
      opacity: dayAlpha * 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(poolSize, poolSize), pMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(pos.x, groundY + 0.028, pos.z);
    parent.add(pool);
    lampGlows.push({ obj: pool, mat: pMat, duskAlpha: duskAlpha * 0.42, dayAlpha: dayAlpha * 0.08 });
  }
}

function addContactPad(parent, mats, ux, uy, uz, w, d) {
  if (!mats.contactShadowMat) return;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mats.contactShadowMat);
  m.rotation.x = -Math.PI / 2;
  m.position.copy(u2t(ux, uy + 0.015, uz));
  parent.add(m);
}

// ── Build Seawall, Arrival Boat Quay, Ferry Shelter, Bulk Fuel Station, Lamps & Guardrails ──
export function buildHarbourInfrastructure(scene, mats, colliders, lampGlows, lampAnchors) {
  const root = new THREE.Group();
  root.name = 'Harbour_Infrastructure';

  // (West Brick Warehouse & East Fisheries Co-op removed per Nils's request — keeping Shop, R-WASH, School & Empty Lot!)

  // 2. Continuous Beveled Seawall along Main Harbour (uZ=-8.5, uX=-56..+60) + rubber fenders
  const swLen = 116;
  root.add(makeBoxU(swLen, 3.2, 0.9, 2.0, -1.52, -8.5, mats.seawall, 'Harbour_Seawall_Main', false, true));
  root.add(makeBoxU(swLen, 0.24, 1.12, 2.0, 0.08, -8.5, mats.wharfConcrete, 'Harbour_Seawall_Cap', true, true));
  // Vertical black rubber marine fenders
  for (let fx = -48; fx <= 52; fx += 8.0) {
    if (fx > -8 && fx < 4) continue;
    root.add(makeBoxU(0.32, 1.5, 0.18, fx, -0.58, -9.02, mats.rubberBlack, '', false, false));
  }

  // Twin-bar galvanized harbour guardrails along seawall (8.4m opening at Arrival Boat Quay uX=-7.2..+1.2)
  for (let rx = -50; rx <= 54; rx += 3.6) {
    if (rx > -7.2 && rx < 1.2) continue;
    const gr = makeGuardrail(3.45, mats);
    gr.position.copy(u2t(rx, 0.06, -8.25));
    root.add(gr);
  }

  // 3. Arrival Boat Quay Stem (uX=-6.8..+0.8, uZ=-8.5..-21.5, deck top +0.06)
  const quay = new THREE.Group();
  quay.name = 'Arrival_Boat_Quay';
  quay.add(makeBoxU(7.6, 0.35, 13.0, -3.0, -0.115, -15.0, mats.quayConcrete, 'Quay_Concrete_Deck', false, true));
  quay.add(makeBoxU(7.4, 3.8, 12.8, -3.0, -1.9, -15.0, mats.seawall, 'Quay_UnderStructure', false, true));
  // Quay coping curbs & guardrails
  quay.add(makeBoxU(0.36, 0.18, 13.0, -6.65, 0.12, -15.0, mats.concreteDark));
  for (let rz = -10.5; rz >= -20.0; rz -= 3.2) {
    const gw = makeGuardrail(3.0, mats);
    gw.position.copy(u2t(-6.45, 0.06, rz));
    gw.rotation.y = Math.PI / 2;
    quay.add(gw);
  }
  for (let rz = -16.8; rz >= -20.0; rz -= 3.2) {
    const ge = makeGuardrail(3.0, mats);
    ge.position.copy(u2t(0.45, 0.06, rz));
    ge.rotation.y = Math.PI / 2;
    quay.add(ge);
  }

  // 4-tread concrete boarding steps down from Upper Quay (+0.06) to Lower Boat Stage (-0.52)
  for (let si = 0; si < 4; si++) {
    const topY = THREE.MathUtils.lerp(0.06, -0.38, si / 3);
    const sx = 0.85 + si * 0.36;
    const thick = topY - (-0.60);
    quay.add(makeBoxU(0.40, thick, 2.1, sx, -0.60 + thick * 0.5, -11.5, mats.wharfConcrete, `BoardingStep_${si}`));
  }

  // 4. Open Ferry Waiting Shelter (渡船待合所) at uX=-4.9, uZ=-13.8
  const shX = -4.9;
  const shZ = -13.8;
  const shY = 0.06;
  const shelter = new THREE.Group();
  shelter.name = 'Ferry_Waiting_Shelter';
  for (const ox of [-1.25, 1.25]) {
    for (const oz of [-2.2, 2.2]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.75, 0.14), mats.oldSteel);
      post.position.copy(u2t(shX + ox, shY + 1.375, shZ + oz));
      post.castShadow = true;
      shelter.add(post);
    }
  }
  shelter.add(makeBoxU(3.2, 0.16, 5.2, shX, shY + 2.80, shZ, mats.roofMetal, 'Shelter_Roof'));
  // Back waist-high guardrails
  const sRail = makeGuardrail(4.2, mats);
  sRail.position.copy(u2t(shX - 1.25, shY, shZ));
  sRail.rotation.y = Math.PI / 2;
  shelter.add(sRail);

  // Double-sided Ferry Terminal Signboard (渡船待合所) mounted cleanly above roof front edge
  shelter.add(makeBoxU(3.05, 1.48, 0.10, shX + 0.05, shY + 3.62, shZ + 2.52, mats.oldSteel));
  const fSignFront = new THREE.Mesh(new THREE.PlaneGeometry(2.92, 1.38), mats.signFerry);
  fSignFront.position.copy(u2t(shX + 0.05, shY + 3.62, shZ + 2.59));
  shelter.add(fSignFront);
  const fSignBack = new THREE.Mesh(new THREE.PlaneGeometry(2.92, 1.38), mats.signFerry);
  fSignBack.position.copy(u2t(shX + 0.05, shY + 3.62, shZ + 2.45));
  fSignBack.rotation.y = Math.PI;
  shelter.add(fSignBack);

  const shLampPos = u2t(shX + 0.1, shY + 2.5, shZ);
  addGlowPool(shelter, mats.baked.glowHalo, shLampPos, shY, 0xffd28e, 1.9, 5.4, 0.85, 0.08, lampGlows);
  lampAnchors.push({ pos: shLampPos, color: 0xffd28e, duskI: 16, dayI: 0, distance: 14 });
  quay.add(shelter);

  // 5. Bulk Marine Diesel Tank on Raised Concrete Bund Pad (uX=4.2..8.4, uZ=-7.85..-6.25, topY=0.14)
  const padTopY = 0.14;
  quay.add(makeBoxU(4.2, 0.28, 1.6, 6.3, padTopY - 0.14, -7.05, mats.concreteWall, 'Fuel_Bund_ConcretePad', false, true));
  const tankG = new THREE.Group();
  tankG.name = 'Bulk_Marine_Fuel_Tank';
  const tankPos = u2t(6.2, padTopY, -7.05);
  tankG.position.copy(tankPos);
  // Horizontal steel cylinder + end domes
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 1.95, 24), mats.fuelTankPaint);
  cyl.rotation.z = Math.PI / 2;
  cyl.position.y = 0.90;
  cyl.castShadow = true;
  tankG.add(cyl);
  for (const ex of [-0.975, 0.975]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.56, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), mats.fuelTankPaint);
    cap.rotation.z = ex < 0 ? Math.PI / 2 : -Math.PI / 2;
    cap.position.set(ex, 0.90, 0);
    cap.castShadow = true;
    tankG.add(cap);
  }
  // Cradle saddles & plinth legs
  for (const lx of [-0.68, 0.68]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.60, 0.96), mats.oldSteel);
    leg.position.set(lx, 0.30, 0);
    leg.castShadow = true;
    tankG.add(leg);
  }
  // Manway hatch + valve manifold pipe
  const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.16, 14), mats.oldSteel);
  hatch.position.set(0.25, 1.50, 0);
  tankG.add(hatch);
  const vPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.92, 8), mats.galvSteel);
  vPipe.position.set(-1.32, 0.46, 0);
  tankG.add(vPipe);
  const valveWheel = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 8, 16), new THREE.MeshStandardMaterial({ color: 0x9c2824, roughness: 0.45, metalness: 0.4 }));
  valveWheel.position.set(-1.42, 0.72, 0.06);
  tankG.add(valveWheel);
  quay.add(tankG);
  addWallColliderU(colliders, 'Bulk_Fuel_Tank', 4.8, 7.6, padTopY, padTopY + 1.6, -7.7, -6.4);

  // Double-sided 船舶用給油所 • 火気厳禁 sign on twin steel posts
  const fsX = 6.2;
  const fsZ = -7.75;
  quay.add(makeBoxU(0.06, 2.1, 0.06, fsX - 0.78, padTopY + 1.05, fsZ, mats.oldSteel));
  quay.add(makeBoxU(0.06, 2.1, 0.06, fsX + 0.78, padTopY + 1.05, fsZ, mats.oldSteel));
  quay.add(makeBoxU(1.88, 0.96, 0.06, fsX, padTopY + 2.08, fsZ, mats.oldSteel));
  const fsN = new THREE.Mesh(new THREE.PlaneGeometry(1.80, 0.90), mats.signFuel);
  fsN.position.copy(u2t(fsX, padTopY + 2.08, fsZ + 0.04));
  fsN.rotation.y = Math.PI;
  quay.add(fsN);
  const fsS = new THREE.Mesh(new THREE.PlaneGeometry(1.80, 0.90), mats.signFuel);
  fsS.position.copy(u2t(fsX, padTopY + 2.08, fsZ - 0.04));
  quay.add(fsS);

  // 6. Wharf, Quay & Approach Road Streetlamps (zero PointLights — soft glow sprites/pools + pooled dynamic fill!)
  const addLampAt = (ux, uy, uz, yawDeg, intensity = 22) => {
    const l = makeStreetLamp(mats);
    l.group.position.copy(u2t(ux, uy, uz));
    l.group.rotation.y = uYaw(yawDeg);
    root.add(l.group);
    const wp = l.bulbPosLocal.clone().applyEuler(l.group.rotation).add(l.group.position);
    addGlowPool(root, mats.baked.glowHalo, wp, uy, 0xffc67a, 2.3, 6.8, 0.82, 0.06, lampGlows);
    lampAnchors.push({ pos: wp, color: 0xffc67a, duskI: intensity, dayI: 0, distance: 20 });
  };

  for (const lx of [-36, -18, 12, 28, 44]) addLampAt(lx, 0.05, -6.9, 180, 24);
  addLampAt(-5.9, 0.06, -11.8, -90, 24);
  addLampAt(-5.9, 0.06, -20.6, -90, 24);
  for (const lu of [0.36, 0.64]) {
    const s = evaluateApproachRoad(lu);
    const yawDeg = THREE.MathUtils.radToDeg(Math.atan2(s.tangentU.x, s.tangentU.z)) + 90;
    addLampAt(s.posU.x + s.rightU.x * 4.15, s.posU.y, s.posU.z + s.rightU.z * 4.15, yawDeg, 22);
  }

  // 7. Guardrails curving along outer edge of East Coastal Mountain Approach Road
  for (let u = 0.16; u <= 0.86; u += 0.06) {
    const s = evaluateApproachRoad(u);
    const yaw = Math.atan2(s.tangentU.x, -s.tangentU.z);
    const gr = makeGuardrail(3.6, mats);
    gr.position.copy(u2t(s.posU.x + s.rightU.x * 3.85, s.posU.y, s.posU.z + s.rightU.z * 3.85));
    gr.rotation.y = -yaw;
    root.add(gr);
  }

  // 8. West Harbour dead-end concrete barriers + guardrail
  for (const bz of [-3.5, -0.2]) {
    const b = makeConcreteBarrier(mats);
    b.position.copy(u2t(-53.5, 0.48, bz));
    b.rotation.y = Math.PI / 2;
    root.add(b);
  }
  const wRail = makeGuardrail(6.5, mats);
  wRail.position.copy(u2t(-54.2, 0.03, -1.8));
  wRail.rotation.y = Math.PI / 2;
  root.add(wRail);

  // 9. Doraemon Empty Lot (空き地 / Akichi) relocated intact (+83.8, +0.4) to East Waterfront parcel X[+37.6..+51.0], uZ[+4.2..+17.0]
  const akDx = 83.8;
  const akDz = 0.4;
  const ak = new THREE.Group();
  ak.name = 'Doraemon_Akichi_EmptyLot';
  const yLot = 0.11;
  ak.add(makeBoxU(13.4, 0.22, 12.8, -39.5 + akDx, yLot - 0.11, 10.2 + akDz, mats.akichiEarth, 'Akichi_Earth_Ground', false, true));
  ak.add(makeBoxU(4.1, 0.14, 0.22, -44.15 + akDx, yLot + 0.04, 3.82 + akDz, mats.concreteWall));
  ak.add(makeBoxU(3.8, 0.14, 0.22, -34.70 + akDx, yLot + 0.04, 3.82 + akDz, mats.concreteWall));

  const addFenceRun = (ax, az, bx, bz) => {
    const a = u2t(ax + akDx, yLot, az + akDz);
    const b = u2t(bx + akDx, yLot, bz + akDz);
    const diff = new THREE.Vector3().subVectors(b, a);
    const len = diff.length();
    const yaw = Math.atan2(diff.x, diff.z);
    const posts = Math.max(2, Math.ceil(len / 2.2) + 1);
    for (let i = 0; i < posts; i++) {
      const p = new THREE.Vector3().lerpVectors(a, b, i / (posts - 1));
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.12, 0.11), mats.woodCrate);
      post.position.set(p.x, yLot + 0.56, p.z);
      post.castShadow = true;
      ak.add(post);
    }
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    for (const ry of [0.36, 0.86]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, len + 0.08), mats.woodCrate);
      rail.position.set(mid.x, yLot + ry, mid.z);
      rail.rotation.y = yaw;
      ak.add(rail);
    }
    addWallColliderU(
      colliders,
      'Akichi_Fence',
      Math.min(ax, bx) + akDx - 0.12,
      Math.max(ax, bx) + akDx + 0.12,
      yLot,
      yLot + 1.3,
      Math.min(az, bz) + akDz - 0.12,
      Math.max(az, bz) + akDz + 0.12
    );
  };
  addFenceRun(-46.1, 3.9, -46.1, 16.5);
  addFenceRun(-46.1, 16.5, -32.9, 16.5);
  addFenceRun(-32.9, 16.5, -32.9, 3.9);
  addFenceRun(-46.1, 3.9, -42.2, 3.9);
  addFenceRun(-36.5, 3.9, -32.9, 3.9);

  // Framed 空き地 signboard
  const sx = -42.45 + akDx;
  const sz = 3.82 + akDz;
  ak.add(makeBoxU(0.07, 1.80, 0.07, sx - 0.62, yLot + 0.90, sz, mats.oldSteel));
  ak.add(makeBoxU(0.07, 1.80, 0.07, sx + 0.62, yLot + 0.90, sz, mats.oldSteel));
  ak.add(makeBoxU(1.56, 0.80, 0.06, sx, yLot + 1.48, sz, mats.oldSteel));
  const aFace = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.74), mats.signAkichi);
  aFace.position.copy(u2t(sx, yLot + 1.48, sz - 0.04));
  ak.add(aFace);
  root.add(ak);

  // 10. Seawall, quay edge & West boundary gameplay colliders
  addWallColliderU(colliders, 'Seawall_W', -56, -7.0, 0, 2.5, -9.05, -8.55);
  addWallColliderU(colliders, 'Seawall_E', 1.0, 60, 0, 2.5, -9.05, -8.55);
  addWallColliderU(colliders, 'Quay_Edge_W', -7.0, -6.6, 0, 2.5, -21.5, -8.5);
  addWallColliderU(colliders, 'Quay_Edge_PierW', -5.85, -5.5, 0, 2.5, -31.1, -21.5);
  addWallColliderU(colliders, 'Quay_Edge_PierS', -5.8, -0.1, 0, 2.5, -31.3, -30.9);
  addWallColliderU(colliders, 'Quay_Edge_PierE', -0.25, 0.1, 0, 2.5, -31.1, -24.0);
  addWallColliderU(colliders, 'Quay_Edge_StageE', 3.3, 3.7, -0.6, 2.0, -24.3, -11.7);
  addWallColliderU(colliders, 'Quay_Edge_StageS', 0.4, 3.6, -0.6, 2.0, -24.5, -24.1);
  addWallColliderU(colliders, 'WestRoad_Boundary', -54.8, -54.2, 0, 3.5, -9.0, 5.0);

  root.add(quay);
  scene.add(root);
  return { root, quay, akichi: ak, addRopeBetween, addCatenaryWire };
}

// ── Stream & Place Small Harbour Props (Tier 0 fast waterfront wave: boat, R-WASH, fuel, vending, dokan) ──
export async function loadHarbourProps(scene, gltfLoader, mats, colliders, interactables, lampGlows, lampAnchors, vendingFlash) {
  const loadG = (url) =>
    new Promise((resolve) => {
      gltfLoader.load(
        url,
        (gltf) => resolve(gltf),
        undefined,
        (err) => {
          console.warn('[ATR] Failed to load GLB:', url, err);
          resolve(null);
        }
      );
    });

  const [boatG, rwashG, pumpG, dokanG] = await Promise.all([
    loadG('./assets/models/arrival_boat.glb'),
    loadG('./assets/models/rwash.glb'),
    loadG('./assets/models/marine_fuel_pump.glb'),
    loadG('./assets/models/doraemon_dokan_pipes.glb'),
  ]);

  let boatObj = null;
  if (boatG) {
    boatObj = boatG.scene;
    boatObj.name = 'Arrival_Coastal_Boat';
    enhanceGltfMaterials(boatObj, 'arrival_boat', false, true);
    boatObj.position.copy(u2t(5.38, SEA_LEVEL_Y + 0.04, -18.2));
    boatObj.rotation.y = uYaw(178);
    scene.add(boatObj);

    const ropeRoot = new THREE.Group();
    addRopeBetween(ropeRoot, 'MooringRope_Bow', u2t(3.98, SEA_LEVEL_Y + 1.05, -21.4), u2t(2.95, -0.34, -21.8), 0.022, mats.rope);
    addRopeBetween(ropeRoot, 'MooringRope_Stern', u2t(3.98, SEA_LEVEL_Y + 0.92, -13.9), u2t(2.95, -0.34, -13.6), 0.022, mats.rope);
    scene.add(ropeRoot);
  }

  let rwashBounds = null;
  let rwashCenter = null;
  if (rwashG) {
    const rw = rwashG.scene;
    rw.name = 'R_WASH_CoinLaundry';
    enhanceGltfMaterials(rw, 'rwash', false, true);
    rw.rotation.y = 0;
    scene.add(rw);
    rw.updateMatrixWorld(true);
    const b0 = new THREE.Box3().setFromObject(rw);
    const target = u2t(8.0, 0.12, 8.8);
    const c0 = b0.getCenter(new THREE.Vector3());
    rw.position.add(new THREE.Vector3(target.x - c0.x, target.y - b0.min.y, target.z - c0.z));
    rw.updateMatrixWorld(true);
    rwashBounds = new THREE.Box3().setFromObject(rw);
    rwashCenter = rwashBounds.getCenter(new THREE.Vector3());

    // Soft contact shadow pad + cool-white dusk storefront glow pulled clear of wall (zero specular hotspot!)
    addContactPad(scene, mats, 8.0, 0.08, 8.8, rwashBounds.max.x - rwashBounds.min.x + 1.4, rwashBounds.max.z - rwashBounds.min.z + 1.4);
    const rwFrontPos = new THREE.Vector3(rwashCenter.x, rwashBounds.min.y + 2.85, rwashBounds.max.z + 1.65);
    addGlowPool(scene, mats.baked.glowHalo, rwFrontPos, 0.08, 0xdceeff, 1.8, 5.8, 0.42, 0.04, lampGlows);
    lampAnchors.push({ pos: rwFrontPos, color: 0xeef6ff, duskI: 8.5, dayI: 1.2, distance: 14 });

    // ── Pass 1: Architectural Japanese Coastal Coin-Laundry Exterior Overhaul (keeps interior washers intact!) ──
    const rwTrim = new THREE.Group();
    rwTrim.name = 'R_WASH_Exterior_Trim';
    // Convert world-space boxes cleanly into R_WASH local coordinates by placing rwTrim directly in scene & attaching? Even cleaner: compute offsets relative to rw.position!
    rwTrim.position.set(0, 0, 0);
    const x0 = rwashBounds.min.x, x1 = rwashBounds.max.x;
    const y0 = rwashBounds.min.y, y1 = rwashBounds.max.y;
    const z0 = rwashBounds.min.z, z1 = rwashBounds.max.z;
    const rW = x1 - x0, rD = z1 - z0, rH = y1 - y0;
    const rCx = (x0 + x1) * 0.5, rCz = (z0 + z1) * 0.5;

    const sidingMat = new THREE.MeshStandardMaterial({
      map: mats.roofMetal.map ? mats.roofMetal.map.clone() : null,
      normalMap: mats.roofMetal.normalMap ? mats.roofMetal.normalMap.clone() : null,
      roughnessMap: mats.roofMetal.roughnessMap ? mats.roofMetal.roughnessMap.clone() : null,
      color: 0xc8d2d9,
      roughness: 0.68,
      metalness: 0.24,
    });
    if (sidingMat.map) { sidingMat.map.repeat.set(3.2, 1.0); sidingMat.map.needsUpdate = true; }
    if (sidingMat.normalMap) { sidingMat.normalMap.repeat.set(3.2, 1.0); sidingMat.normalMap.needsUpdate = true; }
    if (sidingMat.roughnessMap) { sidingMat.roughnessMap.repeat.set(3.2, 1.0); sidingMat.roughnessMap.needsUpdate = true; }

    const navyBandMat = new THREE.MeshStandardMaterial({ color: 0x1e3850, roughness: 0.54, metalness: 0.28 });
    const plinthMat = new THREE.MeshStandardMaterial({
      map: mats.concreteDark.map, normalMap: mats.concreteDark.normalMap,
      color: 0x4b5054, roughness: 0.88, metalness: 0.0,
    });
    const steelTrim = mats.oldSteel;
    const galvTrim = mats.galvSteel;

    const addBoxW = (w, h, d, cx, cy, cz, mat, cast = false, recv = true) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(cx, cy, cz);
      m.castShadow = cast; m.receiveShadow = recv;
      rwTrim.add(m);
      return m;
    };

    // Corrugated siding cladding strictly OUTSIDE East, West, North walls (zero interior z-fighting!)
    addBoxW(0.04, rH - 0.36, rD - 0.04, x1 + 0.04, y0 + 0.36 + (rH - 0.36) * 0.5, rCz, sidingMat, false, true);
    addBoxW(0.04, rH - 0.36, rD - 0.04, x0 - 0.04, y0 + 0.36 + (rH - 0.36) * 0.5, rCz, sidingMat, false, true);
    addBoxW(rW + 0.08, rH - 0.36, 0.04, rCx, y0 + 0.36 + (rH - 0.36) * 0.5, z0 - 0.04, sidingMat, false, true);

    // Charcoal concrete base plinth + drip cap wrapping East, West, North walls
    addBoxW(0.08, 0.42, rD + 0.10, x1 + 0.04, y0 + 0.17, rCz, plinthMat);
    addBoxW(0.08, 0.42, rD + 0.10, x0 - 0.04, y0 + 0.17, rCz, plinthMat);
    addBoxW(rW + 0.14, 0.42, 0.08, rCx, y0 + 0.17, z0 - 0.04, plinthMat);

    // Pass 2 Audit Fix: Realistic smoked architectural coin-laundry window (subtle interior depth, zero flat cartoon sticker!)
    const winCanvas = document.createElement('canvas');
    winCanvas.width = 512; winCanvas.height = 384;
    const wc = winCanvas.getContext('2d');
    const wg = wc.createLinearGradient(0, 0, 0, 384);
    wg.addColorStop(0, '#1f303d'); wg.addColorStop(0.45, '#192630'); wg.addColorStop(1, '#121a21');
    wc.fillStyle = wg; wc.fillRect(0, 0, 512, 384);
    // Subtle diagonal glass sky sheen
    wc.fillStyle = 'rgba(180,210,232,0.12)';
    wc.beginPath(); wc.moveTo(0, 0); wc.lineTo(220, 0); wc.lineTo(75, 384); wc.lineTo(0, 384); wc.closePath(); wc.fill();
    // Soft dimmed warm interior hints of 3 front-load stainless drums behind smoked glass
    for (let di = 0; di < 3; di++) {
      const dx = 96 + di * 160;
      wc.fillStyle = 'rgba(175,188,196,0.22)'; wc.fillRect(dx - 54, 178, 108, 186);
      wc.strokeStyle = 'rgba(210,224,234,0.30)'; wc.lineWidth = 5; wc.beginPath(); wc.arc(dx, 266, 36, 0, Math.PI * 2); wc.stroke();
      wc.fillStyle = 'rgba(22,36,48,0.55)'; wc.beginPath(); wc.arc(dx, 266, 30, 0, Math.PI * 2); wc.fill();
    }
    // Crisp minimalist frosted glass lettering ("24H OPEN" / "大型洗濯・乾燥")
    wc.fillStyle = 'rgba(240,248,255,0.88)'; wc.font = 'bold 34px -apple-system, sans-serif'; wc.textAlign = 'center';
    wc.fillText('24H OPEN', 256, 86);
    wc.fillStyle = 'rgba(175,216,232,0.80)'; wc.font = '600 20px "Hiragino Sans", sans-serif';
    wc.fillText('大型洗濯・乾燥機', 256, 120);
    const rwWinTex = new THREE.CanvasTexture(winCanvas);
    rwWinTex.colorSpace = THREE.SRGBColorSpace;
    const rwWinW = 1.92, rwWinH = 1.48, rwWinX = x1 - 1.18, rwWinY = y0 + 1.32;
    addBoxW(rwWinW + 0.14, rwWinH + 0.14, 0.06, rwWinX, rwWinY, z1 + 0.025, steelTrim);
    const rwWinBack = new THREE.Mesh(
      new THREE.PlaneGeometry(rwWinW, rwWinH),
      new THREE.MeshStandardMaterial({ map: rwWinTex, emissive: 0x9ac4dc, emissiveMap: rwWinTex, emissiveIntensity: 0.24, roughness: 0.08, metalness: 0.28 })
    );
    rwWinBack.position.set(rwWinX, rwWinY, z1 + 0.058);
    rwTrim.add(rwWinBack);
    // Clean horizontal transom bar underneath "24H OPEN" instead of slicing vertically through text!
    addBoxW(rwWinW, 0.045, 0.07, rwWinX, rwWinY + 0.18, z1 + 0.048, steelTrim);
    addBoxW(rwWinW + 0.20, 0.08, 0.14, rwWinX, rwWinY - rwWinH * 0.5 - 0.06, z1 + 0.06, mats.concreteDark);

    // Signature Japanese coastal navy upper accent fascia band + galvanized parapet coping cap around all 4 sides!
    const bandY = y1 - 0.24;
    addBoxW(rW + 0.14, 0.32, 0.06, rCx, bandY, z1 + 0.02, navyBandMat);
    addBoxW(rW + 0.14, 0.32, 0.06, rCx, bandY, z0 - 0.02, navyBandMat);
    addBoxW(0.06, 0.32, rD + 0.10, x1 + 0.03, bandY, rCz, navyBandMat);
    addBoxW(0.06, 0.32, rD + 0.10, x0 - 0.03, bandY, rCz, navyBandMat);
    // Overhanging parapet coping cap
    addBoxW(rW + 0.24, 0.12, 0.22, rCx, y1 + 0.04, z1 + 0.03, steelTrim, true, true);
    addBoxW(rW + 0.24, 0.12, 0.22, rCx, y1 + 0.04, z0 - 0.03, steelTrim, true, true);
    addBoxW(0.22, 0.12, rD + 0.22, x1 + 0.03, y1 + 0.04, rCz, steelTrim, true, true);
    addBoxW(0.22, 0.12, rD + 0.22, x0 - 0.03, y1 + 0.04, rCz, steelTrim, true, true);
    // Corner vertical steel trim pilasters
    for (const cx of [x0 - 0.03, x1 + 0.03]) {
      for (const cz of [z0 - 0.03, z1 + 0.03]) {
        addBoxW(0.11, rH + 0.08, 0.11, cx, y0 + rH * 0.5, cz, steelTrim);
      }
    }

    // Twin stainless rooftop dryer exhaust stacks with conical weather cowls + vent box!
    for (const sz of [rCz - 1.75, rCz + 0.15]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.92, 16), galvTrim);
      pipe.position.set(rCx - 0.55, y1 + 0.44, sz);
      pipe.castShadow = true;
      rwTrim.add(pipe);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.08, 16), steelTrim);
      collar.position.set(rCx - 0.55, y1 + 0.02, sz);
      rwTrim.add(collar);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.20, 16), galvTrim);
      cap.position.set(rCx - 0.55, y1 + 1.02, sz);
      rwTrim.add(cap);
    }
    addBoxW(1.15, 0.48, 0.92, rCx + 0.72, y1 + 0.24, rCz - 1.15, galvTrim, true, true);
    addBoxW(1.25, 0.08, 1.02, rCx + 0.72, y1 + 0.50, rCz - 1.15, steelTrim);

    // Nano Banana R-WASH 24H illuminated fascia signboard centered across South facade!
    const signW = 3.15;
    const signH = 1.18;
    const signY = y1 + 0.42;
    addBoxW(signW + 0.12, signH + 0.12, 0.12, rCx, signY, z1 + 0.10, steelTrim, true, false);
    const rwSignMat = new THREE.MeshStandardMaterial({
      map: mats.realism.rwashSignboard || null,
      color: 0xffffff,
      roughness: 0.42,
      metalness: 0.06,
      emissive: 0xffffff,
      emissiveMap: mats.realism.rwashSignboard || null,
      emissiveIntensity: 0.14,
    });
    const rwSignFace = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), rwSignMat);
    rwSignFace.position.set(rCx, signY, z1 + 0.165);
    rwTrim.add(rwSignFace);
    for (const sx of [rCx - 1.1, rCx + 1.1]) {
      addBoxW(0.08, 0.42, 0.08, sx, y1 + 0.06, z1 + 0.08, steelTrim);
    }

    // Sloped dark-steel rain awning over South coin-laundry entrance
    const awn = new THREE.Mesh(new THREE.BoxGeometry(rW + 0.24, 0.06, 0.88), steelTrim);
    awn.position.set(rCx, y1 - 0.54, z1 + 0.44);
    awn.rotation.x = 0.14;
    awn.castShadow = true;
    rwTrim.add(awn);
    for (const ax of [x0 + 0.25, x1 - 0.25]) {
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.72), steelTrim);
      br.position.set(ax, y1 - 0.68, z1 + 0.32);
      br.rotation.x = -0.35;
      rwTrim.add(br);
    }

    // External wall AC condenser + electric meter box + conduit on East side wall behind canopy
    addBoxW(0.32, 0.56, 0.78, x1 + 0.18, y0 + 0.82, z0 + 1.05, mats.concreteWall);
    const acFan = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 16), mats.rubberBlack);
    acFan.rotation.z = Math.PI / 2;
    acFan.position.set(x1 + 0.35, y0 + 0.82, z0 + 1.05);
    rwTrim.add(acFan);
    addBoxW(0.12, 0.40, 0.28, x1 + 0.08, y0 + 1.55, z0 + 2.05, mats.concreteDark);
    const cond = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.2, 6), galvTrim);
    cond.position.set(x1 + 0.06, y0 + 1.15, z0 + 2.05);
    rwTrim.add(cond);

    // Attach trim in R_WASH's parent space via world→local transform (keeps indoor culling automatic!)
    rw.updateMatrixWorld(true);
    rwTrim.position.copy(rw.position).negate();
    rw.add(rwTrim);

    addWallColliderU(colliders, 'RWash_W', rwashBounds.min.x, rwashBounds.min.x + 0.25, 0, 2.8, -rwashBounds.max.z, -rwashBounds.min.z);
    addWallColliderU(colliders, 'RWash_E', rwashBounds.max.x - 0.25, rwashBounds.max.x, 0, 2.8, -rwashBounds.max.z, -rwashBounds.min.z);
    addWallColliderU(colliders, 'RWash_N', rwashBounds.min.x, rwashBounds.max.x, 0, 2.8, -rwashBounds.min.z - 0.25, -rwashBounds.min.z);
  }

  if (pumpG) {
    for (let pi = 0; pi < 2; pi++) {
      const pz = pi === 0 ? -12.6 : -14.4;
      const p = pumpG.scene.clone(true);
      p.name = `Marine_Diesel_Pump_${pi + 1}`;
      enhanceGltfMaterials(p, 'marine_fuel_pump', false, true);
      p.rotation.y = uYaw(-90);
      p.position.copy(u2t(-0.35, 0.06, pz));
      scene.add(p);
      p.updateMatrixWorld(true);
      const pb = new THREE.Box3().setFromObject(p);
      p.position.y += 0.06 - pb.min.y;
      addContactPad(scene, mats, -0.35, 0.06, pz, 1.35, 1.15);
    }
    const fuelLampPos = u2t(-0.15, 2.35, -13.5);
    addGlowPool(scene, mats.baked.glowHalo, fuelLampPos, 0.06, 0xffe6b0, 1.65, 4.6, 0.72, 0.08, lampGlows);
    lampAnchors.push({ pos: fuelLampPos, color: 0xffe6b0, duskI: 12, dayI: 0, distance: 11 });
  }

  // High-craft 3D Nano Banana Vending Machines + Recycle Bin + Corrugated Lean-To Canopy Roof
  buildVendingBankAndCanopy(scene, mats, rwashBounds, colliders, interactables, lampGlows, lampAnchors, vendingFlash);

  if (dokanG) {
    const dk = dokanG.scene;
    dk.name = 'Dokan_Concrete_Pipes';
    enhanceGltfMaterials(dk, 'dokan', false, true);
    dk.position.copy(u2t(-40.8 + 83.8, 0.11, 12.4 + 0.4));
    dk.rotation.y = uYaw(22);
    scene.add(dk);
    dk.updateMatrixWorld(true);
    const db = new THREE.Box3().setFromObject(dk);
    dk.position.y += 0.11 - db.min.y;
    addContactPad(scene, mats, -40.8 + 83.8, 0.11, 12.4 + 0.4, 4.4, 3.2);
    colliders.push({ name: 'Dokan_Pipes', box: new THREE.Box3().setFromObject(dk) });
  }

  return { boatObj, rwashBounds, rwashCenter };
}

// ── Tier 1 Background Vessel: Chisum in Outer Cove (90 m offshore) ──
export function loadChisum(scene, gltfLoader) {
  return new Promise((resolve) => {
    gltfLoader.load(
      './assets/models/chisum.glb',
      (chisumG) => {
        const ch = chisumG.scene;
        ch.name = 'Chisum_Vessel_OuterCove';
        enhanceGltfMaterials(ch, 'chisum', false, true);
        ch.position.copy(u2t(54, SEA_LEVEL_Y + 0.15, -90));
        ch.rotation.y = uYaw(52);
        scene.add(ch);
        resolve(ch);
      },
      undefined,
      () => resolve(null)
    );
  });
}

// ── South-Facing Minato Shōten (Instant Exterior Shell + Lazy Stocked Interior & Thuan) ──
export class MinatoShotenShop {
  constructor(scene, gltfLoader, mats, lampGlows, lampAnchors, callbacks = {}, renderer = null) {
    this.scene = scene;
    this.gltfLoader = gltfLoader;
    this.mats = mats;
    this.lampGlows = lampGlows;
    this.lampAnchors = lampAnchors;
    this.cb = callbacks;
    this.renderer = renderer;
    this.individualBottleCount = 0;
    this.bottleInfo = null;
    this.polishInfo = null;
    this.steamSprites = null;
    this._steamTime = 0;

    this.root = new THREE.Group();
    this.root.name = 'Minato_Shoten_Hero';
    this.root.rotation.y = 0; // Front sliding doors (+Z) face South toward Main Street & Dock!
    scene.add(this.root);

    this.exteriorGroup = new THREE.Group();
    this.exteriorGroup.name = 'Shop_Exterior_Shell';
    this.root.add(this.exteriorGroup);

    this.interiorGroup = new THREE.Group();
    this.interiorGroup.name = 'Shop_Interior_Lazy';
    this.interiorGroup.visible = false;
    this.root.add(this.interiorGroup);

    this.exteriorLoaded = false;
    this.interiorLoaded = false;
    this.loadingPromise = null;
    this.doorCenter = new THREE.Vector3(-3.20, 0.12, -5.20);
    this.nekoCenter = new THREE.Vector3(-1.18, 1.15, -7.34);
    this.nekoFrontDir = new THREE.Vector3(-1, 0, 0);
    this.floorY = 0.12;
  }

  loadG(url) {
    return new Promise((resolve) => {
      this.gltfLoader.load(
        url,
        (gltf) => resolve(gltf),
        undefined,
        (err) => {
          console.warn('[ATR] Failed to load shop GLB:', url, err);
          resolve(null);
        }
      );
    });
  }

  async loadExterior() {
    const extG = await this.loadG('./assets/models/shop_exterior.glb');
    if (extG) {
      const model = extG.scene;
      enhanceGltfMaterials(model, 'shop_exterior.glb', false, true);

      // R09: Hide baked low-poly planter plants (replaced with ez-tree + organic shrubs)
      // & upgrade flat exterior siding / concrete sidewalk / mulch PBR materiality!
      const HIDDEN_PLANT_NODES = new Set([
        'Aisle2_00427', 'Aisle2_00428', 'Aisle2_00429',
        'Back2_00819', 'Back2_00820', 'Back2_00821', 'Back2_00822',
      ]);
      const cloneTex = (tex, rx, ry) => {
        if (!tex) return null;
        const c = tex.clone();
        c.repeat.set(rx, ry);
        c.wrapS = c.wrapT = THREE.RepeatWrapping;
        c.needsUpdate = true;
        return c;
      };
      const woodNorExt = cloneTex(this.mats.woodCrate?.normalMap, 4, 4);
      const woodRoughExt = cloneTex(this.mats.woodCrate?.roughnessMap, 4, 4);
      const concNorExt = cloneTex(this.mats.wharfConcrete?.normalMap, 6, 6);
      const concRoughExt = cloneTex(this.mats.wharfConcrete?.roughnessMap, 6, 6);
      const mulchNorExt = cloneTex(this.mats.concreteDark?.normalMap, 5, 5);

      model.traverse((obj) => {
        if (!obj.isMesh) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const matNames = mats.map((m) => m?.name || '').join(' ');
        if (HIDDEN_PLANT_NODES.has(obj.name) || /plant_(fukugi|gekkitsu|bussouge|sandanka)/i.test(matNames)) {
          obj.visible = false;
          obj.castShadow = false;
          obj.receiveShadow = false;
          return;
        }
        // Enable crisp CSM shadow casting on structural exterior shells & AC unit
        if (/M0627|M0628|M0626|M0113|M0116|M0121|M0122|M0034|M0344|M0625/i.test(matNames)) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
        for (const m of mats) {
          if (!m) continue;
          const mn = m.name || '';
          if (/M0627|M0628/i.test(mn)) {
            if (woodNorExt && !m.normalMap) { m.normalMap = woodNorExt; m.normalScale?.set(0.75, 0.75); }
            if (woodRoughExt && !m.roughnessMap) m.roughnessMap = woodRoughExt;
            m.roughness = 0.84;
            m.metalness = 0.02;
            m.needsUpdate = true;
          } else if (/M0643|M0343/i.test(mn)) {
            if (concNorExt && !m.normalMap) { m.normalMap = concNorExt; m.normalScale?.set(0.65, 0.65); }
            if (concRoughExt && !m.roughnessMap) m.roughnessMap = concRoughExt;
            m.color?.multiplyScalar(0.76);
            m.roughness = 0.88;
            m.needsUpdate = true;
          } else if (/M0346/i.test(mn)) {
            if (mulchNorExt && !m.normalMap) { m.normalMap = mulchNorExt; m.normalScale?.set(0.85, 0.85); }
            m.color?.multiplyScalar(0.52);
            m.roughness = 0.96;
            m.needsUpdate = true;
          }
        }
      });

      this.exteriorGroup.add(model);
      await polishShopExterior(model, this.exteriorGroup, this.mats, this.renderer);
      this.root.updateMatrixWorld(true);

      const doorAnchor = model.getObjectByName('Shop_Door_Center');
      const floorObj = model.getObjectByName('Floor_00894');
      if (doorAnchor) {
        const dp = doorAnchor.getWorldPosition(new THREE.Vector3());
        const targetDoor = u2t(-3.20, 0.12, 5.20);
        this.root.position.x += targetDoor.x - dp.x;
        this.root.position.z += targetDoor.z - dp.z;
      } else {
        this.root.position.set(-7.40, 0.12, -5.45);
      }
      this.root.updateMatrixWorld(true);

      if (floorObj) {
        const fb = new THREE.Box3().setFromObject(floorObj);
        this.root.position.y += 0.12 - fb.max.y;
        this.root.updateMatrixWorld(true);
        this.floorY = 0.12;
      }
      if (doorAnchor) {
        this.doorCenter = doorAnchor.getWorldPosition(new THREE.Vector3());
        this.doorCenter.y = this.floorY;
      }
      const sb = new THREE.Box3().setFromObject(model);
      const sc = sb.getCenter(new THREE.Vector3());
      addContactPad(this.scene, this.mats, sc.x, 0.08, -sc.z, (sb.max.x - sb.min.x) + 1.8, (sb.max.z - sb.min.z) + 1.8);
      this.exteriorLoaded = true;
    }

    // Warm entrance glow sprite + dusk ground pool + pooled light anchor (zero extra PointLights!)
    const spillPos = new THREE.Vector3(this.doorCenter.x, 2.45, this.doorCenter.z + 1.25);
    addGlowPool(this.scene, this.mats.baked.glowHalo, spillPos, 0.08, 0xffe0b2, 2.5, 6.8, 0.80, 0.10, this.lampGlows);
    this.lampAnchors.push({ pos: spillPos, color: 0xffe0b2, duskI: 14.0, dayI: 3.5, distance: 13.0 });

    return this;
  }

  ensureInteriorLoaded(thuanLoaderFn) {
    if (this.interiorLoaded) return Promise.resolve(true);
    if (this.loadingPromise) return this.loadingPromise;

    this.cb.onStatus?.('Streaming Minato Shōten interior & Thuan…');
    this.loadingPromise = Promise.all([
      this.loadG('./assets/models/shop_interior.glb'),
      thuanLoaderFn ? thuanLoaderFn() : Promise.resolve(null),
    ]).then(async ([intG, thuanG]) => {
      if (intG) {
        const model = intG.scene;
        enhanceGltfMaterials(model, 'shop_interior.glb', false, true);
        this.interiorGroup.add(model);
        this.interiorGroup.visible = true;
        this.root.updateMatrixWorld(true);

        const [polishRes, bottleRes] = await Promise.all([
          polishShopInterior(model, this.interiorGroup, this.renderer),
          buildShopIndividualBottles(model, this.interiorGroup, this.renderer),
        ]);
        this.polishInfo = polishRes;
        this.steamSprites = polishRes?.steamSprites || null;
        this.bottleInfo = bottleRes;
        this.individualBottleCount = bottleRes?.count || 0;

        const nekoObj = model.getObjectByName('ManekiNeko_Repaired_OrigDesign');
        if (nekoObj) {
          const nb = new THREE.Box3().setFromObject(nekoObj);
          this.nekoCenter = nb.getCenter(new THREE.Vector3());
          this.floorY = this.nekoCenter.y - 1.035;
          this.nekoFrontDir = new THREE.Vector3(-1, 0, 0).applyQuaternion(this.root.quaternion).normalize();
        }
        // Subtle warm interior ceiling glow sprites (positioned below wood ceiling to avoid glare hotspot!)
        const ceilY = this.floorY + 2.50;
        for (const dz of [-2.2, -5.8]) {
          addGlowPool(this.interiorGroup, this.mats.baked.glowHalo, new THREE.Vector3(this.doorCenter.x, ceilY, this.doorCenter.z + dz), this.floorY, 0xfff0d4, 1.0, 0, 0.18, 0.06, this.lampGlows);
        }
      }
      this.interiorLoaded = true;
      this.cb.onInteriorLoaded?.(this, thuanG);
      return true;
    }).catch((err) => {
      console.error('[ATR] Shop interior load failed:', err);
      this.loadingPromise = null;
      return false;
    });

    return this.loadingPromise;
  }

  update(playerPos, thuanLoaderFn, allowAutoLoad = true, dt = 0.016) {
    const dist = Math.hypot(playerPos.x - this.doorCenter.x, playerPos.z - this.doorCenter.z);
    if (allowAutoLoad && !this.interiorLoaded && !this.loadingPromise && dist < 18) {
      this.ensureInteriorLoaded(thuanLoaderFn);
    }
    if (this.interiorLoaded) {
      this.interiorGroup.visible = dist < 18;
      if (this.interiorGroup.visible && this.steamSprites) {
        this._steamTime += dt;
        updateShopSteam(this.steamSprites, this._steamTime);
      }
    }
  }

  getState() {
    return {
      exteriorLoaded: this.exteriorLoaded,
      interiorLoaded: this.interiorLoaded,
      interiorVisible: this.interiorGroup.visible,
      doorCenter: this.doorCenter.toArray(),
      nekoCenter: this.nekoCenter.toArray(),
      individualBottleCount: this.individualBottleCount,
      bottleInfo: this.bottleInfo,
      polishInfo: this.polishInfo ? {
        steamHidden: this.polishInfo.steamHidden,
        seafoodFlipped: this.polishInfo.seafoodFlipped,
        senbeiUpgraded: this.polishInfo.senbeiUpgraded,
        tissueUpgraded: this.polishInfo.tissueUpgraded,
      } : null,
    };
  }
}

export async function loadShopAsset(scene, gltfLoader, lampLights) {
  const shop = new MinatoShotenShop(scene, gltfLoader, lampLights);
  await shop.loadExterior();
  await shop.ensureInteriorLoaded();
  return {
    shopRoot: shop.root,
    nekoCenter: shop.nekoCenter,
    nekoFrontDir: shop.nekoFrontDir,
    floorY: shop.floorY,
    doorCenter: shop.doorCenter,
  };
}

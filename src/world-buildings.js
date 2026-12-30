import * as THREE from '../vendor/three.module.js';
import {
  SEA_LEVEL_Y,
  u2t,
  uYaw,
  evaluateApproachRoad,
} from './coords.js';
import { enhanceGltfMaterials } from './materials.js';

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

  const [boatG, rwashG, pumpG, vendRedG, vendBlueG, vendBinG, dokanG] = await Promise.all([
    loadG('./assets/models/arrival_boat.glb'),
    loadG('./assets/models/rwash.glb'),
    loadG('./assets/models/marine_fuel_pump.glb'),
    loadG('./assets/models/vending_machine_red.glb'),
    loadG('./assets/models/vending_machine_blue.glb'),
    loadG('./assets/models/vending_recycle_bin.glb'),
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

  // ── Vending Machines + Recycle Bin Flush Against R-WASH East Wall Under Lean-To Canopy Roof ──
  const xWall = rwashBounds ? rwashBounds.max.x : 9.933;
  const apronY = 0.08;
  const plinthTopY = 0.14;
  const zMinCan = -8.82;
  const zMaxCan = -5.08;
  const lenZCan = zMaxCan - zMinCan; // 3.74 m
  const zMidCan = (zMinCan + zMaxCan) * 0.5;
  const projX = 1.92;
  const xOuter = xWall + projX;
  const yWallLedger = 2.62;
  const yEave = 2.34;

  const canopy = new THREE.Group();
  canopy.name = 'Vending_Canopy_Shelter';

  // Concrete machine plinth pad flush to R-WASH East wall
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.88, plinthTopY - apronY, 3.46), mats.concreteWall);
  plinth.position.set(xWall + 0.44, apronY + (plinthTopY - apronY) * 0.5, -6.95);
  plinth.receiveShadow = true;
  plinth.castShadow = false;
  canopy.add(plinth);

  // Soft contact-shadow pad grounding the covered vending bay
  if (mats.contactShadowMat) {
    const cPad = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 3.8), mats.contactShadowMat);
    cPad.rotation.x = -Math.PI / 2;
    cPad.position.set(xWall + 0.90, apronY + 0.015, -6.95);
    canopy.add(cPad);
  }

  // Wall ledger beam bolted flush to R-WASH East wall
  const ledger = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, lenZCan), mats.oldSteel);
  ledger.position.set(xWall + 0.05, yWallLedger, zMidCan);
  ledger.castShadow = true;
  canopy.add(ledger);

  // Two outer corner galvanized steel posts + bolted base plates + knee braces
  const postX = xOuter - 0.10;
  for (const pz of [zMinCan + 0.14, zMaxCan - 0.14]) {
    const bPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.18), mats.oldSteel);
    bPlate.position.set(postX, apronY + 0.015, pz);
    canopy.add(bPlate);

    const postH = yEave - apronY;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.075, postH, 0.075), mats.galvSteel);
    post.position.set(postX, apronY + postH * 0.5, pz);
    post.castShadow = true;
    canopy.add(post);

    // Diagonal knee brace from post (y=1.92) up to outer rafter/eave beam (y=2.34)
    const braceStart = new THREE.Vector3(postX, 1.92, pz);
    const braceDirZ = pz < zMidCan ? 0.42 : -0.42;
    const braceEnd = new THREE.Vector3(postX, yEave - 0.02, pz + braceDirZ);
    const bDiff = new THREE.Vector3().subVectors(braceEnd, braceStart);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.045, bDiff.length(), 0.045), mats.oldSteel);
    brace.position.addVectors(braceStart, braceEnd).multiplyScalar(0.5);
    brace.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bDiff.normalize());
    brace.castShadow = true;
    canopy.add(brace);
  }

  // Outer eave header beam resting flush atop the two steel posts
  const eaveBeam = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, lenZCan), mats.oldSteel);
  eaveBeam.position.set(postX, yEave + 0.01, zMidCan);
  eaveBeam.castShadow = true;
  canopy.add(eaveBeam);

  // 4 sloped transverse steel rafters spanning wall ledger → outer eave
  const slopeRise = yWallLedger - yEave;
  const slopeAngle = Math.atan2(slopeRise, projX);
  const rafterLen = Math.hypot(projX - 0.04, slopeRise);
  for (let ri = 0; ri < 4; ri++) {
    const rz = THREE.MathUtils.lerp(zMinCan + 0.14, zMaxCan - 0.14, ri / 3);
    const rafter = new THREE.Mesh(new THREE.BoxGeometry(rafterLen, 0.07, 0.055), mats.oldSteel);
    rafter.position.set(xWall + 0.04 + (projX - 0.08) * 0.5, (yWallLedger + yEave) * 0.5, rz);
    rafter.rotation.z = -slopeAngle;
    rafter.castShadow = true;
    canopy.add(rafter);
  }

  // Sloped corrugated galvanized steel roof sheet + dark fascia trim
  const roofW = (projX + 0.18) / Math.cos(slopeAngle);
  const roofMat = mats.roofMetal.clone();
  roofMat.side = THREE.DoubleSide;
  const roofSheet = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.06, lenZCan + 0.16), roofMat);
  roofSheet.position.set(xWall + (projX + 0.08) * 0.5, (yWallLedger + yEave) * 0.5 + 0.065, zMidCan);
  roofSheet.rotation.z = -slopeAngle;
  roofSheet.castShadow = true;
  roofSheet.receiveShadow = true;
  canopy.add(roofSheet);

  // Rain gutter along East eave + vertical galvanized downspout on North post
  const gutter = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, lenZCan + 0.16), mats.oldSteel);
  gutter.position.set(xOuter + 0.08, yEave - 0.02, zMidCan);
  canopy.add(gutter);
  const spoutH = yEave - apronY - 0.06;
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, spoutH, 8), mats.galvSteel);
  spout.position.set(postX + 0.08, apronY + spoutH * 0.5, zMinCan + 0.14);
  canopy.add(spout);

  // Slim wall-edge flashing against R-WASH wall so rain stays out
  const flash = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, lenZCan + 0.16), mats.oldSteel);
  flash.position.set(xWall + 0.04, yWallLedger + 0.09, zMidCan);
  canopy.add(flash);

  // Under-canopy fluorescent strip fixture + soft glow sprite/ground pool (zero extra PointLights!)
  const fxX = xWall + 1.05;
  const fxZ = -6.70;
  const fxHousing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 1.55), mats.oldSteel);
  fxHousing.position.set(fxX, 2.47, fxZ);
  canopy.add(fxHousing);
  const fxTube = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.035, 1.44),
    new THREE.MeshStandardMaterial({ color: 0xf6fbff, emissive: 0xe6f3ff, emissiveIntensity: 1.55, roughness: 0.18 })
  );
  fxTube.position.set(fxX, 2.435, fxZ);
  canopy.add(fxTube);

  const vendGlowPos = new THREE.Vector3(xWall + 1.25, 2.28, fxZ);
  addGlowPool(canopy, mats.baked.glowHalo, vendGlowPos, apronY, 0xe8f4ff, 1.85, 4.2, 0.52, 0.08, lampGlows);
  lampAnchors.push({ pos: vendGlowPos, color: 0xeef6ff, duskI: 6.5, dayI: 1.2, distance: 10, isVending: true });

  scene.add(canopy);

  const vendSpecs = [
    { g: vendRedG, name: 'Vending_MinatoDrinks_Red', tx: xWall + 0.40, tz: -5.95, items: ['塩サイダー (¥140)', '桃里白桃 (¥150)', '朝森珈琲 (¥130)', 'コーンスープ (¥150)'], prompt: 'Buy drink (みなとドリンク)' },
    { g: vendBlueG, name: 'Vending_Shiokaze_Blue', tx: xWall + 0.40, tz: -7.18, items: ['海風水 (¥110)', '港緑茶 (¥130)', '塩スポーツ (¥150)', 'アイスティー (¥140)'], prompt: 'Buy cold drink (潮風飲料)' },
    { g: vendBinG, name: 'Vending_RecycleBin', tx: xWall + 0.29, tz: -8.10, items: null, prompt: null },
  ];
  for (const vs of vendSpecs) {
    if (!vs.g) continue;
    const vg = vs.g.scene;
    vg.name = vs.name;
    enhanceGltfMaterials(vg, vs.name, false, true);
    vg.rotation.y = Math.PI / 2;
    vg.position.set(vs.tx, plinthTopY, vs.tz);
    scene.add(vg);
    vg.updateMatrixWorld(true);
    const vb = new THREE.Box3().setFromObject(vg);
    vg.position.y += plinthTopY - vb.min.y;
    if (vs.items) {
      interactables.push({
        id: vs.name,
        kind: 'vending',
        prompt: vs.prompt,
        pos: new THREE.Vector3(xWall + 1.05, 1.15, vs.tz),
        range: 2.8,
        items: vs.items,
        vendingFlash,
      });
    }
  }
  colliders.push({
    name: 'Vending_Bank_Col',
    box: new THREE.Box3(
      new THREE.Vector3(xWall, apronY, -8.42),
      new THREE.Vector3(xWall + 0.82, 2.10, -5.32)
    ),
  });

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
  constructor(scene, gltfLoader, mats, lampGlows, lampAnchors, callbacks = {}) {
    this.scene = scene;
    this.gltfLoader = gltfLoader;
    this.mats = mats;
    this.lampGlows = lampGlows;
    this.lampAnchors = lampAnchors;
    this.cb = callbacks;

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
      this.exteriorGroup.add(model);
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
    ]).then(([intG, thuanG]) => {
      if (intG) {
        const model = intG.scene;
        enhanceGltfMaterials(model, 'shop_interior.glb', false, true);
        this.interiorGroup.add(model);
        this.interiorGroup.visible = true;
        this.root.updateMatrixWorld(true);

        const nekoObj = model.getObjectByName('ManekiNeko_Repaired_OrigDesign');
        if (nekoObj) {
          const nb = new THREE.Box3().setFromObject(nekoObj);
          this.nekoCenter = nb.getCenter(new THREE.Vector3());
          this.floorY = this.nekoCenter.y - 1.035;
          this.nekoFrontDir = new THREE.Vector3(-1, 0, 0).applyQuaternion(this.root.quaternion).normalize();
        }
        // Subtle warm interior ceiling glow sprites (actual illumination comes from the fixed 4-light pool!)
        const ceilY = this.floorY + 2.75;
        for (const dz of [-2.2, -5.8]) {
          addGlowPool(this.interiorGroup, this.mats.baked.glowHalo, new THREE.Vector3(this.doorCenter.x, ceilY, this.doorCenter.z + dz), this.floorY, 0xfff0d4, 1.8, 0, 0.35, 0.25, this.lampGlows);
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

  update(playerPos, thuanLoaderFn, allowAutoLoad = true) {
    const dist = Math.hypot(playerPos.x - this.doorCenter.x, playerPos.z - this.doorCenter.z);
    if (allowAutoLoad && !this.interiorLoaded && !this.loadingPromise && dist < 18) {
      this.ensureInteriorLoaded(thuanLoaderFn);
    }
    if (this.interiorLoaded) {
      this.interiorGroup.visible = dist < 34;
    }
  }

  getState() {
    return {
      exteriorLoaded: this.exteriorLoaded,
      interiorLoaded: this.interiorLoaded,
      interiorVisible: this.interiorGroup.visible,
      doorCenter: this.doorCenter.toArray(),
      nekoCenter: this.nekoCenter.toArray(),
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

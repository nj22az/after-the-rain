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

// ── Procedural AC Condenser Unit with Fan Grille ──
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

// ── Procedural Harbour Dumpster ──
function makeDumpster(mats) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.15, 1.15), mats.dumpsterGreen);
  body.position.y = 0.68;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.10, 1.22), mats.rubberBlack);
  lid.position.set(0, 1.29, 0);
  lid.rotation.x = 0.04;
  lid.castShadow = true;
  g.add(lid);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.08, 1.22), mats.oldSteel);
  rim.position.y = 1.20;
  g.add(rim);
  for (const sx of [-0.72, 0.72]) {
    for (const sz of [-0.42, 0.42]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 10), mats.rubberBlack);
      w.rotation.z = Math.PI / 2;
      w.position.set(sx, 0.09, sz);
      g.add(w);
    }
  }
  return g;
}

// ── Procedural Wooden Pallet + Stacked Crate ──
function makePalletCrate(mats, withCrate = true) {
  const g = new THREE.Group();
  for (let i = -2; i <= 2; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.03, 0.15), mats.woodCrate);
    slat.position.set(0, 0.125, i * 0.21);
    slat.castShadow = true;
    slat.receiveShadow = true;
    g.add(slat);
  }
  for (const sx of [-0.48, 0, 0.48]) {
    const sk = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.11, 1.0), mats.woodCrate);
    sk.position.set(sx, 0.055, 0);
    g.add(sk);
  }
  if (withCrate) {
    const cr = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.78, 0.82), mats.woodCrate);
    cr.position.set(0, 0.14 + 0.39, 0);
    cr.castShadow = true;
    cr.receiveShadow = true;
    g.add(cr);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.86), mats.woodCrate);
    frame.position.set(0, 0.14 + 0.78, 0);
    g.add(frame);
  }
  return g;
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

// ── Procedural Steel Harbour Building: West Brick Warehouse (X=-20.0, Z=15.8, 17.52×7.04×20.50m) ──
function buildWestBrickWarehouse(parent, mats, colliders, buildingLights) {
  const cx = -20.0;
  const cz = 15.8;
  const w = 17.52;
  const h = 6.6;
  const d = 20.5;
  const y0 = 0.08;
  const fz = cz - d * 0.5; // Front South face uZ = 5.55

  const g = new THREE.Group();
  g.name = 'West_Brick_Warehouse';

  // Concrete plinth foundation + main brick mass
  g.add(makeBoxU(w + 0.24, 0.55, d + 0.24, cx, y0 + 0.275, cz, mats.concreteDark));
  g.add(makeBoxU(w, h, d, cx, y0 + h * 0.5, cz, mats.brickWall));

  // Corner concrete pilasters + mid pilasters along front & west facades
  for (const px of [cx - w * 0.5, cx + w * 0.5]) {
    for (const pz of [cz - d * 0.5, cz, cz + d * 0.5]) {
      g.add(makeBoxU(0.55, h + 0.25, 0.55, px, y0 + h * 0.5, pz, mats.concreteWall));
    }
  }
  // Roof parapet & corrugated metal roof cap
  g.add(makeBoxU(w + 0.35, 0.42, d + 0.35, cx, y0 + h + 0.21, cz, mats.concreteDark));
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.28, d + 0.1), mats.roofMetal);
  roof.position.copy(u2t(cx, y0 + h + 0.50, cz));
  roof.rotation.z = 0.015;
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);
  // Rooftop mechanical vents
  for (const vx of [cx - 4.2, cx + 3.8]) {
    g.add(makeBoxU(1.6, 0.9, 1.4, vx, y0 + h + 1.0, cz + 2.0, mats.galvSteel));
    g.add(makeBoxU(1.8, 0.18, 1.6, vx, y0 + h + 1.48, cz + 2.0, mats.oldSteel));
  }

  // 3 recessed corrugated rolling shutters facing South (toward Main Street = -uZ = +threeZ)
  for (const sx of [cx - 4.8, cx, cx + 4.8]) {
    g.add(makeBoxU(3.8, 3.6, 0.26, sx, y0 + 1.85, fz - 0.08, mats.oldSteel));
    g.add(makeBoxU(3.45, 3.35, 0.14, sx, y0 + 1.72, fz - 0.15, mats.shutterSteel));
    // Hood box overhead
    g.add(makeBoxU(3.9, 0.45, 0.50, sx, y0 + 3.78, fz - 0.24, mats.oldSteel));
    // Yellow safety bollards flanking shutter
    const bollMat = new THREE.MeshStandardMaterial({ color: 0xc99c28, roughness: 0.48, metalness: 0.3 });
    for (const bx of [sx - 2.0, sx + 2.0]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.85, 8), bollMat);
      b.position.copy(u2t(bx, y0 + 0.425, fz - 0.35));
      b.castShadow = true;
      g.add(b);
    }
  }

  // Clerestory industrial windows above shutters
  for (const wx of [cx - 5.2, cx - 1.7, cx + 1.7, cx + 5.2]) {
    g.add(makeBoxU(2.7, 1.05, 0.16, wx, y0 + 5.25, fz - 0.08, mats.oldSteel));
    g.add(makeBoxU(2.5, 0.88, 0.08, wx, y0 + 5.25, fz - 0.15, mats.industrialWindow, '', false, false));
  }

  // Downspout pipes on facade corners
  for (const dx of [cx - w * 0.5 + 0.35, cx + w * 0.5 - 0.35]) {
    const dp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, h, 8), mats.oldSteel);
    dp.position.copy(u2t(dx, y0 + h * 0.5, fz - 0.18));
    g.add(dp);
  }

  // Side awning & glowing dusk sconce over center bay
  g.add(makeBoxU(3.4, 0.12, 1.15, cx, y0 + 4.15, fz - 0.58, mats.oldSteel));
  const sconceLight = new THREE.PointLight(0xffc275, 0, 12, 1.8);
  sconceLight.position.copy(u2t(cx, y0 + 3.4, fz - 1.2));
  g.add(sconceLight);
  buildingLights.push({ light: sconceLight, baseIntensity: 18 });

  // Ground props strictly outside front facade
  const dump = makeDumpster(mats);
  dump.position.copy(u2t(cx - 4.6, y0, fz - 1.35));
  dump.rotation.y = uYaw(-12);
  g.add(dump);

  const pc = makePalletCrate(mats, true);
  pc.position.copy(u2t(cx + 2.4, y0, fz - 1.05));
  pc.rotation.y = uYaw(8);
  g.add(pc);

  const ac = makeACUnit(mats);
  ac.position.copy(u2t(cx + 5.2, y0 + 2.7, fz - 0.22));
  g.add(ac);

  addWallColliderU(colliders, 'West_Brick_Warehouse', cx - w * 0.5, cx + w * 0.5, y0, y0 + h, cz - d * 0.5, cz + d * 0.5);
  parent.add(g);
}

// ── Procedural Board-Formed Concrete: East Fisheries Co-op (X=25.5, Z=14.0, 19.76×8.39×11.05m) ──
function buildEastFisheriesCoop(parent, mats, colliders, buildingLights) {
  const cx = 25.5;
  const cz = 14.0;
  const w = 19.76;
  const h = 7.4;
  const d = 11.05;
  const y0 = 0.08;
  const fz = cz - d * 0.5; // Front South face uZ = 8.475

  const g = new THREE.Group();
  g.name = 'East_Fisheries_Coop';

  g.add(makeBoxU(w + 0.28, 0.55, d + 0.28, cx, y0 + 0.275, cz, mats.concreteDark));
  g.add(makeBoxU(w, h, d, cx, y0 + h * 0.5, cz, mats.concreteWall));
  g.add(makeBoxU(w + 0.36, 0.45, d + 0.36, cx, y0 + h + 0.22, cz, mats.concreteDark));
  g.add(makeBoxU(w + 0.1, 0.24, d + 0.1, cx, y0 + h + 0.50, cz, mats.roofMetal));

  // Corner concrete pilasters + horizontal architectural reveal band (clear of signboard!)
  for (const px of [cx - w * 0.5, cx - 5.4, cx + 4.0, cx + w * 0.5]) {
    g.add(makeBoxU(0.46, h + 0.15, 0.36, px, y0 + h * 0.5, fz - 0.08, mats.concreteDark));
  }
  g.add(makeBoxU(w + 0.24, 0.22, 0.22, cx, y0 + 3.85, fz - 0.06, mats.concreteDark));

  // Framed double steel harbour loading door + side service door
  g.add(makeBoxU(3.4, 3.12, 0.24, cx - 1.5, y0 + 1.56, fz - 0.06, mats.oldSteel));
  g.add(makeBoxU(3.12, 2.94, 0.16, cx - 1.5, y0 + 1.48, fz - 0.13, mats.marineDoor));
  g.add(makeBoxU(0.06, 2.94, 0.20, cx - 1.5, y0 + 1.48, fz - 0.16, mats.oldSteel));
  g.add(makeBoxU(0.55, 0.55, 0.10, cx - 2.25, y0 + 1.95, fz - 0.19, mats.industrialWindow, '', false, false));
  g.add(makeBoxU(0.55, 0.55, 0.10, cx - 0.75, y0 + 1.95, fz - 0.19, mats.industrialWindow, '', false, false));
  g.add(makeBoxU(3.55, 0.26, 0.36, cx - 1.5, y0 + 3.12, fz - 0.14, mats.oldSteel));
  // Side personnel door with frame & handle
  g.add(makeBoxU(1.28, 2.28, 0.22, cx - 6.8, y0 + 1.14, fz - 0.06, mats.oldSteel));
  g.add(makeBoxU(1.10, 2.16, 0.14, cx - 6.8, y0 + 1.09, fz - 0.13, mats.marineDoor));
  g.add(makeBoxU(0.42, 0.50, 0.10, cx - 6.8, y0 + 1.65, fz - 0.18, mats.industrialWindow, '', false, false));
  // Loading bay shutter east side
  g.add(makeBoxU(3.6, 3.1, 0.18, cx + 6.8, y0 + 1.55, fz - 0.08, mats.shutterSteel));
  g.add(makeBoxU(3.85, 0.40, 0.42, cx + 6.8, y0 + 3.22, fz - 0.18, mats.oldSteel));

  // Industrial windows
  for (const wx of [cx - 6.8, cx - 1.5, cx + 2.1, cx + 6.8]) {
    g.add(makeBoxU(2.6, 1.1, 0.16, wx, y0 + 5.75, fz - 0.08, mats.oldSteel));
    g.add(makeBoxU(2.4, 0.92, 0.08, wx, y0 + 5.75, fz - 0.15, mats.industrialWindow, '', false, false));
  }

  // Proud steel-framed Japanese Fisheries Co-op signboard (港町漁協・渡船) — clears pilasters completely!
  const signX = cx - 1.2;
  const signY = 4.95;
  g.add(makeBoxU(5.95, 1.92, 0.12, signX, signY, fz - 0.34, mats.oldSteel));
  const signFace = new THREE.Mesh(new THREE.PlaneGeometry(5.75, 1.75), mats.signCoop);
  signFace.position.copy(u2t(signX, signY, fz - 0.415));
  g.add(signFace);

  // Twin wall-mounted AC condensers on solid concrete wall panel (clear of shutter!)
  const ac1 = makeACUnit(mats);
  ac1.position.copy(u2t(cx + 2.5, y0 + 2.1, fz - 0.22));
  g.add(ac1);
  const ac2 = makeACUnit(mats);
  ac2.position.copy(u2t(cx + 2.5, y0 + 3.15, fz - 0.22));
  g.add(ac2);

  // Rooftop mechanical units
  g.add(makeBoxU(2.2, 1.0, 1.6, cx - 4.0, y0 + h + 1.05, cz, mats.galvSteel));
  g.add(makeBoxU(1.4, 0.8, 1.4, cx + 5.0, y0 + h + 0.95, cz + 1.0, mats.oldSteel));

  // Entry sconce light
  const sconceLight = new THREE.PointLight(0xffc67a, 0, 12, 1.8);
  sconceLight.position.copy(u2t(signX, 3.3, fz - 1.1));
  g.add(sconceLight);
  buildingLights.push({ light: sconceLight, baseIntensity: 18 });

  // Ground props outside Co-op
  const dump = makeDumpster(mats);
  dump.position.copy(u2t(cx + 6.4, y0, fz - 1.25));
  dump.rotation.y = uYaw(12);
  g.add(dump);
  const pc = makePalletCrate(mats, true);
  pc.position.copy(u2t(cx - 1.1, y0, fz - 1.15));
  pc.rotation.y = uYaw(-5);
  g.add(pc);

  addWallColliderU(colliders, 'East_Fisheries_Coop', cx - w * 0.5, cx + w * 0.5, y0, y0 + h, cz - d * 0.5, cz + d * 0.5);
  parent.add(g);
}

// ── Build Seawall, Arrival Boat Quay, Ferry Shelter, Bulk Fuel Station, Lamps & Guardrails ──
export function buildHarbourInfrastructure(scene, mats, colliders, lampLights, buildingLights) {
  const root = new THREE.Group();
  root.name = 'Harbour_Infrastructure';

  // 1. Rebuilt West Brick Warehouse & East Fisheries Co-op
  buildWestBrickWarehouse(root, mats, colliders, buildingLights);
  buildEastFisheriesCoop(root, mats, colliders, buildingLights);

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

  const shLamp = new THREE.PointLight(0xffd28e, 0, 12, 1.7);
  shLamp.position.copy(u2t(shX + 0.1, shY + 2.5, shZ));
  shelter.add(shLamp);
  lampLights.push({ light: shLamp, baseIntensity: 14 });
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

  // 6. Wharf, Quay & Approach Road Streetlamps (real warm dusk PointLights!)
  const addLampAt = (ux, uy, uz, yawDeg, intensity = 22) => {
    const l = makeStreetLamp(mats);
    l.group.position.copy(u2t(ux, uy, uz));
    l.group.rotation.y = uYaw(yawDeg);
    root.add(l.group);
    const wp = l.bulbPosLocal.clone().applyEuler(l.group.rotation).add(l.group.position);
    const pl = new THREE.PointLight(0xffc67a, 0, 22, 1.5);
    pl.position.copy(wp);
    root.add(pl);
    lampLights.push({ light: pl, baseIntensity: intensity, bulbMesh: l.group });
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

// ── Stream & Place Small Harbour Props (fast parallel wave: boat, R-WASH, fuel, vending, dokan, chisum) ──
export async function loadHarbourProps(scene, gltfLoader, mats, colliders, interactables, lampLights, vendingGlowLight) {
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

  const [boatG, rwashG, pumpG, vendRedG, vendBlueG, vendBinG, dokanG, chisumG] = await Promise.all([
    loadG('./assets/models/arrival_boat.glb'),
    loadG('./assets/models/rwash.glb'),
    loadG('./assets/models/marine_fuel_pump.glb'),
    loadG('./assets/models/vending_machine_red.glb'),
    loadG('./assets/models/vending_machine_blue.glb'),
    loadG('./assets/models/vending_recycle_bin.glb'),
    loadG('./assets/models/doraemon_dokan_pipes.glb'),
    loadG('./assets/models/chisum.glb'),
  ]);

  let boatObj = null;
  if (boatG) {
    boatObj = boatG.scene;
    boatObj.name = 'Arrival_Coastal_Boat';
    enhanceGltfMaterials(boatObj, 'arrival_boat');
    boatObj.position.copy(u2t(5.38, SEA_LEVEL_Y + 0.04, -18.2));
    boatObj.rotation.y = uYaw(178);
    scene.add(boatObj);

    // Taut hemp mooring ropes connecting boat to lower boarding stage cleats
    const ropeRoot = new THREE.Group();
    addRopeBetween(ropeRoot, 'MooringRope_Bow', u2t(3.98, SEA_LEVEL_Y + 1.05, -21.4), u2t(2.95, -0.34, -21.8), 0.022, mats.rope);
    addRopeBetween(ropeRoot, 'MooringRope_Stern', u2t(3.98, SEA_LEVEL_Y + 0.92, -13.9), u2t(2.95, -0.34, -13.6), 0.022, mats.rope);
    scene.add(ropeRoot);
  }

  let rwashBounds = null;
  if (rwashG) {
    const rw = rwashG.scene;
    rw.name = 'R_WASH_CoinLaundry';
    enhanceGltfMaterials(rw, 'rwash');
    // Front glazing & entrance face South (+Z) toward Main Street & the Arrival Boat Dock!
    rw.rotation.y = 0;
    scene.add(rw);
    rw.updateMatrixWorld(true);
    const b0 = new THREE.Box3().setFromObject(rw);
    const target = u2t(8.0, 0.12, 8.8);
    const c0 = b0.getCenter(new THREE.Vector3());
    rw.position.add(new THREE.Vector3(target.x - c0.x, target.y - b0.min.y, target.z - c0.z));
    rw.updateMatrixWorld(true);
    rwashBounds = new THREE.Box3().setFromObject(rw);

    // 3 balanced cool-white interior lights
    for (let i = 0; i < 3; i++) {
      const lz = THREE.MathUtils.lerp(rwashBounds.min.z + 1.4, rwashBounds.max.z - 1.4, i / 2);
      const pl = new THREE.PointLight(0xf0f7ff, 5.5, 7.5, 1.8);
      pl.position.set(rwashBounds.getCenter(new THREE.Vector3()).x, rwashBounds.min.y + 2.35, lz);
      scene.add(pl);
    }
    // Exterior side/back colliders leaving front South doorway open!
    addWallColliderU(colliders, 'RWash_W', rwashBounds.min.x, rwashBounds.min.x + 0.25, 0, 2.8, -rwashBounds.max.z, -rwashBounds.min.z);
    addWallColliderU(colliders, 'RWash_E', rwashBounds.max.x - 0.25, rwashBounds.max.x, 0, 2.8, -rwashBounds.max.z, -rwashBounds.min.z);
    addWallColliderU(colliders, 'RWash_N', rwashBounds.min.x, rwashBounds.max.x, 0, 2.8, -rwashBounds.min.z - 0.25, -rwashBounds.min.z);
  }

  if (pumpG) {
    for (let pi = 0; pi < 2; pi++) {
      const pz = pi === 0 ? -12.6 : -14.4;
      const p = pumpG.scene.clone(true);
      p.name = `Marine_Diesel_Pump_${pi + 1}`;
      enhanceGltfMaterials(p, 'marine_fuel_pump');
      p.rotation.y = uYaw(-90);
      p.position.copy(u2t(-0.35, 0.06, pz));
      scene.add(p);
      p.updateMatrixWorld(true);
      const pb = new THREE.Box3().setFromObject(p);
      p.position.y += 0.06 - pb.min.y;
    }
    const fuelLamp = new THREE.PointLight(0xffe6b0, 3.5, 9, 1.8);
    fuelLamp.position.copy(u2t(-0.15, 2.35, -13.5));
    scene.add(fuelLamp);
    lampLights.push({ light: fuelLamp, baseIntensity: 11 });
  }

  const vendSpecs = [
    { g: vendRedG, name: 'Vending_MinatoDrinks_Red', ux: 11.35, uz: 6.45, items: ['塩サイダー (¥140)', '桃里白桃 (¥150)', '朝森珈琲 (¥130)', 'コーンスープ (¥150)'], prompt: 'Buy drink (みなとドリンク)' },
    { g: vendBlueG, name: 'Vending_Shiokaze_Blue', ux: 12.60, uz: 6.45, items: ['海風水 (¥110)', '港緑茶 (¥130)', '塩スポーツ (¥150)', 'アイスティー (¥140)'], prompt: 'Buy cold drink (潮風飲料)' },
    { g: vendBinG, name: 'Vending_RecycleBin', ux: 13.52, uz: 6.45, items: null, prompt: null },
  ];
  for (const vs of vendSpecs) {
    if (!vs.g) continue;
    const vg = vs.g.scene;
    vg.name = vs.name;
    enhanceGltfMaterials(vg, vs.name);
    vg.position.copy(u2t(vs.ux, 0.08, vs.uz));
    scene.add(vg);
    vg.updateMatrixWorld(true);
    const vb = new THREE.Box3().setFromObject(vg);
    vg.position.y += 0.08 - vb.min.y;
    if (vs.items) {
      interactables.push({
        id: vs.name,
        kind: 'vending',
        prompt: vs.prompt,
        pos: u2t(vs.ux, 1.1, vs.uz - 0.5),
        range: 2.8,
        items: vs.items,
        vendingLight: vendingGlowLight,
      });
    }
  }

  if (dokanG) {
    const dk = dokanG.scene;
    dk.name = 'Dokan_Concrete_Pipes';
    enhanceGltfMaterials(dk, 'dokan');
    dk.position.copy(u2t(-40.8 + 83.8, 0.11, 12.4 + 0.4));
    dk.rotation.y = uYaw(22);
    scene.add(dk);
    dk.updateMatrixWorld(true);
    const db = new THREE.Box3().setFromObject(dk);
    dk.position.y += 0.11 - db.min.y;
    colliders.push({ name: 'Dokan_Pipes', box: new THREE.Box3().setFromObject(dk) });
  }

  if (chisumG) {
    const ch = chisumG.scene;
    ch.name = 'Chisum_Vessel_OuterCove';
    enhanceGltfMaterials(ch, 'chisum');
    ch.position.copy(u2t(54, SEA_LEVEL_Y + 0.15, -90));
    ch.rotation.y = uYaw(52);
    scene.add(ch);
  }

  return { boatObj, rwashBounds };
}

// ── South-Facing Minato Shōten (Instant Exterior Shell + Lazy Stocked Interior & Thuan) ──
export class MinatoShotenShop {
  constructor(scene, gltfLoader, lampLights, callbacks = {}) {
    this.scene = scene;
    this.gltfLoader = gltfLoader;
    this.lampLights = lampLights;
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
      enhanceGltfMaterials(model, 'shop_exterior.glb', true, true);
      this.exteriorGroup.add(model);
      this.root.updateMatrixWorld(true);

      // Align Shop_Door_Center cleanly to uX = -3.20, uZ = +5.20 (Three.js X=-3.20, Z=-5.20)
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
      this.exteriorLoaded = true;
    }

    // Warm entrance spill out onto Main Street sidewalk + subtle warm storefront glow before interior arrives
    const spill = new THREE.PointLight(0xffe0b2, 5.2, 12.0, 1.7);
    spill.position.set(this.doorCenter.x, 2.4, this.doorCenter.z + 1.3);
    this.scene.add(spill);
    this.lampLights.push({ light: spill, baseIntensity: 10 });

    const frontGlow = new THREE.PointLight(0xfff0d8, 4.4, 8.5, 1.7);
    frontGlow.position.set(this.doorCenter.x, this.floorY + 2.75, this.doorCenter.z - 2.0);
    this.scene.add(frontGlow);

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
        enhanceGltfMaterials(model, 'shop_interior.glb', true, true);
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

        // Balanced warm interior ceiling lights (front pair already illuminated by frontGlow)
        const ceilY = this.floorY + 2.75;
        for (const dx of [-1.8, 1.4]) {
          for (const dz of [-1.8, -5.0, -8.2]) {
            const pl = new THREE.PointLight(0xfff0d8, 4.8, 8.2, 1.7);
            pl.position.set(this.doorCenter.x + dx, ceilY, this.doorCenter.z + dz);
            this.interiorGroup.add(pl);
          }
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

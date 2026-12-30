import * as THREE from '../vendor/three.module.js';
import {
  SEA_LEVEL_Y,
  u2t,
  uYaw,
  computeIslandHeightU,
  distanceToApproachRoadU,
  evaluateApproachRoad,
  mulberry32,
} from './coords.js';
import { enhanceGltfMaterials } from './materials.js';
import { buildCoastalTreePrototypes } from './coastal-trees.js';

function addCatenaryWire(parent, name, a, b, sag, radius, mat, segs = 12) {
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = new THREE.Vector3().lerpVectors(a, b, t);
    p.y -= 4 * sag * t * (1 - t);
    pts.push(p);
  }
  const m = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, radius, 5, false),
    mat
  );
  m.name = name;
  parent.add(m);
}

/**
 * Turn a loaded GLB prototype into one or more THREE.InstancedMesh objects
 * (massive draw-call reduction for 400+ forest trees & understory on Safari/iOS!).
 */
function buildInstancedFromProto(protoScene, transforms, name, castShadow = true) {
  if (!protoScene || transforms.length === 0) return [];
  protoScene.updateMatrixWorld(true);
  const protoInv = new THREE.Matrix4().copy(protoScene.matrixWorld).invert();
  const out = [];
  const dummy = new THREE.Matrix4();
  const finalM = new THREE.Matrix4();

  protoScene.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const localMat = new THREE.Matrix4().multiplyMatrices(protoInv, obj.matrixWorld);
    const inst = new THREE.InstancedMesh(obj.geometry, obj.material, transforms.length);
    inst.name = `${name}_${obj.name}`;
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    for (let i = 0; i < transforms.length; i++) {
      dummy.compose(transforms[i].pos, transforms[i].quat, transforms[i].scale);
      finalM.multiplyMatrices(dummy, localMat);
      inst.setMatrixAt(i, finalM);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (typeof inst.computeBoundingSphere === 'function') inst.computeBoundingSphere();
    out.push(inst);
  });
  return out;
}

export async function loadNatureAndProps(scene, gltfLoader, mats, colliders, interactables, windUniforms, onStatus) {
  const root = new THREE.Group();
  root.name = 'Coastal_Nature_And_Props';
  scene.add(root);

  const loadEnv = (name) =>
    new Promise((resolve) => {
      gltfLoader.load(
        `./assets/models/env/${name}.glb`,
        (g) => {
          // Strip duplicate '_aged' showcase variant bundled inside fire_hydrant.glb
          if (name === 'fire_hydrant') {
            g.scene.traverse((o) => {
              if (o.name && o.name.toLowerCase().includes('_aged')) o.visible = false;
            });
          }
          enhanceGltfMaterials(g.scene, `Env/${name}`, false, true);
          resolve(g.scene);
        },
        undefined,
        () => resolve(null)
      );
    });
  const loadModel = (name) =>
    new Promise((resolve) => {
      gltfLoader.load(
        `./assets/models/${name}.glb`,
        (g) => {
          enhanceGltfMaterials(g.scene, name, false, true);
          resolve(g.scene);
        },
        undefined,
        () => resolve(null)
      );
    });

  const placeGrounded = (proto, nm, ux, uy, uz, yawDeg, scale = 1.0, addCol = false) => {
    if (!proto) return null;
    const inst = proto.clone(true);
    inst.name = nm;
    inst.position.copy(u2t(ux, uy, uz));
    inst.rotation.y = uYaw(yawDeg);
    inst.scale.setScalar(scale);
    root.add(inst);
    inst.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(inst);
    inst.position.y += uy - b.min.y;
    inst.updateMatrixWorld(true);
    if (addCol) colliders.push({ name: `Col_${nm}`, box: new THREE.Box3().setFromObject(inst) });
    return inst;
  };

  // Start Batch 1 (piers/poles/props) AND Batch 2 (cliffs/rocks/forest) downloads IN PARALLEL!
  onStatus?.('Streaming piers, props & coastal forest…');
  const batch1Promise = Promise.all([
    loadEnv('pier_section_01'), loadEnv('pier_section_02'), loadEnv('pier_section_03'),
    loadModel('dock_hardware'), loadEnv('lifebuoy'), loadEnv('ocean_buoy'),
    loadEnv('pole_plain'), loadEnv('pole_transformer'),
    loadEnv('covered_car'), loadEnv('fire_hydrant'),
    loadEnv('barrel_01'), loadEnv('plastic_crate_01'), loadEnv('old_tyre'),
    loadEnv('propane_tank'), loadEnv('metal_jerrycan'), loadEnv('metal_jerrycan_green'),
    loadEnv('wooden_bench'),
  ]);
  const batch2Promise = Promise.all([
    loadEnv('coastal_cliff_01'), loadEnv('coastal_cliff_02'), loadEnv('coast_rocks_01'),
    loadEnv('rock_moss_01'), loadEnv('rock_moss_02'), loadEnv('boulder_01'),
    loadEnv('fern_02_b'), loadEnv('shrub_02_a'), loadEnv('shrub_02_b'),
  ]);

  const [
    pier1, pier2, pier3, dockHw, lifebuoy, oceanBuoy,
    polePlain, poleTrans, coveredCar, hydrant,
    barrel, crate, tyre, propane, jRed, jGreen, bench,
  ] = await batch1Promise;

  // Modular PolyHaven Wooden Pier extension + Lower East Boarding Stage
  const piers = [pier1, pier2, pier3];
  const placePier = (proto, nm, ux, uz, yawDeg, targetTopY, sc) => {
    if (!proto) return;
    const go = proto.clone(true);
    go.name = nm;
    go.position.copy(u2t(ux, 0, uz));
    go.rotation.y = uYaw(yawDeg);
    go.scale.setScalar(sc);
    root.add(go);
    go.updateMatrixWorld(true);
    const pb = new THREE.Box3().setFromObject(go);
    const deckFromMax = pb.max.y - 1.07 * sc;
    go.position.y += targetTopY - deckFromMax;
  };
  for (let i = 0; i < 3; i++) {
    placePier(piers[i % 3], `PierExt_W_${i}`, -4.2, -23.1 - i * 3.1, 0, 0.04, 1.05);
    placePier(piers[(i + 1) % 3], `PierExt_E_${i}`, -1.6, -23.1 - i * 3.1, 180, 0.04, 1.05);
  }
  for (let i = 0; i < 4; i++) {
    placePier(piers[i % 3], `BoatStage_${i}`, 2.1, -14.6 - i * 3.0, 0, -0.52, 1.0);
  }

  // Mooring bollards along wharf & quay
  if (dockHw) {
    for (let hx = -32; hx <= 40; hx += 12) placeGrounded(dockHw, `DockHw_${hx}`, hx, 0.06, -7.85, 0, 0.9);
    const bPts = [
      [2.95, -0.50, -13.6], [2.95, -0.50, -21.8],
      [-6.15, 0.06, -16.8], [-1.20, 0.02, -29.2],
    ];
    bPts.forEach(([x, y, z], i) => placeGrounded(dockHw, `QuayBollard_${i}`, x, y, z, 0, 0.92));
  }
  if (lifebuoy) {
    const lb = lifebuoy.clone(true);
    lb.position.copy(u2t(0.55, 1.05, -15.6));
    lb.rotation.y = uYaw(90);
    root.add(lb);
  }
  let buoyObj = null;
  if (oceanBuoy) {
    buoyObj = oceanBuoy.clone(true);
    buoyObj.name = 'Cove_Channel_Buoy';
    buoyObj.position.copy(u2t(-22, SEA_LEVEL_Y - 0.55, -38));
    buoyObj.rotation.set(THREE.MathUtils.degToRad(2), uYaw(24), THREE.MathUtils.degToRad(-3));
    buoyObj.scale.setScalar(1.45);
    root.add(buoyObj);
  }

  // Utility poles + catenary overhead power lines along Main Street & East approach curve
  const poleXs = [-47.0, -12.5, 15.0, 40.5];
  const mainTops = [];
  poleXs.forEach((px, i) => {
    const proto = i % 2 === 1 ? poleTrans : polePlain;
    const p = placeGrounded(proto, `UtilityPole_${i}`, px, 0.08, 2.65, 0, 1.36);
    if (p) {
      const pb = new THREE.Box3().setFromObject(p);
      const c = pb.getCenter(new THREE.Vector3());
      mainTops.push(new THREE.Vector3(c.x, pb.max.y - 0.55, c.z));
    }
  });
  for (let i = 0; i < mainTops.length - 1; i++) {
    for (const zOff of [-0.42, 0.42]) {
      const a = mainTops[i].clone().add(new THREE.Vector3(0, 0, zOff));
      const b = mainTops[i + 1].clone().add(new THREE.Vector3(0, 0, zOff));
      addCatenaryWire(root, `PowerWire_${i}_${zOff}`, a, b, 0.42, 0.018, mats.wireDark);
    }
  }
  const curveTops = mainTops.length ? [mainTops[mainTops.length - 1]] : [];
  for (const pu of [0.24, 0.50, 0.78]) {
    const s = evaluateApproachRoad(pu);
    const yawDeg = THREE.MathUtils.radToDeg(Math.atan2(s.tangentU.x, s.tangentU.z));
    const p = placeGrounded(polePlain, `CurvePole_${pu}`, s.posU.x + s.rightU.x * 4.35, s.posU.y, s.posU.z + s.rightU.z * 4.35, yawDeg, 1.36);
    if (p) {
      const pb = new THREE.Box3().setFromObject(p);
      const c = pb.getCenter(new THREE.Vector3());
      curveTops.push(new THREE.Vector3(c.x, pb.max.y - 0.55, c.z));
    }
  }
  for (let i = 0; i < curveTops.length - 1; i++) {
    for (const zOff of [-0.35, 0.35]) {
      addCatenaryWire(root, `CurveWire_${i}`, curveTops[i].clone().add(new THREE.Vector3(0, 0, zOff)), curveTops[i + 1].clone().add(new THREE.Vector3(0, 0, zOff)), 0.48, 0.018, mats.wireDark);
    }
  }

  // Street & harbour dressing props (warehouses & Co-op clutter removed!)
  placeGrounded(coveredCar, 'Parked_CoveredCar', -30.1, 0.08, 22.0, 0, 1.0, true);
  placeGrounded(hydrant, 'FireHydrant_W', -8.4, 0.08, 2.55, 0, 0.95);
  placeGrounded(propane, 'RWash_Propane_1', 10.22, 0.08, 10.55, 20, 1.15);
  placeGrounded(propane, 'RWash_Propane_2', 10.22, 0.08, 11.15, -15, 1.15);
  placeGrounded(propane, 'Shop_Propane_1', -7.05, 0.08, 6.2, 10, 1.15);
  placeGrounded(jRed, 'Shop_FuelCan', -7.05, 0.08, 5.55, -25, 1.0);
  placeGrounded(jRed, 'Fuel_Jerrycan_Red', 7.72, 0.14, -6.75, -18, 1.0);
  placeGrounded(jGreen, 'Fuel_Jerrycan_Green', 8.08, 0.14, -6.82, 12, 1.0);
  placeGrounded(barrel, 'Fuel_OilDrum', 8.85, 0.06, -7.05, 35, 1.0);

  // Ferry Waiting Shelter bench + relocated Doraemon Empty Lot bench & clutter (+83.8, +0.4)
  placeGrounded(bench, 'Shelter_WaitingBench', -5.55, 0.06, -13.8, 90, 1.45);
  const akBench = placeGrounded(bench, 'Akichi_Bench', -34.4 + 83.8, 0.11, 9.5 + 0.4, -90, 1.40, true);
  if (akBench) {
    interactables.push({
      id: 'Akichi_Bench',
      kind: 'sit',
      prompt: 'Sit by the pipes (空き地)',
      pos: u2t(-34.4 + 83.8, 0.7, 9.5 + 0.4),
      lookTarget: u2t(-40.8 + 83.8, 1.35, 12.4 + 0.4),
      range: 2.8,
    });
  }
  placeGrounded(tyre, 'Akichi_Tyre_1', -44.6 + 83.8, 0.11, 14.3 + 0.4, 18, 1.05);
  placeGrounded(tyre, 'Akichi_Tyre_2', -44.1 + 83.8, 0.11, 13.7 + 0.4, -34, 1.05);
  placeGrounded(crate, 'Akichi_Crate', -34.5 + 83.8, 0.11, 14.8 + 0.4, 14, 1.25, true);
  placeGrounded(barrel, 'Akichi_Drum', -45.0 + 83.8, 0.11, 15.3 + 0.4, 28, 1.0, true);

  // Batch 2: Coastal Cliffs, Rocks & Understory (3 heavy tree GLBs replaced by wind-swaying game-LOD coastal forest!)
  const [cliff1, cliff2, crocks, moss1, moss2, bould, fernB, shrubA, shrubB] =
    await batch2Promise;

  const placeAbs = (proto, nm, ux, uy, uz, yawDeg, scale) => {
    if (!proto) return;
    const go = proto.clone(true);
    go.name = nm;
    go.position.copy(u2t(ux, uy, uz));
    go.rotation.y = uYaw(yawDeg);
    go.scale.setScalar(scale);
    root.add(go);
  };
  placeAbs(cliff1, 'West_Headland_Cliff', -72, -1.6, -18, 68, 0.72);
  placeAbs(cliff2, 'West_Headland_Cliff2', -66, -1.4, -44, 108, 1.05);
  placeAbs(cliff1, 'East_Headland_Cliff', 86, -1.6, -20, -72, 0.74);
  placeAbs(cliff2, 'East_Headland_Cliff2', 76, -1.4, -44, -104, 1.05);
  placeAbs(cliff1, 'Hill_Outcrop_W', -52, 6.2, 49, 22, 0.58);
  placeAbs(cliff2, 'Hill_Outcrop_C', -14, 9.8, 60, 165, 0.78);
  placeAbs(cliff1, 'Hill_Outcrop_E', 44, 6.8, 54, -48, 0.62);
  placeAbs(cliff2, 'Hill_Outcrop_Shrine', 10, 4.5, 48, 18, 0.52);
  placeAbs(crocks, 'West_Shore_Rocks', -60, -2.0, -20, 18, 0.55);
  placeAbs(crocks, 'East_Shore_Rocks', 62, -2.0, -18, 196, 0.58);

  // ── 28 Instanced Coastal Wave-Breaker Tetrapods (テトラポッド, 1 draw call!) ──
  const buildTetrapodGeo = () => {
    const dirs = [
      new THREE.Vector3(1, 1, 1).normalize(),
      new THREE.Vector3(-1, -1, 1).normalize(),
      new THREE.Vector3(-1, 1, -1).normalize(),
      new THREE.Vector3(1, -1, -1).normalize(),
    ];
    const parts = [];
    const up = new THREE.Vector3(0, 1, 0);
    for (const d of dirs) {
      const leg = new THREE.CylinderGeometry(0.24, 0.42, 1.45, 7);
      leg.translate(0, 0.72, 0);
      const q = new THREE.Quaternion().setFromUnitVectors(up, d);
      leg.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q));
      parts.push(leg);
    }
    const core = new THREE.SphereGeometry(0.46, 8, 6);
    parts.push(core);
    let vc = 0, ic = 0;
    for (const p of parts) { vc += p.attributes.position.count; ic += p.index ? p.index.count : p.attributes.position.count; }
    const pos = new Float32Array(vc * 3), nrm = new Float32Array(vc * 3), uv = new Float32Array(vc * 2), idx = new Uint32Array(ic);
    let vo = 0, io = 0;
    for (const p of parts) {
      pos.set(p.attributes.position.array, vo * 3);
      nrm.set(p.attributes.normal.array, vo * 3);
      if (p.attributes.uv) uv.set(p.attributes.uv.array, vo * 2);
      if (p.index) { for (let i = 0; i < p.index.count; i++) idx[io + i] = p.index.array[i] + vo; io += p.index.count; }
      else { for (let i = 0; i < p.attributes.position.count; i++) idx[io + i] = i + vo; io += p.attributes.position.count; }
      vo += p.attributes.position.count;
      p.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return g;
  };
  const tetraGeo = buildTetrapodGeo();
  const tRng = mulberry32(7331);
  const tetraIM = new THREE.InstancedMesh(tetraGeo, mats.seawall, 28);
  tetraIM.name = 'Coastal_Tetrapods';
  tetraIM.receiveShadow = true;
  const td = new THREE.Object3D();
  for (let i = 0; i < 28; i++) {
    const west = i < 14;
    const tx = west ? -55 + tRng() * 17 : 44 + tRng() * 16;
    const tz = -9.6 - tRng() * 3.8;
    const ty = SEA_LEVEL_Y + 0.12 + tRng() * 0.45;
    td.position.copy(u2t(tx, ty, tz));
    td.rotation.set(tRng() * Math.PI, tRng() * Math.PI * 2, tRng() * Math.PI);
    td.scale.setScalar(0.88 + tRng() * 0.42);
    td.updateMatrix();
    tetraIM.setMatrixAt(i, td.matrix);
  }
  tetraIM.instanceMatrix.needsUpdate = true;
  root.add(tetraIM);

  // Corner & Empty Lot ferns/shrubs/stones
  placeGrounded(shrubA, 'CornerShrub_ShopW', -8.4, 0.08, 4.6, 24, 0.85);
  // Real PolyHaven shrubs inside Marine Electrical School stone-capped planter boxes (fuller, lush!)
  placeGrounded(shrubA, 'School_Planter_W', -38.98, 0.56, 5.76, 32, 0.78);
  placeGrounded(shrubB, 'School_Planter_E', -34.02, 0.56, 5.76, 128, 0.76);
  placeGrounded(shrubB, 'CornerShrub_RWashE', 10.6, 0.08, 12.2, 112, 0.78);
  placeGrounded(fernB, 'CornerFern_Shop', -7.4, 0.08, 4.4, 45, 1.55);
  placeGrounded(shrubA, 'Akichi_Shrub_NW', -44.9 + 83.8, 0.11, 15.6 + 0.4, 35, 1.15);
  placeGrounded(shrubB, 'Akichi_Shrub_NE', -34.1 + 83.8, 0.11, 15.4 + 0.4, 140, 1.10);
  placeGrounded(fernB, 'Akichi_Fern_Pipe1', -38.9 + 83.8, 0.11, 13.6 + 0.4, 48, 1.85);
  placeGrounded(fernB, 'Akichi_Fern_Pipe2', -43.0 + 83.8, 0.11, 12.1 + 0.4, 172, 1.75);
  placeAbs(moss1, 'Akichi_Rock_1', -42.8 + 83.8, 0.03, 13.8 + 0.4, 25, 0.55);
  placeAbs(moss2, 'Akichi_Rock_2', -38.4 + 83.8, 0.03, 14.4 + 0.4, 115, 0.48);

  // Spatially chunk forest, understory & boulders into 4 geographic zones for zero-degradation indoor culling!
  const zoneGroups = {
    NorthSchoolSkirt: new THREE.Group(),
    WestHeadland: new THREE.Group(),
    CenterHill: new THREE.Group(),
    EastHeadland: new THREE.Group(),
  };
  for (const [k, grp] of Object.entries(zoneGroups)) {
    grp.name = `NatureZone_${k}`;
    root.add(grp);
  }
  const zoneOf = (ux, uz) => {
    if (ux >= -62 && ux <= -20 && uz >= 18 && uz <= 62) return 'NorthSchoolSkirt';
    if (ux < -62) return 'WestHeadland';
    if (ux > 32) return 'EastHeadland';
    return 'CenterHill';
  };
  const makeZoneBuckets = () => ({
    NorthSchoolSkirt: [],
    WestHeadland: [],
    CenterHill: [],
    EastHeadland: [],
  });

  // Build 3 lush, wind-swaying game-LOD Japanese coastal tree archetypes (0 KB GLB download!)
  const treeProtos = buildCoastalTreePrototypes(mats, windUniforms).map((p) => ({
    proto: p,
    zones: makeZoneBuckets(),
  }));

  const rng = mulberry32(1989);
  const euler = new THREE.Euler();
  const makeXform = (ux, uy, uz, rx, ry, rz, s, tint) => ({
    pos: u2t(ux, uy, uz),
    quat: new THREE.Quaternion().setFromEuler(euler.set(rx, ry, rz)),
    scale: new THREE.Vector3(s, s, s),
    tint,
  });

  // Scatter 340 lush coastal pines, cedars & broadleaves across the 4 spatial zones (same 24 draw calls!)
  let placed = 0;
  for (let i = 0; i < 950 && placed < 155; i++) {
    const wx = -82 + rng() * 168;
    const wz = 29.0 + rng() * 28.0;
    if (distanceToApproachRoadU(wx, wz).dist < 6.2) continue;
    const wy = computeIslandHeightU(wx, wz);
    if (wy < 0.05) continue;
    const tp = treeProtos[Math.floor(rng() * treeProtos.length)];
    const sc = 0.88 + rng() * 0.52;
    const tint = new THREE.Color().setHSL(0.28 + (rng() - 0.5) * 0.05, 0.08 + rng() * 0.08, 0.82 + rng() * 0.24);
    tp.zones[zoneOf(wx, wz)].push(makeXform(wx, wy - 0.65, wz, (rng() - 0.5) * 0.07, rng() * Math.PI * 2, (rng() - 0.5) * 0.07, sc, tint));
    placed++;
  }
  for (let i = 0; i < 1650 && placed < 340; i++) {
    const wx = -124 + rng() * 252;
    const wz = -54 + rng() * 172;
    const onBack = wz > 40;
    const onHead = Math.abs(wx - 2) > 54 && wz > -48;
    if (!onBack && !onHead) continue;
    if (distanceToApproachRoadU(wx, wz).dist < 6.2) continue;
    const wy = computeIslandHeightU(wx, wz);
    if (wy < 1.6) continue;
    const idx = rng() < 0.68 ? Math.floor(rng() * 2) : 2;
    const tp = treeProtos[idx];
    const sc = 0.90 + rng() * 0.58;
    const tint = new THREE.Color().setHSL(0.29 + (rng() - 0.5) * 0.05, 0.06 + rng() * 0.09, 0.80 + rng() * 0.26);
    tp.zones[zoneOf(wx, wz)].push(makeXform(wx, wy - 0.72, wz, (rng() - 0.5) * 0.08, rng() * Math.PI * 2, (rng() - 0.5) * 0.08, sc, tint));
    placed++;
  }

  const instMat = new THREE.Matrix4();
  treeProtos.forEach((tp) => {
    for (const [zName, list] of Object.entries(tp.zones)) {
      if (list.length === 0) continue;
      const barkIM = new THREE.InstancedMesh(tp.proto.trunkGeo, tp.proto.barkMat, list.length);
      const leafIM = new THREE.InstancedMesh(tp.proto.foliageGeo, tp.proto.foliageMat, list.length);
      barkIM.name = `CoastalTree_${zName}_${tp.proto.name}_Bark`;
      leafIM.name = `CoastalTree_${zName}_${tp.proto.name}_Foliage`;
      barkIM.castShadow = false;
      barkIM.receiveShadow = true;
      leafIM.castShadow = false;
      leafIM.receiveShadow = true;
      for (let i = 0; i < list.length; i++) {
        instMat.compose(list[i].pos, list[i].quat, list[i].scale);
        barkIM.setMatrixAt(i, instMat);
        leafIM.setMatrixAt(i, instMat);
        leafIM.setColorAt(i, list[i].tint);
      }
      barkIM.instanceMatrix.needsUpdate = true;
      leafIM.instanceMatrix.needsUpdate = true;
      if (leafIM.instanceColor) leafIM.instanceColor.needsUpdate = true;
      barkIM.computeBoundingSphere?.();
      leafIM.computeBoundingSphere?.();
      zoneGroups[zName].add(barkIM, leafIM);
    }
  });

  // Understory ferns & shrubs chunked spatially
  const underDefs = [
    { p: fernB, s: 2.2, zones: makeZoneBuckets() },
    { p: shrubA, s: 1.35, zones: makeZoneBuckets() },
    { p: shrubB, s: 1.45, zones: makeZoneBuckets() },
  ].filter((u) => u.p);
  for (let i = 0; i < 220; i++) {
    const wx = -72 + rng() * 148;
    const wz = 28.4 + rng() * 34.0;
    if (distanceToApproachRoadU(wx, wz).dist < 5.6) continue;
    const wy = computeIslandHeightU(wx, wz);
    if (wy < -0.1) continue;
    const ud = underDefs[Math.floor(rng() * underDefs.length)];
    ud.zones[zoneOf(wx, wz)].push(makeXform(wx, wy - 0.20, wz, 0, rng() * Math.PI * 2, 0, ud.s * (0.85 + rng() * 0.95)));
  }
  underDefs.forEach((ud, i) => {
    for (const [zName, list] of Object.entries(ud.zones)) {
      for (const im of buildInstancedFromProto(ud.p, list, `Under_${zName}_${i}`, false)) {
        zoneGroups[zName].add(im);
      }
    }
  });

  // Mossy boulders chunked spatially
  const rockDefs = [
    { p: moss1, zones: makeZoneBuckets() },
    { p: moss2, zones: makeZoneBuckets() },
    { p: bould, zones: makeZoneBuckets() },
  ].filter((r) => r.p);
  for (let i = 0; i < 36; i++) {
    let wx, wz;
    if (i < 24) {
      wx = -64 + rng() * 130;
      wz = 27.5 + rng() * 18.0;
    } else {
      const east = i % 2 === 0;
      wx = east ? 55 + rng() * 22 : -54 - rng() * 22;
      wz = -28 + rng() * 52;
    }
    if (distanceToApproachRoadU(wx, wz).dist < 6.2) continue;
    const wy = computeIslandHeightU(wx, wz);
    const rd = rockDefs[i % rockDefs.length];
    rd.zones[zoneOf(wx, wz)].push(makeXform(wx, wy - 0.85, wz, (rng() - 0.5) * 0.15, rng() * Math.PI * 2, (rng() - 0.5) * 0.15, 0.75 + rng() * 1.15));
  }
  rockDefs.forEach((rd, i) => {
    for (const [zName, list] of Object.entries(rd.zones)) {
      for (const im of buildInstancedFromProto(rd.p, list, `Rock_${zName}_${i}`, false)) {
        zoneGroups[zName].add(im);
      }
    }
  });

  return { root, buoyObj, natureGroups: zoneGroups };
}

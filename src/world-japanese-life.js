import * as THREE from '../vendor/three.module.js';
import { u2t, uYaw } from './coords.js';
import { addGlowPool } from './world-buildings.js';

function makeToriiPlaqueTex() {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#181412';
  ctx.fillRect(0, 0, 160, 256);
  ctx.strokeStyle = '#c8a24a';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 140, 236);
  ctx.fillStyle = '#e8c86c';
  ctx.font = 'bold 46px "Hiragino Sans", "Yu Mincho", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ['港', '町', '稲', '荷'].forEach((ch, i) => {
    ctx.fillText(ch, 80, 52 + i * 50);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeBicycle(frameColorHex, mats) {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: frameColorHex, roughness: 0.42, metalness: 0.45 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xc8cfd4, roughness: 0.25, metalness: 0.88 });
  const tireMat = mats.rubberBlack;

  // Front & rear wheels (radius 0.31 m)
  const wheelGeo = new THREE.TorusGeometry(0.30, 0.024, 7, 20);
  const rimGeo = new THREE.TorusGeometry(0.275, 0.010, 6, 18);
  for (const wz of [-0.52, 0.52]) {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.rotation.y = Math.PI / 2;
    w.position.set(0, 0.31, wz);
    g.add(w);
    const r = new THREE.Mesh(rimGeo, chromeMat);
    r.rotation.y = Math.PI / 2;
    r.position.set(0, 0.31, wz);
    g.add(r);
  }
  const tube = (a, b, rad, mat) => {
    const diff = new THREE.Vector3().subVectors(b, a);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, diff.length(), 6), mat);
    m.position.addVectors(a, b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
    g.add(m);
  };
  // Step-through Mamachari frame
  tube(new THREE.Vector3(0, 0.31, -0.52), new THREE.Vector3(0, 0.30, 0.02), 0.016, frameMat);
  tube(new THREE.Vector3(0, 0.31, -0.52), new THREE.Vector3(0, 0.72, -0.14), 0.015, frameMat);
  tube(new THREE.Vector3(0, 0.30, 0.02), new THREE.Vector3(0, 0.78, -0.16), 0.018, frameMat);
  tube(new THREE.Vector3(0, 0.30, 0.02), new THREE.Vector3(0, 0.68, 0.42), 0.018, frameMat);
  tube(new THREE.Vector3(0, 0.31, 0.52), new THREE.Vector3(0, 0.90, 0.36), 0.016, frameMat);
  // Handlebars & saddle
  tube(new THREE.Vector3(-0.24, 0.92, 0.33), new THREE.Vector3(0.24, 0.92, 0.33), 0.013, chromeMat);
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.24), new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.72 }));
  saddle.position.set(0, 0.80, -0.16);
  g.add(saddle);
  // Front wire basket
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.20, 0.22), new THREE.MeshStandardMaterial({ color: 0x2f343a, wireframe: true }));
  basket.position.set(0, 0.76, 0.54);
  g.add(basket);
  return g;
}

function makeStoneLantern(mats, lampGlows) {
  const g = new THREE.Group();
  const stoneMat = mats.concreteWall;
  const darkStone = mats.concreteDark;
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.18, 0.66), darkStone);
  base.position.y = 0.09;
  g.add(base);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.88, 6), stoneMat);
  shaft.position.y = 0.62;
  shaft.castShadow = true;
  g.add(shaft);
  const midPlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.20, 0.14, 6), stoneMat);
  midPlinth.position.y = 1.12;
  g.add(midPlinth);
  // Warm glowing paper firebox core (catches HDR bloom!)
  const core = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.28, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xffe0a8, emissive: 0xffa842, emissiveIntensity: 1.85, roughness: 0.4 })
  );
  core.position.y = 1.33;
  g.add(core);
  // 4 corner stone mullions framing firebox
  for (const ox of [-0.14, 0.14]) {
    for (const oz of [-0.14, 0.14]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.30, 0.06), stoneMat);
      m.position.set(ox, 1.33, oz);
      g.add(m);
    }
  }
  // Hexagonal curved pagoda roof cap + finial jewel (hōju)
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.50, 0.28, 6), darkStone);
  roof.position.y = 1.62;
  roof.castShadow = true;
  g.add(roof);
  const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), stoneMat);
  jewel.position.y = 1.80;
  g.add(jewel);

  addGlowPool(g, mats.baked.glowHalo, new THREE.Vector3(0, 1.33, 0), 0.0, 0xffb85c, 1.45, 3.6, 0.72, 0.06, lampGlows);
  return g;
}

export function buildCoastalJapaneseLife(scene, mats, colliders, lampGlows) {
  const root = new THREE.Group();
  root.name = 'Coastal_Japanese_Life';

  // ── 1. Traditional Vermilion Myōjin Torii Gate (鳥居) at uX=25.5, uZ=17.6 ──
  const torii = new THREE.Group();
  torii.name = 'Minato_Inari_Torii';
  const vermilion = new THREE.MeshStandardMaterial({ color: 0xb82b1e, roughness: 0.46, metalness: 0.08 });
  const blackLacquer = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.38, metalness: 0.22 });
  const baseStone = mats.concreteDark;

  for (const sx of [-1.85, 1.85]) {
    const kame = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.56, 12), baseStone);
    kame.position.set(sx, 0.28, 0);
    kame.castShadow = true;
    torii.add(kame);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.205, 4.15, 14), vermilion);
    col.position.set(sx, 2.52, 0);
    col.rotation.z = sx < 0 ? -0.032 : 0.032; // slight authentic inward batter!
    col.castShadow = true;
    torii.add(col);
  }
  // Lower nuki tie-beam + black wedges (kusabi)
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(5.15, 0.22, 0.14), vermilion);
  nuki.position.set(0, 3.65, 0);
  nuki.castShadow = true;
  torii.add(nuki);
  for (const wx of [-1.82, 1.82]) {
    const wedge = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.26, 0.18), blackLacquer);
    wedge.position.set(wx, 3.65, 0);
    torii.add(wedge);
  }
  // Upper shimaki beam + gently upturned kasagi black protective cap
  const shimaki = new THREE.Mesh(new THREE.BoxGeometry(5.55, 0.22, 0.34), vermilion);
  shimaki.position.set(0, 4.58, 0);
  shimaki.castShadow = true;
  torii.add(shimaki);
  const kasagi = new THREE.Mesh(new THREE.BoxGeometry(5.95, 0.16, 0.44), blackLacquer);
  kasagi.position.set(0, 4.74, 0);
  kasagi.castShadow = true;
  torii.add(kasagi);
  for (const sx of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.44), blackLacquer);
    tip.position.set(sx * 3.18, 4.86, 0);
    tip.rotation.z = sx * 0.28;
    torii.add(tip);
  }
  // Central dark-lacquered wooden plaque (港町稲荷)
  const gakuzuka = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.84, 0.10), blackLacquer);
  gakuzuka.position.set(0, 4.14, 0.08);
  torii.add(gakuzuka);
  const plaqueFace = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.78), new THREE.MeshStandardMaterial({ map: makeToriiPlaqueTex(), roughness: 0.42 }));
  plaqueFace.position.set(0, 4.14, 0.135);
  torii.add(plaqueFace);

  torii.position.copy(u2t(25.5, 0.08, 17.6));
  root.add(torii);

  // ── 2. Granite Shrine Stone Steps (石段) rising cleanly through retaining wall opening (uX=23.5..27.5) ──
  const stepsG = new THREE.Group();
  stepsG.name = 'Shrine_Granite_Steps';
  const stepCount = 10;
  for (let i = 0; i < stepCount; i++) {
    const t = i / (stepCount - 1);
    const sz = 19.6 + i * 0.86;
    const topY = 0.24 + t * 2.48;
    const tread = new THREE.Mesh(new THREE.BoxGeometry(3.8, topY, 0.90), i % 2 === 0 ? mats.wharfConcrete : mats.concreteWall);
    tread.position.copy(u2t(25.5, topY * 0.5, sz));
    tread.receiveShadow = true;
    tread.castShadow = true;
    stepsG.add(tread);
  }
  // Stepped cheek-walls flanking the stone stairs
  for (const sx of [23.38, 27.62]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.44, 2.8, 8.8), mats.concreteDark);
    cheek.position.copy(u2t(sx, 1.38, 23.8));
    cheek.rotation.x = -0.28;
    cheek.castShadow = true;
    cheek.receiveShadow = true;
    stepsG.add(cheek);
  }
  root.add(stepsG);

  // ── 3. Twin Mossy Granite Stone Lanterns (石灯籠) flanking shrine entrance ──
  for (const lx of [22.7, 28.3]) {
    const lan = makeStoneLantern(mats, lampGlows);
    lan.position.copy(u2t(lx, 0.08, 16.0));
    root.add(lan);
  }

  // ── 4. Wooden Bicycle Shelter (駐輪場) + 3 Parked Japanese Mamachari Bicycles (uX=16.6, uZ=22.6) ──
  const shed = new THREE.Group();
  shed.name = 'Bicycle_Shelter';
  const sxC = 16.6, szC = 22.6;
  const sW = 4.6, sD = 2.3;
  // Concrete pad
  const pad = new THREE.Mesh(new THREE.BoxGeometry(sW, 0.06, sD), mats.concreteWall);
  pad.position.copy(u2t(sxC, 0.11, szC));
  pad.receiveShadow = true;
  shed.add(pad);
  // 4 timber posts
  for (const ox of [-sW * 0.44, sW * 0.44]) {
    for (const oz of [-sD * 0.38, sD * 0.38]) {
      const h = oz > 0 ? 2.22 : 1.98;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, h, 0.11), mats.woodCrate);
      post.position.copy(u2t(sxC + ox, 0.12 + h * 0.5, szC + oz));
      post.castShadow = true;
      shed.add(post);
    }
  }
  // Sloped corrugated roof
  const sRoof = new THREE.Mesh(new THREE.BoxGeometry(sW + 0.45, 0.07, sD + 0.45), mats.roofMetal);
  sRoof.position.copy(u2t(sxC, 2.22, szC));
  sRoof.rotation.x = 0.11;
  sRoof.castShadow = true;
  sRoof.receiveShadow = true;
  shed.add(sRoof);
  // 3 parked Mamachari bicycles
  const bikeCols = [0x213d62, 0xe8dfd0, 0x4b7054];
  bikeCols.forEach((col, bi) => {
    const bk = makeBicycle(col, mats);
    bk.position.copy(u2t(sxC - 1.35 + bi * 1.35, 0.14, szC));
    bk.rotation.y = uYaw(8 + (bi - 1) * 14);
    shed.add(bk);
  });
  root.add(shed);

  // ── 5. Organic Coastal Hydrangeas (紫陽花 / Ajisai): matte broadleaf bush cards + delicate pastel floret clusters! ──
  const bushLeafMat = new THREE.MeshStandardMaterial({
    map: mats.baked.foliageBroadleaf,
    color: 0x385838,
    alphaTest: 0.36,
    transparent: false,
    depthWrite: true,
    side: THREE.DoubleSide,
    roughness: 0.90,
    metalness: 0.0,
  });
  const floretMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.95,
    metalness: 0.0,
  });
  const clusters = [
    // Flanking Torii gate & stone stairs
    [21.2, 0.24, 16.9, 1.05], [22.1, 0.24, 18.2, 0.92], [20.6, 0.24, 18.8, 1.15],
    [29.8, 0.24, 16.9, 1.02], [28.9, 0.24, 18.2, 0.90], [30.4, 0.24, 18.8, 1.12],
    [22.3, 0.24, 21.0, 0.95], [28.7, 0.24, 21.0, 0.95],
    // Along concrete retaining wall base
    [14.2, 0.12, 26.2, 1.0], [15.4, 0.12, 26.5, 0.85], [20.2, 0.12, 26.2, 1.08],
    [31.4, 0.12, 26.1, 1.12], [32.8, 0.12, 26.4, 0.92], [34.4, 0.12, 26.2, 1.02],
    // Empty lot corner & School walkway accent
    [36.8, 0.12, 5.2, 0.88], [36.8, 0.12, 6.4, 0.78],
    [-20.5, 0.12, 26.1, 1.05], [-19.2, 0.12, 26.4, 0.92], [-17.8, 0.12, 26.2, 0.86],
  ];
  const cardGeo = new THREE.PlaneGeometry(0.95, 0.82);
  cardGeo.translate(0, 0.36, 0);
  const leafIM = new THREE.InstancedMesh(cardGeo, bushLeafMat, clusters.length * 6);
  leafIM.name = 'Coastal_Hydrangea_Leaves';
  const bloomGeo = new THREE.DodecahedronGeometry(0.115, 1);
  const bloomIM = new THREE.InstancedMesh(bloomGeo, floretMat, clusters.length * 10);
  bloomIM.name = 'Coastal_Hydrangea_Blooms';

  const dummy = new THREE.Object3D();
  const cPalette = [0x6e9ee0, 0x8490de, 0x82b8de, 0xa08cd8, 0x5c8ad0];
  const cTint = new THREE.Color();
  let li = 0, bi = 0;
  clusters.forEach(([ux, uy, uz, sc], idx) => {
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + idx * 0.5;
      dummy.position.copy(u2t(ux + Math.cos(a) * 0.18 * sc, uy, uz + Math.sin(a) * 0.18 * sc));
      dummy.rotation.set(0.32 + (k % 2) * 0.16, a, (k - 2.5) * 0.08);
      dummy.scale.set(sc * 0.95, sc * 0.92, sc);
      dummy.updateMatrix();
      leafIM.setMatrixAt(li++, dummy.matrix);
    }
    for (let f = 0; f < 10; f++) {
      const a = (f / 10) * Math.PI * 2 + idx * 1.1;
      const rad = (0.14 + (f % 3) * 0.16) * sc;
      const fy = uy + (0.34 + ((f + idx) % 4) * 0.10) * sc;
      dummy.position.copy(u2t(ux + Math.cos(a) * rad, fy, uz + Math.sin(a) * rad));
      const bsc = (0.85 + ((f * 7 + idx) % 5) * 0.10) * sc;
      dummy.scale.set(bsc * 1.1, bsc * 0.92, bsc);
      dummy.rotation.set(f * 0.7, a, f * 0.4);
      dummy.updateMatrix();
      bloomIM.setMatrixAt(bi, dummy.matrix);
      cTint.setHex(cPalette[(idx + Math.floor(f / 4)) % cPalette.length]);
      bloomIM.setColorAt(bi++, cTint);
    }
  });
  leafIM.instanceMatrix.needsUpdate = true;
  bloomIM.instanceMatrix.needsUpdate = true;
  if (bloomIM.instanceColor) bloomIM.instanceColor.needsUpdate = true;
  root.add(leafIM, bloomIM);

  // Stone-curbed raised bed borders around the Torii pocket gardens
  for (const bx of [21.3, 29.7]) {
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.20, 3.6), mats.concreteDark);
    bed.position.copy(u2t(bx, 0.14, 17.8));
    bed.receiveShadow = true;
    root.add(bed);
  }

  scene.add(root);
  void colliders;
  return root;
}

/**
 * Dress Minato Shōten's blank East wall with flush Shōwa enamel tin signs (ホーロー看板),
 * wooden bench, drink crates & a warm glowing hanging Chōchin lantern!
 */
export function dressMinatoShotenExterior(shop, mats, lampGlows) {
  if (!shop?.exteriorGroup) return;
  shop.root.updateMatrixWorld(true);
  // Use Floor_00894 exact structural bounds (ignores wide side garden/fence apron!)
  const floorObj = shop.exteriorGroup.getObjectByName('Floor_00894');
  const fb = floorObj
    ? new THREE.Box3().setFromObject(floorObj)
    : new THREE.Box3(new THREE.Vector3(-7.4, 0, -17.45), new THREE.Vector3(1.0, 0.12, -5.45));
  const wallX = fb.max.x + 0.14; // Flush against outer face of East stucco wall!
  const frontZ = fb.max.z;       // Front South wall (~ -5.45)
  const wallCenterZ = (fb.min.z + fb.max.z) * 0.5;
  const g = new THREE.Group();
  g.name = 'Minato_Shoten_East_Dressing';

  // Mount BOTH retro enamel tin signs 100% flush onto Minato Shōten's brown East wall!
  const addTinSign = (tex, cz, cy, w, h) => {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.025, h + 0.04, w + 0.04), mats.oldSteel);
    plate.position.set(wallX - 0.01, cy, cz);
    g.add(plate);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: tex || null, roughness: 0.42, metalness: 0.22 })
    );
    face.rotation.y = Math.PI / 2;
    face.position.set(wallX + 0.008, cy, cz);
    g.add(face);
  };
  // Placed cleanly clear of Minato Shōten's ornamental side tree (frontZ - 2.9)!
  addTinSign(mats.realism.retroSignCider, frontZ - 1.15, 1.92, 1.15, 0.72);
  addTinSign(mats.realism.retroSignCoffee, frontZ - 5.75, 1.92, 1.15, 0.76);

  // Wooden slatted bench + stacked blue drink crates nestled cleanly along East wall!
  const bench = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 1.50), mats.woodCrate);
  bench.position.set(wallX + 0.26, 0.29, frontZ - 3.25);
  bench.castShadow = true;
  bench.receiveShadow = true;
  g.add(bench);

  const crateMat = new THREE.MeshStandardMaterial({ color: 0x2a6696, roughness: 0.65 });
  for (let i = 0; i < 2; i++) {
    const cr = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.48), crateMat);
    cr.position.set(wallX + 0.22, 0.21 + i * 0.26, frontZ - 1.30);
    cr.castShadow = true;
    g.add(cr);
  }

  // Hanging glowing red-amber traditional Chōchin paper lantern under front-east eave corner!
  const lX = wallX + 0.16;
  const lZ = frontZ + 0.28;
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.42, 6), mats.wireDark);
  cord.position.set(lX, 2.52, lZ);
  g.add(cord);
  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 14, 12),
    new THREE.MeshStandardMaterial({
      color: 0xffd2a6,
      emissive: 0xff7b38,
      emissiveIntensity: 1.55,
      roughness: 0.55,
    })
  );
  lantern.scale.set(1.0, 1.35, 1.0);
  lantern.position.set(lX, 2.16, lZ);
  g.add(lantern);
  const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 12), mats.rubberBlack);
  capT.position.set(lX, 2.38, lZ);
  g.add(capT);
  const capB = capT.clone();
  capB.position.y = 1.94;
  g.add(capB);
  addGlowPool(g, mats.baked.glowHalo, new THREE.Vector3(lX, 2.16, lZ), 0.08, 0xffaa60, 1.45, 3.2, 0.62, 0.06, lampGlows);

  void wallCenterZ;
  shop.root.parent.add(g);
  return g;
}

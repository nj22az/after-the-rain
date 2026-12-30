import * as THREE from '../vendor/three.module.js';
import { Tree } from '../vendor/ez-tree.js';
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

function makeEzHeroTree(preset, seed, targetHeight, barkMat, leafMat) {
  const tree = new Tree();
  try {
    tree.loadPreset(preset);
  } catch (_) {}
  tree.options.seed = seed;
  tree.options.bark.textured = false;
  if (tree.options.branch?.levels > 2) {
    // Keep crisp real branching silhouette without excess mobile triangles
    tree.options.branch.levels = Math.min(3, tree.options.branch.levels);
  }
  tree.options.leaves.alphaTest = 0.36;
  tree.options.leaves.doubleSided = true;
  tree.generate();

  if (tree.branchesMesh) {
    tree.branchesMesh.material?.dispose();
    tree.branchesMesh.material = barkMat;
    tree.branchesMesh.castShadow = true;
    tree.branchesMesh.receiveShadow = true;
  }
  if (tree.leavesMesh) {
    tree.leavesMesh.material?.dispose();
    tree.leavesMesh.material = leafMat;
    tree.leavesMesh.castShadow = true;
    tree.leavesMesh.receiveShadow = true;
  }

  tree.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(tree);
  const h = Math.max(0.5, b.max.y - b.min.y);
  const sc = targetHeight / h;
  tree.scale.setScalar(sc);
  tree.position.y -= b.min.y * sc;
  return tree;
}

function makeOrganicCoastalShrub(radius, height, seed, leafMat, blossomColorHex = null) {
  const g = new THREE.Group();
  const cardGeo = new THREE.PlaneGeometry(radius * 1.15, height * 1.05);
  cardGeo.translate(0, height * 0.48, 0);
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + seed * 0.7;
    const rOff = radius * (i % 2 === 0 ? 0.24 : 0.42);
    const m = new THREE.Mesh(cardGeo, leafMat);
    m.position.set(Math.cos(a) * rOff, 0, Math.sin(a) * rOff);
    m.rotation.set(0.22 + (i % 3) * 0.16, a + Math.sin(seed + i) * 0.35, ((i % 2) - 0.5) * 0.14);
    const s = 0.78 + ((i * 7 + Math.round(seed * 13)) % 5) * 0.08;
    m.scale.set(s, s * (i % 3 === 0 ? 0.85 : 1.0), s);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  if (blossomColorHex !== null) {
    const bMat = new THREE.MeshStandardMaterial({ color: blossomColorHex, roughness: 0.92, metalness: 0.0 });
    const bGeo = new THREE.DodecahedronGeometry(0.026, 0);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + seed * 1.3;
      // Tuck blossoms strictly inside the leafy crown so none ever float outside the bush!
      const rr = radius * (0.14 + (k % 2) * 0.14);
      const bm = new THREE.Mesh(bGeo, bMat);
      bm.position.set(Math.cos(a) * rr, height * (0.34 + (k % 3) * 0.12), Math.sin(a) * rr);
      bm.scale.set(1.2, 0.72, 1.2);
      g.add(bm);
    }
  }
  return g;
}

function makeSlattedDrinkCrate(colorHex, mats, withBottles = true) {
  const g = new THREE.Group();
  const cMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.62, metalness: 0.08 });
  const w = 0.36, h = 0.28, d = 0.48, t = 0.022;

  // Solid base plate + 4 corner posts
  const base = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), cMat);
  base.position.y = t * 0.5;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.032, h, 0.032), cMat);
      post.position.set(sx * (w * 0.5 - 0.016), h * 0.5, sz * (d * 0.5 - 0.016));
      post.castShadow = true;
      g.add(post);
    }
  }
  // Openwork horizontal slats along long & short sides
  for (const ry of [0.055, 0.14, 0.255]) {
    const sh = ry > 0.2 ? 0.042 : 0.032;
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.018, sh, d - 0.02), cMat);
      side.position.set(sx * (w * 0.5 - 0.009), ry, 0);
      side.castShadow = true;
      g.add(side);
    }
    for (const sz of [-1, 1]) {
      const end = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, sh, 0.018), cMat);
      end.position.set(0, ry, sz * (d * 0.5 - 0.009));
      end.castShadow = true;
      g.add(end);
    }
  }
  if (withBottles) {
    const bottleCols = [0x2a6e3f, 0x5c3a18, 0x7cb8c8];
    const capMat = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, roughness: 0.28, metalness: 0.85 });
    for (let ix = 0; ix < 2; ix++) {
      for (let iz = 0; iz < 3; iz++) {
        const bMat = new THREE.MeshStandardMaterial({
          color: bottleCols[(ix + iz) % bottleCols.length],
          roughness: 0.12,
          metalness: 0.15,
        });
        const bx = (ix - 0.5) * 0.125;
        const bz = (iz - 1) * 0.125;
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.16, 10), bMat);
        body.position.set(bx, t + 0.08, bz);
        body.castShadow = true;
        g.add(body);
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.028, 0.075, 8), bMat);
        neck.position.set(bx, t + 0.195, bz);
        g.add(neck);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.016, 8), capMat);
        cap.position.set(bx, t + 0.236, bz);
        g.add(cap);
      }
    }
  }
  return g;
}

function makeSlattedCedarBench(mats) {
  const g = new THREE.Group();
  const wood = mats.woodCrate;
  const iron = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.52, metalness: 0.72 });
  const len = 1.54;
  // 2 cast-iron frame leg pairs + cross braces
  for (const lz of [-0.62, 0.62]) {
    for (const lx of [-0.18, 0.18]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.42, 0.042), iron);
      leg.position.set(lx, 0.21, lz);
      leg.castShadow = true;
      g.add(leg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.018, 0.09), iron);
      foot.position.set(lx, 0.009, lz);
      g.add(foot);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.038, 0.038), iron);
    bar.position.set(0, 0.415, lz);
    g.add(bar);
    // Angled backrest upright on rear (-X) side against shop wall
    const upright = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.42, 0.036), iron);
    upright.position.set(-0.20, 0.61, lz);
    upright.rotation.z = 0.14;
    upright.castShadow = true;
    g.add(upright);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 1.24), iron);
  rail.position.set(0, 0.16, 0);
  g.add(rail);
  // 4 individual weathered cedar seat slats with realistic air gaps
  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.028, len), wood);
    slat.position.set(-0.165 + i * 0.11, 0.448, 0);
    slat.castShadow = true;
    slat.receiveShadow = true;
    g.add(slat);
  }
  // 2 cedar backrest slats
  for (let i = 0; i < 2; i++) {
    const bSlat = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.105, len), wood);
    bSlat.position.set(-0.215 - i * 0.022, 0.63 + i * 0.14, 0);
    bSlat.rotation.z = 0.14;
    bSlat.castShadow = true;
    bSlat.receiveShadow = true;
    g.add(bSlat);
  }
  return g;
}

/**
 * Dress Minato Shōten's East wall & planters with:
 *  - 3 real @dgreenheck/ez-tree procedural branching Japanese trees
 *  - 6 lush organic coastal shrubs + camellia blossoms + mossy river stones
 *  - Flush Shōwa enamel tin signs with 3D corner bolts
 *  - Slatted cedar bench + openwork slatted drink crates with glass bottles
 *  - Weathered wall grime strips, sidewalk expansion joints & hanging Chōchin lantern
 */
export function dressMinatoShotenExterior(shop, mats, lampGlows) {
  if (!shop?.exteriorGroup) return;
  shop.root.updateMatrixWorld(true);
  const floorObj = shop.exteriorGroup.getObjectByName('Floor_00894');
  const fb = floorObj
    ? new THREE.Box3().setFromObject(floorObj)
    : new THREE.Box3(new THREE.Vector3(-7.4, 0, -17.45), new THREE.Vector3(1.0, 0.12, -5.45));
  const wallX = fb.max.x + 0.14;
  const frontZ = fb.max.z;
  const g = new THREE.Group();
  g.name = 'Minato_Shoten_East_Dressing';

  // ── 1. Replace hidden low-poly baked trees & shrubs inside shop_exterior.glb local space ──
  const localGarden = new THREE.Group();
  localGarden.name = 'Minato_Shoten_EzTree_Garden';

  const heroBarkMat = new THREE.MeshStandardMaterial({
    map: mats.baked.barkDiff,
    normalMap: mats.baked.barkNor,
    normalScale: new THREE.Vector2(0.95, 0.95),
    color: 0xc2b5a4,
    roughness: 0.92,
    metalness: 0.0,
  });
  const heroLeafMat = new THREE.MeshStandardMaterial({
    map: mats.baked.foliageBroadleaf,
    color: 0xdbeece,
    alphaTest: 0.34,
    transparent: false,
    depthWrite: true,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0.0,
  });

  // 3 Hero branching trees matching exact hidden Fukugi trunk positions (keeps cider sign 100% clear!)
  const treeSpots = [
    { x: 9.36, z: -2.88, h: 3.15, preset: 'Oak Small', seed: 112, yaw: 0.45 },
    { x: 9.59, z: -10.10, h: 2.85, preset: 'Ash Small', seed: 347, yaw: 1.85 },
    { x: -0.89, z: -2.28, h: 3.05, preset: 'Oak Small', seed: 521, yaw: -0.8 },
  ];
  for (const ts of treeSpots) {
    const t = makeEzHeroTree(ts.preset, ts.seed, ts.h, heroBarkMat, heroLeafMat);
    t.position.x = ts.x;
    t.position.z = ts.z;
    t.rotation.y = ts.yaw;
    localGarden.add(t);
  }

  // 6 Organic coastal shrubs replacing boxy hedges & red-triangle bushes!
  const shrubLeafMat = new THREE.MeshStandardMaterial({
    map: mats.baked.foliageBroadleaf,
    color: 0x6c9c58,
    alphaTest: 0.34,
    transparent: false,
    depthWrite: true,
    side: THREE.DoubleSide,
    roughness: 0.84,
    metalness: 0.0,
  });
  const shrubSpots = [
    { x: 9.35, z: -4.03, r: 0.48, h: 0.56, seed: 1.1, blossom: null },
    { x: 9.62, z: -1.52, r: 0.50, h: 0.64, seed: 2.3, blossom: 0xb83034 },
    { x: 9.61, z: -9.45, r: 0.50, h: 0.62, seed: 3.7, blossom: 0xb83034 },
    { x: 9.58, z: -10.93, r: 0.44, h: 0.50, seed: 4.9, blossom: 0xe6a8a0 },
    { x: -0.82, z: -3.50, r: 0.50, h: 0.58, seed: 5.5, blossom: null },
    { x: -0.55, z: -0.68, r: 0.42, h: 0.48, seed: 6.7, blossom: 0xe6a8a0 },
  ];
  for (const ss of shrubSpots) {
    const sh = makeOrganicCoastalShrub(ss.r, ss.h, ss.seed, shrubLeafMat, ss.blossom);
    sh.position.set(ss.x, -0.02, ss.z);
    localGarden.add(sh);
  }

  // Scattered mossy river stones grounding the mulch beds around the planters
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x52564e, roughness: 0.90, metalness: 0.0 });
  const stoneGeo = new THREE.DodecahedronGeometry(0.11, 1);
  const stoneCoords = [
    [9.10, -2.05, 1.1], [9.62, -2.25, 0.85], [9.14, -3.28, 0.95], [9.60, -3.55, 1.2],
    [9.38, -9.85, 1.05], [9.80, -10.45, 0.9], [9.45, -10.65, 1.15],
  ];
  for (const [sx, sz, sc] of stoneCoords) {
    const st = new THREE.Mesh(stoneGeo, stoneMat);
    st.position.set(sx, 0.02, sz);
    st.scale.set(sc * 1.25, sc * 0.58, sc * 0.95);
    st.rotation.y = sx * 2.1 + sz;
    st.castShadow = true;
    st.receiveShadow = true;
    localGarden.add(st);
  }
  shop.exteriorGroup.add(localGarden);

  // ── 2. Flush Shōwa Enamel Tin Signs with 3D corner bolt heads ──
  const boltMat = new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.42, metalness: 0.82 });
  const boltGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.018, 6);
  const addTinSign = (tex, cz, cy, w, h) => {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.025, h + 0.04, w + 0.04), mats.oldSteel);
    plate.position.set(wallX - 0.01, cy, cz);
    plate.castShadow = true;
    g.add(plate);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: tex || null, roughness: 0.38, metalness: 0.24 })
    );
    face.rotation.y = Math.PI / 2;
    face.position.set(wallX + 0.008, cy, cz);
    g.add(face);
    for (const bz of [-w * 0.45, w * 0.45]) {
      for (const by of [-h * 0.42, h * 0.42]) {
        const bolt = new THREE.Mesh(boltGeo, boltMat);
        bolt.rotation.z = Math.PI / 2;
        bolt.position.set(wallX + 0.012, cy + by, cz + bz);
        g.add(bolt);
      }
    }
  };
  addTinSign(mats.realism.retroSignCider, frontZ - 1.15, 1.92, 1.15, 0.72);
  addTinSign(mats.realism.retroSignCoffee, frontZ - 5.75, 1.92, 1.15, 0.76);

  // ── 3. Real Slatted Cedar Bench + Openwork Slatted Drink Crates with glass bottles ──
  const bench = makeSlattedCedarBench(mats);
  bench.position.set(wallX + 0.29, 0.08, frontZ - 3.35);
  g.add(bench);

  const crateBot = makeSlattedDrinkCrate(0x225a88, mats, false);
  crateBot.position.set(wallX + 0.24, 0.08, frontZ - 1.18);
  crateBot.rotation.y = 0.08;
  g.add(crateBot);
  const crateTop = makeSlattedDrinkCrate(0x2a6ea2, mats, true);
  crateTop.position.set(wallX + 0.24, 0.36, frontZ - 1.18);
  crateTop.rotation.y = -0.05;
  g.add(crateTop);

  // ── 4. Subtle Wall-Base Grime Weathering Strips & Concrete Sidewalk Expansion Joints ──
  if (mats.decalGrime) {
    const grime = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 0.58), mats.decalGrime);
    grime.rotation.y = Math.PI / 2;
    grime.position.set(wallX + 0.005, 0.38, frontZ - 5.85);
    g.add(grime);
  }
  const jointMat = new THREE.MeshStandardMaterial({
    color: 0x585c62,
    roughness: 0.96,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  for (let gz = 0.5; gz <= 11.2; gz += 1.8) {
    const jLine = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 0.022), jointMat);
    jLine.rotation.x = -Math.PI / 2;
    jLine.position.set(wallX + 1.90, 0.132, frontZ - gz);
    g.add(jLine);
  }

  // ── 5. Hanging glowing red-amber traditional Chōchin paper lantern under front-east eave corner ──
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

  shop.root.parent.add(g);
  return g;
}

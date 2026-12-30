import * as THREE from '../vendor/three.module.js';
import { u2t, uYaw } from './coords.js';

function makePostboxSignTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b42220';
  ctx.fillRect(0, 0, 256, 192);
  ctx.fillStyle = '#f5f5f2';
  ctx.font = 'bold 58px "Hiragino Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('〒', 128, 72);
  ctx.font = 'bold 20px "Hiragino Sans", sans-serif';
  ctx.fillText('郵便  POST', 128, 108);
  // White timetable sticker plaque
  ctx.fillStyle = '#f2f3f0';
  ctx.fillRect(48, 124, 160, 52);
  ctx.strokeStyle = '#33383e';
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 124, 160, 52);
  ctx.fillStyle = '#22262b';
  ctx.font = 'bold 14px "Hiragino Sans", sans-serif';
  ctx.fillText('取集時刻', 128, 144);
  ctx.font = '13px sans-serif';
  ctx.fillText('10:30   /   15:40', 128, 165);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeBusStopDiscTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = '#f4f7fa';
  ctx.beginPath(); ctx.arc(128, 128, 122, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#1b5086';
  ctx.lineWidth = 14;
  ctx.beginPath(); ctx.arc(128, 128, 114, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#1b5086';
  ctx.fillRect(14, 96, 228, 64);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "Hiragino Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('港町渡船場', 128, 140);
  ctx.fillStyle = '#1b5086';
  ctx.font = 'bold 28px "Hiragino Sans", sans-serif';
  ctx.fillText('バス', 128, 68);
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('MINATO PORT', 128, 200);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeStopSignTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = '#c22424';
  ctx.beginPath();
  ctx.moveTo(128, 244);
  ctx.lineTo(14, 24);
  ctx.lineTo(242, 24);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f6f6f6';
  ctx.lineWidth = 12;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px "Hiragino Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('止まれ', 128, 96);
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('STOP', 128, 140);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeSpeedSignTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = '#f6f8fa';
  ctx.beginPath(); ctx.arc(128, 128, 118, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c42424';
  ctx.lineWidth = 22;
  ctx.beginPath(); ctx.arc(128, 128, 102, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#183e74';
  ctx.font = 'bold 96px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('30', 128, 134);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeHazardPoleTex() {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f2b824';
  ctx.fillRect(0, 0, 32, 256);
  ctx.fillStyle = '#1f2326';
  for (let y = -32; y < 288; y += 44) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(32, y + 20);
    ctx.lineTo(32, y + 40);
    ctx.lineTo(0, y + 20);
    ctx.closePath();
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildJapaneseStreetCraft(scene, mats, colliders) {
  const root = new THREE.Group();
  root.name = 'Japanese_Street_Craft';

  // ── 1. Classic Japanese Red Postbox (〒 郵便ポスト) near Minato Shōten SE corner ──
  const postbox = new THREE.Group();
  postbox.name = 'JP_Red_Postbox';
  const redPaint = new THREE.MeshStandardMaterial({ color: 0xb42220, roughness: 0.42, metalness: 0.25 });
  const postPed = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 0.62, 12), redPaint);
  postPed.position.y = 0.31;
  postPed.castShadow = true;
  postbox.add(postPed);
  const postBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.32), mats.concreteDark);
  postBase.position.y = 0.025;
  postbox.add(postBase);
  const pBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.34), redPaint);
  pBody.position.y = 0.96;
  pBody.castShadow = true;
  postbox.add(pBody);
  const pHood = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.07, 0.39), redPaint);
  pHood.position.set(0, 1.33, 0.015);
  postbox.add(pHood);
  // Recessed twin mail slots
  for (const sx of [-0.11, 0.11]) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.04, 0.025), mats.rubberBlack);
    slot.position.set(sx, 1.18, 0.17);
    postbox.add(slot);
  }
  const pSign = new THREE.Mesh(new THREE.PlaneGeometry(0.40, 0.30), new THREE.MeshStandardMaterial({ map: makePostboxSignTex(), roughness: 0.45 }));
  pSign.position.set(0, 0.90, 0.173);
  postbox.add(pSign);
  postbox.position.copy(u2t(-0.35, 0.08, 4.65));
  postbox.rotation.y = 0; // Face South (+Z Three.js) straight toward Main Street!
  root.add(postbox);

  // ── 2. Iconic Orange-Hooded Convex Road Safety Mirror (カーブミラー) at East curve ──
  const mirror = new THREE.Group();
  mirror.name = 'JP_Convex_Mirror';
  const hazMat = new THREE.MeshStandardMaterial({ map: makeHazardPoleTex(), roughness: 0.55, metalness: 0.3 });
  const mPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 3.35, 10), hazMat);
  mPole.position.y = 1.675;
  mPole.castShadow = true;
  mirror.add(mPole);
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xe2641a, roughness: 0.42, metalness: 0.25 });
  const mRim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 10, 24), orangeMat);
  mRim.position.set(0, 3.15, 0.06);
  mirror.add(mRim);
  const mBack = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 24), orangeMat);
  mBack.rotation.x = Math.PI / 2;
  mBack.position.set(0, 3.15, 0.02);
  mirror.add(mBack);
  const mGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.40, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.4),
    new THREE.MeshStandardMaterial({ color: 0xdce6ee, roughness: 0.04, metalness: 0.96 })
  );
  mGlass.rotation.x = Math.PI / 2;
  mGlass.scale.set(1, 0.35, 1);
  mGlass.position.set(0, 3.15, 0.02);
  mirror.add(mGlass);
  mirror.position.copy(u2t(43.2, 0.08, 2.55));
  mirror.rotation.y = uYaw(-145);
  root.add(mirror);

  // ── 3. Rural Coastal Bus Stop (港町渡船場 バス停) near Arrival Boat Quay ──
  const busStop = new THREE.Group();
  busStop.name = 'JP_Bus_Stop';
  const bBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.22, 14), mats.concreteDark);
  bBase.position.y = 0.11;
  bBase.castShadow = true;
  busStop.add(bBase);
  const bPole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 2.45, 8), mats.galvSteel);
  bPole.position.y = 1.32;
  bPole.castShadow = true;
  busStop.add(bPole);
  const discTex = makeBusStopDiscTex();
  const discMat = new THREE.MeshStandardMaterial({ map: discTex, transparent: true, alphaTest: 0.4, roughness: 0.42, metalness: 0.15, side: THREE.DoubleSide });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 24), [mats.galvSteel, discMat, discMat]);
  disc.rotation.x = Math.PI / 2;
  disc.position.y = 2.40;
  busStop.add(disc);
  // Timetable box
  const ttBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.06), new THREE.MeshStandardMaterial({ color: 0xeaf0f5, roughness: 0.4 }));
  ttBox.position.set(0, 1.48, 0.04);
  busStop.add(ttBox);
  busStop.position.copy(u2t(-9.6, 0.05, -6.9));
  busStop.rotation.y = uYaw(180);
  root.add(busStop);

  // ── 4. Japanese Road Signs (止まれ STOP & 30 km/h) at East Approach Curve ──
  const addSign = (nm, tex, ux, uy, uz, yawDeg, w = 0.68, h = 0.68) => {
    const sg = new THREE.Group();
    sg.name = nm;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 2.75, 8), mats.galvSteel);
    pole.position.y = 1.375;
    pole.castShadow = true;
    sg.add(pole);
    const faceMat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.4, roughness: 0.42, metalness: 0.15, side: THREE.DoubleSide });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), faceMat);
    face.position.set(0, 2.55, 0.04);
    sg.add(face);
    sg.position.copy(u2t(ux, uy, uz));
    sg.rotation.y = uYaw(yawDeg);
    root.add(sg);
  };
  addSign('JP_Sign_Stop', makeStopSignTex(), 45.2, 0.06, -5.85, -90, 0.72, 0.72);
  addSign('JP_Sign_Speed30', makeSpeedSignTex(), 41.2, 0.08, 2.55, 90, 0.62, 0.62);

  // ── 5. Harbour Quay Life (Stacked coastal fish crates + coiled mooring rope!) ──
  const crateBlue = new THREE.MeshStandardMaterial({ color: 0x2a6696, roughness: 0.68, metalness: 0.08 });
  const crateGrey = new THREE.MeshStandardMaterial({ color: 0x6c7a86, roughness: 0.74, metalness: 0.05 });
  const addFishCrate = (ux, uy, uz, yawDeg, mat) => {
    const cr = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.28, 0.44), mat);
    cr.position.copy(u2t(ux, uy + 0.14, uz));
    cr.rotation.y = uYaw(yawDeg);
    cr.castShadow = true;
    cr.receiveShadow = true;
    root.add(cr);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.04, 0.48), mat);
    lip.position.copy(u2t(ux, uy + 0.26, uz));
    lip.rotation.y = uYaw(yawDeg);
    root.add(lip);
  };
  addFishCrate(-5.55, 0.06, -18.2, 8, crateBlue);
  addFishCrate(-5.52, 0.34, -18.2, 14, crateGrey);
  addFishCrate(-5.55, 0.06, -18.78, -6, crateBlue);
  // Coiled hemp mooring rope
  const ropePos = u2t(-5.30, 0.09, -19.55);
  for (let ri = 0; ri < 3; ri++) {
    const torus = new THREE.Mesh(new THREE.TorusGeometry(0.22 - ri * 0.055, 0.028, 7, 18), mats.rope);
    torus.rotation.x = Math.PI / 2;
    torus.position.set(ropePos.x, ropePos.y + ri * 0.02, ropePos.z);
    root.add(torus);
  }

  scene.add(root);
  void colliders;
  return root;
}

import * as THREE from '../vendor/three.module.js';
import { addGlowPool } from './world-buildings.js';

function makeRecycleBinGraphic() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Coastal weathered pale-grey body
  ctx.fillStyle = '#d7dde2';
  ctx.fillRect(0, 0, 256, 512);
  // Blue header band
  ctx.fillStyle = '#1d5d96';
  ctx.fillRect(0, 0, 256, 118);
  ctx.fillStyle = '#f2f6fa';
  ctx.font = 'bold 28px "Hiragino Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('あきかん・', 128, 48);
  ctx.fillText('ペットボトル', 128, 88);

  // Subtle side stripe
  ctx.fillStyle = '#2570ad';
  ctx.fillRect(0, 118, 256, 10);

  // Two dark circular disposal icons / labels
  ctx.fillStyle = '#1d4f7c';
  ctx.font = 'bold 20px "Hiragino Sans", sans-serif';
  ctx.fillText('あきかん  CANS', 128, 285);
  ctx.fillStyle = '#19756c';
  ctx.fillText('ペットボトル  PET', 128, 395);

  // Bottom notice
  ctx.fillStyle = '#475460';
  ctx.font = '15px "Hiragino Sans", sans-serif';
  ctx.fillText('※飲み残しを捨てないでください', 128, 466);
  ctx.fillStyle = '#8b939a';
  ctx.fillRect(0, 488, 256, 24);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeButtonBarTexture(hasHot = false) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 48;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#dfe6ec';
  ctx.fillRect(0, 0, 512, 48);
  const cols = 7;
  const cw = 512 / cols;
  const prices = ['¥130', '¥140', '¥150', '¥130', '¥110', '¥140', '¥150'];
  for (let i = 0; i < cols; i++) {
    const isHot = hasHot && i >= 5;
    const x = i * cw;
    // Price badge
    ctx.fillStyle = '#1c2329';
    ctx.font = 'bold 14px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(prices[i], x + cw * 0.5, 16);
    // Cool / Hot LED bar
    ctx.fillStyle = isHot ? '#d6322b' : '#1b78d4';
    ctx.fillRect(x + 6, 22, cw - 12, 16);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px "Hiragino Sans", sans-serif';
    ctx.fillText(isHot ? 'あったか〜い' : 'つめた〜い', x + cw * 0.5, 34);
    // Divider
    ctx.strokeStyle = '#b4bdc6';
    ctx.strokeRect(x, 0, cw, 48);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Create a cylinder geometry whose side UV maps cleanly to one cell (col, row) of a 4×2 drink-label atlas
function makeAtlasCylinderGeo(radiusTop, radiusBottom, height, segs, col, row) {
  const geo = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segs, 1, true);
  const uv = geo.attributes.uv;
  const u0 = col * 0.25 + 0.008;
  const u1 = (col + 1) * 0.25 - 0.008;
  // row 0 = top row of atlas (v 0.5..1.0), row 1 = bottom row (v 0.0..0.5)
  const vTop = 1.0 - row * 0.5 - 0.015;
  const vBot = 0.5 - row * 0.5 + 0.015;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, u0 + u * (u1 - u0), vBot + v * (vTop - vBot));
  }
  uv.needsUpdate = true;
  return geo;
}

function buildDrinkItem(labelIdx, isBottle, labelMat, aluMat, capMat, bottleClearMat) {
  const col = labelIdx % 4;
  const row = Math.floor(labelIdx / 4);
  const g = new THREE.Group();
  if (isBottle) {
    // Realistic 500 ml PET bottle: clear plastic base + wrapped label band + tapered shoulder + screw cap
    const bodyH = 0.165;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.031, 0.048, 12), bottleClearMat);
    base.position.y = 0.024;
    g.add(base);
    const lbl = new THREE.Mesh(makeAtlasCylinderGeo(0.033, 0.033, 0.088, 12, col, row), labelMat);
    lbl.position.y = 0.090;
    lbl.rotation.y = Math.PI * 0.5;
    g.add(lbl);
    const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.032, 0.042, 12), bottleClearMat);
    shoulder.position.y = 0.154;
    g.add(shoulder);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.018, 10), capMat);
    cap.position.y = 0.184;
    g.add(cap);
    void bodyH;
  } else {
    // Realistic 350 ml aluminum drink can: wrapped Nano Banana label + brushed silver rim/lid
    const lbl = new THREE.Mesh(makeAtlasCylinderGeo(0.031, 0.031, 0.118, 12, col, row), labelMat);
    lbl.position.y = 0.064;
    lbl.rotation.y = Math.PI * 0.5;
    g.add(lbl);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.031, 0.010, 12), aluMat);
    lid.position.y = 0.127;
    g.add(lid);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.027, 0.008, 12), aluMat);
    base.position.y = 0.004;
    g.add(base);
  }
  return g;
}

function cropFrontTextureRegion(tex, uMin, uMax, vMin, vMax) {
  if (!tex) return null;
  const c = tex.clone();
  c.wrapS = THREE.ClampToEdgeWrapping;
  c.wrapT = THREE.ClampToEdgeWrapping;
  c.repeat.set(uMax - uMin, vMax - vMin);
  c.offset.set(uMin, vMin);
  c.needsUpdate = true;
  return c;
}

/**
 * Build one high-craft 3D Japanese coastal vending machine facing +Z in local space
 * (rotated Math.PI/2 when placed against R-WASH's East wall so front faces East +X!).
 * Dimensions: W=1.12m, H=1.86m, D=0.72m
 */
function buildSingleVendingMachine({
  name,
  cabinetColor,
  frontTex,
  labelTex,
  hasHot,
  isRed,
  mats,
}) {
  const g = new THREE.Group();
  g.name = name;

  const W = 1.12;
  const H = 1.86;
  const D = 0.72;
  const footH = 0.04;
  const bodyH = H - footH; // 1.82 m

  const paintMat = new THREE.MeshStandardMaterial({
    color: cabinetColor,
    roughness: 0.44,
    metalness: 0.24,
  });
  const trimSteelMat = new THREE.MeshStandardMaterial({
    color: 0xaab4bc,
    roughness: 0.36,
    metalness: 0.72,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x262b30,
    roughness: 0.56,
    metalness: 0.55,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: isRed ? 0xe7dfd1 : 0xe4edf3,
    roughness: 0.48,
    metalness: 0.14,
  });

  // 4 rubber leveling feet grounded cleanly at y = 0
  const footMat = mats.rubberBlack;
  for (const fx of [-W * 0.42, W * 0.42]) {
    for (const fz of [-D * 0.38, D * 0.38]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, footH, 10), footMat);
      foot.position.set(fx, footH * 0.5, fz);
      g.add(foot);
    }
  }

  // Solid rear cabinet body (leaving 0.16 m deep front cavity at showcase height!)
  const rearD = D - 0.16; // 0.56 m
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(W, bodyH, rearD), paintMat);
  mainBody.position.set(0, footH + bodyH * 0.5, -0.08);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  g.add(mainBody);

  // Side louver vent strips for authentic machine silhouette
  for (const side of [-1, 1]) {
    for (let vi = 0; vi < 6; vi++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.018, 0.34), darkMetalMat);
      slat.position.set(side * (W * 0.5 + 0.004), 0.22 + vi * 0.042, -0.08);
      g.add(slat);
    }
  }

  // Top sign header fascia (using top strip of Nano Banana front texture!)
  // Showcase runs y = 0.90..1.62 (0.72 m tall); lower control panel y = 0.04..0.90; header y = 1.62..1.86
  const hdrTex = cropFrontTextureRegion(frontTex, 0.005, 0.995, 0.865, 1.0);
  const hdrFrontMat = new THREE.MeshStandardMaterial({
    map: hdrTex || null,
    color: hdrTex ? 0xffffff : cabinetColor,
    roughness: 0.42,
    metalness: 0.12,
    emissive: 0xffffff,
    emissiveMap: hdrTex || null,
    emissiveIntensity: 0.14,
  });
  const hdrBox = new THREE.Mesh(new THREE.BoxGeometry(W, 0.24, 0.17), paintMat);
  hdrBox.position.set(0, 1.74, D * 0.5 - 0.085);
  g.add(hdrBox);
  const hdrPlane = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.02, 0.22), hdrFrontMat);
  hdrPlane.position.set(0, 1.74, D * 0.5 + 0.004);
  g.add(hdrPlane);

  // Side pillars flanking the 0.16 m recessed showcase bay
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.72, 0.16), creamMat);
    pillar.position.set(side * (W * 0.5 - 0.0325), 1.26, D * 0.5 - 0.08);
    g.add(pillar);
  }

  // Lower front control / payment / pickup / louver panel (cropped from Nano Banana y 0..47.5%!)
  const lowTex = cropFrontTextureRegion(frontTex, 0.01, 0.99, 0.005, 0.475);
  const lowFrontMat = new THREE.MeshStandardMaterial({
    map: lowTex || null,
    color: lowTex ? 0xffffff : cabinetColor,
    roughness: 0.48,
    metalness: 0.22,
    emissive: new THREE.Color(0x9be2b0),
    emissiveIntensity: 0.02,
  });
  const lowBox = new THREE.Mesh(new THREE.BoxGeometry(W, 0.86, 0.16), paintMat);
  lowBox.position.set(0, 0.47, D * 0.5 - 0.08);
  g.add(lowBox);
  const lowPlane = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.02, 0.85), lowFrontMat);
  lowPlane.position.set(0, 0.47, D * 0.5 + 0.003);
  g.add(lowPlane);

  // Subtle 3D relief frame around the pickup flap (とりだし口) & coin bezel for close-up parallax
  const pickRim = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.022, 0.03), trimSteelMat);
  pickRim.position.set(-0.11, 0.40, D * 0.5 + 0.012);
  g.add(pickRim);
  const pickRimB = pickRim.clone();
  pickRimB.position.y = 0.20;
  g.add(pickRimB);

  const coinBezel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.018), trimSteelMat);
  coinBezel.position.set(0.32, 0.66, D * 0.5 + 0.007);
  g.add(coinBezel);
  const coinOverlayTex = cropFrontTextureRegion(frontTex, 0.64, 0.94, 0.20, 0.44);
  if (coinOverlayTex) {
    const cFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.26, 0.34),
      new THREE.MeshStandardMaterial({ map: coinOverlayTex, roughness: 0.38, metalness: 0.32 })
    );
    cFace.position.set(0.32, 0.66, D * 0.5 + 0.017);
    g.add(cFace);
  }

  // ── Real 3D Recessed Illuminated Showcase Cavity (0.99 m W × 0.72 m H × 0.16 m D) ──
  const cavW = W - 0.13; // 0.99 m
  const cavBackZ = D * 0.5 - 0.155;
  const backGlowMat = new THREE.MeshStandardMaterial({
    color: 0xf4f9ff,
    emissive: 0xe6f3ff,
    emissiveIntensity: 0.78,
    roughness: 0.25,
  });
  const cavBack = new THREE.Mesh(new THREE.PlaneGeometry(cavW, 0.72), backGlowMat);
  cavBack.position.set(0, 1.26, cavBackZ);
  g.add(cavBack);

  // Inner top/side acrylic reflectors
  const linerTop = new THREE.Mesh(new THREE.PlaneGeometry(cavW, 0.16), backGlowMat);
  linerTop.rotation.x = Math.PI / 2;
  linerTop.position.set(0, 1.615, D * 0.5 - 0.08);
  g.add(linerTop);

  // 3 Brushed Aluminum Display Shelves + glowing LED button bars + 21 real 3D labeled cans & bottles!
  const labelMat = new THREE.MeshStandardMaterial({
    map: labelTex || null,
    color: labelTex ? 0xffffff : 0xcccccc,
    roughness: 0.34,
    metalness: 0.18,
  });
  const aluMat = new THREE.MeshStandardMaterial({ color: 0xd0d6dc, roughness: 0.22, metalness: 0.88 });
  const bottleClearMat = new THREE.MeshStandardMaterial({
    color: 0xe6f2fa,
    roughness: 0.10,
    metalness: 0.05,
    transparent: true,
    opacity: 0.55,
  });
  const capMat = new THREE.MeshStandardMaterial({ color: isRed ? 0xf5f5f5 : 0x1d6ec2, roughness: 0.42, metalness: 0.05 });

  const btnBarTex = makeButtonBarTexture(hasHot);
  const btnBarMat = new THREE.MeshStandardMaterial({
    map: btnBarTex,
    emissive: 0xffffff,
    emissiveMap: btnBarTex,
    emissiveIntensity: 0.42,
    roughness: 0.28,
  });

  const shelfYs = [1.41, 1.18, 0.95];
  const patternRed = [
    [0, 1, 2, 3, 4, 5, 6],
    [1, 1, 3, 3, 6, 7, 7],
    [0, 0, 2, 4, 5, 1, 6],
  ];
  const patternBlue = [
    [0, 0, 4, 4, 3, 5, 7],
    [4, 3, 5, 6, 0, 7, 4],
    [3, 7, 0, 4, 5, 6, 0],
  ];
  const pattern = isRed ? patternRed : patternBlue;

  for (let r = 0; r < 3; r++) {
    const sy = shelfYs[r];
    // Shelf ledge
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(cavW, 0.016, 0.145), trimSteelMat);
    ledge.position.set(0, sy, D * 0.5 - 0.082);
    g.add(ledge);
    // Glowing button/price bar on front edge of shelf
    const bBar = new THREE.Mesh(new THREE.PlaneGeometry(cavW - 0.01, 0.056), btnBarMat);
    bBar.position.set(0, sy - 0.028, D * 0.5 - 0.004);
    g.add(bBar);

    // 7 real 3D cans & PET bottles with crisp Nano Banana labels!
    for (let c = 0; c < 7; c++) {
      const lblIdx = pattern[r][c];
      const isBottle = r === 0 ? (c % 2 === 0) : (r === 2 && (c === 1 || c === 4));
      const item = buildDrinkItem(lblIdx, isBottle, labelMat, aluMat, capMat, bottleClearMat);
      const px = -cavW * 0.5 + 0.075 + c * ((cavW - 0.15) / 6);
      item.position.set(px, sy + 0.008, D * 0.5 - 0.082);
      g.add(item);
    }
  }

  // Crisp clear showcase glass sheet with subtle reflection catching coastal sky/dusk lights
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xdff0ff,
    roughness: 0.06,
    metalness: 0.16,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(cavW, 0.72), glassMat);
  glass.position.set(0, 1.26, D * 0.5 + 0.002);
  g.add(glass);

  // Anodized dark showcase trim frame
  const frB = new THREE.Mesh(new THREE.BoxGeometry(W - 0.02, 0.026, 0.03), darkMetalMat);
  frB.position.set(0, 0.90, D * 0.5 + 0.002);
  g.add(frB);
  const frT = frB.clone();
  frT.position.y = 1.62;
  g.add(frT);

  return g;
}

function buildRecycleBin(mats) {
  const g = new THREE.Group();
  g.name = 'Vending_RecycleBin';
  const bodyTex = makeRecycleBinGraphic();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xd6dce2, roughness: 0.48, metalness: 0.25 });
  const frontMat = new THREE.MeshStandardMaterial({ map: bodyTex, roughness: 0.46, metalness: 0.20 });
  const hoodMat = new THREE.MeshStandardMaterial({ color: 0x1d5d96, roughness: 0.44, metalness: 0.28 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.76, 0.46), bodyMat);
  base.position.y = 0.38;
  g.add(base);
  const fPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.74), frontMat);
  fPlane.position.set(0, 0.38, 0.233);
  g.add(fPlane);
  // Sloped rain-shedding hood
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.50), hoodMat);
  hood.position.set(0, 0.80, 0.01);
  hood.rotation.x = 0.08;
  g.add(hood);
  // Two dark recessed circular rubber-rimmed disposal ports (cans + PET bottles)
  for (const hy of [0.49, 0.31]) {
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.02, 16), mats.rubberBlack);
    hole.rotation.x = Math.PI / 2;
    hole.position.set(0, hy, 0.236);
    g.add(hole);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.012, 8, 18), new THREE.MeshStandardMaterial({ color: hy > 0.4 ? 0x1d6ec2 : 0x1c8c78, roughness: 0.4 }));
    rim.position.set(0, hy, 0.244);
    g.add(rim);
  }
  return g;
}

export function buildVendingBankAndCanopy(scene, mats, rwashBounds, colliders, interactables, lampGlows, lampAnchors, vendingFlash) {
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
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.90, plinthTopY - apronY, 3.52), mats.concreteWall);
  plinth.position.set(xWall + 0.45, apronY + (plinthTopY - apronY) * 0.5, -6.95);
  plinth.receiveShadow = true;
  canopy.add(plinth);

  if (mats.contactShadowMat) {
    const cPad = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 3.85), mats.contactShadowMat);
    cPad.rotation.x = -Math.PI / 2;
    cPad.position.set(xWall + 0.92, apronY + 0.015, -6.95);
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

  // Outer eave beam + 4 sloped steel rafters
  const eaveBeam = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, lenZCan), mats.oldSteel);
  eaveBeam.position.set(postX, yEave + 0.01, zMidCan);
  eaveBeam.castShadow = true;
  canopy.add(eaveBeam);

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

  // Sloped corrugated galvanized steel roof sheet + gutter + downspout + wall flashing
  const roofW = (projX + 0.18) / Math.cos(slopeAngle);
  const roofMat = mats.roofMetal.clone();
  roofMat.side = THREE.DoubleSide;
  const roofSheet = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.06, lenZCan + 0.16), roofMat);
  roofSheet.position.set(xWall + (projX + 0.08) * 0.5, (yWallLedger + yEave) * 0.5 + 0.065, zMidCan);
  roofSheet.rotation.z = -slopeAngle;
  roofSheet.castShadow = true;
  roofSheet.receiveShadow = true;
  canopy.add(roofSheet);

  const gutter = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, lenZCan + 0.16), mats.oldSteel);
  gutter.position.set(xOuter + 0.08, yEave - 0.02, zMidCan);
  canopy.add(gutter);
  const spoutH = yEave - apronY - 0.06;
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, spoutH, 8), mats.galvSteel);
  spout.position.set(postX + 0.08, apronY + spoutH * 0.5, zMinCan + 0.14);
  canopy.add(spout);
  const flash = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, lenZCan + 0.16), mats.oldSteel);
  flash.position.set(xWall + 0.04, yWallLedger + 0.09, zMidCan);
  canopy.add(flash);

  // Toned-down fluorescent strip fixture under canopy (keeps vending artwork razor-sharp at dusk!)
  const fxX = xWall + 1.05;
  const fxZ = -6.70;
  const fxHousing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 1.55), mats.oldSteel);
  fxHousing.position.set(fxX, 2.47, fxZ);
  canopy.add(fxHousing);
  const fxTube = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.035, 1.44),
    new THREE.MeshStandardMaterial({ color: 0xf6fbff, emissive: 0xe6f3ff, emissiveIntensity: 1.4, roughness: 0.18 })
  );
  fxTube.position.set(fxX, 2.435, fxZ);
  canopy.add(fxTube);

  const vendGlowPos = new THREE.Vector3(xWall + 1.28, 2.28, fxZ);
  addGlowPool(canopy, mats.baked.glowHalo, vendGlowPos, apronY, 0xe8f4ff, 1.35, 4.2, 0.30, 0.05, lampGlows);
  lampAnchors.push({ pos: vendGlowPos, color: 0xeef6ff, duskI: 5.5, dayI: 1.0, distance: 10, isVending: true });

  scene.add(canopy);

  // Place both high-craft 3D vending machines + recycle bin flush against R-WASH East wall
  const redV = buildSingleVendingMachine({
    name: 'Vending_MinatoDrinks_Red',
    cabinetColor: 0xa82828,
    frontTex: mats.realism.vendingRedFront,
    labelTex: mats.realism.vendingDrinkLabels,
    hasHot: true,
    isRed: true,
    mats,
  });
  redV.rotation.y = Math.PI / 2;
  redV.position.set(xWall + 0.40, plinthTopY, -5.95);
  scene.add(redV);
  interactables.push({
    id: 'Vending_MinatoDrinks_Red',
    kind: 'vending',
    prompt: 'Buy drink (みなとドリンク)',
    pos: new THREE.Vector3(xWall + 1.05, 1.15, -5.95),
    range: 2.8,
    items: ['塩サイダー (¥140)', '桃里白桃 (¥150)', '朝森珈琲 (¥130)', '港緑茶 (¥130)'],
    vendingFlash,
  });

  const blueV = buildSingleVendingMachine({
    name: 'Vending_Shiokaze_Blue',
    cabinetColor: 0x1d5d96,
    frontTex: mats.realism.vendingBlueFront,
    labelTex: mats.realism.vendingDrinkLabels,
    hasHot: false,
    isRed: false,
    mats,
  });
  blueV.rotation.y = Math.PI / 2;
  blueV.position.set(xWall + 0.40, plinthTopY, -7.18);
  scene.add(blueV);
  interactables.push({
    id: 'Vending_Shiokaze_Blue',
    kind: 'vending',
    prompt: 'Buy cold drink (潮風飲料)',
    pos: new THREE.Vector3(xWall + 1.05, 1.15, -7.18),
    range: 2.8,
    items: ['潮風スポーツ (¥140)', '瀬戸レモン (¥130)', '皇家ミルク (¥150)', '麦茶 (¥110)'],
    vendingFlash,
  });

  const bin = buildRecycleBin(mats);
  bin.rotation.y = Math.PI / 2;
  bin.position.set(xWall + 0.29, plinthTopY, -8.10);
  scene.add(bin);

  colliders.push({
    name: 'Vending_Bank_Col',
    box: new THREE.Box3(
      new THREE.Vector3(xWall, apronY, -8.42),
      new THREE.Vector3(xWall + 0.82, 2.10, -5.32)
    ),
  });

  return { canopy, redV, blueV, bin };
}

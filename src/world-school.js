import * as THREE from '../vendor/three.module.js';

/**
 * Marine Electrical Engineering & Navigation School (V4.1)
 *
 * Placement (W2 — Main Street west of West_Brick_Warehouse, dead-flat shelf):
 *   Three.js world root: (-36.50, 0.12, -11.90)  [Unity: uX=-36.50, Y=+0.12, uZ=+11.90]
 *   Rotation: identity (unrotated), Scale: 1.0 (metres, Y-up)
 *   Interior GLB local bounds: X[-11.265, +4.88], Y[-0.183, +4.05], Z[-5.40, +5.40]
 *   Exterior shell bounds:     X[-11.55, +5.16],  Y[-0.18, +4.78],  Z[-5.68, +5.68]
 *     -> World X: [-48.05, -31.34]  (16.71 m E-W, 2.58 m clear alley to Warehouse -28.76)
 *     -> World Z: [-17.58, -6.22]   (uZ [+6.22, +17.58], 4.02 m forecourt north of road uZ=2.2)
 *
 * Source asset (unmodified, verified SHA-256 4ffa80b36d6c5c7d4a76620307b33328ba9993f5e2e897c40590810aae19ee8c):
 *   ./assets/models/marine_electrical_school_v4_1.glb (17,352,560 B, 171 meshes, 359,495 tris)
 *
 * Note: All SIM24V test points and equipment are strictly de-energised classroom scenery —
 *       no live electrical instruction, private scripts, or avatar placeholders included.
 */

export const SCHOOL_WORLD_POS = new THREE.Vector3(-36.50, 0.12, -11.90);
export const SCHOOL_LOCAL_BOUNDS = {
  minX: -11.265,
  maxX: 4.88,
  minZ: -5.40,
  maxZ: 5.40,
  floorY: 0.0,
  ceilY: 4.05,
};
export const SCHOOL_EXT_BOUNDS = {
  minX: -11.55,
  maxX: 5.16,
  minZ: -5.68,
  maxZ: 5.68,
};

function makeSchoolSignTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Deep maritime fjord-blue backing
  ctx.fillStyle = '#193146';
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle top/bottom brass/steel accent bars
  ctx.fillStyle = '#c89b4d';
  ctx.fillRect(22, 22, c.width - 44, 6);
  ctx.fillRect(22, c.height - 28, c.width - 44, 6);

  // Crisp inner border
  ctx.strokeStyle = 'rgba(235, 240, 245, 0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(22, 22, c.width - 44, c.height - 44);

  // Subtle anchor / compass emblem on left
  ctx.save();
  ctx.translate(104, 128);
  ctx.strokeStyle = '#e6c27a';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(0, 0, 42, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -32); ctx.lineTo(0, 32); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-22, -6); ctx.lineTo(22, -6); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 4, 24, 0.25 * Math.PI, 0.75 * Math.PI); ctx.stroke();
  ctx.restore();

  // Bilingual title text
  ctx.fillStyle = '#f2f5f8';
  ctx.font = '700 44px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('MARINE ELECTRICAL SCHOOL', 176, 98);

  ctx.fillStyle = '#b9d4e8';
  ctx.font = '600 32px "Hiragino Sans", "Noto Sans JP", sans-serif';
  ctx.fillText('港町舶用電気学校  •  CLASSROOM & WORKSHOP', 178, 156);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeDoorLabelTexture(text, sub) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#20384e';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#d3e2ed';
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

    // Authored door state (open +83° authored, closed -90° intended)
    this.workshopDoor = null;
    this.doorOpen = true;
    this.doorTargetYaw = THREE.MathUtils.degToRad(83);
    this.doorCurrentYaw = THREE.MathUtils.degToRad(83);
    this.doorClosedCollider = null;
    this.doorInteractable = null;

    // Anchors in world coordinates (updated once GLB loads; sensible defaults prior)
    this.anchors = {
      spawn: this.localToWorld(0, 0.006, 4.65),
      portalThreshold: this.localToWorld(-4.75, 0.006, -2.21),
      portalInside: this.localToWorld(-5.18, 0.006, -2.21),
      meter: this.localToWorld(-7.92, 1.118, -1.91),
      tp: [],
    };
    this.inspectedPoint = null;

    this.buildExteriorShell();
    this.buildColliders();
    this.root.updateMatrixWorld(true);
  }

  localToWorld(lx, ly, lz) {
    return new THREE.Vector3(lx, ly, lz).add(SCHOOL_WORLD_POS);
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

  buildExteriorShell() {
    const g = this.exteriorGroup;
    const { minX, maxX, minZ, maxZ } = SCHOOL_EXT_BOUNDS;
    const wallT = 0.28;
    const wallH = 4.18;
    const totalW = maxX - minX;   // 16.71 m
    const totalD = maxZ - minZ;   // 11.36 m
    const midX = (minX + maxX) * 0.5; // -3.195
    const midZ = (minZ + maxZ) * 0.5; // 0.0

    // Clean maritime painted stucco exterior (crisp coastal school finish matching harbour palette)
    const schoolWallMat = new THREE.MeshStandardMaterial({
      color: 0xd2cdc4,
      roughness: 0.88,
      metalness: 0.0,
      map: this.mats.concreteWall.map,
      normalMap: this.mats.concreteWall.normalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
    });
    const fjordBandMat = new THREE.MeshStandardMaterial({
      color: 0x223c52,
      roughness: 0.72,
      metalness: 0.12,
    });
    const warmTrimMat = new THREE.MeshStandardMaterial({
      color: 0xc2aa82,
      roughness: 0.65,
      metalness: 0.0,
    });
    const oakFrameMat = new THREE.MeshStandardMaterial({
      map: this.mats.woodCrate.map,
      color: 0x9b7a54,
      roughness: 0.68,
      metalness: 0.0,
    });
    const clearGlassMat = new THREE.MeshStandardMaterial({
      color: 0x9ec0d4,
      roughness: 0.08,
      metalness: 0.15,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const canopyGlassMat = new THREE.MeshStandardMaterial({
      color: 0x8fb0c4,
      roughness: 0.14,
      metalness: 0.22,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
    });

    // Concrete foundation plinth ring (around perimeter, zero overlap with interior floor Y=0)
    this.addLocalBox(g, totalW + 0.18, 0.22, 0.42, midX, -0.05, maxZ - 0.12, this.mats.concreteDark, false, true);
    this.addLocalBox(g, totalW + 0.18, 0.22, 0.42, midX, -0.05, minZ + 0.12, this.mats.concreteDark, false, true);
    this.addLocalBox(g, 0.42, 0.22, totalD + 0.18, minX + 0.12, -0.05, midZ, this.mats.concreteDark, false, true);
    this.addLocalBox(g, 0.42, 0.22, totalD + 0.18, maxX - 0.12, -0.05, midZ, this.mats.concreteDark, false, true);

    // ── SOUTH WALL (Z = +5.40 .. +5.68) facing Main Street & harbour — real open doorway at X[-1.15..+1.15] ──
    const sZ = maxZ - wallT * 0.5;
    this.addLocalBox(g, 10.40, wallH, wallT, -6.35, wallH * 0.5, sZ, schoolWallMat, true, true, 'School_Wall_SouthW');
    this.addLocalBox(g, 4.01, wallH, wallT, 3.155, wallH * 0.5, sZ, schoolWallMat, true, true, 'School_Wall_SouthE');
    this.addLocalBox(g, 2.30, wallH - 2.52, wallT, 0, 2.52 + (wallH - 2.52) * 0.5, sZ, schoolWallMat, true, true);
    // Architectural fjord-blue band along South facade upper zone & plinth dado
    this.addLocalBox(g, totalW + 0.08, 0.62, 0.06, midX, 3.68, maxZ + 0.03, fjordBandMat);
    this.addLocalBox(g, 10.44, 0.90, 0.05, -6.35, 0.45, maxZ + 0.025, this.mats.concreteWall);
    this.addLocalBox(g, 4.05, 0.90, 0.05, 3.155, 0.45, maxZ + 0.025, this.mats.concreteWall);

    // Decorative exterior glazed window bays on South facade (solid plaster behind is backed by Workshop/Classroom interior!)
    for (const wx of [-8.8, -6.4, 3.15]) {
      this.addLocalBox(g, 1.95, 1.48, 0.08, wx, 2.05, maxZ + 0.04, this.mats.oldSteel, false, false);
      this.addLocalBox(g, 1.78, 1.32, 0.05, wx, 2.05, maxZ + 0.06, this.mats.industrialWindow, false, false);
      this.addLocalBox(g, 2.08, 0.10, 0.22, wx, 1.28, maxZ + 0.08, this.mats.concreteDark);
    }

    // Real open South entrance jambs, open oak-and-glass double doors, rain canopy & signboard
    this.addLocalBox(g, 0.14, 2.54, wallT + 0.10, -1.12, 1.27, sZ, this.mats.oldSteel);
    this.addLocalBox(g, 0.14, 2.54, wallT + 0.10, 1.12, 1.27, sZ, this.mats.oldSteel);
    this.addLocalBox(g, 2.38, 0.14, wallT + 0.10, 0, 2.55, sZ, this.mats.oldSteel);

    // Concrete entry apron / flush low ramp (step from sidewalk Y=0.08 -> interior Y=0.12)
    this.addLocalBox(g, 3.6, 0.08, 1.55, 0, -0.02, maxZ + 0.72, this.mats.concreteWall, false, true);
    // Exterior galvanized handrails flanking entry apron
    for (const hx of [-1.62, 1.62]) {
      this.addLocalBox(g, 0.05, 0.96, 0.05, hx, 0.46, maxZ + 0.25, this.mats.galvSteel);
      this.addLocalBox(g, 0.05, 0.96, 0.05, hx, 0.46, maxZ + 1.30, this.mats.galvSteel);
      this.addLocalBox(g, 0.05, 0.05, 1.12, hx, 0.92, maxZ + 0.78, this.mats.galvSteel);
    }

    // Double oak-and-glass entrance doors swung open outward (~100° clear for walk-in!)
    for (const side of [-1, 1]) {
      const hinge = new THREE.Group();
      hinge.position.set(side * 1.06, 0.0, maxZ + 0.02);
      hinge.rotation.y = side * -Math.PI * 0.56;
      const panelW = 1.00;
      const px = -side * (panelW * 0.5);
      // Stile & rail frame
      this.addLocalBox(hinge, panelW, 0.34, 0.055, px, 0.17, 0, oakFrameMat);
      this.addLocalBox(hinge, panelW, 0.24, 0.055, px, 2.34, 0, oakFrameMat);
      this.addLocalBox(hinge, 0.16, 2.0, 0.055, px - side * 0.42, 1.28, 0, oakFrameMat);
      this.addLocalBox(hinge, 0.16, 2.0, 0.055, px + side * 0.42, 1.28, 0, oakFrameMat);
      this.addLocalBox(hinge, 0.68, 1.88, 0.02, px, 1.28, 0, clearGlassMat, false, false);
      // Stainless pull handle
      this.addLocalBox(hinge, 0.035, 0.46, 0.05, px + side * 0.32, 1.05, 0.05, this.mats.galvSteel);
      g.add(hinge);
    }

    // Overhanging steel-and-glass maritime rain canopy with low side struts (ZERO overlap with signboard!)
    this.addLocalBox(g, 3.8, 0.10, 1.38, 0, 2.86, maxZ + 0.69, this.mats.oldSteel);
    const cg = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.12), canopyGlassMat);
    cg.rotation.x = -Math.PI / 2;
    cg.position.set(0, 2.92, maxZ + 0.69);
    g.add(cg);
    for (const tx of [-1.72, 1.72]) {
      // Diagonal underside knee braces anchored firmly from canopy underside back into the wall
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.15, 6), this.mats.oldSteel);
      brace.position.set(tx, 2.46, maxZ + 0.42);
      brace.rotation.x = 0.80;
      g.add(brace);
    }

    // Bilingual Marine Electrical School Signboard proud above canopy (100% unobstructed!)
    const signTex = makeSchoolSignTexture();
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.48, metalness: 0.1 });
    this.addLocalBox(g, 5.20, 1.26, 0.12, 0, 3.74, maxZ + 0.16, this.mats.oldSteel);
    const signFace = new THREE.Mesh(new THREE.PlaneGeometry(4.96, 1.12), signMat);
    signFace.position.set(0, 3.74, maxZ + 0.23);
    g.add(signFace);

    // Subtle entrance room badge tucked neatly under canopy front fascia
    const entryTag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.52, 0.36),
      new THREE.MeshStandardMaterial({ map: makeDoorLabelTexture('ENTRANCE', '入口  •  CLASSROOM'), roughness: 0.5 })
    );
    entryTag.position.set(0, 2.66, maxZ + 0.06);
    g.add(entryTag);

    // Warm exterior dusk entrance sconce
    const extLight = new THREE.PointLight(0xffcb82, 0, 13, 1.7);
    extLight.position.set(0, 2.74, maxZ + 0.85);
    g.add(extLight);
    this.lampLights.push({ light: extLight, baseIntensity: 20 });

    // Concrete planter boxes flanking entrance (populated with real PolyHaven shrubs if loaded!)
    this.planterAnchors = [];
    for (const px of [-2.45, 2.45]) {
      this.addLocalBox(g, 0.78, 0.44, 0.60, px, 0.22, maxZ + 0.44, this.mats.concreteDark);
      this.addLocalBox(g, 0.68, 0.06, 0.50, px, 0.43, maxZ + 0.44, this.mats.akichiEarth);
      this.planterAnchors.push(this.localToWorld(px, 0.45, maxZ + 0.44));
    }

    // ── WEST WALL (X = -11.55 .. -11.265) solid workshop exterior + wall AC condensers ──
    const wX = minX + wallT * 0.5;
    this.addLocalBox(g, wallT, wallH, totalD, wX, wallH * 0.5, midZ, schoolWallMat, true, true, 'School_Wall_West');
    this.addLocalBox(g, 0.06, 0.62, totalD + 0.08, minX - 0.03, 3.68, midZ, fjordBandMat);
    this.addLocalBox(g, 0.05, 0.90, totalD + 0.04, minX - 0.025, 0.45, midZ, this.mats.concreteWall);
    const ac1 = makeACUnit(this.mats);
    ac1.position.set(minX - 0.22, 1.8, -1.6);
    ac1.rotation.y = -Math.PI / 2;
    g.add(ac1);
    const ac2 = makeACUnit(this.mats);
    ac2.position.set(minX - 0.22, 1.8, -0.5);
    ac2.rotation.y = -Math.PI / 2;
    g.add(ac2);

    // ── NORTH WALL (Z = -5.68 .. -5.40) wide clear opening X[-10.65 .. -5.30], Y[1.08 .. 3.12] ──
    const nZ = minZ + wallT * 0.5;
    this.addLocalBox(g, 5.35, 1.08, wallT, -7.975, 0.54, nZ, schoolWallMat);
    this.addLocalBox(g, 5.35, wallH - 3.12, wallT, -7.975, 3.12 + (wallH - 3.12) * 0.5, nZ, schoolWallMat);
    this.addLocalBox(g, 0.90, wallH, wallT, -11.10, wallH * 0.5, nZ, schoolWallMat);
    this.addLocalBox(g, 10.46, wallH, wallT, -0.07, wallH * 0.5, nZ, schoolWallMat);
    this.addLocalBox(g, totalW + 0.08, 0.62, 0.06, midX, 3.68, minZ - 0.03, fjordBandMat);
    this.addLocalBox(g, 5.50, 0.12, 0.42, -7.975, 1.04, nZ - 0.04, this.mats.concreteDark);
    this.addLocalBox(g, 5.50, 0.10, 0.36, -7.975, 3.14, nZ, this.mats.oldSteel);

    // ── EAST WALL (X = +4.88 .. +5.16) facing Warehouse alley — wide clear opening Z[-4.0 .. +4.0], Y[0.92 .. 3.12] ──
    const eX = maxX - wallT * 0.5;
    this.addLocalBox(g, wallT, 0.92, 8.00, eX, 0.46, 0, schoolWallMat);
    this.addLocalBox(g, wallT, wallH - 3.12, 8.00, eX, 3.12 + (wallH - 3.12) * 0.5, 0, schoolWallMat);
    this.addLocalBox(g, wallT, wallH, 1.68, eX, wallH * 0.5, -4.84, schoolWallMat);
    this.addLocalBox(g, wallT, wallH, 1.68, eX, wallH * 0.5, 4.84, schoolWallMat);
    this.addLocalBox(g, 0.06, 0.62, totalD + 0.08, maxX + 0.03, 3.68, midZ, fjordBandMat);
    this.addLocalBox(g, 0.42, 0.12, 8.16, eX + 0.04, 0.90, 0, this.mats.concreteDark);
    this.addLocalBox(g, 0.36, 0.10, 8.16, eX, 3.14, 0, this.mats.oldSteel);

    // Corner concrete pilasters + downspouts for rich harbour silhouette
    for (const px of [minX, -4.75, maxX]) {
      for (const pz of [minZ, maxZ]) {
        this.addLocalBox(g, 0.38, wallH + 0.06, 0.38, px, wallH * 0.5, pz, this.mats.concreteDark);
      }
    }
    for (const dx of [minX + 0.35, maxX - 0.35]) {
      const dp = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, wallH, 8), this.mats.galvSteel);
      dp.position.set(dx, wallH * 0.5, maxZ + 0.16);
      g.add(dp);
    }

    // Low-pitched standing-seam corrugated maritime roof + overhanging fascia + vents
    this.addLocalBox(g, totalW + 0.90, 0.28, totalD + 0.90, midX, wallH + 0.12, midZ, this.mats.oldSteel);
    const roofW = totalW + 0.72;
    const roofHalfD = (totalD + 0.72) * 0.5;
    const slopeAngle = 0.09;
    for (const s of [-1, 1]) {
      const rPlane = new THREE.Mesh(
        new THREE.BoxGeometry(roofW, 0.12, roofHalfD + 0.12),
        this.mats.roofMetal
      );
      rPlane.position.set(midX, wallH + 0.48, midZ + s * roofHalfD * 0.5);
      rPlane.rotation.x = s * slopeAngle;
      rPlane.castShadow = true;
      rPlane.receiveShadow = true;
      g.add(rPlane);
    }
    // Ridge cap & timber soffit trim
    this.addLocalBox(g, roofW + 0.06, 0.18, 0.26, midX, wallH + 0.74, midZ, warmTrimMat);
    // Rooftop marine louver vents
    for (const vx of [-8.2, -1.8, 2.4]) {
      this.addLocalBox(g, 1.35, 0.58, 0.95, vx, wallH + 0.82, -1.2, this.mats.galvSteel);
      this.addLocalBox(g, 1.52, 0.14, 1.12, vx, wallH + 1.14, -1.2, this.mats.oldSteel);
    }

    // Add interior warm-white ceiling lights (always soft in day, crisp bright at dusk!)
    const lightCoords = [
      [-1.8, 3.35, -2.0], [2.2, 3.35, -2.0],
      [-1.8, 3.35, 2.2],  [2.2, 3.35, 2.2],
      [-7.9, 3.35, -2.0], [-7.9, 3.35, 2.2],
    ];
    for (const [lx, ly, lz] of lightCoords) {
      const pl = new THREE.PointLight(0xfff5e4, 7.5, 11.5, 1.6);
      pl.position.set(lx, ly, lz);
      this.interiorGroup.add(pl);
      this.interiorLights.push(pl);
    }
  }

  buildColliders() {
    const { minX, maxX, minZ, maxZ } = SCHOOL_EXT_BOUNDS;
    // Exterior walls leaving South entrance X[-1.10 .. +1.10], Z=+5.40 wide open!
    this.addLocalCollider('School_SouthW', minX, -1.10, 0, 4.0, 5.30, maxZ);
    this.addLocalCollider('School_SouthE', 1.10, maxX, 0, 4.0, 5.30, maxZ);
    this.addLocalCollider('School_North', minX, maxX, 0, 4.0, minZ, -5.30);
    this.addLocalCollider('School_West', minX, -11.15, 0, 4.0, minZ, maxZ);
    this.addLocalCollider('School_East', 4.78, maxX, 0, 4.0, minZ, maxZ);

    // Interior Classroom/Workshop partition wall at local X=-4.75, split cleanly around 1.272m Workshop portal Z[-2.85..-1.56]
    this.addLocalCollider('School_Partition_North', -4.90, -4.60, 0, 4.0, -5.35, -2.86);
    this.addLocalCollider('School_Partition_South', -4.90, -4.60, 0, 4.0, -1.56, 5.35);

    // Dynamic Workshop portal door collider (0.50m thick so normal walking stops cleanly!)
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
        } else if (nm.includes('carpet') || nm.includes('woven') || nm.includes('fabric') || nm.includes('plaster')) {
          m.roughness = Math.max(m.roughness ?? 0.85, 0.84);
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

          // Resolve authored anchors in world coordinates
          const findWorldPos = (name) => {
            const o = model.getObjectByName(name);
            if (!o) return null;
            return o.getWorldPosition(new THREE.Vector3());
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

          // Locate authored hinged oak workshop portal door via entry_clear_width_m === 1.272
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

          // Register Workshop Door interactable
          this.doorInteractable = {
            id: 'Workshop_Portal_Door',
            kind: 'custom',
            prompt: 'Close Workshop Door (oak portal)',
            pos: this.anchors.portalThreshold.clone().add(new THREE.Vector3(0, 1.15, 0)),
            range: 2.6,
            onInteract: () => this.toggleWorkshopDoor(),
          };
          this.interactables.push(this.doorInteractable);

          // Register SIM24V Multimeter & TP1..TP6 scenery inspection interactables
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
    // Sync dynamic doorway collider
    const idx = this.colliders.indexOf(this.doorClosedCollider);
    if (this.doorOpen && idx >= 0) this.colliders.splice(idx, 1);
    else if (!this.doorOpen && idx < 0) this.colliders.push(this.doorClosedCollider);

    this.cb.onSubtitle?.(
      this.doorOpen
        ? 'Workshop oak door opened (1.272 m clear passage).'
        : 'Workshop oak door closed.',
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
    const val = dusk ? 10.5 : 7.0;
    for (const pl of this.interiorLights) pl.intensity = val;
  }

  update(dt, playerPos) {
    const dist = Math.hypot(playerPos.x - SCHOOL_WORLD_POS.x, playerPos.z - (SCHOOL_WORLD_POS.z + 4.0));

    // Lazy load when player nears the school (28 m)
    if (!this.interiorLoaded && !this.loadingPromise && dist < 28) {
      this.ensureInteriorLoaded();
    }

    // Mobile visibility culling: hide 171 interior meshes / 359k tris when far away
    if (this.interiorLoaded) {
      this.interiorGroup.visible = dist < 42;
    }

    // Smooth Workshop door swing
    if (this.workshopDoor && Math.abs(this.doorCurrentYaw - this.doorTargetYaw) > 0.004) {
      this.doorCurrentYaw = THREE.MathUtils.lerp(this.doorCurrentYaw, this.doorTargetYaw, Math.min(1, dt * 8.5));
      this.workshopDoor.rotation.y = this.doorCurrentYaw;
    }
  }

  getState() {
    return {
      interiorLoaded: this.interiorLoaded,
      interiorVisible: this.interiorGroup.visible,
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
        tp: this.anchors.tp.map((t) => ({ id: t.id, pos: t.pos.toArray() })),
      },
    };
  }
}

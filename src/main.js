// After the Rain — Three.js Browser Edition (R68 Web Port)
// Walkable Minato Shōten, Back Lot, Rear Rice Fields, Elisabeth's R-WASH Laundry & Minato Ferry Quay
// Native Apple iOS / visionOS Frosted Glass HUD + 1,731-Object Crosshair + 41-Product 3D Studio

import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.mjs';
import { LANDMARKS, ITEM_CATALOG, TOWN_PAPERS, HOTSPOTS } from './catalog.js?v=20261223r04-public-names';
import { resetFootwork, matchWalkCadence, approachHeading, stepFootwork, applyFootworkMixer } from './footwork.mjs?v=20261224-footwork-r01';
import { WorldPhysics } from './physics.js?v=20261223r04-public-names';
import { ShopSoundscape } from './audio.js';
import { WALK, attachCoastalVisit } from './coastal-visit.js?v=20261223r03-coastal-stockroom';
import { fitReceivingStockroom } from './receiving-stockroom.js?v=20261223r03-coastal-stockroom';

const $ = (sel) => document.querySelector(sel);
const SAVE_KEY = 'atr_web_r68_checkpoint_v1';
const ALBUM_KEY = 'atr_web_r68_album_v1';
const VISIT_HINT_KEY = 'atr_quay_walk_hint_v1';
let seenQuayHint = false;
try { seenQuayHint = localStorage.getItem(VISIT_HINT_KEY) === '1'; } catch (_) {}

// ============================================================================
// Persistent Game State
// ============================================================================
const state = {
  leadMode: 0, // 0 = Visitor (1.55m), 1 = Sue (1.36m), 2 = Elisabeth (1.55m)
  yen: 1000,
  tillYen: 0,
  teaPriceYen: 130,
  crackersPriceYen: 210,
  teaCoolerStock: 8,
  ticketChecked: false,
  receivingChecked: false,
  unstockedTea: 0,
  officeCompared: false,
  storyChoice: '',
  receiptCount: 0,
  lastPaperRead: 0,
  ambienceVol: 0.85,
  soundtrackOn: true,
  heldItemId: '',
  quayDeliveryChecked: false,
  quayRepairChecked: false,
};

try {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw) Object.assign(state, JSON.parse(raw));
} catch (_) {}

function saveCheckpoint() {
  try {
    state.ambienceVol = sound.ambienceVol;
    state.soundtrackOn = sound.builtInMusicOn;
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (_) {}
}

let albumEntries = [];
try {
  const rawAlb = localStorage.getItem(ALBUM_KEY);
  if (rawAlb) albumEntries = JSON.parse(rawAlb);
} catch (_) {}

function saveAlbum() {
  try {
    localStorage.setItem(ALBUM_KEY, JSON.stringify(albumEntries.slice(0, 8)));
  } catch (_) {}
}

// ============================================================================
// Three.js Scene, Renderer & Balanced Post-Rain / Evening Lighting
// ============================================================================
const canvas = $('#world-canvas');
function makeRenderer() {
  try {
    return new THREE.WebGLRenderer({
      canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false,
    });
  } catch (error) {
    $('#boot-status').textContent = 'This browser could not start WebGL 2. Try Safari or Chrome with hardware acceleration.';
    $('#boot-retry').hidden = false;
    $('#hud-root').hidden = true;
    throw error;
  }
}
const renderer = makeRenderer();
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
// iOS browsers use this low-cost path; allow equivalent A/B checks on other devices.
const lightingOverride = new URLSearchParams(location.search).get('lighting');
const iosWebKit = /iP(?:hone|ad|od)/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const safeLighting = lightingOverride === 'safe' || (lightingOverride !== 'original' && iosWebKit);
renderer.shadowMap.enabled = !safeLighting;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x7fa3b8);
scene.fog = new THREE.FogExp2(0x88a9bc, 0.0045);

const camera = new THREE.PerspectiveCamera(67, window.innerWidth / Math.max(1, window.innerHeight), 0.11, 205);
camera.rotation.order = 'YXZ';
scene.add(camera);

function syncCameraNearPlane() {
  const wantNear = isInspecting3D() ? 0.045 : (heldHandClone && heldHandClone.visible ? 0.075 : 0.11);
  if (Math.abs(camera.near - wantNear) > 1e-4) {
    camera.near = wantNear;
    camera.updateProjectionMatrix();
  }
}

// Separate close-up lights attached to camera for 3D Item Studio & Carry-in-Hand
const studioKeyLight = new THREE.PointLight(0xfff4e0, 1.35, 1.6, 1.2);
studioKeyLight.position.set(0.22, 0.20, -0.08);
studioKeyLight.visible = false;
camera.add(studioKeyLight);

const studioRimLight = new THREE.PointLight(0xd6ecff, 0.85, 1.5, 1.2);
studioRimLight.position.set(-0.24, -0.10, -0.55);
studioRimLight.visible = false;
camera.add(studioRimLight);

// World Lighting Rig (coordinates bridged via (-wx, wy, wz))
const hemiLight = new THREE.HemisphereLight(0xc4d4e0, 0x5c554e, 1.35);
scene.add(hemiLight);

// Independent diffuse floor for the roofed shop. Neither the sun shadow map nor
// coastal weather can dim it. The entry and side boundaries fade rather than pop.
const interiorFill = new THREE.AmbientLight(0xffebd8, 0);
scene.add(interiorFill);
function updateInteriorFill(x, z, evening) {
  const edge = Math.min(x - 3.75, 12.35 - x, z - 4.77, 16.65 - z);
  const t = Math.max(0, Math.min(1, edge / 1.10));
  const strength = safeLighting ? (evening ? 1.05 : 1.20) : (evening ? 0.68 : 0.57);
  interiorFill.intensity = lightingOverride === 'original' ? 0 : strength * t * t * (3 - 2 * t);
}

const sunLight = new THREE.DirectionalLight(0xf6f8fc, 2.05);
sunLight.position.set(-18, 32, -16);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 110;
sunLight.shadow.camera.left = -36;
sunLight.shadow.camera.right = 36;
sunLight.shadow.camera.top = 36;
sunLight.shadow.camera.bottom = -36;
sunLight.shadow.bias = -0.00025;
sunLight.shadow.normalBias = 0.022;
sunLight.target.position.set(-8.0, 0.5, 10.0);
scene.add(sunLight, sunLight.target);

function makeWorldPoint(wx, wy, wz, hex, intensity, dist) {
  const l = new THREE.PointLight(hex, intensity, dist, 1.35);
  l.position.set(-wx, wy, wz);
  scene.add(l);
  return l;
}

const salesFrontLight = makeWorldPoint(8.1, 2.40, 7.2, 0xffe8c7, 2.4, 7.5);
const salesRearLight  = makeWorldPoint(7.9, 2.40, 10.7, 0xf7ebcd, 2.2, 7.0);
const chillerLight    = makeWorldPoint(4.85, 1.85, 8.8, 0xdbf2ff, 1.5, 5.5);
const officePendant   = makeWorldPoint(10.05, 2.26, 14.75, 0xffd6a3, 2.1, 5.5);
const officeDeskLamp  = makeWorldPoint(10.82, 1.26, 15.10, 0xffe09e, 1.4, 2.6);
const stockroomLight  = makeWorldPoint(5.85, 2.28, 14.75, 0xedf2e0, 1.8, 5.5);
const backLotLamp     = makeWorldPoint(-2.4, 3.2, 17.8, 0xffdb99, 2.0, 13.0);
const rwashLamp       = makeWorldPoint(-40.5, 2.9, 2.2, 0xffe0ad, 2.0, 11.0);
const quayLamp        = makeWorldPoint(-74.5, 3.6, 17.2, 0xffdb99, 2.4, 14.0);

let duskMode = false;
function applyLightingMood(evening) {
  duskMode = evening;
  if (!evening) {
    scene.background.setHex(0x7fa3b8);
    scene.fog.color.setHex(0x88a9bc);
    hemiLight.color.setHex(0xc8d8e4);
    hemiLight.groundColor.setHex(0x5c554e);
    hemiLight.intensity = 1.38;
    sunLight.color.setHex(0xf6f8fc);
    sunLight.intensity = 2.05;
    salesFrontLight.intensity = 2.3;
    salesRearLight.intensity  = 2.1;
    chillerLight.intensity    = 1.4;
    officePendant.intensity   = 2.0;
    officeDeskLamp.intensity  = 1.3;
    stockroomLight.color.setHex(receivingRevision?.applied ? 0xffe6c6 : 0xedf2e0);
    stockroomLight.intensity  = receivingRevision?.applied ? 1.52 : 1.7;
    stockroomLight.distance   = receivingRevision?.applied ? 4.5 : 5.5;
  } else {
    scene.background.setHex(0x19263a);
    scene.fog.color.setHex(0x1b293e);
    hemiLight.color.setHex(0x415678);
    hemiLight.groundColor.setHex(0x24211f);
    hemiLight.intensity = 0.91;
    sunLight.color.setHex(0x8ea8e0);
    sunLight.intensity = 0.59;
    salesFrontLight.intensity = 3.4;
    salesRearLight.intensity  = 3.1;
    chillerLight.intensity    = 2.3;
    officePendant.intensity   = 2.9;
    officeDeskLamp.intensity  = 2.1;
    stockroomLight.color.setHex(receivingRevision?.applied ? 0xffdcaf : 0xedf2e0);
    stockroomLight.intensity  = receivingRevision?.applied ? 1.98 : 2.3;
    stockroomLight.distance   = receivingRevision?.applied ? 4.5 : 5.5;
  }
  $('#ic-sun').hidden = evening;
  $('#ic-moon').hidden = !evening;
  $('#loc-dot').style.background = evening ? '#8CC0FF' : '#FFCC0A';
}

// ============================================================================
// Core Simulation State
// ============================================================================
const physics = new WorldPhysics();
const sound = new ShopSoundscape();
sound.ambienceVol = state.ambienceVol;
sound.builtInMusicOn = state.soundtrackOn;

// Stand on the south pavement, off the compass-axis, framing the shop sign and door.
const playerPos = { x: 10.1, y: 0.17, z: -2.02 };
let yawDeg = -17;
let pitchDeg = 7.2;
let currentEyeH = state.leadMode === 1 ? 1.36 : 1.55;

const coolerPivots = [null, null, null, null, null, null];
const coolerOpen = [false, false, false, false, false, false];
const coolerAngles = [0, 0, 0, 0, 0, 0];
let frontDoorLPivot = null;
let frontDoorRPivot = null;
let frontDoorsOpen = true;
let frontDoorSlide = 0;
let clockHourPivot = null, clockMinutePivot = null, clockSecondPivot = null;

// 41 3D Inspectable Product Templates
const inspectTemplates = new Map(); // itemId -> { group, maxDim }
let activeInspectClone = null;
let inspectingItemId = '';
let inspectYaw = 20, inspectPitch = 18, inspectDist = 0.40, inspectAutoSpin = 1;

let heldHandClone = null;
let walkBobPhase = 0;

const basket = []; // { item, qty, warmed, steeped }
let guidedLandmarkIdx = -1;
let coastalVisit = null;
let coastWalkStep = -1;
let receivingRevision = null;
let currentLookHit = null; // { target, distance }

// Modal / Overlay State
let activeSheetKind = ''; // '', 'spot', 'map', 'music', 'receipt', 'help'
let activeSpotId = '';
let activeReceiptText = '';
let activeTalkNpc = null;

// Pocket Camera State
const LENS_MM = [24, 35, 50];
const LENS_FOV = [74, 58, 42];
const LOOK_NAMES = ['Natural', 'Sepia', 'Mono B&W', 'Cyanotype'];
let pocketCamOpen = false;
let pocketAlbumOpen = false;
let pocketGrid = true;
let pocketFreeze = false;
let pocketLensIdx = 1;
let pocketLookIdx = 0;
let selectedAlbumIdx = 0;

// Companions (Sue & Elisabeth)
const companions = { thuan: null, ruta: null };

function createCompanionState(key, name, role, dotHex, tagH, routePts, pauses, pace) {
  return {
    key, name, role, dotHex, tagH,
    root: null, mixer: null, idleAction: null, walkAction: null,
    pos: { x: routePts[0][0], y: 0.15, z: routePts[0][1] },
    yawRad: 0,
    route: routePts,
    pauses,
    pace,
    nextIdx: 1,
    remaining: pauses[0],
    walkWeight: 0,
  };
}

const thuanNpc = createCompanionState(
  'thuan', 'Sue', 'Shop Owner', '#F5C757', 1.56,
  [[9.25, 6.33], [9.25, 7.65], [9.25, 8.6], [10.15, 8.6], [9.25, 8.6], [9.25, 10.1], [9.25, 8.6], [9.25, 7.65]],
  [8, 0, 6, 9, 0, 11, 0, 0],
  0.62
);
const rutaNpc = createCompanionState(
  'ruta', 'Elisabeth', 'R-Wash', '#ED8F80', 1.75,
  [[8, 3.45], [8, 6.6], [7.4, 6.6], [7.4, 6.8], [7.31, 6.8], [7.31, 8.65], [7.31, 11.47], [7.31, 9.8], [7.31, 6.8], [7.4, 6.8], [7.4, 6.6], [8, 6.6]],
  [10, 0, 0, 0, 0, 7, 13, 6, 0, 0, 0, 0],
  0.68
);
companions.thuan = thuanNpc;
companions.ruta = rutaNpc;

// ============================================================================
// Progressive GLB Loading & Rigging (Shop -> Cast -> Full Village)
// ============================================================================
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

function setBootProgress(pct, msg) {
  const fill = $('#boot-bar-fill');
  const st = $('#boot-status');
  if (fill) fill.style.width = `${Math.max(5, Math.min(100, pct))}%`;
  if (st) st.textContent = msg;
  const progress = $('#boot-progress');
  if (progress) progress.setAttribute('aria-valuenow', String(pct));
}

const DECAL_MAT_RE = /print •|poster|portrait|m_lbl_|sakura_sakura|printedcuplid|-tag|retaining strip|h-detergent|h-dish|h-sponge|h-tissue|r52 flap|r52 division|r52 tape|r52 shine|r53 curry|r53 nori|r53 sheet|r53 saba|r53 tuna|r54 book|r54 pencil|r54 gum|r54 letter|minato r34 \||gummed paper|r50 \| washi|r50 \| mikan|stamped watermark/i;

function configureMaterials(root, castShadow, receiveShadow) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = castShadow;
    o.receiveShadow = receiveShadow;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m) continue;
      if (m.map) m.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      if (DECAL_MAT_RE.test(m.name || '')) {
        m.polygonOffset = true;
        m.polygonOffsetFactor = -1.5;
        m.polygonOffsetUnits = -2.0;
      }
    }
  });
}

function rigShopInteractiveNodes(shopRoot) {
  // shopRoot is positioned at (-3.8, 0.15, 5.0) with rotation.y = Math.PI
  // In shopRoot local space: x_g = u_b, y_g = z_b, z_g = -v_b
  clockHourPivot = new THREE.Group();
  clockHourPivot.position.set(4.160, 2.260, -7.816);
  shopRoot.add(clockHourPivot);

  clockMinutePivot = new THREE.Group();
  clockMinutePivot.position.set(4.160, 2.260, -7.811);
  shopRoot.add(clockMinutePivot);

  clockSecondPivot = new THREE.Group();
  clockSecondPivot.position.set(4.160, 2.260, -7.807);
  shopRoot.add(clockSecondPivot);

  for (let b = 0; b < 6; b++) {
    const piv = new THREE.Group();
    piv.position.set(0.927, 0.0, -0.6985 - 1.030 * b);
    shopRoot.add(piv);
    coolerPivots[b] = piv;
  }

  frontDoorLPivot = new THREE.Group();
  frontDoorLPivot.position.set(3.25, 0.0, 0.155);
  shopRoot.add(frontDoorLPivot);

  frontDoorRPivot = new THREE.Group();
  frontDoorRPivot.position.set(5.15, 0.0, 0.155);
  shopRoot.add(frontDoorRPivot);

  const allNodes = [];
  shopRoot.traverse((o) => { if (o !== shopRoot) allNodes.push(o); });

  const groupedInspect = new Map();
  shopRoot.updateMatrixWorld(true);

  for (const tr of allNodes) {
    const nm = tr.name || '';
    if (!nm) continue;
    // Only reparent top-most matched named nodes (avoid double-reparenting mesh child of named node)
    const pnm = tr.parent?.name || '';
    if (nm.startsWith('ClockHour_') && !pnm.startsWith('ClockHour_')) {
      clockHourPivot.attach(tr);
    } else if (nm.startsWith('ClockMinute_') && !pnm.startsWith('ClockMinute_')) {
      clockMinutePivot.attach(tr);
    } else if (nm.startsWith('ClockSecond_') && !pnm.startsWith('ClockSecond_')) {
      clockSecondPivot.attach(tr);
    } else if (nm.startsWith('DoorL_') || nm.startsWith('DoorPaneL_')) {
      if (!pnm.startsWith('DoorL_') && !pnm.startsWith('DoorPaneL_')) frontDoorLPivot.attach(tr);
    } else if (nm.startsWith('DoorR_') || nm.startsWith('DoorPaneR_')) {
      if (!pnm.startsWith('DoorR_') && !pnm.startsWith('DoorPaneR_')) frontDoorRPivot.attach(tr);
    } else if (nm.startsWith('Inspect_') && !pnm.startsWith('Inspect_')) {
      const rem = nm.slice(8);
      const us = rem.lastIndexOf('_');
      const itemId = us > 0 ? rem.slice(0, us) : rem;
      if (!groupedInspect.has(itemId)) groupedInspect.set(itemId, []);
      groupedInspect.get(itemId).push(tr);
    } else {
      for (let b = 0; b < 6; b++) {
        const p1 = `CoolerPane${b}_`, p2 = `CoolerFrame${b}_`, p3 = `CoolerBrass${b}_`;
        if ((nm.startsWith(p1) || nm.startsWith(p2) || nm.startsWith(p3)) &&
            !(pnm.startsWith(p1) || pnm.startsWith(p2) || pnm.startsWith(p3))) {
          coolerPivots[b].attach(tr);
          break;
        }
      }
    }
  }

  // Build centered 3D Inspection Templates from Inspect_<itemId>_*
  for (const [itemId, parts] of groupedInspect.entries()) {
    const box = new THREE.Box3();
    for (const p of parts) box.expandByObject(p);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);

    const holder = new THREE.Group();
    holder.position.copy(center);
    scene.add(holder);
    for (const p of parts) holder.attach(p);
    scene.remove(holder);
    holder.position.set(0, 0, 0);
    holder.rotation.set(0, 0, 0);

    const maxDim = Math.max(0.06, size.x, size.y, size.z);
    inspectTemplates.set(itemId, { group: holder, maxDim });
  }
}

async function bindCompanionModel(npc, url) {
  const gltf = await loader.loadAsync(url);
  const root = new THREE.Group();
  const model = gltf.scene;
  configureMaterials(model, true, true);
  model.traverse((o) => { if (o.isSkinnedMesh) o.frustumCulled = false; });
  root.add(model);
  root.position.set(-npc.pos.x, npc.pos.y, npc.pos.z);
  scene.add(root);
  npc.root = root;
  matchWalkCadence(npc,url);

  if (gltf.animations && gltf.animations.length > 0) {
    const mixer = new THREE.AnimationMixer(model);
    const idleClip = gltf.animations.find((c) => /idle/i.test(c.name)) || gltf.animations[0];
    const walkClip = gltf.animations.find((c) => /walk/i.test(c.name));
    npc.mixer = mixer;
    npc.idleAction = mixer.clipAction(idleClip);
    npc.walkAction = walkClip && walkClip!==idleClip ? mixer.clipAction(walkClip) : null;
    npc.idleAction.play();
    npc.walkAction?.play();
    npc.idleAction.setEffectiveWeight(1);
    npc.walkAction?.setEffectiveWeight(0);
  }
  applyLeadVisibility();
}

async function bootWorld() {
  try {
    const version='20261223r02';
    const progress={shop:0,village:0,world:0};
    const report=()=>{
      const count=Math.floor(7+78*(progress.shop*.72+progress.village*.26+progress.world*.02));
      setBootProgress(count, 'Preparing the shop and waterfront… '+count+'%');
    };
    const loadCore=(key,url)=>new Promise((resolve,reject)=>{
      loader.load(url,(gltf)=>{progress[key]=1;if(!bootFinished)report();resolve(gltf);},(ev)=>{
        if(ev.lengthComputable && ev.total>0){progress[key]=Math.max(progress[key],Math.min(1,ev.loaded/ev.total));if(!bootFinished)report();}
      },reject);
    });
    report();
    let bootFinished=false;
    const pendingVillage=loadCore('village','./assets/models/village.glb?v='+version).catch(err=>{
        progress.village=1;
        if(!bootFinished)report();
        console.warn('Village unavailable:',err);
        return null;
      });
    const [worldData,shopGltf]=await Promise.all([
      fetch('./assets/data/world-data.json?v=20261223r04-public-names').then(response=>{
        if(!response.ok)throw new Error('World data '+response.status);
        return response.json();
      }).then(data=>{progress.world=1;report();return data;}),
      loadCore('shop','./assets/models/shop.glb?v='+version),
    ]);
    physics.initColliders(worldData.shopFixtureBoxesMm,worldData.lookTargets);
    const shopRoot=shopGltf.scene;
    shopRoot.position.set(-3.8,0.15,5.0);
    shopRoot.rotation.set(0,Math.PI,0);
    configureMaterials(shopRoot,true,true);
    scene.add(shopRoot);
    rigShopInteractiveNodes(shopRoot);
    try { receivingRevision=fitReceivingStockroom(shopRoot); }
    catch (err) { console.warn('Using original stockroom:', err); receivingRevision={applied:false,reason:'Stockroom setup failed'}; }
    if(receivingRevision.applied)stockroomLight.position.set(-6.02,2.52,14.82);
    let villageWait=null;
    const villageGltf=await Promise.race([
      pendingVillage,
      new Promise(resolve=>{villageWait=setTimeout(()=>resolve(null),8500);}),
    ]);
    if(villageWait!==null)clearTimeout(villageWait);
    function enableVillage(gltf, late=false) {
      if(!gltf||coastalVisit)return;
      configureMaterials(gltf.scene,true,true);
      scene.add(gltf.scene);
      try {
        coastalVisit=attachCoastalVisit(scene,gltf.scene,physics,{sun:sunLight,hemi:hemiLight});
        $('#visit-controls').hidden=false;
        syncHudVisibility();
        if(late)showToast('The coastal village is ready to explore');
      } catch (error) {
        console.warn('Using the original coastal village:',error);
      }
    }
    if(villageGltf)enableVillage(villageGltf);
    else {
      $('#btn-visit').hidden=true;
      pendingVillage.then(gltf=>enableVillage(gltf,true));
    }
    if(state.heldItemId&&ITEM_CATALOG[state.heldItemId])equipItemInHand(state.heldItemId,true);
    bootFinished=true;
    setBootProgress(100,'Minato Shōten is ready · 100%');
    applyLightingMood(false);
    applyLeadVisibility();
    syncToolbarUI();
    requestAnimationFrame(animate);
    const bootEl=$('#boot-overlay');
    bootEl.classList.add('fade-out');
    setTimeout(()=>{
      bootEl.hidden=true;
      if(coastalVisit&&!seenQuayHint)showCoastVisit(true);
    },480);
    Promise.allSettled([
      bindCompanionModel(thuanNpc,'./assets/models/thuan.glb'),
      bindCompanionModel(rutaNpc,'./assets/models/elisabeth-temple-r02.glb').catch(error=>{
        console.warn('Using the previous Elisabeth model:',error);
        return bindCompanionModel(rutaNpc,'./assets/models/ruta.glb');
      }),
    ]).then(results=>{
      for(const result of results)if(result.status==='rejected')console.warn('Companion stream warning:',result.reason);
      window.atrReady=true;
    });

  } catch (err) {
    console.error(err);
    setBootProgress(100, 'Could not load the village. Check your connection and reload.');
    $('#boot-retry').hidden=false;
  }
}

// ============================================================================
// Gameplay Helpers (Pricing, Bag, Toast, 3D Studio, Lead Mode, Landmarks)
// ============================================================================
function effectivePrice(itemId) {
  if (itemId === 'tea') return state.teaPriceYen;
  if (itemId === 'crackers') return state.crackersPriceYen;
  return ITEM_CATALOG[itemId]?.basePrice ?? 120;
}

function basketItemCount() {
  return basket.reduce((acc, b) => acc + b.qty, 0);
}

function basketTotalYen() {
  return basket.reduce((acc, b) => acc + effectivePrice(b.item.id) * b.qty, 0);
}

let toastTimer = null;
function showToast(msg, ms = 2900) {
  const el = $('#toast-pill');
  el.textContent = msg;
  el.classList.add('visible');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('visible'), ms);
}

function addToBasket(itemId, preWarmed = false, preSteeped = false) {
  const def = ITEM_CATALOG[itemId];
  if (!def) return;
  if (itemId === 'tea') {
    if (state.teaCoolerStock <= 0) {
      showToast('Cold Green Tea is out of stock — restock Cooler 3 from Receiving!');
      return;
    }
    state.teaCoolerStock--;
  }
  const existing = basket.find((b) => b.item.id === itemId && b.warmed === preWarmed && b.steeped === preSteeped);
  if (existing) existing.qty++;
  else basket.push({ item: def, qty: 1, warmed: preWarmed, steeped: preSteeped });
  sound.playClunk(1.08);
  showToast(`Added ${def.name} · ¥${effectivePrice(itemId)}`);
  saveCheckpoint();
  syncToolbarUI();
  if (activeSheetKind === 'spot') renderActiveSheet();
}

function currentZoneLabel() {
  const { x, z } = playerPos;
  if (x <= -56.0) return 'Minato Ferry Quay';
  if (x <= -31.8 && z >= -2.5) return 'Elisabeth’s R-WASH';
  if (z >= 48.0) return 'Rear Rice Fields';
  if (z >= 17.05) return z >= 24.5 ? 'Rear Receiving Lane' : 'Shop Back Lot';
  if (x < 3.75 && z >= 0) return 'Side Delivery Alley';
  if (x > 16.0) return 'Shiosaki Machiya Street';
  if (z < 4.95) return z < 0 ? 'Main Street' : 'Storefront Apron';
  if (z >= 12.95) return x >= 8.0 ? 'Sue’s Office' : 'Stockroom';
  if (x < 5.9) return 'West Chiller Aisle';
  if (x > 8.6 && z < 8.2) return 'Checkout Counter';
  return 'Sales Floor';
}

function applyLeadVisibility() {
  if (thuanNpc.root) thuanNpc.root.visible = state.leadMode !== 1;
  if (rutaNpc.root) rutaNpc.root.visible = state.leadMode !== 2;
}

function cycleLeadMode(forceMode = null) {
  state.leadMode = forceMode !== null ? forceMode : (state.leadMode + 1) % 3;
  applyLeadVisibility();
  sound.playClick(1.04);
  const msg = state.leadMode === 1 ? 'Playing as Sue (146 cm · Shopkeeper)'
            : state.leadMode === 2 ? 'Playing as Elisabeth (165 cm · R-Wash)'
            : 'Visitor View (Both Sue & Elisabeth active)';
  showToast(msg);
  saveCheckpoint();
  syncToolbarUI();
  if (activeSheetKind === 'spot') renderActiveSheet();
}

function teleportToLandmark(idx) {
  const lm = LANDMARKS[idx];
  if (!lm) return;
  closeAllModals();
  playerPos.x = lm.pos[0];
  playerPos.y = lm.pos[1];
  playerPos.z = lm.pos[2];
  yawDeg = lm.yaw;
  pitchDeg = lm.pitch ?? 1.5;
  guidedLandmarkIdx = -1;
  sound.playClick(1.05);
  showToast(`Arrived at ${lm.name} (${lm.jp})`);
  syncToolbarUI();
}

// ============================================================================
// 3D Item 360° Studio & Carry-in-Hand
// ============================================================================
function isInspecting3D() {
  return Boolean(activeInspectClone && inspectingItemId);
}

function startInspectItem3D(itemId) {
  const tmpl = inspectTemplates.get(itemId);
  const def = ITEM_CATALOG[itemId];
  if (!tmpl || !def) {
    showToast('3D item ready once shop finishes loading');
    return;
  }
  stopInspectItem3D(true);
  closeAllModals();
  if (document.pointerLockElement) document.exitPointerLock();

  inspectingItemId = itemId;
  activeInspectClone = tmpl.group.clone(true);
  const normScale = Math.max(0.55, Math.min(1.55, 0.148 / tmpl.maxDim));
  activeInspectClone.scale.setScalar(normScale);
  camera.add(activeInspectClone);

  inspectYaw = 20;
  inspectPitch = 18;
  inspectDist = 0.40;
  inspectAutoSpin = 1;
  studioKeyLight.visible = true;
  studioRimLight.visible = true;
  updateInspectTransform(0);
  sound.playClunk(1.06);

  const price = effectivePrice(itemId);
  $('#studio-title').textContent = `${def.name}  (${def.jp})`;
  $('#studio-sub').textContent = `${def.brand}  ·  ¥${price}  ·  Wallet ¥${state.yen.toLocaleString()}  ·  Bag ${basketItemCount()}`;
  $('#studio-note').textContent = def.note;
  $('#btn-studio-bag').textContent = `Add to Bag · ¥${price}`;
  $('#studio-layer').hidden = false;
  syncHudVisibility();
}

function stopInspectItem3D(silent = false) {
  if (activeInspectClone) {
    camera.remove(activeInspectClone);
    activeInspectClone = null;
  }
  inspectingItemId = '';
  studioKeyLight.visible = false;
  studioRimLight.visible = false;
  $('#studio-layer').hidden = true;
  if (!silent) sound.playClunk(0.92);
  syncHudVisibility();
}

function updateInspectTransform(dt) {
  if (!activeInspectClone) return;
  if (inspectAutoSpin > 0) inspectYaw = (inspectYaw + dt * 22 * inspectAutoSpin) % 360;
  activeInspectClone.position.set(0, 0.042, -inspectDist);
  activeInspectClone.rotation.set(
    THREE.MathUtils.degToRad(inspectPitch),
    THREE.MathUtils.degToRad(inspectYaw),
    0,
    'YXZ'
  );
}

function equipItemInHand(itemId, silent = false) {
  dropHeldItem(true);
  const tmpl = inspectTemplates.get(itemId);
  const def = ITEM_CATALOG[itemId];
  if (!tmpl || !def) return;
  state.heldItemId = itemId;
  heldHandClone = tmpl.group.clone(true);
  const normScale = Math.max(0.45, Math.min(1.40, 0.132 / tmpl.maxDim));
  heldHandClone.scale.setScalar(normScale);
  heldHandClone.position.set(0.18, -0.145, -0.34);
  heldHandClone.rotation.set(0.24, -0.42, 0.08);
  camera.add(heldHandClone);
  if (!silent) {
    sound.playClunk(1.02);
    showToast(`Carrying ${def.name} (${def.jp}) in hand`);
    saveCheckpoint();
  }
  syncHeldCard();
}

function dropHeldItem(silent = false) {
  if (heldHandClone) {
    camera.remove(heldHandClone);
    heldHandClone = null;
  }
  const had = Boolean(state.heldItemId);
  state.heldItemId = '';
  if (had && !silent) {
    sound.playClunk(0.88);
    showToast('Returned held item to shelf');
    saveCheckpoint();
  }
  syncHeldCard();
}

function syncHeldCard() {
  const card = $('#held-card');
  const def = ITEM_CATALOG[state.heldItemId];
  syncCameraNearPlane();
  if (!def || isModalOpen() || isInspecting3D() || pocketCamOpen) {
    card.hidden = true;
    return;
  }
  card.hidden = false;
  $('#held-title').textContent = `In Hand · ${def.jp}`;
  $('#btn-held-bag').textContent = `Bag · ¥${effectivePrice(def.id)}`;
}

// ============================================================================
// Apple iPadOS Modal Sheets & Companion Dialogue
// ============================================================================
function isModalOpen() {
  return Boolean(activeSheetKind || activeTalkNpc);
}

function closeAllModals() {
  activeSheetKind = '';
  activeSpotId = '';
  activeReceiptText = '';
  activeTalkNpc = null;
  $('#modal-scrim').hidden = true;
  $('#modal-sheet').hidden = true;
  $('#talk-sheet').hidden = true;
  syncToolbarUI();
  syncHudVisibility();
}

function syncHudVisibility() {
  const modal = isModalOpen();
  const insp = isInspecting3D();
  $('#top-toolbar').hidden = pocketCamOpen;
  $('#coast-visit').hidden = !coastVisitOpen || modal || insp || pocketCamOpen;
  $('#btn-visit').hidden = !coastalVisit || modal || insp || pocketCamOpen;
  $('#crosshair-layer').hidden = modal || insp || pocketCamOpen;
  $('#thumbstick').hidden = modal || insp || pocketCamOpen;
  $('#action-bar').hidden = modal || insp || pocketCamOpen;
  $('#camera-layer').hidden = !pocketCamOpen;
  if (heldHandClone) heldHandClone.visible = !insp && !pocketCamOpen;
  syncHeldCard();
}

function syncToolbarUI() {
  $('#loc-zone').textContent = currentZoneLabel();
  const lead = state.leadMode;
  $('#lbl-lead').textContent = lead === 1 ? 'Sue' : (lead === 2 ? 'Elisabeth' : 'Visitor');
  $('#btn-lead').className = `apple-pill pill-40 ${lead !== 0 ? 'blue-pill' : 'glass-pill'}`;

  const bCount = basketItemCount();
  $('#lbl-bag').textContent = bCount > 0 ? `Bag · ${bCount}` : `¥${state.yen.toLocaleString()}`;
  $('#btn-bag').className = `apple-pill pill-40 ${bCount > 0 ? 'blue-pill' : 'glass-pill'}`;

  const musActive = activeSheetKind === 'music' || sound.userPlaying;
  $('#lbl-music').textContent = sound.userPlaying ? 'Music ♪' : 'Music';
  $('#btn-music').className = `apple-pill pill-40 ${musActive ? 'rose-pill' : 'glass-pill'}`;

  const mapActive = activeSheetKind === 'map' || guidedLandmarkIdx >= 0;
  $('#lbl-map').textContent = guidedLandmarkIdx >= 0 ? 'Map •' : 'Map';
  $('#btn-map').className = `apple-pill pill-40 ${mapActive ? 'blue-pill' : 'glass-pill'}`;
}

let coastVisitOpen=false;
function showCoastVisit(open) {
  if(open&&!coastalVisit)return;
  coastVisitOpen=open;
  if(open&&document.pointerLockElement)document.exitPointerLock();
  syncHudVisibility();
}
function markCoastHint() {
  seenQuayHint=true;
  try { localStorage.setItem(VISIT_HINT_KEY,'1'); } catch (_) {}
}
function syncCoastWalk() {
  if(coastWalkStep<0)return;
  let stop=WALK[coastWalkStep];
  let d=Math.hypot(playerPos.x-stop.x,playerPos.z-stop.z);
  if(d<stop.r && !stop.trigger && coastWalkStep<WALK.length-1){
    stop=WALK[++coastWalkStep];d=Math.hypot(playerPos.x-stop.x,playerPos.z-stop.z);
  }
  const want=Math.atan2(stop.x-playerPos.x,stop.z-playerPos.z)*180/Math.PI;
  const delta=((want-yawDeg+540)%360)-180;
  const dir=d<stop.r?'Here':Math.abs(delta)<26?'Ahead':delta<0?'Left':'Right';
  const label=dir+' · '+stop.name+' · '+Math.round(d)+' m';
  const hud=$('#walk-active-label');
  if(hud.textContent!==label)hud.textContent=label;
  $('#walk-active').hidden=isModalOpen()||isInspecting3D()||pocketCamOpen;
}
$('#btn-visit').onclick=()=>showCoastVisit(!coastVisitOpen);
$('#visit-close').onclick=()=>{markCoastHint();showCoastVisit(false);};
$('#visit-walk').onclick=()=>{
  markCoastHint();
  coastWalkStep=0;
  syncCoastWalk();
  showCoastVisit(false);
  showToast('Follow the quay route at your own pace');
};
$('#walk-cancel').onclick=()=>{coastWalkStep=-1;$('#walk-active').hidden=true;};
$('#visit-weather').onclick=()=>{
  if(coastalVisit)$('#visit-weather').textContent=coastalVisit.nextWeather();
};
$('#visit-lightning').onclick=()=>{
  if(!coastalVisit)return;
  const on=coastalVisit.toggleLightning();
  $('#visit-lightning').setAttribute('aria-pressed',String(on));
  $('#visit-lightning').textContent=on?'Storm flashes on':'Storm flashes off';
};

function openSheet(kind, spotId = '') {
  if (document.pointerLockElement) document.exitPointerLock();
  stopInspectItem3D(true);
  activeTalkNpc = null;
  $('#talk-sheet').hidden = true;
  activeSheetKind = kind;
  activeSpotId = spotId;
  $('#modal-scrim').hidden = false;
  $('#modal-sheet').hidden = false;
  renderActiveSheet();
  $('#sheet-body').scrollTop = 0;
  syncToolbarUI();
  syncHudVisibility();
}

function openHotspot(spotId) {
  sound.unlock();
  sound.playClick();
  if (spotId === 'front_door') {
    frontDoorsOpen = !frontDoorsOpen;
    if (physics.frontDoorBlocker) physics.frontDoorBlocker.enabled = !frontDoorsOpen;
    sound.playDoorChime();
    showToast(frontDoorsOpen ? 'Storefront sliding doors opened' : 'Storefront sliding doors closed');
    return;
  }
  if (spotId === 'music_radio') {
    openSheet('music');
    return;
  }
  const sp = HOTSPOTS[spotId];
  if (!sp) return;
  if (sp.bay >= 0 && !coolerOpen[sp.bay]) coolerOpen[sp.bay] = true;
  openSheet('spot', spotId);
}

function openCompanionTalk(npc) {
  if (document.pointerLockElement) document.exitPointerLock();
  stopInspectItem3D(true);
  closeAllModals();
  sound.playClick();
  activeTalkNpc = npc;
  $('#modal-scrim').hidden = false;
  $('#talk-sheet').hidden = false;
  $('#talk-dot').style.background = npc.dotHex;
  $('#talk-title').textContent = `${npc.name}  ·  ${npc.role}`;
  $('#btn-talk-playas').textContent = `Play as ${npc.name}`;

  let text = '';
  if (npc.key === 'thuan') {
    if (state.storyChoice) {
      text = state.storyChoice === 'investigate_now'
        ? '“Good catch on that Sakura Trading tea crate. Walk down Main Street past R-WASH straight to the Ferry Quay if you want to look over the harbour!”'
        : '“Thanks for logging the one-bottle shortage in the 仕入帳 ledger. Aim at any item on the shelves or tap it to turn it 360° in 3D!”';
    } else if (state.receivingChecked && !state.ticketChecked) {
      text = '“Sakura Trading’s tea carton was one bottle short? Check the Cold Tea shelf ticket rail on the central gondola so our figures match before we write it in the office ledger.”';
    } else if (basketItemCount() > 0) {
      text = `“You’ve picked out ${basketItemCount()} item(s). Bring them over to Register MTR-421 whenever you’re ready — I can warm up any bento or onigiri too!”`;
    } else {
      text = '“Welcome to Minato Shōten! Point the crosshair at any item on the shelves to identify it and inspect it in 3D, or walk out through our Side Delivery Alley to the Back Lot, Rice Fields, R-WASH, and Ferry Quay.”';
    }
  } else {
    if (!state.receivingChecked) {
      text = '“Hey! I carried Sakura Trading’s delivery carton into the back stockroom earlier and it felt one bottle light. Switch to me or head into the Stockroom to check the receiving docket!”';
    } else if (state.unstockedTea > 0) {
      text = `“We counted 2 bottles of Cold Tea instead of 3 (${state.unstockedTea} unstocked). Swing open West Cooler 3 and load them onto the chilled tea shelf!”`;
    } else if (!state.officeCompared) {
      text = '“Let’s compare Sue’s shelf ticket note with my receiving count on the 仕入帳 desk ledger inside Sue’s Office.”';
    } else {
      text = '“Come visit R-WASH Coin Laundry down Main Street, and keep walking toward the harbour to reach the Ferry Waiting House and moored boat at the Quay!”';
    }
  }
  $('#talk-body').textContent = text;
  syncHudVisibility();
}

// Sheet DOM Builders
function el(tag, cls, text = '') {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}

function makePillBtn(label, style, onClick) {
  const cls = style === 'blue' ? 'blue-pill' : style === 'green' ? 'green-pill' : style === 'rose' ? 'rose-pill' : 'tertiary-pill';
  const b = el('button', `apple-pill pill-34 ${cls}`, label);
  b.type = 'button';
  b.onclick = () => { sound.unlock(); onClick(); };
  return b;
}

function makeSectionCard(heading, body, buttons = []) {
  const card = el('div', 'grouped-card');
  if (heading) card.appendChild(el('div', 'grouped-card-hdr', heading));
  if (body) card.appendChild(el('div', 'grouped-card-body', body));
  if (buttons.length > 0) {
    const row = el('div', 'grouped-card-actions');
    for (const btn of buttons) row.appendChild(btn);
    card.appendChild(row);
  }
  return card;
}

function makeProductRow(itemId, badge = '') {
  const def = ITEM_CATALOG[itemId];
  if (!def) return el('div');
  const price = effectivePrice(itemId);
  const actualBadge = badge === 'STOCK' ? `Stock ${state.teaCoolerStock}` : badge;

  const row = el('div', 'product-row');
  const info = el('div', 'product-info');
  info.appendChild(el('div', 'product-name', def.name));
  info.appendChild(el('div', 'product-sub', actualBadge ? `${def.jp}  ·  ${def.brand}  ·  ${actualBadge}` : `${def.jp}  ·  ${def.brand}`));
  info.appendChild(el('div', 'product-note', def.note));
  row.appendChild(info);

  const btns = el('div', 'product-btns');
  if (inspectTemplates.has(itemId)) {
    btns.appendChild(makePillBtn('3D', 'gray', () => startInspectItem3D(itemId)));
  }
  btns.appendChild(makePillBtn(`+ ¥${price}`, 'blue', () => addToBasket(itemId)));
  row.appendChild(btns);
  return row;
}

function drawSchematicDistrictCanvas(cvs) {
  const ctx = cvs.getContext('2d');
  const w = cvs.width, h = cvs.height;
  ctx.fillStyle = '#1b1d22';
  ctx.fillRect(0, 0, w, h);

  const toPx = (wx, wz) => {
    const tx = (wx - (-92)) / (42 - (-92));
    const tz = 1 - (wz - (-22)) / (96 - (-22));
    return [10 + tx * (w - 20), 10 + tz * (h - 20)];
  };
  const block = (x0, z0, x1, z1, col) => {
    const a = toPx(x0, z0), b = toPx(x1, z1);
    const rx = Math.min(a[0], b[0]), ry = Math.min(a[1], b[1]);
    ctx.fillStyle = col;
    ctx.fillRect(rx, ry, Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
  };

  block(-92, -10, -82, 52, '#1c568a'); // Harbour Sea
  block(-82, 0, -56, 44, '#424f5c');   // Ferry Quay
  block(-56, -8, 40, -1, '#3d424d');   // Main Street
  block(-46.5, 3.4, -34.5, 15, '#c26b6b'); // R-WASH
  block(-4.5, 17, 16, 24.5, '#5c665c'); // Shop Back Lot
  block(3.8, 5.0, 12.2, 17.0, '#ebb847'); // Minato Shōten
  block(-3.5, 24.5, 2.5, 94, '#40474f'); // Rear Lane
  block(-16, 48, -4.5, 84, '#387a4d'); // Rice Paddies
  block(2.8, 48, 26, 84, '#47703d');   // Furrows

  for (const lm of LANDMARKS) {
    const [px, py] = toPx(lm.pos[0], lm.pos[2]);
    ctx.beginPath();
    ctx.arc(px, py, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = lm.col;
    ctx.fill();
  }

  // Player live dot + viewing cone!
  const [ux, uy] = toPx(playerPos.x, playerPos.z);
  const yawRad = THREE.MathUtils.degToRad(yawDeg);
  const dirX = Math.sin(yawRad), dirY = -Math.cos(yawRad); // +Z south is downward on map (tz = 1 - ...) -> wait: +Z is larger wz -> smaller tz -> smaller py? Wait: tz = 1 - (wz+22)/118, so larger wz (south) = smaller py (up)! Let's keep North (-Z) at top: tz = (wz - (-22)) / 118!
  ctx.beginPath();
  ctx.arc(ux, uy, 7, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10, 132, 255, 0.38)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(ux, uy);
  ctx.lineTo(ux + dirX * 13, uy - dirY * 13);
  ctx.strokeStyle = '#64D2FF';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ux, uy, 4.3, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
}

function renderActiveSheet() {
  const body = $('#sheet-body');
  body.innerHTML = '';

  if (activeSheetKind === 'help') {
    $('#sheet-title').textContent = 'Controls & Browser Guide';
    $('#sheet-subtitle').textContent = 'After the Rain · Three.js WebGL 2 Edition';
    body.appendChild(makeSectionCard(
      'DESKTOP (MOUSE & KEYBOARD)',
      '• W A S D or Arrow Keys — Walk through shop & coastal village (hold Shift outdoors for brisk pace)\n' +
      '• Drag Mouse (or double-click canvas for Pointer Lock) — Look around 360°\n' +
      '• Crosshair — Automatically identifies all 1,731 3D items, posters, clock, doors & landmarks\n' +
      '• Click any 3D object (or press E / F) — Pick up in 3D, open cooler doors, or talk to Sue & Elisabeth\n' +
      '• M — District Map  ·  C — Pocket Camera  ·  1 / 2 / 3 — Switch Visitor / Sue / Elisabeth',
      [
        makePillBtn('Enable Pointer Lock Look', 'blue', () => {
          closeAllModals();
          canvas.requestPointerLock?.();
        }),
      ]
    ));
    body.appendChild(makeSectionCard(
      'MOBILE & TABLET (IPHONE / IPAD SAFARI)',
      '• Bottom-Left Frosted Thumbstick — Walk smoothly indoors & outdoors\n' +
      '• Drag 1 Finger Anywhere on View — Look around\n' +
      '• Tap Any Shelf Product / Cooler Door / Character — Inspect 360° in 3D, open doors, or chat'
    ));
    return;
  }

  if (activeSheetKind === 'receipt') {
    $('#sheet-title').textContent = 'Thermal Receipt · MTR-421';
    $('#sheet-subtitle').textContent = 'みなと商店 · Paid & Saved to Register Roll';
    body.appendChild(makeSectionCard('RECEIPT PRINTED', activeReceiptText, [
      makePillBtn('Keep Receipt', 'blue', () => closeAllModals()),
    ]));
    return;
  }

  if (activeSheetKind === 'map') {
    $('#sheet-title').textContent = 'Minato District Map & Navigation';
    $('#sheet-subtitle').textContent = `Current Location: ${currentZoneLabel()} · Set a guided waypoint or fast-travel`;

    const split = el('div', 'map-split');
    const mapCard = el('div', 'map-canvas-card');
    const cvs = document.createElement('canvas');
    cvs.width = 208;
    cvs.height = 286;
    // Render schematic map with North (-Z Main Street) at top and South (+Z Rice Fields) at bottom
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#1b1d22';
    ctx.fillRect(0, 0, cvs.width, cvs.height);
    const toPx = (wx, wz) => [
      10 + ((wx + 92) / 134) * (cvs.width - 20),
      10 + ((wz + 22) / 118) * (cvs.height - 20),
    ];
    const block = (x0, z0, x1, z1, col) => {
      const a = toPx(x0, z0), b = toPx(x1, z1);
      ctx.fillStyle = col;
      ctx.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
    };
    block(-92, -10, -82, 52, '#1c568a');
    block(-82, 0, -56, 44, '#424f5c');
    block(-56, -8, 40, -1, '#3d424d');
    block(-46.5, 3.4, -34.5, 15, '#c26b6b');
    block(-4.5, 17, 16, 24.5, '#5c665c');
    block(3.8, 5.0, 12.2, 17.0, '#ebb847');
    block(-3.5, 24.5, 2.5, 94, '#40474f');
    block(-16, 48, -4.5, 84, '#387a4d');
    block(2.8, 48, 26, 84, '#47703d');
    for (const lm of LANDMARKS) {
      const [px, py] = toPx(lm.pos[0], lm.pos[2]);
      ctx.beginPath(); ctx.arc(px, py, 4.2, 0, Math.PI * 2); ctx.fillStyle = lm.col; ctx.fill();
    }
    const [ux, uy] = toPx(playerPos.x, playerPos.z);
    const yr = THREE.MathUtils.degToRad(yawDeg);
    ctx.beginPath(); ctx.arc(ux, uy, 7.5, 0, Math.PI * 2); ctx.fillStyle = 'rgba(10,132,255,0.38)'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(ux, uy); ctx.lineTo(ux + Math.sin(yr) * 14, uy + Math.cos(yr) * 14);
    ctx.strokeStyle = '#64D2FF'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.beginPath(); ctx.arc(ux, uy, 4.2, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill();

    mapCard.appendChild(cvs);
    mapCard.appendChild(el('div', 'map-legend', 'White dot & ray: You · Pins: Landmarks'));
    split.appendChild(mapCard);

    const list = el('div', 'landmark-list');
    LANDMARKS.forEach((lm, idx) => {
      const distM = Math.round(Math.hypot(playerPos.x - lm.pos[0], playerPos.z - lm.pos[2]));
      const guided = guidedLandmarkIdx === idx;
      const row = el('div', 'product-row');
      const info = el('div', 'product-info');
      const titleLine = el('div', 'product-name');
      const pin = el('span', 'dot');
      pin.style.background = lm.col;
      pin.style.marginRight = '8px';
      titleLine.appendChild(pin);
      titleLine.appendChild(document.createTextNode(`${lm.name} (${distM} m)`));
      info.appendChild(titleLine);
      info.appendChild(el('div', 'product-note', `${lm.jp} · ${lm.desc}`));
      row.appendChild(info);

      const btns = el('div', 'product-btns');
      btns.appendChild(makePillBtn(guided ? 'Guiding' : 'Guide', guided ? 'green' : 'gray', () => {
        guidedLandmarkIdx = guided ? -1 : idx;
        sound.playClick();
        if (!guided) showToast(`Guiding to ${lm.name} (${distM} m)`);
        syncToolbarUI();
        renderActiveSheet();
      }));
      btns.appendChild(makePillBtn('Go', 'blue', () => teleportToLandmark(idx)));
      row.appendChild(btns);
      list.appendChild(row);
    });
    split.appendChild(list);
    body.appendChild(split);
    return;
  }

  if (activeSheetKind === 'music') {
    $('#sheet-title').textContent = 'Music & 3D Spatial Soundscape';
    $('#sheet-subtitle').textContent = 'Mixes your own music or Apple Music with live 3D shop & harbour ambience';

    const trackStatus = sound.userTrackName
      ? `♪ ${sound.userTrackName} — ${sound.userPlaying ? 'Playing (Built-in Rhodes auto-ducked)' : 'Paused'}`
      : 'Play any song from your device right inside the shop (auto-ducks the built-in soundtrack), or run Apple Music in the background.';

    const musicBtns = [];
    if (sound.userTrackName) {
      musicBtns.push(makePillBtn(sound.userPlaying ? 'Pause Track' : 'Play Track', sound.userPlaying ? 'green' : 'blue', () => {
        sound.toggleUserAudio();
        syncToolbarUI();
        renderActiveSheet();
      }));
    }
    musicBtns.push(makePillBtn('Choose Local Song / Audio…', 'rose', () => $('#local-audio-picker').click()));
    const amLink = el('a', 'apple-pill pill-34 tertiary-pill', 'Open Apple Music Web ↗');
    amLink.href = 'https://music.apple.com/';
    amLink.target = '_blank';
    amLink.rel = 'noopener noreferrer';
    musicBtns.push(amLink);

    body.appendChild(makeSectionCard('PERSONAL MUSIC & APPLE MUSIC', trackStatus, musicBtns));

    const levels = [['Mute', 0], ['Soft', 0.45], ['Normal', 0.85], ['Rich', 1.0]];
    const lvlBtns = levels.map(([lbl, val]) => {
      const sel = Math.abs(sound.ambienceVol - val) < 0.12;
      return makePillBtn(lbl, sel ? 'blue' : 'gray', () => {
        sound.ambienceVol = val;
        sound.playClick();
        saveCheckpoint();
        renderActiveSheet();
      });
    });
    lvlBtns.push(makePillBtn(
      sound.builtInMusicOn ? 'Cozy Rhodes Soundtrack: ON' : 'Cozy Rhodes Soundtrack: OFF',
      sound.builtInMusicOn ? 'green' : 'gray',
      () => {
        sound.builtInMusicOn = !sound.builtInMusicOn;
        sound.playClick();
        saveCheckpoint();
        renderActiveSheet();
      }
    ));
    body.appendChild(makeSectionCard(
      '3D SPATIAL SHOP & HARBOUR AMBIENCE',
      'West chiller compressor hum · Live railway clock second-hand tick · Storefront door chime · Quay water & cicadas',
      lvlBtns
    ));
    return;
  }

  // Hotspot Sheet
  const sp = HOTSPOTS[activeSpotId];
  if (!sp) return;
  $('#sheet-title').textContent = sp.title;
  $('#sheet-subtitle').textContent = `${sp.sub}  ·  Wallet ¥${state.yen.toLocaleString()}  ·  Bag ${basketItemCount()}`;

  if (sp.bay >= 0) {
    const b = sp.bay;
    const open = coolerOpen[b];
    const dBtns = [
      makePillBtn(open ? 'Close Glass Door' : 'Open Glass Door', open ? 'gray' : 'blue', () => {
        coolerOpen[b] = !coolerOpen[b];
        sound.playClick();
        renderActiveSheet();
      }),
    ];
    if (b === 2 && state.unstockedTea > 0) {
      dBtns.push(makePillBtn(`Restock Cold Tea (+1/${state.unstockedTea})`, 'green', () => {
        if (!coolerOpen[2]) {
          showToast('Open Cooler Door 3 first!');
          return;
        }
        state.unstockedTea--;
        state.teaCoolerStock++;
        sound.playClunk();
        showToast(`Restocked Cold Tea into Cooler 3 (Stock: ${state.teaCoolerStock})`);
        saveCheckpoint();
        renderActiveSheet();
      }));
    }
    body.appendChild(makeSectionCard(
      open ? `COOLER DOOR ${b + 1} · OPEN (74°)` : `COOLER DOOR ${b + 1} · CLOSED`,
      open ? 'Chilled shelf open — inspect any drink or meal in 3D or add it to your bag.' : 'Swing the glass door open to reach the chilled shelves.',
      dBtns
    ));
  }

  if (sp.id === 'gondola_tickets') {
    const tBtns = [];
    if (state.leadMode !== 1) {
      tBtns.push(makePillBtn('Switch to Sue (146 cm)', 'blue', () => cycleLeadMode(1)));
    } else {
      tBtns.push(makePillBtn(state.ticketChecked ? '✓ Ticket Verified' : 'Verify Tea Ticket', state.ticketChecked ? 'green' : 'blue', () => {
        state.ticketChecked = true;
        if (state.receivingChecked) state.officeCompared = false;
        showToast(`Sue logged shelf ticket check (Cold Tea ¥${state.teaPriceYen})`);
        saveCheckpoint();
        renderActiveSheet();
      }));
      tBtns.push(makePillBtn('Tea −¥10', 'gray', () => { state.teaPriceYen = Math.max(80, state.teaPriceYen - 10); saveCheckpoint(); renderActiveSheet(); }));
      tBtns.push(makePillBtn('Tea +¥10', 'gray', () => { state.teaPriceYen = Math.min(300, state.teaPriceYen + 10); saveCheckpoint(); renderActiveSheet(); }));
    }
    body.appendChild(makeSectionCard(
      `SHOPKEEPER TICKET RAIL · Cold Tea ¥${state.teaPriceYen} · Senbei ¥${state.crackersPriceYen}`,
      state.ticketChecked
        ? '✓ Sue verified the Cold Tea shelf ticket & opening stock figure (logged for the office ledger).'
        : 'Check the clip-in PVC price rail as Sue to log the shelf ticket clue for the Short Tea Delivery mystery.',
      tBtns
    ));
  } else if (sp.id === 'hp30_pot') {
    const steepable = basket.find((b) => b.item.steep && !b.steeped);
    const pBtns = steepable
      ? [makePillBtn(`Steep ${steepable.item.name} (98°C)`, 'blue', () => {
          steepable.steeped = true;
          showToast(`Steeped ${steepable.item.name} — fragrant steam rises!`);
          renderActiveSheet();
        })]
      : [makePillBtn('Take & Steep Cup Noodles · ¥150', 'blue', () => addToBasket('noodles', false, true))];
    body.appendChild(makeSectionCard(
      'HOSHIMARU HP-30 HOT-WATER DISPENSER (98°C)',
      'Pour boiling water into any Cup Noodles, Kitsune Udon, or Miso Soup in your bag — or grab a fresh cup and steep it right here.',
      pBtns
    ));
    body.appendChild(makeProductRow('udon', 'Printed Lid'));
  } else if (sp.id === 'mag_rack') {
    const idx = ((state.lastPaperRead % TOWN_PAPERS.length) + TOWN_PAPERS.length) % TOWN_PAPERS.length;
    const issue = TOWN_PAPERS[idx];
    body.appendChild(makeSectionCard(
      `${issue.headline} (Edition ${idx + 1}/${TOWN_PAPERS.length})`,
      `${issue.story}\n\n${issue.comic}\n\n${issue.classified}`,
      [
        makePillBtn('‹ Prev Edition', 'gray', () => { state.lastPaperRead = (idx + TOWN_PAPERS.length - 1) % TOWN_PAPERS.length; saveCheckpoint(); renderActiveSheet(); }),
        makePillBtn('Next Edition ›', 'blue', () => { state.lastPaperRead = (idx + 1) % TOWN_PAPERS.length; saveCheckpoint(); renderActiveSheet(); }),
      ]
    ));
    body.appendChild(makeProductRow('manga'));
  } else if (sp.id === 'register') {
    const total = basketTotalYen();
    const rBtns = [];
    const warmable = basket.find((b) => b.item.warm && !b.warmed);
    if (warmable) {
      rBtns.push(makePillBtn(`Warm ${warmable.item.name}`, 'green', () => {
        warmable.warmed = true;
        showToast(`Sue warmed your ${warmable.item.name} at the counter!`);
        renderActiveSheet();
      }));
    }
    if (state.yen < 500) {
      rBtns.push(makePillBtn('Withdraw +¥1,000', 'gray', () => {
        state.yen += 1000;
        saveCheckpoint();
        showToast('Withdrew ¥1,000 change');
        syncToolbarUI();
        renderActiveSheet();
      }));
    }
    body.appendChild(makeSectionCard(
      `REGISTER MTR-421 · Bag Total ¥${total.toLocaleString()} · Till ¥${state.tillYen.toLocaleString()}`,
      `Wallet: ¥${state.yen.toLocaleString()}  ·  Receipts Printed: ${state.receiptCount}`,
      rBtns
    ));

    if (basket.length === 0) {
      body.appendChild(makeSectionCard(
        'SHOPPING BAG IS EMPTY',
        'Point your crosshair at any product on the shelves to inspect it in 3D or add it to your bag — or quick-add a chilled green tea below:',
        [makePillBtn(`Quick-Add Cold Green Tea · ¥${state.teaPriceYen}`, 'blue', () => addToBasket('tea'))]
      ));
    } else {
      basket.forEach((b, bi) => {
        const row = el('div', 'product-row');
        const st = b.warmed ? ' [Warmed]' : (b.steeped ? ' [Hot 98°C]' : '');
        row.appendChild(el('div', 'product-name', `${b.qty}× ${b.item.name}${st}  —  ¥${effectivePrice(b.item.id) * b.qty}`));
        row.appendChild(makePillBtn('Remove', 'gray', () => {
          if (b.item.id === 'tea') state.teaCoolerStock += b.qty;
          basket.splice(bi, 1);
          sound.playClick();
          syncToolbarUI();
          renderActiveSheet();
        }));
        body.appendChild(row);
      });
      body.appendChild(makePillBtn(`Checkout & Print Receipt · ¥${total.toLocaleString()}`, 'blue', () => {
        if (total > state.yen) {
          showToast('Not enough yen — tap Withdraw +¥1,000 above!');
          return;
        }
        state.yen -= total;
        state.tillYen += total;
        state.receiptCount++;
        const lines = [
          'みなと商店  ·  MINATO SHŌTEN',
          `REGISTER MTR-421   ·   領収書 #${String(state.receiptCount).padStart(3, '0')}`,
          '--------------------------------------',
          ...basket.map((b) => `${b.qty}x ${b.item.name}${b.warmed ? ' (温)' : b.steeped ? ' (湯)' : ''}   ¥${effectivePrice(b.item.id) * b.qty}`),
          '--------------------------------------',
          `TOTAL PAID: ¥${total.toLocaleString()}   (Wallet: ¥${state.yen.toLocaleString()})`,
          'Thank you for visiting after the rain.',
        ];
        basket.length = 0;
        activeReceiptText = lines.join('\n');
        sound.playDoorChime();
        saveCheckpoint();
        openSheet('receipt');
      }));
    }
  } else if (sp.id === 'receiving') {
    if (!state.receivingChecked) {
      const btn = state.leadMode !== 2
        ? makePillBtn('Switch to Elisabeth (165 cm)', 'blue', () => cycleLeadMode(2))
        : makePillBtn('Count Carton Against Docket', 'blue', () => {
            state.receivingChecked = true;
            state.unstockedTea = 2;
            showToast('Clue found: Docket says 3 Cold Tea, carton only has 2!');
            saveCheckpoint();
            renderActiveSheet();
          });
      body.appendChild(makeSectionCard(
        'SAKURA TRADING DELIVERY DOCKET (仕入伝票)',
        'An unsealed kraft delivery carton sits beside the stockroom step-stool. Elisabeth counts the bottles against Sakura Trading’s morning paper docket.',
        [btn]
      ));
    } else {
      body.appendChild(makeSectionCard(
        '✓ DELIVERY COUNTED BY ELISABETH',
        `Docket expected 3 bottles of Cold Green Tea, but only 2 were inside (1 bottle short!).\nUnstocked bottles in hand: ${state.unstockedTea} — load them into West Cooler 3, then compare notes in Sue’s Office.`
      ));
    }
  } else if (sp.id === 'office_desk') {
    body.appendChild(makeSectionCard(
      'FRAMED PORTRAITS OF ELISABETH (“HORIZON” & “WHO, ME?”)',
      'Two walnut glazed frames hang above the office desk: on the left, Elisabeth looking out toward the coastal horizon; on the right, Elisabeth turning back mid-laugh under the warm enamel pendant.'
    ));
    const c1 = state.ticketChecked ? '✓  Sue verified Cold Tea shelf ticket & stock rail' : '○  Sue: Check Cold Tea shelf ticket rail (Central Gondola)';
    const c2 = state.receivingChecked ? '✓  Elisabeth counted Receiving carton (Expected 3, Counted 2 — 1 short)' : '○  Elisabeth: Count delivery carton in Stockroom Receiving';
    const c3 = state.officeCompared ? '✓  Both notes compared in the 仕入帳 Office Ledger' : '○  Compare both clues in the 仕入帳 Office Ledger';
    const lBtns = [];
    if (state.ticketChecked && state.receivingChecked && !state.officeCompared) {
      lBtns.push(makePillBtn('Compare Notes in 仕入帳 Ledger', 'blue', () => {
        state.officeCompared = true;
        showToast('Ledger compared: 1 Cold Tea bottle missing from morning delivery!');
        saveCheckpoint();
        renderActiveSheet();
      }));
    } else if (state.officeCompared) {
      if (!state.storyChoice) {
        lBtns.push(makePillBtn('Investigate at Quay Now', 'blue', () => {
          state.storyChoice = 'investigate_now'; saveCheckpoint();
          showToast('Saved choice: Investigate the short delivery at the quay!');
          renderActiveSheet();
        }));
        lBtns.push(makePillBtn('Finish Afternoon Shift First', 'gray', () => {
          state.storyChoice = 'finish_shift_first'; saveCheckpoint();
          showToast('Saved choice: Finish the afternoon shop shift first.');
          renderActiveSheet();
        }));
      } else {
        lBtns.push(makePillBtn('Reconsider Choice', 'gray', () => {
          state.storyChoice = ''; saveCheckpoint(); renderActiveSheet();
        }));
      }
    }
    body.appendChild(makeSectionCard('仕入帳 OFFICE STOCK LEDGER · SHORT TEA DELIVERY', `${c1}\n${c2}\n${c3}`, lBtns));
  } else if (sp.id === 'quay_delivery_board') {
    const checked=state.quayDeliveryChecked;
    const note=state.officeCompared
      ? 'The paper agrees with Sue’s shop ledger: three bottles were expected; Elisabeth counted two. The missing bottle is still unaccounted for.'
      : 'The boat unloaded three cases before the shower. The shop line says three tea bottles; compare that against the stockroom count when you are ready.';
    const buttons=checked?[]:state.leadMode!==1
      ?[makePillBtn('Play as Sue', 'blue', ()=>cycleLeadMode(1))]
      :[makePillBtn('Log the delivery as Sue','blue',()=>{
        state.quayDeliveryChecked=true;saveCheckpoint();renderActiveSheet();
        if(coastWalkStep>=0&&WALK[coastWalkStep]?.trigger==='delivery')coastWalkStep++;
        showToast('Sue logged the freight-board note');
      })];
    body.appendChild(makeSectionCard(checked?'✓ DELIVERY NOTE LOGGED':'MORNING FREIGHT · MINATO QUAY',note,buttons));
    if(checked&&coastWalkStep>=0&&WALK[coastWalkStep]?.trigger==='delivery')coastWalkStep++;
  } else if (sp.id === 'quay_workshop_board') {
    const checked=state.quayRepairChecked;
    const buttons=checked?[]:state.leadMode!==2
      ?[makePillBtn('Play as Elisabeth', 'blue', ()=>cycleLeadMode(2))]
      :[makePillBtn('Leave R-WASH’s repair note','blue',()=>{
        state.quayRepairChecked=true;saveCheckpoint();renderActiveSheet();
        coastWalkStep=-1;$('#walk-active').hidden=true;
        showToast('Elisabeth left the repair note. Harbour walk complete.',4200);
      })];
    body.appendChild(makeSectionCard(checked?'✓ ELISABETH’S NOTE POSTED':'REPAIR BOARD · OUTSIDE THE WORKSHOP',
      'The laundry’s timer is sticking after the rain. Elisabeth can leave a note for Chin and Tetsuo to check it on their next round.',buttons));
    if(checked&&coastWalkStep>=0&&WALK[coastWalkStep]?.trigger==='repair'){coastWalkStep=-1;$('#walk-active').hidden=true;}
  } else if (sp.id === 'backlot_crates') {
    body.appendChild(makeSectionCard(
      'BACK RECEIVING YARD & BOTTLE CRATES',
      'Returnable blue and yellow bottle crates are stacked on cedar pallets behind the stockroom dock. Follow the 4.2 m lane south past the Fukugi trees to reach the Rear Rice Fields and Aota houses.'
    ));
  } else if (sp.id === 'aota_mirror') {
    body.appendChild(makeSectionCard(
      'AOTA TURN · CONVEX MIRROR & SIGNPOST (←青田 / ↑小山)',
      'Clear hill water runs along the concrete irrigation channel beside the flooded rice paddies, while rows of coastal brassicas lead toward the kawara-roofed Aota farmhouses.',
      [makePillBtn('Guide Back to Minato Shop', 'blue', () => {
        guidedLandmarkIdx = 0;
        closeAllModals();
        showToast('Guiding back to Minato Shōten');
      })]
    ));
  } else if (sp.id === 'rwash_front') {
    body.appendChild(makeSectionCard(
      'ELISABETH’S R-WASH COIN LAUNDRY',
      'Warm soapy steam drifts through the cedar joinery. Elisabeth keeps spare cartons of Suzukaze laundry powder here for ferry crews — keep walking toward the harbour to step onto the Minato Ferry Quay!'
    ));
  }

  if (sp.items) {
    for (const [iid, bdg] of sp.items) {
      body.appendChild(makeProductRow(iid, bdg || ''));
    }
  }
}

// ============================================================================
// Crosshair Raycast, Readout Formatting & Action Bar Binding
// ============================================================================
let primaryActionFn = null;
let secondaryActionFn = null;
let tertiaryActionFn = null;

function formatLookReadout(lt, dist) {
  let sub = lt.subtitle || '';
  if (lt.isLiveClock) {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    sub = `${hh}:${mm}:${ss}  ·  Showa Quartz Wall Clock`;
  } else if (lt.isCoolerDoor && lt.coolerBay >= 0) {
    sub = `${lt.subtitle}  ·  ${coolerOpen[lt.coolerBay] ? 'Open 74°' : 'Closed'}`;
  } else if (lt.isStorefrontDoor) {
    sub = `${lt.subtitle}  ·  ${frontDoorsOpen ? 'Open' : 'Closed'}`;
  } else if (lt.itemId && ITEM_CATALOG[lt.itemId]) {
    const price = effectivePrice(lt.itemId);
    sub = sub ? `${sub}\u00A0·\u00A0¥${price}` : `¥${price}`;
  } else if (lt.companionIndex > 0) {
    sub = `${sub}\u00A0·\u00A0${dist.toFixed(1)}\u00A0m`;
  }
  return [lt.title, sub];
}

function updateCrosshairAndActionBar() {
  if (isModalOpen() || isInspecting3D() || pocketCamOpen) {
    return;
  }

  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  // Convert Three.js camera origin (-wx, wy, wz) & forward (fx, fy, fz) -> Unity-equivalent (wx, wy, wz) & (-fx, fy, fz)
  const ox = -camera.position.x, oy = camera.position.y, oz = camera.position.z;
  const dx = -fwd.x, dy = fwd.y, dz = fwd.z;

  currentLookHit = physics.raycastLook(ox, oy, oz, dx, dy, dz, 32.0, coolerOpen, state.leadMode);

  const ret = $('#reticle');
  const pill = $('#look-pill');
  const bar = $('#action-bar');
  const btn1 = $('#act-primary'), btn2 = $('#act-secondary'), btn3 = $('#act-tertiary');

  primaryActionFn = secondaryActionFn = tertiaryActionFn = null;

  if (!currentLookHit) {
    ret.classList.remove('focused');
    pill.classList.remove('visible');
    bar.classList.remove('visible');
    return;
  }

  const { target: lt, distance: dist } = currentLookHit;
  ret.classList.add('focused');
  const [title, sub] = formatLookReadout(lt, dist);
  $('#look-title').textContent = title;
  $('#look-sub').textContent = sub;
  pill.classList.add('visible');

  const maxReach = ['rwash_front', 'aota_mirror', 'quay_vending', 'backlot_crates'].includes(lt.hotspotId) ? 5.8 : 3.9;
  if (dist > maxReach) {
    bar.classList.remove('visible');
    return;
  }

  if (lt.companionIndex === 1) {
    primaryActionFn = () => openCompanionTalk(thuanNpc);
    btn1.textContent = 'Talk to Sue';
    btn2.hidden = true; btn3.hidden = true;
  } else if (lt.companionIndex === 2) {
    primaryActionFn = () => openCompanionTalk(rutaNpc);
    btn1.textContent = 'Talk to Elisabeth';
    btn2.hidden = true; btn3.hidden = true;
  } else if (lt.isCoolerDoor && lt.coolerBay >= 0) {
    const b = lt.coolerBay;
    primaryActionFn = () => {
      coolerOpen[b] = !coolerOpen[b];
      sound.playClick();
      showToast(coolerOpen[b] ? `Swung Cooler ${b + 1} door open` : `Closed Cooler ${b + 1} door`);
    };
    btn1.textContent = coolerOpen[b] ? `Close Cooler ${b + 1}` : `Open Cooler ${b + 1}`;
    secondaryActionFn = () => openHotspot(`cooler_${b}`);
    btn2.textContent = `Browse Cooler ${b + 1}`;
    btn2.hidden = false;
    btn3.hidden = true;
  } else if (lt.itemId && ITEM_CATALOG[lt.itemId]) {
    const iid = lt.itemId;
    const price = effectivePrice(iid);
    if (inspectTemplates.has(iid)) {
      primaryActionFn = () => startInspectItem3D(iid);
      btn1.textContent = 'Inspect in 3D';
      secondaryActionFn = () => addToBasket(iid);
      btn2.textContent = `Add · ¥${price}`;
      btn2.hidden = false;
      if (lt.hotspotId && HOTSPOTS[lt.hotspotId]) {
        tertiaryActionFn = () => openHotspot(lt.hotspotId);
        btn3.textContent = HOTSPOTS[lt.hotspotId].verb;
        btn3.hidden = false;
      } else {
        btn3.hidden = true;
      }
    } else {
      primaryActionFn = () => addToBasket(iid);
      btn1.textContent = `Add to Bag · ¥${price}`;
      btn2.hidden = true; btn3.hidden = true;
    }
  } else if (lt.hotspotId) {
    primaryActionFn = () => openHotspot(lt.hotspotId);
    btn1.textContent = lt.actionLabel || HOTSPOTS[lt.hotspotId]?.verb || 'Inspect';
    btn2.hidden = true; btn3.hidden = true;
  }

  if (primaryActionFn) bar.classList.add('visible');
  else bar.classList.remove('visible');
}

function handleWorldTapAtScreen(clientX, clientY) {
  if (isModalOpen() || isInspecting3D() || pocketCamOpen) return;
  const ndcX = (clientX / Math.max(1, window.innerWidth)) * 2 - 1;
  const ndcY = -(clientY / Math.max(1, window.innerHeight)) * 2 + 1;
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
  const o = raycaster.ray.origin;
  const d = raycaster.ray.direction;
  const hit = physics.raycastLook(-o.x, o.y, o.z, -d.x, d.y, d.z, 5.4, coolerOpen, state.leadMode);
  if (!hit) return;

  const { target: lt, distance: dist } = hit;
  if (lt.companionIndex === 1 && dist <= 3.9) { openCompanionTalk(thuanNpc); return; }
  if (lt.companionIndex === 2 && dist <= 3.9) { openCompanionTalk(rutaNpc); return; }
  if (lt.isCoolerDoor && lt.coolerBay >= 0 && dist <= 4.0) {
    coolerOpen[lt.coolerBay] = !coolerOpen[lt.coolerBay];
    sound.playClick();
    showToast(coolerOpen[lt.coolerBay] ? `Swung Cooler ${lt.coolerBay + 1} door open` : `Closed Cooler ${lt.coolerBay + 1} door`);
    return;
  }
  if (lt.itemId && inspectTemplates.has(lt.itemId) && dist <= 4.1) {
    startInspectItem3D(lt.itemId);
    return;
  }
  if (lt.hotspotId) openHotspot(lt.hotspotId);
}

// ============================================================================
// Pocket Camera & Downloadable PNG Album
// ============================================================================
function togglePocketCamera(force = null) {
  pocketCamOpen = force !== null ? force : !pocketCamOpen;
  pocketAlbumOpen = false;
  sound.playClick(1.05);
  if (pocketCamOpen) {
    if (document.pointerLockElement) document.exitPointerLock();
    stopInspectItem3D(true);
    closeAllModals();
  } else {
    pocketFreeze = false;
    camera.fov = 67;
    camera.updateProjectionMatrix();
  }
  syncCameraOverlay();
  syncHudVisibility();
}

function syncCameraOverlay() {
  if (!pocketCamOpen) return;
  camera.fov = LENS_FOV[pocketLensIdx];
  camera.updateProjectionMatrix();
  $('#cam-badge-lbl').textContent = `CAMERA · ${LENS_MM[pocketLensIdx]}mm · ${LOOK_NAMES[pocketLookIdx]}`;
  $('#btn-cam-freeze').textContent = pocketFreeze ? 'Resume' : 'Freeze';
  $('#btn-cam-album').textContent = `Photos (${albumEntries.length})`;
  $('#cam-grid').hidden = !pocketGrid || pocketAlbumOpen;
  $('#cam-bottom-bar').hidden = pocketAlbumOpen;
  $('#btn-cam-shutter').hidden = pocketAlbumOpen;
  $('#cam-album-card').hidden = !pocketAlbumOpen;

  const tint = $('#cam-tint');
  tint.style.background = pocketLookIdx === 1 ? 'rgba(138, 92, 36, 0.20)'
                        : pocketLookIdx === 2 ? 'rgba(12, 15, 18, 0.24)'
                        : pocketLookIdx === 3 ? 'rgba(18, 66, 132, 0.26)'
                        : 'transparent';

  document.querySelectorAll('#cam-lenses button').forEach((b, i) => {
    b.className = `apple-pill pill-34 ${i === pocketLensIdx ? 'blue-pill' : 'tertiary-pill'}`;
  });
  document.querySelectorAll('#cam-looks button').forEach((b, i) => {
    b.className = `apple-pill pill-34 ${i === pocketLookIdx ? 'blue-pill' : 'tertiary-pill'}`;
  });

  if (pocketAlbumOpen) {
    $('#album-hdr').textContent = `Saved Photos (${albumEntries.length})`;
    const img = $('#album-img');
    const empty = $('#album-empty');
    const dl = $('#btn-album-download');
    if (albumEntries.length === 0) {
      img.hidden = true;
      dl.hidden = true;
      empty.hidden = false;
      $('#album-photo-title').textContent = '';
      $('#album-photo-meta').textContent = '';
    } else {
      selectedAlbumIdx = Math.max(0, Math.min(albumEntries.length - 1, selectedAlbumIdx));
      const cur = albumEntries[selectedAlbumIdx];
      img.src = cur.dataUrl;
      img.hidden = false;
      empty.hidden = true;
      dl.href = cur.dataUrl;
      dl.download = `AfterTheRain-${selectedAlbumIdx + 1}.png`;
      dl.hidden = false;
      $('#album-photo-title').textContent = cur.title;
      $('#album-photo-meta').textContent = cur.meta;
    }
  }
}

function capturePocketPhoto() {
  if(coastalVisit)coastalVisit.tick(dt,camera,duskMode);
  syncCoastWalk();
  updateInteriorFill(playerPos.x, playerPos.z, duskMode);
  renderer.render(scene, camera);

  const w = canvas.width, h = canvas.height;
  const off = document.createElement('canvas');
  off.width = w; off.height = h;
  const ctx = off.getContext('2d');
  if (pocketLookIdx === 1) ctx.filter = 'sepia(0.75) contrast(1.05)';
  else if (pocketLookIdx === 2) ctx.filter = 'grayscale(1) contrast(1.14)';
  else if (pocketLookIdx === 3) ctx.filter = 'grayscale(1) sepia(0.8) hue-rotate(175deg) saturate(1.8)';
  ctx.drawImage(canvas, 0, 0, w, h);

  const dataUrl = off.toDataURL('image/png');
  const now = new Date();
  const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const entry = {
    dataUrl,
    title: `${currentZoneLabel()} · ${LENS_MM[pocketLensIdx]}mm`,
    meta: `${LOOK_NAMES[pocketLookIdx]} · ${duskMode ? 'Evening' : 'After Rain'} · ${hm}`,
  };
  albumEntries.unshift(entry);
  if (albumEntries.length > 8) albumEntries.length = 8;
  selectedAlbumIdx = 0;
  saveAlbum();

  sound.playClick(1.18);
  const fl = $('#cam-flash');
  fl.style.opacity = '0.88';
  setTimeout(() => { fl.style.opacity = '0'; }, 120);
  showToast(`Saved photo to Photos (${albumEntries.length})`);
  syncCameraOverlay();
}

// ============================================================================
// Dual Input System: Keyboard + Mouse Drag / PointerLock + Mobile Touch Stick
// ============================================================================
const keys = new Set();
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  sound.unlock();
  if (e.code === 'KeyM') {
    if (activeSheetKind === 'map') closeAllModals();
    else openSheet('map');
  } else if (e.code === 'KeyC') {
    togglePocketCamera();
  } else if (e.code === 'KeyT') {
    sound.playClick();
    applyLightingMood(!duskMode);
  } else if (e.code === 'KeyB') {
    openHotspot('register');
  } else if (e.code === 'Digit1') {
    cycleLeadMode(0);
  } else if (e.code === 'Digit2') {
    cycleLeadMode(1);
  } else if (e.code === 'Digit3') {
    cycleLeadMode(2);
  } else if ((e.code === 'KeyE' || e.code === 'Enter') && !isModalOpen() && !isInspecting3D() && primaryActionFn) {
    primaryActionFn();
  } else if (e.code === 'KeyF' && !isModalOpen() && !isInspecting3D() && currentLookHit?.target?.itemId) {
    startInspectItem3D(currentLookHit.target.itemId);
  } else if (e.code === 'KeyR') {
    teleportToLandmark(0);
  } else if (e.code === 'Escape') {
    if (isInspecting3D()) stopInspectItem3D();
    else if (isModalOpen()) closeAllModals();
    else if (pocketCamOpen) togglePocketCamera(false);
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

// Virtual Thumbstick (shown automatically on touch/mobile viewports; revealed on hybrid touch laptops on first touch)
window.addEventListener('touchstart', () => document.body.classList.add('has-touch'), { once: true, passive: true });
let stickVector = { x: 0, y: 0 };
let stickPointerId = null;
const stickEl = $('#thumbstick');
const knobEl = $('#thumbstick-knob');

stickEl.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  sound.unlock();
  stickPointerId = e.pointerId;
  stickEl.setPointerCapture(e.pointerId);
  stickEl.classList.add('active');
  updateStickFromEvent(e);
});
stickEl.addEventListener('pointermove', (e) => {
  if (e.pointerId !== stickPointerId) return;
  updateStickFromEvent(e);
});
const releaseStick = (e) => {
  if (e.pointerId !== stickPointerId) return;
  stickPointerId = null;
  stickVector.x = 0;
  stickVector.y = 0;
  knobEl.style.transform = 'translate(0px, 0px)';
  stickEl.classList.remove('active');
};
stickEl.addEventListener('pointerup', releaseStick);
stickEl.addEventListener('pointercancel', releaseStick);

function updateStickFromEvent(e) {
  const rect = stickEl.getBoundingClientRect();
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;
  const maxR = rect.width * 0.36;
  let dx = (e.clientX - cx) / maxR;
  let dy = (e.clientY - cy) / maxR;
  const mag = Math.hypot(dx, dy);
  if (mag > 1) { dx /= mag; dy /= mag; }
  stickVector.x = dx;
  stickVector.y = -dy; // up is forward (+y)
  knobEl.style.transform = `translate(${dx * maxR}px, ${dy * maxR}px)`;
}

// Canvas Look / Tap / 3D Studio Rotation & Pinch Zoom
const activePointers = new Map();
let lookPointerId = null;
let lookStart = { x: 0, y: 0, t: 0, moved: false };
let prevPinchDist = -1;

canvas.addEventListener('dblclick', () => {
  if (!isModalOpen() && !isInspecting3D() && !pocketCamOpen) {
    canvas.requestPointerLock?.();
  }
});

document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas && !isModalOpen() && !isInspecting3D()) {
    yawDeg = ((yawDeg + e.movementX * 0.15 + 180) % 360 + 360) % 360 - 180;
    pitchDeg = Math.max(-74, Math.min(74, pitchDeg - e.movementY * 0.15));
  }
});

canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  canvas.setPointerCapture(e.pointerId);
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (activePointers.size === 1 && lookPointerId === null) {
    lookPointerId = e.pointerId;
    lookStart = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
  }
});

canvas.addEventListener('pointermove', (e) => {
  const prev = activePointers.get(e.pointerId);
  if (!prev) return;
  const dx = e.clientX - prev.x;
  const dy = e.clientY - prev.y;
  prev.x = e.clientX;
  prev.y = e.clientY;

  if (isInspecting3D()) {
    if (activePointers.size >= 2) {
      const pts = [...activePointers.values()];
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (prevPinchDist > 0) {
        inspectDist = Math.max(0.19, Math.min(0.58, inspectDist - (d - prevPinchDist) * 0.0012));
      }
      prevPinchDist = d;
      inspectAutoSpin = 0;
    } else {
      inspectYaw = (inspectYaw + dx * 0.48) % 360;
      inspectPitch = Math.max(-80, Math.min(80, inspectPitch + dy * 0.42));
      inspectAutoSpin = 0;
    }
    return;
  }

  if (e.pointerId === lookPointerId && document.pointerLockElement !== canvas) {
    if (Math.hypot(e.clientX - lookStart.x, e.clientY - lookStart.y) > 9) {
      lookStart.moved = true;
    }
    if (lookStart.moved && !isModalOpen()) {
      yawDeg = ((yawDeg + dx * 0.22 + 180) % 360 + 360) % 360 - 180;
      pitchDeg = Math.max(-74, Math.min(74, pitchDeg - dy * 0.20));
    }
  }
});

const endCanvasPointer = (e) => {
  activePointers.delete(e.pointerId);
  if (activePointers.size < 2) prevPinchDist = -1;
  if (e.pointerId === lookPointerId) {
    if (!lookStart.moved && (performance.now() - lookStart.t) < 320 && !isInspecting3D() && !isModalOpen()) {
      if (document.pointerLockElement === canvas && primaryActionFn) primaryActionFn();
      else handleWorldTapAtScreen(e.clientX, e.clientY);
    }
    lookPointerId = null;
  }
};
canvas.addEventListener('pointerup', endCanvasPointer);
canvas.addEventListener('pointercancel', endCanvasPointer);

canvas.addEventListener('wheel', (e) => {
  if (isInspecting3D()) {
    e.preventDefault();
    inspectDist = Math.max(0.19, Math.min(0.58, inspectDist + e.deltaY * 0.00045));
  }
}, { passive: false });

// ============================================================================
// Wire UI Buttons
// ============================================================================
$('#btn-location').onclick = () => { sound.unlock(); sound.playClick(); activeSheetKind === 'map' ? closeAllModals() : openSheet('map'); };
$('#btn-map').onclick      = () => { sound.unlock(); sound.playClick(); activeSheetKind === 'map' ? closeAllModals() : openSheet('map'); };
$('#btn-music').onclick    = () => { sound.unlock(); sound.playClick(); activeSheetKind === 'music' ? closeAllModals() : openSheet('music'); };
$('#btn-bag').onclick      = () => { sound.unlock(); openHotspot('register'); };
$('#btn-lead').onclick     = () => { sound.unlock(); cycleLeadMode(); };
$('#btn-camera').onclick   = () => { sound.unlock(); togglePocketCamera(); };
$('#btn-mood').onclick     = () => { sound.unlock(); sound.playClick(); applyLightingMood(!duskMode); };
$('#btn-help').onclick     = () => { sound.unlock(); sound.playClick(); activeSheetKind === 'help' ? closeAllModals() : openSheet('help'); };

$('#modal-scrim').onclick     = () => { sound.playClick(0.95); closeAllModals(); };
$('#btn-sheet-close').onclick = () => { sound.playClick(0.95); closeAllModals(); };

$('#act-primary').onclick   = () => { sound.unlock(); primaryActionFn?.(); };
$('#act-secondary').onclick = () => { sound.unlock(); secondaryActionFn?.(); };
$('#act-tertiary').onclick  = () => { sound.unlock(); tertiaryActionFn?.(); };

$('#btn-held-3d').onclick   = () => startInspectItem3D(state.heldItemId);
$('#btn-held-bag').onclick  = () => { const id = state.heldItemId; dropHeldItem(true); addToBasket(id); };
$('#btn-held-drop').onclick = () => dropHeldItem();

$('#btn-zoom-in').onclick      = () => { inspectDist = Math.max(0.19, inspectDist - 0.045); };
$('#btn-zoom-out').onclick     = () => { inspectDist = Math.min(0.58, inspectDist + 0.045); };
$('#btn-zoom-reset').onclick   = () => { inspectYaw = 20; inspectPitch = 18; inspectDist = 0.40; inspectAutoSpin = 1; };
$('#btn-studio-bag').onclick   = () => { const id = inspectingItemId; stopInspectItem3D(true); addToBasket(id); };
$('#btn-studio-carry').onclick = () => { const id = inspectingItemId; stopInspectItem3D(true); equipItemInHand(id); };
$('#btn-studio-close').onclick = () => stopInspectItem3D();

$('#btn-talk-playas').onclick = () => {
  if (!activeTalkNpc) return;
  const targetMode = activeTalkNpc.key === 'thuan' ? 1 : 2;
  closeAllModals();
  cycleLeadMode(targetMode);
};
$('#btn-talk-close').onclick = () => { sound.playClick(0.95); closeAllModals(); };

$('#btn-cam-freeze').onclick  = () => { pocketFreeze = !pocketFreeze; sound.playClick(); syncCameraOverlay(); };
$('#btn-cam-grid').onclick    = () => { pocketGrid = !pocketGrid; sound.playClick(); syncCameraOverlay(); };
$('#btn-cam-album').onclick   = () => { pocketAlbumOpen = !pocketAlbumOpen; sound.playClick(); syncCameraOverlay(); };
$('#btn-album-close').onclick = () => { pocketAlbumOpen = false; sound.playClick(); syncCameraOverlay(); };
$('#btn-cam-exit').onclick    = () => togglePocketCamera(false);
$('#btn-cam-shutter').onclick = () => capturePocketPhoto();
$('#btn-album-prev').onclick  = () => { if (albumEntries.length) { selectedAlbumIdx = (selectedAlbumIdx + albumEntries.length - 1) % albumEntries.length; sound.playClick(); syncCameraOverlay(); } };
$('#btn-album-next').onclick  = () => { if (albumEntries.length) { selectedAlbumIdx = (selectedAlbumIdx + 1) % albumEntries.length; sound.playClick(); syncCameraOverlay(); } };

document.querySelectorAll('#cam-lenses button').forEach((b) => {
  b.onclick = () => { pocketLensIdx = Number(b.dataset.lens); sound.playClick(); syncCameraOverlay(); };
});
document.querySelectorAll('#cam-looks button').forEach((b) => {
  b.onclick = () => { pocketLookIdx = Number(b.dataset.look); sound.playClick(); syncCameraOverlay(); };
});

$('#local-audio-picker').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (file) {
    sound.loadUserAudioFile(file);
    showToast(`Playing ${file.name}`);
    setTimeout(() => { syncToolbarUI(); if (activeSheetKind === 'music') renderActiveSheet(); }, 180);
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
});

// ============================================================================
// Main 60 FPS Simulation & Render Loop
// ============================================================================
function tickCompanion(npc, dt) {
  if (!npc.root || !npc.root.visible) return;
  let target = npc.route[npc.nextIdx];
  let dx = target[0] - npc.pos.x;
  let dz = target[1] - npc.pos.z;
  let distSq = dx * dx + dz * dz;

  let distance=0;
  let walking = npc.remaining <= 0 && activeTalkNpc !== npc;
  if (!walking && activeTalkNpc !== npc) npc.remaining = Math.max(0, npc.remaining - dt);

  if (walking && distSq <= 0.0004001) {
    npc.remaining = npc.pauses[npc.nextIdx];
    if (npc.remaining > 0) resetFootwork(npc);
    npc.nextIdx = (npc.nextIdx + 1) % npc.route.length;
    walking = npc.remaining <= 0;
    target=npc.route[npc.nextIdx];dx=target[0]-npc.pos.x;dz=target[1]-npc.pos.z;distSq=dx*dx+dz*dz;
  }

  if (activeTalkNpc === npc) {
    const tx = playerPos.x - npc.pos.x;
    const tz = playerPos.z - npc.pos.z;
    if (tx * tx + tz * tz > 0.01) {
      npc.yawRad = approachHeading(npc.yawRad,Math.atan2(-tx,tz),dt,3.8); // Three.js (+Z south, -X east)
    }
  } else if (walking && distSq > 0) {
    const dist = Math.sqrt(distSq);
    const ux = dx / dist, uz = dz / dist;
    const nearX = playerPos.x - npc.pos.x, nearZ = playerPos.z - npc.pos.z;
    if (nearX * nearX + nearZ * nearZ < 0.55 * 0.55 && (ux * nearX + uz * nearZ) > 0) walking = false;
    if (!frontDoorsOpen && ((npc.pos.z < 4.75 && target[1] > 4.95) || (npc.pos.z > 4.95 && target[1] < 4.75))) walking = false;

    if (walking) {
      const step=stepFootwork(npc,dt,dx,dz,dist);
      distance=step;
      npc.pos.x += ux * step;
      npc.pos.z += uz * step;
      const outside = Math.max(4.9655 - npc.pos.z, npc.pos.z - 5.1945);
      npc.pos.y = 0.15 + 0.038 * Math.max(0, Math.min(1, 1 - outside / 0.12));
    }
  }

  npc.root.position.set(-npc.pos.x, npc.pos.y, npc.pos.z);
  npc.root.rotation.y = npc.yawRad;

  if(!walking)resetFootwork(npc);
  applyFootworkMixer(npc,dt,distance,walking);
}

function projectWorldBadge(elNode, wx, wy, wz, maxDist = 9.2, checkWall = true) {
  const camWx = -camera.position.x, camWy = camera.position.y, camWz = camera.position.z;
  const d = Math.hypot(wx - camWx, wy - camWy, wz - camWz);
  if (d > maxDist || (checkWall && WorldPhysics.isBlockedByOpaqueWall(camWx, camWy, camWz, wx, wy, wz))) {
    elNode.hidden = true;
    return;
  }
  const v = new THREE.Vector3(-wx, wy, wz).project(camera);
  if (v.z > 1 || v.z < -1) { elNode.hidden = true; return; }
  const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
  const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
  if (sx < 60 || sx > window.innerWidth - 60 || sy < 68 || sy > window.innerHeight - 40) {
    elNode.hidden = true;
    return;
  }
  elNode.hidden = false;
  elNode.style.left = `${sx}px`;
  elNode.style.top = `${sy}px`;
  elNode.style.opacity = String(Math.max(0, Math.min(0.95, (maxDist - d) / 2.2)));
}

let lastFrameTime = performance.now();
let lastZoneText = '';

function animate(nowMs) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameTime) * 0.001));
  lastFrameTime = nowMs;

  // Smooth eye height transition (Sue 1.36m vs Visitor/Elisabeth 1.55m)
  const targetEye = state.leadMode === 1 ? 1.36 : 1.55;
  currentEyeH += (targetEye - currentEyeH) * Math.min(1, dt * 6);

  // Movement Input
  let moveX = stickVector.x;
  let moveY = stickVector.y;
  if (!isModalOpen() && !isInspecting3D() && !pocketAlbumOpen) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveY += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveY -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
    if (keys.has('KeyQ')) yawDeg -= 62 * dt;
  }
  const moveMag = Math.hypot(moveX, moveY);
  if (moveMag > 1) { moveX /= moveMag; moveY /= moveMag; }

  const isIndoor = playerPos.x >= 3.6 && playerPos.x <= 12.4 && playerPos.z >= 4.6 && playerPos.z <= 17.1;
  const brisk = !isIndoor && (keys.has('ShiftLeft') || keys.has('ShiftRight')) ? 1.45 : 1.0;
  const speed = (isIndoor ? 1.40 : 2.65) * brisk;

  if (!isModalOpen() && !isInspecting3D() && !pocketAlbumOpen && moveMag > 0.005) {
    const yr = THREE.MathUtils.degToRad(yawDeg);
    const sinY = Math.sin(yr), cosY = Math.cos(yr);
    // Forward in Unity (wx, wz) is (+sinY, +cosY), Right is (+cosY, -sinY)
    const vx = (moveY * sinY + moveX * cosY) * speed;
    const vz = (moveY * cosY - moveX * sinY) * speed;
    physics.movePlayer(playerPos, vx, vz, dt);
  } else if (!isModalOpen() && !isInspecting3D()) {
    physics.movePlayer(playerPos, 0, 0, dt);
  }

  if (playerPos.y < -1.8) teleportToLandmark(0);

  // Sync Three.js Camera from (playerPos, yawDeg, pitchDeg)
  camera.position.set(-playerPos.x, playerPos.y + currentEyeH, playerPos.z);
  camera.rotation.set(
    THREE.MathUtils.degToRad(pitchDeg),
    Math.PI - THREE.MathUtils.degToRad(yawDeg),
    0,
    'YXZ'
  );

  if (isInspecting3D()) {
    updateInspectTransform(dt);
  }

  if (heldHandClone && heldHandClone.visible) {
    if (moveMag > 0.02) walkBobPhase += dt * (isIndoor ? 7.5 : 10.5);
    heldHandClone.position.set(
      0.18 + Math.cos(walkBobPhase * 0.5) * 0.004 * Math.min(1, moveMag),
      -0.145 + Math.sin(walkBobPhase) * 0.006 * Math.min(1, moveMag),
      -0.34
    );
  }

  // Clear Guided Waypoint upon arrival
  if (guidedLandmarkIdx >= 0 && guidedLandmarkIdx < LANDMARKS.length) {
    const lm = LANDMARKS[guidedLandmarkIdx];
    if (Math.hypot(playerPos.x - lm.pos[0], playerPos.z - lm.pos[2]) < 3.2) {
      showToast(`Reached ${lm.name}!`);
      guidedLandmarkIdx = -1;
      syncToolbarUI();
    }
  }

  // Animate Hinged Cooler Doors (0..-74 deg in shop local right-handed space), Sliding Front Doors & Live Railway Clock
  let anyCoolerOpen = false;
  for (let b = 0; b < 6; b++) {
    if (coolerOpen[b]) anyCoolerOpen = true;
    const targetAng = coolerOpen[b] ? 74 : 0;
    const diff = targetAng - coolerAngles[b];
    coolerAngles[b] += Math.sign(diff) * Math.min(Math.abs(diff), dt * 210);
    if (coolerPivots[b]) {
      coolerPivots[b].rotation.y = THREE.MathUtils.degToRad(-coolerAngles[b]);
    }
  }
  const baseChiller = duskMode ? 2.3 : 1.4;
  chillerLight.intensity += ((baseChiller + (anyCoolerOpen ? 0.8 : 0)) - chillerLight.intensity) * Math.min(1, dt * 4);

  const targetSlide = frontDoorsOpen ? 0 : 0.85;
  frontDoorSlide += Math.sign(targetSlide - frontDoorSlide) * Math.min(Math.abs(targetSlide - frontDoorSlide), dt * 1.85);
  if (frontDoorLPivot) frontDoorLPivot.position.x = 3.25 + frontDoorSlide;
  if (frontDoorRPivot) frontDoorRPivot.position.x = 5.15 - frontDoorSlide;

  // Live Showa Railway Wall Clock Hands
  const now = new Date();
  const sec = now.getSeconds();
  const min = now.getMinutes();
  const hr = now.getHours() % 12;
  const secRad = (sec / 60) * Math.PI * 2;
  const minRad = ((min + sec / 60) / 60) * Math.PI * 2;
  const hrRad  = ((hr + min / 60) / 12) * Math.PI * 2;
  if (clockHourPivot)   clockHourPivot.rotation.z = -hrRad;
  if (clockMinutePivot) clockMinutePivot.rotation.z = -minRad;
  if (clockSecondPivot) clockSecondPivot.rotation.z = -secRad;

  if (!(pocketCamOpen && pocketFreeze)) {
    tickCompanion(thuanNpc, dt);
    tickCompanion(rutaNpc, dt);
  }

  physics.updateDynamicTargets(coolerAngles, frontDoorSlide, thuanNpc.pos, rutaNpc.pos);
  updateCrosshairAndActionBar();

  // Zone Badge Update
  const zl = currentZoneLabel();
  if (zl !== lastZoneText) {
    lastZoneText = zl;
    $('#loc-zone').textContent = zl;
  }

  // World Badges
  const showWorldBadges = !isModalOpen() && !isInspecting3D() && !pocketCamOpen;
  if (showWorldBadges) {
    if (thuanNpc.root?.visible) projectWorldBadge($('#badge-thuan'), thuanNpc.pos.x, thuanNpc.pos.y + thuanNpc.tagH, thuanNpc.pos.z);
    else $('#badge-thuan').hidden = true;
    if (rutaNpc.root?.visible) projectWorldBadge($('#badge-ruta'), rutaNpc.pos.x, rutaNpc.pos.y + rutaNpc.tagH, rutaNpc.pos.z);
    else $('#badge-ruta').hidden = true;

    const wpEl = $('#badge-waypoint');
    if (guidedLandmarkIdx >= 0) {
      const lm = LANDMARKS[guidedLandmarkIdx];
      const distM = Math.round(Math.hypot(playerPos.x - lm.pos[0], playerPos.z - lm.pos[2]));
      $('#badge-waypoint-dot').style.background = lm.col;
      const v = new THREE.Vector3(-lm.pos[0], lm.pos[1] + 1.5, lm.pos[2]).project(camera);
      let sx = (v.x * 0.5 + 0.5) * window.innerWidth;
      let sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
      let prefix = '';
      if (v.z > 1) {
        sx = v.x < 0 ? window.innerWidth - 110 : 110;
        sy = window.innerHeight * 0.5;
        prefix = sx > window.innerWidth * 0.5 ? 'Turn Right › ' : '‹ Turn Left ';
      } else {
        sx = Math.max(110, Math.min(window.innerWidth - 110, sx));
        sy = Math.max(76, Math.min(window.innerHeight - 92, sy));
      }
      $('#badge-waypoint-lbl').textContent = `${prefix}${lm.name} · ${distM} m`;
      wpEl.hidden = false;
      wpEl.style.left = `${sx}px`;
      wpEl.style.top = `${sy}px`;
      wpEl.style.opacity = '0.96';
    } else {
      wpEl.hidden = true;
    }
  } else {
    $('#badge-thuan').hidden = true;
    $('#badge-ruta').hidden = true;
    $('#badge-waypoint').hidden = true;
  }

  // Spatial Audio Tick
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  sound.tick(playerPos.x, playerPos.y + currentEyeH, playerPos.z, fwd.x, fwd.y, fwd.z, moveMag > 0.05 && !isModalOpen() && !isInspecting3D(), anyCoolerOpen, dt);

  updateInteriorFill(playerPos.x, playerPos.z, duskMode);
  renderer.render(scene, camera);

  // Expose telemetry hook for automated Playwright smoke & visual tests
  window.atrMetrics = {
    zone: zl,
    pos: { ...playerPos },
    yawDeg,
    pitchDeg,
    lookTarget: currentLookHit?.target?.title || null,
    lookDist: currentLookHit?.distance || 0,
    inspecting: inspectingItemId || null,
    sheet: activeSheetKind || null,
    spot: activeSpotId || null,
    triangles: renderer.info.render.triangles,
    calls: renderer.info.render.calls,
    coast: coastalVisit?.diagnostics(),
    coastWalkStep,
    receivingRevision,
  };
  window.atrDebug = {
    setPose: (x, y, z, yaw, pitch = 0) => { playerPos.x = x; playerPos.y = y; playerPos.z = z; yawDeg = yaw; pitchDeg = pitch; },
    setCoolerOpen: (b, v) => { coolerOpen[b] = v; coolerAngles[b] = v ? 74 : 0; },
    openSpot: (id) => openHotspot(id),
    openSheet: (k) => openSheet(k),
    inspect3D: (id) => startInspectItem3D(id),
    closeAll: () => { stopInspectItem3D(true); closeAllModals(); },
  };
}

bootWorld();

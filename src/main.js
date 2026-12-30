import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.mjs';
import { u2t, uYaw } from './coords.js';
import { createMaterialLibrary, loadEnvironmentMaps } from './materials.js';
import { buildTerrainAndRoads } from './world-terrain.js';
import { buildHarbourInfrastructure, loadHeroAssets } from './world-buildings.js';
import { loadNatureAndProps } from './world-nature.js';
import { MarineElectricalSchool } from './world-school.js';
import { loadLivingActors } from './actors.js';
import { AtmosphereSystem } from './atmosphere.js';
import { PlayerController } from './player.js';

const canvas = document.getElementById('game-canvas');
const loadPill = document.getElementById('load-pill');
const loadText = document.getElementById('load-text');
const promptEl = document.getElementById('interact-prompt');
const subEl = document.getElementById('subtitle-bar');
const hudEl = document.getElementById('hud-bar');
const dlgEl = document.getElementById('dialogue-panel');
const dlgSpeaker = document.getElementById('dlg-speaker');
const dlgText = document.getElementById('dlg-text');
const dlgActions = document.getElementById('dlg-actions');

function setStatus(msg) {
  if (loadText) loadText.textContent = msg;
}

// ── Lightweight Web Audio Manager (unlocked on first user gesture) ──
const audio = {
  ctx: null,
  buffers: {},
  loops: {},
  async ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      await this.preloadAll();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  },
  async preloadAll() {
    const names = [
      'water', 'cicadas', 'crickets', 'rain_drizzle', 'door-chime',
      'steps-asphalt', 'steps-wood', 'dialogue_blip', 'vending_dispense', 'seagull_call',
    ];
    await Promise.all(
      names.map(async (n) => {
        const ext = ['water', 'cicadas', 'crickets', 'door-chime', 'steps-asphalt', 'steps-wood'].includes(n) ? 'mp3' : 'wav';
        try {
          const res = await fetch(`./assets/audio/${n}.${ext}`);
          if (!res.ok) return;
          this.buffers[n] = await this.ctx.decodeAudioData(await res.arrayBuffer());
        } catch (_) {}
      })
    );
    this.startLoop('water', 0.16);
    this.startLoop('cicadas', 0.10);
    this.startLoop('crickets', 0.0);
    this.startLoop('rain_drizzle', 0.0);
  },
  startLoop(name, vol) {
    if (!this.ctx || !this.buffers[name] || this.loops[name]) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers[name];
    src.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.connect(gain).connect(this.ctx.destination);
    src.start();
    this.loops[name] = gain;
  },
  setLoopVol(name, vol) {
    const g = this.loops[name];
    if (g && this.ctx) g.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.35);
  },
  playOne(name, vol = 0.25) {
    if (!this.ctx || !this.buffers[name]) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers[name];
    const g = this.ctx.createGain();
    g.gain.value = vol;
    src.connect(g).connect(this.ctx.destination);
    src.start();
  },
};

// ── WebGL2 Renderer (tuned pixelRatio for mobile/touch crispness + FPS) ──
const isTouchDevice = window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouchDevice ? 1.25 : 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.08, 650);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const colliders = [];
const interactables = [];
const lampLights = [];
const buildingLights = [];
let atmosphere = null;
let player = null;
let boatObj = null;
let buoyObj = null;
let school = null;
let natureGroups = null;
let actors = [];
let culledForSchool = false;

const OCCLUDED_TOWN_NAMES = [
  'Minato_Shoten_Hero',
  'R_WASH_CoinLaundry',
  'Thuan_Hero_Actor',
  'Ruta_Hero_Actor',
  'Chisum_Vessel_OuterCove',
  'Arrival_Coastal_Boat',
  'East_Fisheries_Coop',
  'Doraemon_Akichi_EmptyLot',
  'Vending_MinatoDrinks_Red',
  'Vending_Shiokaze_Blue',
  'Vending_RecycleBin',
];

function applyIndoorOcclusionCulling(inside) {
  culledForSchool = inside;
  const vis = !inside;
  for (const name of OCCLUDED_TOWN_NAMES) {
    const obj = scene.getObjectByName(name);
    if (obj) obj.visible = vis;
  }
  if (natureGroups) {
    // ALWAYS keep NorthSchoolSkirt 100% visible outside North Workshop windows!
    if (natureGroups.WestHeadland) natureGroups.WestHeadland.visible = vis;
    if (natureGroups.CenterHill) natureGroups.CenterHill.visible = vis;
    if (natureGroups.EastHeadland) natureGroups.EastHeadland.visible = vis;
  }
}
let subTimeout = null;
let activeDialogueActor = null;
let loadDone = false;

function showSubtitle(text, seconds = 3.2) {
  if (!subEl) return;
  subEl.textContent = text;
  subEl.classList.add('show');
  if (subTimeout) clearTimeout(subTimeout);
  subTimeout = setTimeout(() => subEl.classList.remove('show'), seconds * 1000);
}

function closeDialogue() {
  dlgEl.classList.remove('open');
  if (activeDialogueActor) {
    activeDialogueActor.setTalking(false);
    activeDialogueActor = null;
  }
  if (player) player.frozen = false;
}

function openDialogue(it) {
  if (it.kind === 'vending') {
    audio.playOne('vending_dispense', 0.28);
    const pick = it.items[Math.floor(Math.random() * it.items.length)];
    showSubtitle(`Purchased ${pick} — *clunk!*`, 3.0);
    return;
  }
  if (it.kind === 'custom' && typeof it.onInteract === 'function') {
    audio.playOne('dialogue_blip', 0.18);
    it.onInteract();
    return;
  }
  if (it.kind === 'sit') {
    showSubtitle('Resting on the old bench by the concrete pipes (空き地).', 3.4);
    return;
  }
  if (it.kind === 'dialogue' && it.actor) {
    audio.playOne('dialogue_blip', 0.22);
    activeDialogueActor = it.actor;
    activeDialogueActor.setTalking(true);
    if (player) player.frozen = true;
    dlgSpeaker.textContent = it.speaker;
    dlgText.textContent = it.dialogueLines[0];
    dlgActions.innerHTML = '';
    const mkBtn = (label, onClick) => {
      const b = document.createElement('button');
      b.className = 'dlg-btn';
      b.textContent = label;
      b.onclick = onClick;
      return b;
    };
    dlgActions.appendChild(mkBtn(it.choice1Prompt, () => {
      audio.playOne('dialogue_blip', 0.2);
      dlgText.textContent = it.choice1Reply;
    }));
    dlgActions.appendChild(mkBtn(it.choice2Prompt, () => {
      audio.playOne('dialogue_blip', 0.2);
      dlgText.textContent = it.choice2Reply;
    }));
    dlgActions.appendChild(mkBtn('Close (Esc)', closeDialogue));
    dlgEl.classList.add('open');
  }
}

function syncAudioMood() {
  if (!atmosphere) return;
  audio.setLoopVol('cicadas', atmosphere.isDusk ? 0.0 : 0.10);
  audio.setLoopVol('crickets', atmosphere.isDusk ? 0.14 : 0.0);
  audio.setLoopVol('rain_drizzle', atmosphere.isRaining ? 0.22 : 0.0);
}

// ── Touch Joystick (shown on touch devices) ──
const joyBase = document.getElementById('touch-joystick');
const joyKnob = document.getElementById('touch-knob');
if (joyBase && joyKnob) {
  let jId = null;
  const center = { x: 0, y: 0 };
  joyBase.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0];
    jId = t.identifier;
    const r = joyBase.getBoundingClientRect();
    center.x = r.left + r.width / 2;
    center.y = r.top + r.height / 2;
  }, { passive: true });
  joyBase.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier !== jId || !player) continue;
      const dx = THREE.MathUtils.clamp((t.clientX - center.x) / 36, -1, 1);
      const dy = THREE.MathUtils.clamp((t.clientY - center.y) / 36, -1, 1);
      joyKnob.style.transform = `translate(${dx * 24}px, ${dy * 24}px)`;
      player.touchMove.x = dx;
      player.touchMove.y = -dy;
    }
  }, { passive: true });
  const endJoy = () => {
    jId = null;
    joyKnob.style.transform = 'translate(0, 0)';
    if (player) { player.touchMove.x = 0; player.touchMove.y = 0; }
  };
  joyBase.addEventListener('touchend', endJoy, { passive: true });
  joyBase.addEventListener('touchcancel', endJoy, { passive: true });
}

if (promptEl) {
  promptEl.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  promptEl.addEventListener('mousedown', (e) => e.stopPropagation());
  promptEl.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.ensure();
    player?.tryInteract();
  });
}

// ── HUD quick buttons ──
document.getElementById('btn-dusk')?.addEventListener('click', () => {
  if (!atmosphere) return;
  atmosphere.applyMood(!atmosphere.isDusk);
  school?.setDusk(atmosphere.isDusk);
  syncAudioMood();
  showSubtitle(atmosphere.isDusk ? 'Golden Coastal Dusk' : 'Overcast After-Rain', 2.0);
});
document.getElementById('btn-rain')?.addEventListener('click', () => {
  if (!atmosphere) return;
  atmosphere.setRain(!atmosphere.isRaining);
  syncAudioMood();
  showSubtitle(atmosphere.isRaining ? 'Coastal drizzle moving in…' : 'The rain clears.', 2.2);
});
document.querySelectorAll('[data-warp]').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.ensure();
    player?.warpTo(parseInt(btn.dataset.warp, 10));
  });
});

// ── Main Progressive Boot ──
async function boot() {
  setStatus('Preparing coastal town…');
  await MeshoptDecoder.ready;
  const gltfLoader = new GLTFLoader();
  gltfLoader.setMeshoptDecoder(MeshoptDecoder);

  const [mats, envMaps] = await Promise.all([
    createMaterialLibrary(renderer),
    loadEnvironmentMaps(renderer),
  ]);

  // Phase 1: Instant terrain, ocean, wharf, seawall, procedural Warehouse, Co-op, School exterior & relocated Empty Lot!
  const { oceanUniforms } = buildTerrainAndRoads(scene, mats);
  buildHarbourInfrastructure(scene, mats, colliders, lampLights, buildingLights);
  school = new MarineElectricalSchool(scene, gltfLoader, mats, colliders, interactables, lampLights, buildingLights, {
    onStatus: setStatus,
    onSubtitle: showSubtitle,
    onInsideChange: (inside) => applyIndoorOcclusionCulling(inside),
    onLoaded: (s) => {
      if (player && player.warps[6]) {
        player.warps[6].pos.copy(s.anchors.spawn);
      }
      if (loadPill && loadDone) loadPill.classList.add('done');
    },
  });
  atmosphere = new AtmosphereSystem(scene, renderer, envMaps, oceanUniforms, lampLights, buildingLights);

  player = new PlayerController(camera, canvas, colliders, interactables, {
    onUserInteract: () => audio.ensure(),
    onBeforeWarp: (idx) => {
      if (idx === 6 && school && !school.interiorLoaded) {
        if (loadPill) loadPill.classList.remove('done');
        school.ensureInteriorLoaded();
      }
    },
    onToggleDusk: () => {
      atmosphere.applyMood(!atmosphere.isDusk);
      school?.setDusk(atmosphere.isDusk);
      syncAudioMood();
      showSubtitle(atmosphere.isDusk ? 'Golden Coastal Dusk' : 'Overcast After-Rain', 2.0);
    },
    onToggleRain: () => {
      atmosphere.setRain(!atmosphere.isRaining);
      syncAudioMood();
      showSubtitle(atmosphere.isRaining ? 'Coastal drizzle moving in…' : 'The rain clears.', 2.2);
    },
    onToggleHud: () => hudEl?.classList.toggle('hidden'),
    onInteract: openDialogue,
    onCloseDialogue: closeDialogue,
    onPromptChange: (label) => {
      if (!promptEl) return;
      if (label) {
        promptEl.hidden = false;
        promptEl.textContent = isTouchDevice ? `Tap · ${label}` : `[E]  ${label}`;
        promptEl.setAttribute('aria-label', label);
        promptEl.classList.add('show');
      } else {
        promptEl.classList.remove('show');
        promptEl.hidden = true;
        promptEl.textContent = '';
        promptEl.removeAttribute('aria-label');
      }
    },
    onSubtitle: showSubtitle,
    onDoorChime: () => {
      audio.playOne('door-chime', 0.25);
      for (const a of actors) if (a.name === 'Thuan') a.greetAtCounter();
    },
    onFootstep: (insideWood) => audio.playOne(insideWood ? 'steps-wood' : 'steps-asphalt', 0.14),
  });

  // Start rendering immediately on Frame 1!
  const clock = new THREE.Clock();
  const animate = () => {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;
    player.update(dt, elapsed);
    atmosphere.update(dt, player.pos, boatObj, buoyObj);
    school?.update(dt, player.pos);
    for (const a of actors) {
      a.update(dt, player.pos, atmosphere.isRaining, (sfx, vol) => audio.playOne(sfx, vol));
    }
    renderer.render(scene, camera);
  };
  animate();

  // Phase 2: Stream hero buildings, boat, props, forest & characters smoothly!
  const heroRes = await loadHeroAssets(scene, gltfLoader, mats, colliders, interactables, lampLights, audio, setStatus);
  boatObj = heroRes.boatObj;

  setStatus('Loading Thuan & Ruta…');
  actors = await loadLivingActors(scene, gltfLoader, heroRes.floorY, heroRes.nekoCenter, heroRes.nekoFrontDir, heroRes.vendingGlowLight, interactables);

  const natureRes = await loadNatureAndProps(scene, gltfLoader, mats, colliders, interactables, setStatus);
  buoyObj = natureRes.buoyObj;
  natureGroups = natureRes.natureGroups;
  // Re-apply culling cleanly if player is already inside when nature finishes loading
  if (culledForSchool) applyIndoorOcclusionCulling(true);

  // Apply dusk/overcast multiplier cleanly to newly added lights
  atmosphere.applyMood(atmosphere.isDusk);
  loadDone = true;
  if (loadPill) loadPill.classList.add('done');
  showSubtitle(
    isTouchDevice
      ? 'Touch joystick to walk · Drag right to look · Tap prompts to interact'
      : 'Drag to look · WASD walk · E interact · L dusk · R rain · 1–7 jump',
    4.5
  );
}

// Debug inspection hook for visual QA verification
window.__ATR_DEBUG = {
  isReady: () => loadDone,
  setView: (ux, uy, uz, tx, ty, tz) => {
    if (!player) return;
    const p = u2t(ux, uy, uz);
    const t = u2t(tx, ty, tz);
    const dx = t.x - p.x;
    const dy = t.y - p.y;
    const dz = t.z - p.z;
    const yaw = Math.atan2(-dx, -dz);
    const pitch = Math.atan2(dy, Math.hypot(dx, dz));
    player.setPose(p, yaw, pitch);
    school?.update(0.016, player.pos);
    renderer.render(scene, camera);
  },
  setDusk: (v) => { atmosphere?.applyMood(Boolean(v)); school?.setDusk(Boolean(v)); renderer.render(scene, camera); },
  setRain: (v) => { atmosphere?.setRain(Boolean(v)); renderer.render(scene, camera); },
  loadSchool: () => school ? school.ensureInteriorLoaded() : Promise.resolve(false),
  toggleWorkshopDoor: () => school ? school.toggleWorkshopDoor() : null,
  inspectSimMeter: (id = 'meter') => school ? school.inspectSimBench(id) : null,
  getSchoolState: () => school ? school.getState() : null,
  getCullingState: () => ({
    culledForSchool,
    shopVisible: scene.getObjectByName('Minato_Shoten_Hero')?.visible ?? null,
    coopVisible: scene.getObjectByName('East_Fisheries_Coop')?.visible ?? null,
    northSkirtVisible: natureGroups?.NorthSchoolSkirt?.visible ?? null,
    centerHillVisible: natureGroups?.CenterHill?.visible ?? null,
  }),
  getPlayerPos: () => player ? [player.pos.x, player.pos.y, player.pos.z] : null,
  getPlayerPose: () => player ? { x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw, pitch: player.pitch } : null,
  getPromptState: () => ({
    hidden: promptEl?.hidden ?? true,
    visible: promptEl?.classList.contains('show') ?? false,
    text: promptEl?.textContent ?? '',
    ariaLabel: promptEl?.getAttribute('aria-label') ?? null,
    activeId: player?.activeInteractable?.id ?? null,
  }),
  getSubtitleText: () => ({
    visible: subEl?.classList.contains('show') ?? false,
    text: subEl?.textContent ?? '',
  }),
  movePlayer: (ux, uy, uz, yawDeg, pitchDeg = -2) => {
    if (!player) return;
    player.setPose(u2t(ux, uy, uz), uYaw(yawDeg), THREE.MathUtils.degToRad(pitchDeg));
    school?.update(0.016, player.pos);
    renderer.render(scene, camera);
  },
  checkCollision: (fromX, fromZ, toX, toZ, y = 0.12) => {
    if (!player) return null;
    player.pos.set(fromX, y + player.eyeHeight, fromZ);
    const r = player.resolveHorizontalCollisions(toX, toZ);
    return { x: r.x, z: r.z, blocked: Math.hypot(r.x - toX, r.z - toZ) > 0.05 };
  },
  getActorInfo: () => actors.map((a) => ({
    name: a.name,
    pos: [a.root.position.x, a.root.position.y, a.root.position.z],
    yawDeg: THREE.MathUtils.radToDeg(a.root.rotation.y),
    station: a.stations[a.currentStationIdx]?.name,
    hasPlaits: a.hasPlaits,
    clips: Object.keys(a.actions),
    facing: [Math.sin(a.root.rotation.y), Math.cos(a.root.rotation.y)],
  })),
  getShopInfo: () => {
    const sh = scene.getObjectByName('Minato_Shoten_Hero');
    let neko = null, floor = null;
    sh?.traverse((o) => {
      if (o.name?.includes('ManekiNeko_Repaired_OrigDesign')) neko = o;
      if (o.name?.startsWith('Floor_')) floor = o;
    });
    const toObj = (o) => {
      if (!o) return null;
      const b = new THREE.Box3().setFromObject(o);
      return { name: o.name, min: b.min.toArray(), max: b.max.toArray(), c: b.getCenter(new THREE.Vector3()).toArray() };
    };
    return { neko: toObj(neko), floor: toObj(floor) };
  },
  getStats: () => ({
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
    loadDone,
  }),
};

boot().catch((err) => {
  console.error('[ATR] Boot error:', err);
  setStatus('Load error — check console');
});

import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.mjs';
import { u2t, uYaw } from './coords.js';
import { createMaterialLibrary } from './materials.js';
import { buildTerrainAndRoads } from './world-terrain.js';
import { buildHarbourInfrastructure, loadHarbourProps, loadChisum, MinatoShotenShop } from './world-buildings.js';
import { loadNatureAndProps } from './world-nature.js';
import { MarineElectricalSchool, SCHOOL_WORLD_POS } from './world-school.js';
import { buildJapaneseStreetCraft } from './world-street-props.js';
import { buildCoastalJapaneseLife, dressMinatoShotenExterior } from './world-japanese-life.js';
import { loadMaggieActor, loadThuanGltf, placeThuanActor } from './actors.js';
import { AtmosphereSystem } from './atmosphere.js';
import { CinemaPostFX } from './postfx.js';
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
let postfx = null;

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  atmosphere?.onResize();
  postfx?.setSize(window.innerWidth, window.innerHeight, renderer.getPixelRatio());
});

const colliders = [];
const interactables = [];
const lampGlows = [];
const lampAnchors = [];
const windUniforms = { uTime: { value: 0 }, uWindStrength: { value: 0.38 } };
const vendingFlash = { intensity: 2.2 };
let atmosphere = null;
let player = null;
let boatObj = null;
let buoyObj = null;
let rwashCenter = null;
let school = null;
let shop = null;
let gltfLoaderRef = null;
let natureGroups = null;
let actors = [];
let culledForSchool = false;
let playableReady = false;
const loadTimings = {
  firstFrameMs: null,
  overcastEnvMs: 0,
  harbourPropsMs: null,
  shopExteriorMs: null,
  playableMs: null,
  natureMs: null,
  maggieMs: null,
  chisumMs: null,
  shopInteriorMs: null,
  loadDoneMs: null,
};

function ensureDuskAndToggle() {
  if (!atmosphere) return;
  const nextDusk = !atmosphere.isDusk;
  atmosphere.applyMood(nextDusk);
  postfx?.setMood(nextDusk, atmosphere.isRaining);
  school?.setDusk(nextDusk);
  syncAudioMood();
  showSubtitle(nextDusk ? 'Golden Coastal Dusk' : 'After-Rain Sun-Break', 2.0);
}

const qualityParam = new URLSearchParams(window.location.search).get('quality');
const initialQualityParam = ['high', 'mobile', 'cel'].includes(qualityParam) ? qualityParam : null;
let userLockedQuality = Boolean(initialQualityParam);

const perfWatch = {
  warmupUntil: 0,
  pausedUntil: 0,
  lowFpsSec: 0,
  emaFps: 60,
  autoDowngrades: 0,
  started: false,
};

const TIER_LABELS = { high: 'Q High', mobile: 'Q Fast', cel: 'Q Cel' };
const TIER_SUBTITLES = {
  high: 'Graphics: High (CSM + N8AO + Godrays)',
  mobile: 'Graphics: Fast (Mobile Optimized)',
  cel: 'Graphics: Cel-Shaded (Anime Fast Fallback)',
};
const TIER_CYCLE = { high: 'mobile', mobile: 'cel', cel: 'high' };

const qualityBtn = document.getElementById('btn-quality');
function setQualityTier(tier, { manual = false, reason = null } = {}) {
  if (!postfx) return;
  const next = ['high', 'mobile', 'cel'].includes(tier) ? tier : 'high';
  if (manual) userLockedQuality = true;
  const dpr = next === 'cel' ? 1.0 : Math.min(window.devicePixelRatio || 1, isTouchDevice ? 1.25 : 1.5);
  renderer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  atmosphere?.setShadowsEnabled(next !== 'cel');
  postfx.setQualityTier(next);
  postfx.setSize(window.innerWidth, window.innerHeight, renderer.getPixelRatio());
  if (qualityBtn) qualityBtn.textContent = TIER_LABELS[next] || 'Q High';
  showSubtitle(reason || TIER_SUBTITLES[next] || '', reason ? 4.2 : 2.4);
}
function stepPerfWatchdog(rawDt, nowMs) {
  if (!postfx || !loadDone || document.hidden || userLockedQuality || postfx.tier === 'cel') return;
  if (!perfWatch.started) {
    perfWatch.started = true;
    perfWatch.warmupUntil = nowMs + 4000;
    return;
  }
  if (nowMs < Math.max(perfWatch.warmupUntil, perfWatch.pausedUntil)) return;
  if (rawDt <= 0) return;
  const instFps = THREE.MathUtils.clamp(1 / rawDt, 1, 120);
  perfWatch.emaFps = perfWatch.emaFps * 0.92 + instFps * 0.08;
  if (perfWatch.emaFps < 24) {
    perfWatch.lowFpsSec += rawDt;
  } else {
    perfWatch.lowFpsSec = Math.max(0, perfWatch.lowFpsSec - rawDt * 1.5);
  }
  if (perfWatch.lowFpsSec >= 3.5) {
    perfWatch.lowFpsSec = 0;
    perfWatch.emaFps = 60;
    perfWatch.pausedUntil = nowMs + 4000;
    perfWatch.autoDowngrades++;
    if (postfx.tier === 'high') {
      setQualityTier('mobile', { manual: false, reason: 'Low FPS — switched to Fast mode (Q to change)' });
    } else if (postfx.tier === 'mobile') {
      setQualityTier('cel', { manual: false, reason: 'Low FPS — switched to Cel-Shaded mode for smooth performance (Q to change)' });
    }
  }
}
qualityBtn?.addEventListener('click', () => {
  if (!postfx) return;
  setQualityTier(TIER_CYCLE[postfx.tier] || 'high', { manual: true });
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'q' || e.key === 'Q') {
    if (document.activeElement?.tagName === 'INPUT' || !postfx) return;
    setQualityTier(TIER_CYCLE[postfx.tier] || 'high', { manual: true });
  }
});

const OCCLUDED_TOWN_NAMES = [
  'Minato_Shoten_Hero',
  'R_WASH_CoinLaundry',
  'Thuan_Hero_Actor',
  'Maggie_Hero_Actor',
  'Chisum_Vessel_OuterCove',
  'Arrival_Coastal_Boat',
  'Doraemon_Akichi_EmptyLot',
  'Vending_MinatoDrinks_Red',
  'Vending_Shiokaze_Blue',
  'Vending_RecycleBin',
  'Vending_Canopy_Shelter',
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

// Dialogue uses the same cast on every device. Load only the chosen line,
// after a gesture, and keep the text available even if playback fails.
let voiceEnabled = true;
try { voiceEnabled = localStorage.getItem('rain-voice') !== 'off'; } catch {}
let currentVoice = null;

function stopVoice() {
  currentVoice?.pause();
  currentVoice = null;
}

function playLine(actor, text, mood, clip) {
  stopVoice();
  document.getElementById('voice-status').textContent = '';
  actor.stopSpeaking();
  if (!voiceEnabled) {
    actor.speak(text, mood);
    return;
  }
  const voice = new Audio('./assets/audio/dialogue/' + clip + '.mp3');
  currentVoice = voice;
  voice.onplaying = () => {
    voice.onplaying = null;
    if (currentVoice === voice) actor.speak(text, mood, voice.duration);
  };
  voice.onended = () => {
    if (currentVoice !== voice) return;
    currentVoice = null;
    actor.stopSpeaking();
  };
  voice.play().catch(() => {
    if (currentVoice !== voice) return;
    currentVoice = null;
    actor.speak(text, mood);
    document.getElementById('voice-status').textContent = 'Voice unavailable. Dialogue is still shown.';
  });
}

function closeDialogue() {
  dlgEl.classList.remove('open');
  stopVoice();
  if (activeDialogueActor) {
    activeDialogueActor.stopSpeaking();
    activeDialogueActor.setTalking(false);
    activeDialogueActor = null;
  }
  if (player) player.frozen = false;
}

// A short counter-to-quay errand, shared by the two existing conversations.
// No new save slot or inventory. A fresh visit starts a new delivery.
let delivery = 'waiting';
const deliveryNote = document.getElementById('delivery-note');

function openDialogue(it) {
  if (activeDialogueActor) return;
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
    let lineIndex = 0;
    const lines = [it.dialogueLines[0], it.choice1Reply, it.choice2Reply];
    const moods = [atmosphere?.isRaining ? 'rain' : 'warm', 'curious', 'warm'];
    const say = (index) => {
      lineIndex = index;
      dlgText.textContent = lines[index];
      playLine(it.actor, lines[index], moods[index], it.voiceClips[index]);
    };
    say(0);
    dlgActions.innerHTML = '';
    const mkBtn = (label, onClick) => {
      const b = document.createElement('button');
      b.className = 'dlg-btn';
      b.textContent = label;
      b.onclick = onClick;
      return b;
    };
    for (const [index, prompt] of [it.choice1Prompt, it.choice2Prompt].entries()) {
      dlgActions.appendChild(mkBtn(prompt, () => {
        audio.playOne('dialogue_blip', 0.2);
        say(index + 1);
      }));
    }
    const atShop = it.actor.name === 'Thuan';
    if ((atShop && delivery === 'waiting') || (!atShop && delivery === 'carrying')) {
      const offer = atShop ? 'Take Sakura Shōten buns to Maggie' : 'Give Maggie the warm buns';
      const errandButton = mkBtn(offer, () => {
        delivery = atShop ? 'carrying' : 'delivered';
        deliveryNote.textContent = atShop ? 'Warm buns for Maggie · 4 Quay' : '';
        errandButton.disabled = true;
        errandButton.textContent = atShop ? 'Packed for Maggie · 4 Quay' : 'Delivered before the late boat!';
        audio.playOne('door-chime', 0.18);
      });
      errandButton.classList.add('dlg-errand');
      dlgActions.appendChild(errandButton);
    }
    const voiceButton = mkBtn('', () => {
      voiceEnabled = !voiceEnabled;
      try { localStorage.setItem('rain-voice', voiceEnabled ? 'on' : 'off'); } catch {}
      updateVoiceButton();
      if (voiceEnabled) say(lineIndex);
      else stopVoice();
    });
    function updateVoiceButton() {
      voiceButton.textContent = voiceEnabled ? 'Voice: On' : 'Voice: Off';
      voiceButton.setAttribute('aria-pressed', String(voiceEnabled));
    }
    updateVoiceButton();
    dlgActions.appendChild(voiceButton);
    dlgActions.appendChild(mkBtn(isTouchDevice ? 'Close' : 'Close (Esc)', closeDialogue));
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
document.getElementById('btn-dusk')?.addEventListener('click', ensureDuskAndToggle);
document.getElementById('btn-rain')?.addEventListener('click', () => {
  if (!atmosphere) return;
  atmosphere.setRain(!atmosphere.isRaining);
  postfx?.setMood(atmosphere.isDusk, atmosphere.isRaining);
  syncAudioMood();
  showSubtitle(atmosphere.isRaining ? 'Coastal drizzle moving in…' : 'The rain clears.', 2.2);
});
document.querySelectorAll('[data-warp]').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.ensure();
    player?.warpTo(parseInt(btn.dataset.warp, 10));
  });
});

// ── Main Progressive Parallel Boot (Instant Frame 1 + Zero Serial Waterfall) ──
async function boot() {
  setStatus('Preparing coastal town…');
  await MeshoptDecoder.ready;
  const gltfLoader = new GLTFLoader();
  gltfLoader.setMeshoptDecoder(MeshoptDecoder);
  gltfLoaderRef = gltfLoader;

  // Build material library (fast local WebP textures) WITHOUT blocking on HDRI download/PMREM!
  const mats = await createMaterialLibrary(renderer);

  // Phase 1: Instant terrain, ocean, wharf, seawall, procedural sky + IBL, School exterior, Japanese street craft & Empty Lot!
  const { oceanUniforms } = buildTerrainAndRoads(scene, mats);
  buildHarbourInfrastructure(scene, mats, colliders, lampGlows, lampAnchors);
  buildJapaneseStreetCraft(scene, mats, colliders);
  buildCoastalJapaneseLife(scene, mats, colliders, lampGlows);
  school = new MarineElectricalSchool(scene, gltfLoader, mats, colliders, interactables, lampGlows, lampAnchors, {
    onStatus: setStatus,
    onSubtitle: showSubtitle,
    onInsideChange: (inside) => applyIndoorOcclusionCulling(inside),
    onLoaded: (s) => {
      if (player && player.warps[5]) {
        player.warps[5].pos.copy(s.anchors.spawn);
      }
      if (loadPill && playableReady) loadPill.classList.add('done');
      atmosphere?.patchSceneMaterialsForCSM(school.root);
    },
  });
  shop = new MinatoShotenShop(scene, gltfLoader, mats, lampGlows, lampAnchors, {
    onStatus: setStatus,
    onInteriorLoaded: (s, thuanG) => {
      const thuan = placeThuanActor(
        scene,
        thuanG,
        s.floorY,
        s.nekoCenter,
        s.nekoFrontDir,
        s.doorCenter,
        interactables
      );
      if (thuan) actors.push(thuan);
      if (player && s.doorCenter) {
        player.shopDoorCenter.copy(s.doorCenter);
        player.warps[0].pos.set(s.doorCenter.x - 0.35, s.floorY + 0.05, s.doorCenter.z - 2.15);
        player.warps[0].yaw = Math.atan2(
          -(s.nekoCenter.x - (s.doorCenter.x - 0.35)),
          -(s.nekoCenter.z - (s.doorCenter.z - 2.15))
        );
      }
      loadTimings.shopInteriorMs = Math.round(performance.now());
      atmosphere?.patchSceneMaterialsForCSM(s.root);
      if (thuan?.root) atmosphere?.patchSceneMaterialsForCSM(thuan.root);
      if (culledForSchool) applyIndoorOcclusionCulling(true);
      if (loadPill && loadDone && !school?.loadingPromise) loadPill.classList.add('done');
      else if (loadPill && loadDone) loadPill.classList.add('done');
    },
  }, renderer);

  // Procedural Sky Dome, instant GPU IBL, Cascaded Shadow Maps (three-csm) & FIXED 4-light pool
  atmosphere = new AtmosphereSystem(
    scene,
    renderer,
    camera,
    oceanUniforms,
    mats.roadUniforms,
    windUniforms,
    lampGlows,
    lampAnchors,
    isTouchDevice
  );
  atmosphere.patchSceneMaterialsForCSM(scene);

  postfx = new CinemaPostFX(renderer, scene, camera, atmosphere.godraysLight, isTouchDevice, initialQualityParam);
  if (initialQualityParam === 'cel') {
    renderer.setPixelRatio(1.0);
    renderer.setSize(window.innerWidth, window.innerHeight);
    atmosphere.setShadowsEnabled(false);
    postfx.setSize(window.innerWidth, window.innerHeight, 1.0);
  }
  if (qualityBtn) qualityBtn.textContent = TIER_LABELS[postfx.tier] || 'Q High';

  player = new PlayerController(camera, canvas, colliders, interactables, {
    onUserInteract: () => audio.ensure(),
    onBeforeWarp: (idx) => {
      if (activeDialogueActor) closeDialogue();
      if (idx === 0 && shop && !shop.interiorLoaded) {
        if (loadPill) loadPill.classList.remove('done');
        shop.ensureInteriorLoaded(() => loadThuanGltf(gltfLoader));
      }
      if (idx === 5 && school && !school.interiorLoaded) {
        if (loadPill) loadPill.classList.remove('done');
        school.ensureInteriorLoaded();
      }
    },
    onToggleDusk: ensureDuskAndToggle,
    onToggleRain: () => {
      atmosphere.setRain(!atmosphere.isRaining);
      postfx?.setMood(atmosphere.isDusk, atmosphere.isRaining);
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
    const rawDt = clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    const elapsed = clock.elapsedTime;
    stepPerfWatchdog(Math.min(rawDt, 0.25), performance.now());
    player.update(dt, elapsed);
    school?.update(dt, player.pos);
    const insideSchool = Boolean(school?.wasInside);
    const insideShop = Boolean(shop?.doorCenter && Math.hypot(player.pos.x - shop.doorCenter.x, player.pos.z - shop.doorCenter.z) < 11.5 && player.pos.z <= shop.doorCenter.z + 0.3);
    postfx?.setIndoorState(insideSchool, insideShop);
    atmosphere.setIndoorShop(insideShop);
    atmosphere.update(dt, player.pos, boatObj, buoyObj, {
      insideSchool,
      insideShop,
      schoolPos: SCHOOL_WORLD_POS,
      shopDoor: shop?.doorCenter,
      shopNeko: shop?.nekoCenter,
      rwashCenter,
      vendingFlash,
    });
    shop?.update(player.pos, () => loadThuanGltf(gltfLoader), loadDone, dt);
    for (const a of actors) {
      a.update(dt, player.pos, atmosphere.isRaining, (sfx, vol) => audio.playOne(sfx, vol));
    }
    postfx?.render(scene, camera);
    if (loadTimings.firstFrameMs === null) {
      loadTimings.firstFrameMs = Math.round(performance.now());
    }
  };
  animate();

  // Phase 2: Tiered Non-Blocking Stream! (0 KB HDRI download, 0 KB tree GLB download!)
  setStatus('Loading harbour, shop & laundry…');

  const harbourPromise = loadHarbourProps(scene, gltfLoader, mats, colliders, interactables, lampGlows, lampAnchors, vendingFlash).then((res) => {
    boatObj = res.boatObj;
    rwashCenter = res.rwashCenter;
    loadTimings.harbourPropsMs = Math.round(performance.now());
    atmosphere.patchSceneMaterialsForCSM(scene);
    if (culledForSchool) applyIndoorOcclusionCulling(true);
  });

  const shopExteriorPromise = shop.loadExterior().then((s) => {
    dressMinatoShotenExterior(s, mats, lampGlows);
    if (player && s.doorCenter) {
      player.shopDoorCenter.copy(s.doorCenter);
      player.warps[0].pos.set(s.doorCenter.x - 0.35, s.floorY + 0.05, s.doorCenter.z - 2.15);
    }
    loadTimings.shopExteriorMs = Math.round(performance.now());
    atmosphere.patchSceneMaterialsForCSM(scene);
    if (culledForSchool) applyIndoorOcclusionCulling(true);
  });

  // Start Tier 1 concurrently right alongside Tier 0 (coastal trees appear immediately!)
  const naturePromise = loadNatureAndProps(scene, gltfLoader, mats, colliders, interactables, windUniforms, () => {}).then((res) => {
    buoyObj = res.buoyObj;
    natureGroups = res.natureGroups;
    loadTimings.natureMs = Math.round(performance.now());
    atmosphere.patchSceneMaterialsForCSM(scene);
    if (culledForSchool) applyIndoorOcclusionCulling(true);
  });

  const maggiePromise = loadMaggieActor(scene, gltfLoader, vendingFlash, interactables).then((maggie) => {
    if (maggie) actors.push(maggie);
    loadTimings.maggieMs = Math.round(performance.now());
    atmosphere.patchSceneMaterialsForCSM(scene);
    if (culledForSchool) applyIndoorOcclusionCulling(true);
  });

  const chisumPromise = loadChisum(scene, gltfLoader).then(() => {
    loadTimings.chisumMs = Math.round(performance.now());
    atmosphere.patchSceneMaterialsForCSM(scene);
    if (culledForSchool) applyIndoorOcclusionCulling(true);
  });

  // Unlock playability as soon as Tier 0 finishes!
  await Promise.all([harbourPromise, shopExteriorPromise]);
  atmosphere.applyMood(atmosphere.isDusk);
  playableReady = true;
  loadTimings.playableMs = Math.round(performance.now());
  if (loadPill) loadPill.classList.add('done');
  showSubtitle(
    isTouchDevice
      ? 'Touch joystick to walk · Drag right to look · Tap prompts to interact'
      : 'Drag to look · WASD walk · E interact · L dusk · R rain · 1–6 jump',
    4.5
  );

  // Wait quietly for Tier 1 background wave to complete
  await Promise.all([naturePromise, maggiePromise, chisumPromise]);
  atmosphere.applyMood(atmosphere.isDusk);
  loadDone = true;
  loadTimings.loadDoneMs = Math.round(performance.now());

  // Tier 2 silent background prefetch: Shop interior + Thuan
  setTimeout(() => {
    if (shop && !shop.interiorLoaded && !shop.loadingPromise) {
      shop.ensureInteriorLoaded(() => loadThuanGltf(gltfLoader));
    }
  }, 1500);
}

// Debug inspection hook for visual QA verification
window.__ATR_DEBUG = {
  isPlayable: () => playableReady,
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
    const insideSchool = Boolean(school?.wasInside);
    const insideShop = Boolean(shop?.doorCenter && Math.hypot(player.pos.x - shop.doorCenter.x, player.pos.z - shop.doorCenter.z) < 11.5 && player.pos.z <= shop.doorCenter.z + 0.3);
    postfx?.setIndoorState(insideSchool, insideShop);
    atmosphere?.setIndoorShop(insideShop);
    atmosphere?.update(0.016, player.pos, boatObj, buoyObj, { insideSchool, insideShop, schoolPos: SCHOOL_WORLD_POS, shopDoor: shop?.doorCenter, shopNeko: shop?.nekoCenter, rwashCenter, vendingFlash });
    postfx?.render(scene, camera);
  },
  getQuality: () => postfx?.tier ?? null,
  setQuality: (t) => { setQualityTier(t, { manual: true }); postfx?.render(scene, camera); },
  getWatchdogState: () => ({
    tier: postfx?.tier ?? null,
    emaFps: +perfWatch.emaFps.toFixed(1),
    lowFpsSec: +perfWatch.lowFpsSec.toFixed(2),
    autoDowngrades: perfWatch.autoDowngrades,
    userLockedQuality,
    shadowsEnabled: atmosphere?.shadowsEnabled ?? null,
  }),
  simulateSlowFrames: (fps = 16, seconds = 4.0) => {
    userLockedQuality = false;
    perfWatch.started = true;
    perfWatch.warmupUntil = 0;
    perfWatch.pausedUntil = 0;
    const stepDt = 1 / Math.max(1, fps);
    const steps = Math.ceil(seconds / stepDt);
    const fakeNow = performance.now() + 10000;
    for (let i = 0; i < steps; i++) {
      stepPerfWatchdog(stepDt, fakeNow + i * stepDt * 1000);
    }
    return {
      tier: postfx?.tier ?? null,
      emaFps: +perfWatch.emaFps.toFixed(1),
      lowFpsSec: +perfWatch.lowFpsSec.toFixed(2),
      autoDowngrades: perfWatch.autoDowngrades,
      shadowsEnabled: atmosphere?.shadowsEnabled ?? null,
    };
  },
  getLoadTimings: () => ({ ...loadTimings, hasDuskEnv: Boolean(atmosphere?.envMaps?.dusk), hasOvercastEnv: Boolean(atmosphere?.envMaps?.overcast) }),
  setDusk: (v) => {
    const val = Boolean(v);
    atmosphere?.applyMood(val);
    postfx?.setMood(val, atmosphere?.isRaining ?? false);
    school?.setDusk(val);
    if (player) atmosphere?.update(0.016, player.pos, boatObj, buoyObj, { insideSchool: school?.wasInside, schoolPos: SCHOOL_WORLD_POS, shopDoor: shop?.doorCenter, shopNeko: shop?.nekoCenter, rwashCenter, vendingFlash });
    postfx?.render(scene, camera);
  },
  getPerfDebug: () => {
    let pointLightsInScene = 0;
    scene.traverse((o) => { if (o.isPointLight) pointLightsInScene++; });
    return {
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      programs: renderer.info.programs?.length ?? null,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      pointLightsInScene,
      csmCascades: atmosphere?.csm?.cascades ?? 0,
      postfxTier: postfx?.tier ?? null,
      postfxFailed: postfx?.failed ?? null,
      ...loadTimings,
      loadDone,
      playableReady,
    };
  },
  setRain: (v) => { atmosphere?.setRain(Boolean(v)); postfx?.setMood(atmosphere?.isDusk ?? false, Boolean(v)); postfx?.render(scene, camera); },
  loadSchool: () => school ? school.ensureInteriorLoaded() : Promise.resolve(false),
  loadShopInterior: () => shop ? shop.ensureInteriorLoaded(() => loadThuanGltf(gltfLoaderRef)) : Promise.resolve(false),
  getShopState: () => shop ? shop.getState() : null,
  toggleWorkshopDoor: () => school ? school.toggleWorkshopDoor() : null,
  inspectSimMeter: (id = 'meter') => school ? school.inspectSimBench(id) : null,
  getSchoolState: () => school ? school.getState() : null,
  getCullingState: () => ({
    culledForSchool,
    shopVisible: scene.getObjectByName('Minato_Shoten_Hero')?.visible ?? null,
    rwashVisible: scene.getObjectByName('R_WASH_CoinLaundry')?.visible ?? null,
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
    life: a.life ? a.life.getDebugState() : null,
  })),
  triggerActorSpeech: (name, text, mood = 'warm') => {
    const a = actors.find((x) => x.name.toLowerCase() === String(name).toLowerCase());
    if (!a) return false;
    a.setTalking(true);
    a.speak(text, mood);
    return true;
  },
  setActorMood: (name, mood = null) => {
    const a = actors.find((x) => x.name.toLowerCase() === String(name).toLowerCase());
    if (!a) return false;
    a.life?.setMood(mood);
    return true;
  },
  stepActorFrames: (count = 10, dt = 0.03) => {
    for (let i = 0; i < count; i++) {
      for (const a of actors) a.update(dt, player?.pos, atmosphere?.isRaining ?? false, null);
    }
    postfx?.render(scene, camera);
  },
  getShopInfo: () => {
    const sh = scene.getObjectByName('Minato_Shoten_Hero');
    const rw = scene.getObjectByName('R_WASH_CoinLaundry');
    let neko = null, floor = null, door = null;
    sh?.traverse((o) => {
      if (o.name?.includes('ManekiNeko_Repaired_OrigDesign')) neko = o;
      if (o.name?.startsWith('Floor_')) floor = o;
      if (o.name === 'Shop_Door_Center') door = o;
    });
    const toObj = (o) => {
      if (!o) return null;
      const b = new THREE.Box3().setFromObject(o);
      return { name: o.name, min: b.min.toArray(), max: b.max.toArray(), c: b.getCenter(new THREE.Vector3()).toArray() };
    };
    return {
      shopBounds: sh ? toObj(sh) : null,
      rwashBounds: rw ? toObj(rw) : null,
      doorWorld: door ? door.getWorldPosition(new THREE.Vector3()).toArray() : null,
      neko: toObj(neko),
      floor: toObj(floor),
    };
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

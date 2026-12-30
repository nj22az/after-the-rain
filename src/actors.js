import * as THREE from '../vendor/three.module.js';
import { u2t } from './coords.js';
import { enhanceGltfMaterials } from './materials.js';

/**
 * Three.js port of LivingActorController.cs for Thuan r08 (Sue) and Ruta (Maggie):
 *  - Exact Box3 sole grounding (zero floating!)
 *  - AnimationMixer smoothly fading Idle / Walk / Talk clips
 *  - All 5 grounded daily-routine stations per actor
 *  - Rain reaction (Ruta hurries under dry Ferry Waiting Shelter!)
 *  - Vending backlight flash + dispensing SFX hook
 *  - Live 2-axis damped spring-pendulum braid physics on Thuan's 10 plait bones (plait1..5.L/R)
 *  - ARKit eye blinking & close-range polite head/neck gaze tracking
 */
export class LivingActor {
  constructor(name, gltf, scene, options) {
    this.name = name;
    this.root = gltf.scene;
    this.root.name = `${name}_Hero_Actor`;
    enhanceGltfMaterials(this.root, name, true, true);
    this.scene = scene;
    this.opts = options;

    this.root.position.copy(options.startPos);
    scene.add(this.root);

    // Build AnimationMixer & actions
    this.mixer = new THREE.AnimationMixer(this.root);
    this.actions = {};
    for (const clip of gltf.animations || []) {
      const low = clip.name.toLowerCase();
      const act = this.mixer.clipAction(clip);
      if (low.includes('idle')) this.actions.idle = act;
      else if (low.includes('walk')) this.actions.walk = act;
      else if (low.includes('talk')) this.actions.talk = act;
    }
    this.activeAction = null;
    this.setAnimState('idle', 0);

    // Sample idle pose once to measure exact grounded sole min.y
    this.mixer.update(0.25);
    this.root.updateMatrixWorld(true);
    const b0 = new THREE.Box3().setFromObject(this.root);
    this.groundYOffset = options.startPos.y - b0.min.y;
    this.root.position.y = options.startPos.y + this.groundYOffset;
    this.root.updateMatrixWorld(true);

    // Initial facing toward first station faceTarget
    const st0 = options.stations[0];
    if (st0?.faceTarget) {
      const dx = st0.faceTarget.x - this.root.position.x;
      const dz = st0.faceTarget.z - this.root.position.z;
      this.root.rotation.y = Math.atan2(dx, dz);
    }

    // Find skeleton bones (head, neck, 10 plait bones) & ARKit blink morph targets
    this.neckBone = null;
    this.headBone = null;
    this.plaitL = [];
    this.plaitR = [];
    this.plaitLRest = [];
    this.plaitRRest = [];
    this.blinkTargets = [];

    this.root.traverse((o) => {
      const low = (o.name || '').toLowerCase();
      if (!this.neckBone && low === 'neck') this.neckBone = o;
      if (!this.headBone && low === 'head') this.headBone = o;
      const m = /^plait([1-5])\.?(l|r)$/.exec(low);
      if (m) {
        const idx = parseInt(m[1], 10) - 1;
        if (m[2] === 'l') {
          this.plaitL[idx] = o;
          this.plaitLRest[idx] = o.quaternion.clone();
        } else {
          this.plaitR[idx] = o;
          this.plaitRRest[idx] = o.quaternion.clone();
        }
      }
      if (o.isMesh && o.morphTargetDictionary && o.morphTargetInfluences) {
        for (const [k, idx] of Object.entries(o.morphTargetDictionary)) {
          const kl = k.toLowerCase();
          if (kl.includes('eyeblinkleft') || kl.includes('eyeblinkright') || kl === 'blink') {
            this.blinkTargets.push({ mesh: o, idx });
          }
        }
      }
    });

    // Plait spring-pendulum physics state (Thuan Pass 13B!)
    this.hasPlaits = this.plaitL.filter(Boolean).length > 0 && this.plaitR.filter(Boolean).length > 0;
    this.plaitAngleL = new THREE.Vector2();
    this.plaitVelL = new THREE.Vector2();
    this.plaitAngleR = new THREE.Vector2();
    this.plaitVelR = new THREE.Vector2();
    this.prevPos = this.root.position.clone();
    this.prevYaw = this.root.rotation.y;

    // Routine state
    this.stations = options.stations || [];
    this.currentStationIdx = 0;
    this.activePath = [];
    this.activePathIdx = 0;
    this.moving = false;
    this.stationTimer = 8 + Math.random() * 5;
    this.stationEffectFired = false;
    this.isTalking = false;
    this.wasRaining = false;
    this.nextBlink = 2.4 + Math.random() * 3.0;
    this.blinkTimer = -1;
    this.time = Math.random() * 10;
    this.vendingFlashTimer = 0;
    this.curHeadYaw = 0;
    this.curHeadPitch = 0;
    this.tmpQ = new THREE.Quaternion();
    this.tmpE = new THREE.Euler();
    this.tmpPos = new THREE.Vector3();

    // Register dialogue interactable
    this.interactable = {
      id: `${name}_Actor`,
      kind: 'dialogue',
      actor: this,
      prompt: options.prompt,
      speaker: options.speaker,
      dialogueLines: options.dialogueLines,
      choice1Prompt: options.choice1Prompt,
      choice1Reply: options.choice1Reply,
      choice2Prompt: options.choice2Prompt,
      choice2Reply: options.choice2Reply,
      pos: this.root.position.clone().add(new THREE.Vector3(0, 1.2, 0)),
      range: options.interactRange || 3.6,
    };
  }

  setAnimState(key, fade = 0.25) {
    const next = this.actions[key] || this.actions.idle;
    if (!next || next === this.activeAction) return;
    if (this.activeAction) this.activeAction.fadeOut(fade);
    next.reset().fadeIn(fade).play();
    this.activeAction = next;
  }

  setTalking(talking) {
    this.isTalking = talking;
    if (talking) {
      this.setAnimState('talk', 0.22);
    } else {
      this.setAnimState(this.moving ? 'walk' : 'idle', 0.25);
    }
  }

  greetAtCounter() {
    if (this.opts.counterGreetStationIndex >= 0 && !this.isTalking) {
      this.goToStation(this.opts.counterGreetStationIndex);
    }
  }

  goToStation(idx) {
    if (idx < 0 || idx >= this.stations.length || idx === this.currentStationIdx) return;
    const prev = this.stations[this.currentStationIdx];
    const next = this.stations[idx];
    this.activePath = [];
    if (prev?.exitPath) this.activePath.push(...prev.exitPath);
    if (next?.path) this.activePath.push(...next.path);
    this.activePath.push(next.standPos);
    this.activePathIdx = 0;
    this.currentStationIdx = idx;
    this.moving = true;
    this.stationEffectFired = false;
    if (!this.isTalking) this.setAnimState('walk', 0.28);
  }

  update(dt, playerPos, isRaining, playSfx) {
    this.time += dt;
    dt = Math.min(dt, 0.05);

    // Rain reaction: Ruta hurries under dry Ferry Waiting Shelter!
    if (isRaining && !this.wasRaining && this.opts.rainShelterStationIndex >= 0) {
      this.goToStation(this.opts.rainShelterStationIndex);
    }
    this.wasRaining = isRaining;

    const st = this.stations[this.currentStationIdx];

    // Move along station path when not in dialogue
    if (!this.isTalking && this.moving && this.activePathIdx < this.activePath.length) {
      const wp = this.activePath[this.activePathIdx];
      const dx = wp.x - this.root.position.x;
      const dz = wp.z - this.root.position.z;
      const dist = Math.hypot(dx, dz);
      const speed = (isRaining && this.opts.rainShelterStationIndex === this.currentStationIdx)
        ? (this.opts.rainHurrySpeed || 1.42)
        : (this.opts.walkSpeed || 1.0);

      if (dist < 0.14) {
        this.activePathIdx++;
        if (this.activePathIdx >= this.activePath.length) {
          this.moving = false;
          this.stationTimer = st.minDur + Math.random() * (st.maxDur - st.minDur);
          this.setAnimState('idle', 0.28);
        }
      } else {
        const step = Math.min(dist, speed * dt);
        this.root.position.x += (dx / dist) * step;
        this.root.position.z += (dz / dist) * step;
        this.root.position.y = wp.y + this.groundYOffset;
        const targetYaw = Math.atan2(dx, dz);
        this.root.rotation.y = lerpAngle(this.root.rotation.y, targetYaw, Math.min(1, dt * 5.2));
      }
    } else if (!this.isTalking && st) {
      // Face station prop/horizon smoothly
      if (st.faceTarget) {
        const fx = st.faceTarget.x - this.root.position.x;
        const fz = st.faceTarget.z - this.root.position.z;
        const targetYaw = Math.atan2(fx, fz);
        this.root.rotation.y = lerpAngle(this.root.rotation.y, targetYaw, Math.min(1, dt * 3.8));
      }

      // Optional vending effect
      if (!this.stationEffectFired && st.triggerVendingEffect) {
        this.stationEffectFired = true;
        this.vendingFlashTimer = 0.7;
        playSfx?.('vending_dispense', 0.25);
      }

      this.stationTimer -= dt;
      if (this.stationTimer <= 0 && this.stations.length > 1) {
        // Pick next station (stay sheltered if raining!)
        if (isRaining && this.opts.rainShelterStationIndex >= 0) {
          this.stationTimer = 10;
        } else {
          const nextIdx = (this.currentStationIdx + 1) % this.stations.length;
          this.goToStation(nextIdx);
        }
      }
    } else if (this.isTalking && playerPos) {
      const px = playerPos.x - this.root.position.x;
      const pz = playerPos.z - this.root.position.z;
      this.root.rotation.y = lerpAngle(this.root.rotation.y, Math.atan2(px, pz), Math.min(1, dt * 6.0));
    }

    // Update interactable anchor position
    this.interactable.pos.set(this.root.position.x, this.root.position.y + 1.15, this.root.position.z);

    // Vending flash light pulse
    if (this.opts.vendingLight && this.vendingFlashTimer > 0) {
      this.vendingFlashTimer -= dt;
      this.opts.vendingLight.intensity = 2.2 + Math.max(0, Math.sin(this.vendingFlashTimer * 18)) * 3.8;
    }

    // Step animation mixer
    this.mixer.update(dt);

    // Polite close-range head/neck gaze (NO eerie staring across town!)
    if (this.headBone && playerPos) {
      this.root.getWorldPosition(this.tmpPos);
      const dPlayer = this.tmpPos.distanceTo(playerPos);
      let targetYaw = 0;
      let targetPitch = 0;
      if (dPlayer < (this.opts.lookRange || 2.8) || this.isTalking) {
        const dx = playerPos.x - this.root.position.x;
        const dz = playerPos.z - this.root.position.z;
        const dy = playerPos.y - (this.root.position.y + 1.52);
        const relYaw = wrapAngle(Math.atan2(dx, dz) - this.root.rotation.y);
        targetYaw = THREE.MathUtils.clamp(relYaw, -0.62, 0.62);
        targetPitch = THREE.MathUtils.clamp(-Math.atan2(dy, Math.max(0.4, Math.hypot(dx, dz))), -0.25, 0.25);
      }
      this.curHeadYaw = THREE.MathUtils.lerp(this.curHeadYaw, targetYaw, Math.min(1, dt * 4.2));
      this.curHeadPitch = THREE.MathUtils.lerp(this.curHeadPitch, targetPitch, Math.min(1, dt * 4.2));
      if (Math.abs(this.curHeadYaw) > 0.002 || Math.abs(this.curHeadPitch) > 0.002) {
        this.tmpQ.setFromEuler(this.tmpE.set(this.curHeadPitch * 0.65, this.curHeadYaw * 0.65, 0, 'YXZ'));
        this.headBone.quaternion.multiply(this.tmpQ);
      }
    }

    // ARKit eye blinking
    if (this.blinkTargets.length > 0) {
      this.nextBlink -= dt;
      if (this.nextBlink <= 0) {
        this.blinkTimer = 0.145;
        this.nextBlink = 2.6 + Math.random() * 2.8;
      }
      let w = 0;
      if (this.blinkTimer > 0) {
        this.blinkTimer -= dt;
        const p = 1 - Math.max(0, this.blinkTimer) / 0.145;
        w = Math.sin(p * Math.PI);
      }
      for (const bt of this.blinkTargets) {
        bt.mesh.morphTargetInfluences[bt.idx] = w;
      }
    }

    // Thuan's 10-bone damped spring-pendulum braid physics (Pass 13B!)
    if (this.hasPlaits) {
      const vx = (this.root.position.x - this.prevPos.x) / Math.max(0.001, dt);
      const vz = (this.root.position.z - this.prevPos.z) / Math.max(0.001, dt);
      const yawVel = wrapAngle(this.root.rotation.y - this.prevYaw) / Math.max(0.001, dt);
      this.prevPos.copy(this.root.position);
      this.prevYaw = this.root.rotation.y;

      const fwdSpeed = vx * Math.sin(this.root.rotation.y) + vz * Math.cos(this.root.rotation.y);
      const breeze = (isRaining ? 0.09 : 0.03) * Math.sin(this.time * 1.9);
      const k = 34.0;
      const damp = 6.2;

      const stepPendulum = (ang, vel, sideSign) => {
        const targetX = THREE.MathUtils.clamp(-fwdSpeed * 0.12 + breeze, -0.25, 0.35);
        const targetY = THREE.MathUtils.clamp(yawVel * 0.09 + sideSign * Math.sin(this.time * 1.2) * 0.025, -0.22, 0.22);
        vel.x += ((targetX - ang.x) * k - vel.x * damp) * dt;
        vel.y += ((targetY - ang.y) * k - vel.y * damp) * dt;
        ang.x += vel.x * dt;
        ang.y += vel.y * dt;
      };
      stepPendulum(this.plaitAngleL, this.plaitVelL, -1);
      stepPendulum(this.plaitAngleR, this.plaitVelR, 1);

      for (let i = 0; i < 5; i++) {
        const weight = 0.22 + (i / 4) * 0.42;
        if (this.plaitL[i]) {
          // Chest anti-clip clamp keeps forward swing gentle
          const rx = Math.max(-0.14, this.plaitAngleL.x) * weight;
          const rz = this.plaitAngleL.y * weight;
          this.tmpQ.setFromEuler(this.tmpE.set(rx, 0, rz));
          this.plaitL[i].quaternion.copy(this.plaitLRest[i]).multiply(this.tmpQ);
        }
        if (this.plaitR[i]) {
          const rx = Math.max(-0.14, this.plaitAngleR.x) * weight;
          const rz = this.plaitAngleR.y * weight;
          this.tmpQ.setFromEuler(this.tmpE.set(rx, 0, rz));
          this.plaitR[i].quaternion.copy(this.plaitRRest[i]).multiply(this.tmpQ);
        }
      }
    }
  }
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
function lerpAngle(a, b, t) {
  return a + wrapAngle(b - a) * t;
}

export function loadThuanGltf(gltfLoader) {
  return new Promise((resolve) => {
    gltfLoader.load('./assets/models/thuan.glb', (g) => resolve(g), undefined, () => resolve(null));
  });
}

export function placeThuanActor(scene, thuanG, floorY, nekoCenter, nekoFrontDir, doorCenter, interactables) {
  if (!thuanG) return null;
  // Counter sits along East wall facing West (-X); sideDir = (0,1,0) × (-1,0,0) = +Z (South toward doorway)
  const sideDir = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), nekoFrontDir).normalize();
  const tStart = new THREE.Vector3(nekoCenter.x, floorY, nekoCenter.z)
    .addScaledVector(nekoFrontDir, -0.88)
    .addScaledVector(sideDir, -0.22);
  const atShop = (fwdOff, sideOff) =>
    new THREE.Vector3(nekoCenter.x, floorY, nekoCenter.z)
      .addScaledVector(nekoFrontDir, fwdOff)
      .addScaledVector(sideDir, sideOff);

  const thuan = new LivingActor('Thuan', thuanG, scene, {
    startPos: tStart,
    lookRange: 2.6,
    walkSpeed: 0.78,
    counterGreetStationIndex: 4,
    rainShelterStationIndex: -1,
    prompt: 'Talk to Thuan',
    speaker: 'Thuan  (みなと商店)',
    dialogueLines: [
      'The rain always lingers down here by the seawall after the morning ferry pulls out.',
      "Grab a cold drink from the machines by R-WASH if you're heading out to the empty lot.",
    ],
    choice1Prompt: 'Did Ruta say anything about the late boat?',
    choice1Reply: 'Thuan: "She\'s waiting out by Berth 01. The tide looks calm enough — she\'ll want to talk before dusk."',
    choice2Prompt: 'Just browsing the shop for a moment.',
    choice2Reply: 'Thuan: "Take your time. Everything fresh came in on the early crate."',
    stations: [
      { name: 'Register', standPos: tStart.clone(), faceTarget: atShop(1.2, 0.0), minDur: 9, maxDur: 15 },
      { name: 'Center Shelf', standPos: atShop(-0.88, -1.25), faceTarget: atShop(0.8, -1.25), minDur: 8, maxDur: 13 },
      { name: 'Pastry Warmer', standPos: atShop(-0.86, 0.85), faceTarget: atShop(0.4, 0.95), minDur: 7, maxDur: 11 },
      { name: 'North Shelf', standPos: atShop(-0.88, -2.05), faceTarget: atShop(0.8, -2.15), minDur: 8, maxDur: 13 },
      { name: 'Maneki Neko', standPos: atShop(-0.88, 0.05), faceTarget: nekoCenter.clone(), minDur: 7, maxDur: 12 },
    ],
  });
  // Soft eye-level beauty fill light inside Minato Shōten (customer side of counter)
  const bFill = new THREE.PointLight(0xfff5ec, 1.85, 4.8, 1.8);
  bFill.position.copy(tStart).add(new THREE.Vector3(0, 1.45, 0)).addScaledVector(nekoFrontDir, 1.65);
  scene.add(bFill);
  interactables.push(thuan.interactable);
  return thuan;
}

export async function loadRutaActor(scene, gltfLoader, vendingGlowLight, interactables) {
  const rutaG = await new Promise((resolve) => {
    gltfLoader.load('./assets/models/ruta.glb', (g) => resolve(g), undefined, () => resolve(null));
  });
  if (!rutaG) return null;
  const rStart = u2t(-2.1, 0.06, -11.4);
  const rFwd = u2t(0.45, 0, -0.89).normalize();
  const ruta = new LivingActor('Ruta', rutaG, scene, {
    startPos: rStart,
    lookRange: 2.8,
    walkSpeed: 1.05,
    rainHurrySpeed: 1.42,
    rainShelterStationIndex: 4,
    counterGreetStationIndex: -1,
    vendingLight: vendingGlowLight,
    prompt: 'Talk to Ruta',
    speaker: 'Ruta  (渡船場 • Berth 01)',
    dialogueLines: [
      'Minato-Maru is fueled and tied off. Strange how quiet the cove gets once the cicadas start.',
      'If the drizzle turns heavy, wait under the shelter or catch Thuan inside the shop.',
    ],
    choice1Prompt: 'Where does the coastal road up East go?',
    choice1Reply: 'Ruta: "Straight along the headland motorway. Too dangerous on foot — stick to the harbour today."',
    choice2Prompt: "Thanks, I'll take a look around town.",
    choice2Reply: 'Ruta: "Try the Empty Lot past the brick warehouse when the dusk lamps come on."',
    stations: [
      { name: 'Watch Boat', standPos: rStart.clone(), faceTarget: rStart.clone().addScaledVector(rFwd, 8), minDur: 8, maxDur: 14 },
      { name: 'Diesel Pump', standPos: u2t(-1.35, 0.06, -12.6), faceTarget: u2t(-0.35, 1.25, -12.6), minDur: 7, maxDur: 11 },
      { name: 'South Pier', standPos: u2t(-1.60, 0.06, -19.2), path: [u2t(-2.20, 0.06, -16.0)], faceTarget: u2t(5.38, 0.8, -18.2), minDur: 8, maxDur: 13 },
      {
        name: 'Vending Machine',
        standPos: u2t(11.35, 0.08, 5.15),
        path: [u2t(-2.10, 0.06, -7.20), u2t(4.50, 0.08, -2.50), u2t(11.35, 0.08, 3.80)],
        exitPath: [u2t(11.35, 0.08, 3.80), u2t(4.50, 0.08, -2.50), u2t(-2.10, 0.06, -7.20)],
        faceTarget: u2t(11.35, 1.2, 6.45),
        triggerVendingEffect: true,
        minDur: 8, maxDur: 11,
      },
      { name: 'Ferry Shelter', standPos: u2t(-4.05, 0.06, -13.8), faceTarget: u2t(2.0, 1.2, -15.5), minDur: 9, maxDur: 14 },
    ],
  });
  // Subtle sky-bounce fill on Berth 01
  const rFill = new THREE.PointLight(0xeef6ff, 2.4, 5.0, 1.7);
  rFill.position.copy(rStart).add(new THREE.Vector3(0, 1.65, 0)).addScaledVector(rFwd, 1.85);
  scene.add(rFill);
  interactables.push(ruta.interactable);
  return ruta;
}

export async function loadLivingActors(scene, gltfLoader, floorY, nekoCenter, nekoFrontDir, vendingGlowLight, interactables) {
  const [thuanG, ruta] = await Promise.all([
    loadThuanGltf(gltfLoader),
    loadRutaActor(scene, gltfLoader, vendingGlowLight, interactables),
  ]);
  const out = [];
  const thuan = placeThuanActor(scene, thuanG, floorY, nekoCenter, nekoFrontDir, null, interactables);
  if (thuan) out.push(thuan);
  if (ruta) out.push(ruta);
  return out;
}

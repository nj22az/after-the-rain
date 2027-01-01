import * as THREE from '../vendor/three.module.js';

/**
 * 100% original Three.js living-character facial & upper-body animation rig
 * inspired by the realism principles of modern browser head rigs (no code copied).
 *
 * Drives thuan.glb & ruta.glb's existing 52 ARKit blendshapes + additive bones:
 *  - Critically damped ARKit expression solver with subtle natural L/R asymmetry
 *  - Expressive moods (neutral, warm, curious, rain, listening)
 *  - Autonomous eye micro-saccades + eyelid-follows-gaze coupling
 *  - Coordinated Eye -> Head -> Neck -> Chest gaze tracking (zero eerie cross-town staring)
 *  - Variable blinking + natural double-blinks + gaze-shift blinks
 *  - Asymmetric respiratory breathing (chest, spine.02, clavicle.L/R)
 *  - Real-time phoneme/syllable viseme lip-sync + speech-timed brow emphasis & nods
 */

const ARKIT_NAMES = [
  'browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight',
  'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight',
  'eyeBlinkLeft', 'eyeBlinkRight',
  'eyeLookDownLeft', 'eyeLookDownRight', 'eyeLookInLeft', 'eyeLookInRight',
  'eyeLookOutLeft', 'eyeLookOutRight', 'eyeLookUpLeft', 'eyeLookUpRight',
  'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight',
  'jawForward', 'jawLeft', 'jawOpen', 'jawRight',
  'mouthClose', 'mouthDimpleLeft', 'mouthDimpleRight', 'mouthFrownLeft', 'mouthFrownRight',
  'mouthFunnel', 'mouthLeft', 'mouthLowerDownLeft', 'mouthLowerDownRight',
  'mouthPressLeft', 'mouthPressRight', 'mouthPucker', 'mouthRight',
  'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper',
  'mouthSmileLeft', 'mouthSmileRight', 'mouthStretchLeft', 'mouthStretchRight',
  'mouthUpperUpLeft', 'mouthUpperUpRight', 'noseSneerLeft', 'noseSneerRight', 'tongueOut',
];

const ARKIT_INDEX = Object.fromEntries(ARKIT_NAMES.map((n, i) => [n, i]));

const MOOD_PRESETS = {
  neutral: {
    mouthSmileLeft: 0.10, mouthSmileRight: 0.10,
    browInnerUp: 0.04, eyeSquintLeft: 0.03, eyeSquintRight: 0.03,
  },
  warm: {
    mouthSmileLeft: 0.40, mouthSmileRight: 0.38,
    cheekSquintLeft: 0.26, cheekSquintRight: 0.24,
    eyeSquintLeft: 0.24, eyeSquintRight: 0.22,
    mouthDimpleLeft: 0.16, mouthDimpleRight: 0.15,
    browInnerUp: 0.05, browOuterUpLeft: 0.03, browOuterUpRight: 0.02,
  },
  curious: {
    browInnerUp: 0.18, browOuterUpLeft: 0.14, browOuterUpRight: 0.12,
    eyeWideLeft: 0.05, eyeWideRight: 0.04,
    mouthSmileLeft: 0.14, mouthSmileRight: 0.12,
  },
  rain: {
    eyeSquintLeft: 0.36, eyeSquintRight: 0.34,
    browDownLeft: 0.28, browDownRight: 0.25,
    noseSneerLeft: 0.10, noseSneerRight: 0.09,
    mouthFrownLeft: 0.11, mouthFrownRight: 0.10,
    mouthPressLeft: 0.14, mouthPressRight: 0.14,
  },
  listening: {
    mouthSmileLeft: 0.27, mouthSmileRight: 0.25,
    cheekSquintLeft: 0.12, cheekSquintRight: 0.11,
    browInnerUp: 0.12, browOuterUpLeft: 0.08, browOuterUpRight: 0.07,
    eyeWideLeft: 0.06, eyeWideRight: 0.05,
  },
};

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function isFastShape(idx) {
  const n = ARKIT_NAMES[idx];
  return n.startsWith('eyeBlink') || n.startsWith('eyeLook') || n.startsWith('jaw') || n.startsWith('mouthClose') ||
    n.startsWith('mouthFunnel') || n.startsWith('mouthPucker') || n.startsWith('mouthPress') ||
    n.startsWith('mouthLowerDown') || n.startsWith('mouthUpperUp') || n.startsWith('mouthRoll') ||
    n.startsWith('mouthStretch') || n.startsWith('mouthShrug') || n === 'tongueOut';
}

export class ActorLifeRig {
  constructor(name, root) {
    this.name = name;
    this.root = root;
    this.asym = name === 'Thuan' ? 0.06 : -0.055; // Subtle organic L/R asymmetry

    // Map all 52 ARKit blendshapes across face meshes
    this.morphTargets = Array.from({ length: ARKIT_NAMES.length }, () => []);
    this.bones = {
      spine01: null,
      spine02: null,
      chest: null,
      clavicleL: null,
      clavicleR: null,
      neck: null,
      head: null,
      eyeL: null,
      eyeR: null,
      jaw: null,
    };

    root.traverse((o) => {
      const low = (o.name || '').toLowerCase();
      const norm = low.replace(/[._-]/g, '');
      if (!this.bones.spine01 && norm === 'spine01') this.bones.spine01 = o;
      if (!this.bones.spine02 && norm === 'spine02') this.bones.spine02 = o;
      if (!this.bones.chest && norm === 'chest') this.bones.chest = o;
      if (!this.bones.clavicleL && norm === 'claviclel') this.bones.clavicleL = o;
      if (!this.bones.clavicleR && norm === 'clavicler') this.bones.clavicleR = o;
      if (!this.bones.neck && norm === 'neck') this.bones.neck = o;
      if (!this.bones.head && norm === 'head') this.bones.head = o;
      if (!this.bones.eyeL && norm === 'eyel') this.bones.eyeL = o;
      if (!this.bones.eyeR && norm === 'eyer') this.bones.eyeR = o;
      if (!this.bones.jaw && (norm === 'cjaw' || norm === 'jaw')) this.bones.jaw = o;

      if (o.isMesh && o.morphTargetDictionary && o.morphTargetInfluences) {
        const isFace = /face/i.test(o.name || '') || Object.keys(o.morphTargetDictionary).length >= 40;
        if (!isFace) return;
        for (const [key, idx] of Object.entries(o.morphTargetDictionary)) {
          if (ARKIT_INDEX[key] !== undefined) {
            this.morphTargets[ARKIT_INDEX[key]].push({ mesh: o, idx });
          }
        }
      }
    });

    this.curW = new Float32Array(ARKIT_NAMES.length);
    this.tgtW = new Float32Array(ARKIT_NAMES.length);

    this.mood = 'neutral';
    this.forcedMood = null;
    this.time = Math.random() * 12;
    this.breathPhase = Math.random() * Math.PI * 2;

    // Blink state (with natural occasional double-blinks)
    this.nextBlink = 2.1 + Math.random() * 3.0;
    this.blinkTimer = -1;
    this.blinkDur = 0.145;
    this.doubleBlinkPending = false;

    // Saccades & gaze state
    this.nextSaccade = 0.8 + Math.random() * 2.0;
    this.saccadeYaw = 0;
    this.saccadePitch = 0;
    this.curHeadYaw = 0;
    this.curHeadPitch = 0;
    this.curHeadRoll = 0;
    this.curEyeYaw = 0;
    this.curEyePitch = 0;
    this.prevTargetHeadYaw = 0;

    // Listening micro-nods
    this.nextNod = 2.8 + Math.random() * 2.6;
    this.nodTimer = -1;

    // Lip-sync speech queue
    this.visemeQueue = [];
    this.speechElapsed = 0;
    this.speechDuration = 0;
    this.speaking = false;

    // Reusable math temporaries (zero per-frame allocations)
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._pos = new THREE.Vector3();
  }

  setMood(name) {
    if (name && MOOD_PRESETS[name]) {
      this.mood = name;
      this.forcedMood = name;
    } else {
      this.forcedMood = null;
    }
  }

  speak(text, mood = 'warm', duration) {
    if (mood && MOOD_PRESETS[mood]) this.mood = mood;
    const clean = String(text || '').replace(/^[^:]{1,20}:\s*/, '').replace(/["“”]/g, '').trim();
    this.visemeQueue.length = 0;
    this.speechElapsed = 0;
    if (!clean) {
      this.speaking = false;
      this.speechDuration = 0;
      return;
    }

    let t = 0;
    const n = clean.length;
    for (let i = 0; i < n; i++) {
      const ch = clean[i].toLowerCase();
      const next = i + 1 < n ? clean[i + 1].toLowerCase() : '';

      if (ch === ' ') {
        t += 0.032;
        continue;
      }
      if (ch === ',' || ch === ';' || ch === '—') {
        this.visemeQueue.push({ t0: t, t1: t + 0.16, kind: 'pause', accent: 0 });
        t += 0.16;
        continue;
      }
      if (ch === '.' || ch === '!' || ch === '?') {
        this.visemeQueue.push({ t0: t, t1: t + 0.24, kind: 'pause', accent: ch === '?' ? 1 : 0 });
        t += 0.24;
        continue;
      }

      let kind = 'dental';
      let dur = 0.068;
      let accent = 0;

      if (ch === 't' && next === 'h') {
        kind = 'th'; dur = 0.08; i++;
      } else if (ch === 'm' || ch === 'b' || ch === 'p') {
        kind = 'bilabial'; dur = 0.072;
      } else if (ch === 'o' || ch === 'u' || ch === 'w') {
        kind = 'round'; dur = 0.088; accent = (i % 7 === 0) ? 0.8 : 0.3;
      } else if (ch === 'a' || ch === 'e') {
        kind = 'open'; dur = 0.092; accent = (i % 5 === 0) ? 1.0 : 0.4;
      } else if (ch === 'i' || ch === 'y') {
        kind = 'wide'; dur = 0.078; accent = 0.25;
      } else if (ch === 'f' || ch === 'v') {
        kind = 'labio'; dur = 0.072;
      } else if (/[a-z]/.test(ch)) {
        kind = 'dental'; dur = 0.062;
      } else {
        continue;
      }
      this.visemeQueue.push({ t0: t, t1: t + dur, kind, accent });
      t += dur;
    }

    this.speechDuration = t + 0.18;
    // Fit the existing mouth poses to the actual clip when audio is enabled.
    if (Number.isFinite(duration) && duration > 0) {
      const scale = duration / this.speechDuration;
      for (const pose of this.visemeQueue) {
        pose.t0 *= scale;
        pose.t1 *= scale;
      }
      this.speechDuration = duration;
    }
    this.speaking = this.visemeQueue.length > 0;
    // Slight anticipatory eyebrow lift on starting a line
    this.nodTimer = 0.38;
  }

  stopSpeaking() {
    this.visemeQueue.length = 0;
    this.speaking = false;
    this.speechElapsed = 0;
    this.speechDuration = 0;
  }

  _addTarget(name, value) {
    const idx = ARKIT_INDEX[name];
    if (idx === undefined) return;
    this.tgtW[idx] = Math.min(1.0, Math.max(0.0, this.tgtW[idx] + value));
  }

  update(dt, ctx) {
    this.time += dt;
    dt = Math.min(dt, 0.05);

    const {
      playerPos,
      rootPos,
      rootYaw,
      isTalking = false,
      isMoving = false,
      isRaining = false,
      lookRange = 2.8,
      stationName = '',
    } = ctx;

    // 1. Choose mood automatically when not forced
    if (this.forcedMood) {
      this.mood = this.forcedMood;
    } else if (this.speaking) {
      this.mood = isRaining ? 'rain' : 'warm';
    } else if (isTalking) {
      this.mood = 'listening';
    } else if (isRaining && this.name === 'Maggie') {
      this.mood = 'rain';
    } else if (playerPos && rootPos.distanceTo(playerPos) < lookRange) {
      this.mood = 'warm';
    } else if (/shelf|pump|neko|vending|warmer/i.test(stationName)) {
      this.mood = 'curious';
    } else {
      this.mood = 'neutral';
    }

    // Reset target blendshape buffer
    this.tgtW.fill(0);

    // Apply mood preset with organic L/R asymmetry
    const preset = MOOD_PRESETS[this.mood] || MOOD_PRESETS.neutral;
    for (const [k, v] of Object.entries(preset)) {
      let val = v;
      if (k.endsWith('Left')) val *= (1 + this.asym);
      else if (k.endsWith('Right')) val *= (1 - this.asym);
      this._addTarget(k, val);
    }

    // 2. Coordinated Gaze (Eye micro-saccades + polite close-range player tracking)
    const dPlayer = playerPos ? rootPos.distanceTo(playerPos) : 99;
    const engage = Boolean(playerPos && (dPlayer < lookRange || isTalking || this.speaking));

    this.nextSaccade -= dt;
    if (this.nextSaccade <= 0) {
      this.nextSaccade = engage ? (1.4 + Math.random() * 2.2) : (0.9 + Math.random() * 2.4);
      const amp = engage ? 0.038 : 0.095;
      this.saccadeYaw = (Math.random() - 0.5) * 2 * amp;
      this.saccadePitch = (Math.random() - 0.5) * 1.4 * amp;
    }

    let tgtHeadYaw = this.saccadeYaw * 0.45;
    let tgtHeadPitch = this.saccadePitch * 0.35;
    let tgtHeadRoll = Math.sin(this.time * 0.65) * 0.025 + (isTalking ? 0.055 : 0.0);
    let tgtEyeYaw = this.saccadeYaw;
    let tgtEyePitch = this.saccadePitch;

    if (engage && playerPos) {
      const dx = playerPos.x - rootPos.x;
      const dz = playerPos.z - rootPos.z;
      const dy = playerPos.y - (rootPos.y + 1.54);
      const relYaw = wrapAngle(Math.atan2(dx, dz) - rootYaw);
      tgtHeadYaw = THREE.MathUtils.clamp(relYaw, -0.68, 0.68);
      // Negative pitch in Three.js looks slightly UP toward the camera eyes; keep close-ups level!
      tgtHeadPitch = THREE.MathUtils.clamp(-Math.atan2(dy, Math.max(0.45, Math.hypot(dx, dz))) - 0.05, -0.26, 0.16);
      tgtEyeYaw = THREE.MathUtils.clamp(relYaw - this.curHeadYaw, -0.22, 0.22) + this.saccadeYaw * 0.6;
      tgtEyePitch = THREE.MathUtils.clamp(tgtHeadPitch - this.curHeadPitch, -0.14, 0.14) + this.saccadePitch * 0.6;
    }

    // Trigger natural blink on large gaze shifts (> 0.35 rad)
    if (Math.abs(tgtHeadYaw - this.prevTargetHeadYaw) > 0.35 && this.blinkTimer <= 0) {
      this.blinkTimer = this.blinkDur;
      this.nextBlink = 2.4 + Math.random() * 2.8;
    }
    this.prevTargetHeadYaw = tgtHeadYaw;

    const headRate = 1 - Math.exp(-dt * (engage ? 5.2 : 3.2));
    const eyeRate = 1 - Math.exp(-dt * 18.0);
    this.curHeadYaw = THREE.MathUtils.lerp(this.curHeadYaw, tgtHeadYaw, headRate);
    this.curHeadPitch = THREE.MathUtils.lerp(this.curHeadPitch, tgtHeadPitch, headRate);
    this.curHeadRoll = THREE.MathUtils.lerp(this.curHeadRoll, tgtHeadRoll, 1 - Math.exp(-dt * 3.0));
    this.curEyeYaw = THREE.MathUtils.lerp(this.curEyeYaw, tgtEyeYaw, eyeRate);
    this.curEyePitch = THREE.MathUtils.lerp(this.curEyePitch, tgtEyePitch, eyeRate);

    // Speech & listening gentle micro-nods
    if (isTalking && !this.speaking) {
      this.nextNod -= dt;
      if (this.nextNod <= 0) {
        this.nextNod = 3.2 + Math.random() * 2.8;
        this.nodTimer = 0.42;
      }
    }
    let nodPitch = 0;
    if (this.nodTimer > 0) {
      this.nodTimer -= dt;
      const p = 1 - Math.max(0, this.nodTimer) / 0.42;
      nodPitch = Math.sin(p * Math.PI) * 0.085;
    }

    // 3. Phoneme/Syllable Viseme Lip-Sync + Speech Brow Emphasis
    if (this.speaking) {
      this.speechElapsed += dt;
      if (this.speechElapsed >= this.speechDuration) {
        this.stopSpeaking();
      } else {
        let active = null;
        for (let i = 0; i < this.visemeQueue.length; i++) {
          const kv = this.visemeQueue[i];
          if (this.speechElapsed >= kv.t0 && this.speechElapsed <= kv.t1) {
            active = kv;
            break;
          }
        }
        if (active && active.kind !== 'pause') {
          const dur = Math.max(0.02, active.t1 - active.t0);
          const ph = (this.speechElapsed - active.t0) / dur;
          const env = Math.sin(ph * Math.PI); // Smooth open-peak-close envelope
          switch (active.kind) {
            case 'bilabial':
              this._addTarget('mouthClose', 0.56 * env);
              this._addTarget('mouthPressLeft', 0.42 * env);
              this._addTarget('mouthPressRight', 0.42 * env);
              this._addTarget('jawOpen', 0.03 * env);
              break;
            case 'round':
              this._addTarget('mouthFunnel', 0.52 * env);
              this._addTarget('mouthPucker', 0.36 * env);
              this._addTarget('jawOpen', 0.28 * env);
              break;
            case 'open':
              this._addTarget('jawOpen', 0.44 * env);
              this._addTarget('mouthLowerDownLeft', 0.34 * env);
              this._addTarget('mouthLowerDownRight', 0.32 * env);
              this._addTarget('mouthUpperUpLeft', 0.14 * env);
              this._addTarget('mouthUpperUpRight', 0.14 * env);
              break;
            case 'wide':
              this._addTarget('mouthStretchLeft', 0.34 * env);
              this._addTarget('mouthStretchRight', 0.32 * env);
              this._addTarget('mouthSmileLeft', 0.20 * env);
              this._addTarget('mouthSmileRight', 0.18 * env);
              this._addTarget('jawOpen', 0.16 * env);
              break;
            case 'labio':
              this._addTarget('mouthRollLower', 0.38 * env);
              this._addTarget('mouthUpperUpLeft', 0.18 * env);
              this._addTarget('mouthUpperUpRight', 0.18 * env);
              this._addTarget('jawOpen', 0.10 * env);
              break;
            case 'th':
              this._addTarget('jawOpen', 0.18 * env);
              this._addTarget('tongueOut', 0.09 * env);
              this._addTarget('mouthShrugUpper', 0.12 * env);
              break;
            default: // dental
              this._addTarget('jawOpen', 0.17 * env);
              this._addTarget('mouthShrugUpper', 0.14 * env);
              break;
          }
          if (active.accent > 0) {
            this._addTarget('browInnerUp', 0.14 * active.accent * env);
            this._addTarget('browOuterUpLeft', 0.10 * active.accent * env);
            this._addTarget('browOuterUpRight', 0.09 * active.accent * env);
            nodPitch += 0.022 * active.accent * env;
          }
        }
      }
    }

    // 4. Natural Variable Blinking + 18% Double-Blink
    this.nextBlink -= dt;
    if (this.nextBlink <= 0) {
      this.blinkTimer = this.blinkDur;
      if (this.doubleBlinkPending) {
        this.doubleBlinkPending = false;
        this.nextBlink = 2.6 + Math.random() * 2.8;
      } else if (Math.random() < 0.18) {
        this.doubleBlinkPending = true;
        this.nextBlink = 0.22;
      } else {
        this.nextBlink = 2.4 + Math.random() * 3.0;
      }
    }
    if (this.blinkTimer > 0) {
      this.blinkTimer -= dt;
      const p = 1 - Math.max(0, this.blinkTimer) / this.blinkDur;
      const bw = Math.sin(p * Math.PI);
      this._addTarget('eyeBlinkLeft', bw);
      this._addTarget('eyeBlinkRight', bw);
    }

    // 5. Eyelid-Follows-Gaze ARKit coupling (eyeLook*)
    const lookX = THREE.MathUtils.clamp(this.curEyeYaw / 0.22, -1, 1);
    const lookY = THREE.MathUtils.clamp(this.curEyePitch / 0.14, -1, 1);
    if (lookX > 0) {
      this._addTarget('eyeLookOutLeft', lookX * 0.55);
      this._addTarget('eyeLookInRight', lookX * 0.55);
    } else if (lookX < 0) {
      this._addTarget('eyeLookInLeft', -lookX * 0.55);
      this._addTarget('eyeLookOutRight', -lookX * 0.55);
    }
    if (lookY > 0) {
      this._addTarget('eyeLookDownLeft', lookY * 0.45);
      this._addTarget('eyeLookDownRight', lookY * 0.45);
    } else if (lookY < 0) {
      this._addTarget('eyeLookUpLeft', -lookY * 0.45);
      this._addTarget('eyeLookUpRight', -lookY * 0.45);
    }

    // 6. Critically damped ARKit blendshape application
    const fastLerp = 1 - Math.exp(-dt * 26.0);
    const slowLerp = 1 - Math.exp(-dt * 5.6);
    for (let i = 0; i < ARKIT_NAMES.length; i++) {
      const k = isFastShape(i) ? fastLerp : slowLerp;
      this.curW[i] += (this.tgtW[i] - this.curW[i]) * k;
      const list = this.morphTargets[i];
      if (!list.length) continue;
      const val = this.curW[i];
      for (let j = 0; j < list.length; j++) {
        list[j].mesh.morphTargetInfluences[list[j].idx] = val;
      }
    }

    // 7. Additive Coordinated Upper-Body Breathing + Gaze Distribution (chest 12% + neck 36% + head 52%)
    const breathFreq = isMoving ? (isRaining ? 2.35 : 1.95) : 1.50; // rad/s (~14.5 breaths/min idle)
    this.breathPhase += dt * breathFreq;
    // Asymmetric human inhale (quicker rise) / exhale (slower settle)
    const rawS = Math.sin(this.breathPhase);
    const breath = rawS * 0.68 + Math.sin(this.breathPhase * 2 - 0.6) * 0.16;

    const mulBone = (bone, rx, ry, rz) => {
      if (!bone) return;
      if (Math.abs(rx) < 0.0002 && Math.abs(ry) < 0.0002 && Math.abs(rz) < 0.0002) return;
      this._q.setFromEuler(this._e.set(rx, ry, rz, 'YXZ'));
      bone.quaternion.multiply(this._q);
    };

    const totalPitch = this.curHeadPitch + nodPitch;
    mulBone(this.bones.spine02, breath * 0.012, 0, 0);
    mulBone(this.bones.chest, totalPitch * 0.12 + breath * 0.022, this.curHeadYaw * 0.12, 0);
    mulBone(this.bones.clavicleL, 0, 0, breath * 0.018);
    mulBone(this.bones.clavicleR, 0, 0, -breath * 0.018);
    mulBone(this.bones.neck, totalPitch * 0.36, this.curHeadYaw * 0.36, this.curHeadRoll * 0.35);
    mulBone(this.bones.head, totalPitch * 0.52, this.curHeadYaw * 0.52, this.curHeadRoll * 0.65);

    // NOTE: Do NOT rotate eyeL/eyeR bones directly — thuan.glb/ruta.glb use non-standard local eye bone axes
    // that roll eyeballs into sockets under additive Euler offsets; drive gaze via ARKit eyeLook* morphs + head/neck/chest!
  }

  getDebugState() {
    return {
      mood: this.mood,
      speaking: this.speaking,
      morphCount: this.morphTargets.filter((l) => l.length > 0).length,
      jawOpen: +this.curW[ARKIT_INDEX.jawOpen].toFixed(3),
      smile: +((this.curW[ARKIT_INDEX.mouthSmileLeft] + this.curW[ARKIT_INDEX.mouthSmileRight]) * 0.5).toFixed(3),
      blink: +((this.curW[ARKIT_INDEX.eyeBlinkLeft] + this.curW[ARKIT_INDEX.eyeBlinkRight]) * 0.5).toFixed(3),
      browInnerUp: +this.curW[ARKIT_INDEX.browInnerUp].toFixed(3),
      gazeYawDeg: +THREE.MathUtils.radToDeg(this.curHeadYaw).toFixed(1),
      gazePitchDeg: +THREE.MathUtils.radToDeg(this.curHeadPitch).toFixed(1),
      hasEyes: Boolean(this.bones.eyeL && this.bones.eyeR),
      hasChest: Boolean(this.bones.chest),
    };
  }
}

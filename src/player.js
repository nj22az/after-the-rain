import * as THREE from '../vendor/three.module.js';
import { u2t, uYaw } from './coords.js';

/**
 * First-person walkthrough controller supporting:
 *  - WASD / Arrows + Shift jog
 *  - PointerLock click-to-look + drag-to-look fallback (smooth on Safari & headless Chrome)
 *  - Mobile / iOS touch virtual joystick & look drag
 *  - Box collision resolution, lower boat stage elevation step
 *  - East coastal motorway soft-boundary turnback narrative
 *  - 1-6 quick warps, E interactables, Minato Shoten door chime trigger
 */
export class PlayerController {
  constructor(camera, domElement, colliders, interactables, callbacks) {
    this.camera = camera;
    this.dom = domElement;
    this.colliders = colliders;
    this.interactables = interactables;
    this.cb = callbacks;

    this.pos = u2t(-12.0, 1.95, -7.2);
    this.eyeHeight = 1.65;
    this.yaw = Math.atan2(-(6.0 - -12.0), -(-10.5 - 7.2)); // Hero view: Minato Shoten, R-WASH, Co-op & Main Street
    this.pitch = -0.05;
    this.radius = 0.34;
    this.keys = new Set();
    this.stepTimer = 0;
    this.dragging = false;
    this.lastX = 0;
    this.lastY = 0;
    this.touchMove = { x: 0, y: 0 };
    this.frozen = false;
    this.turnBackTimer = 0;
    this.lastChimeTime = -99;
    this.inShopBefore = false;
    this.shopDoorCenter = new THREE.Vector3(-3.2, 0.12, -5.2);
    this.activeInteractable = null;
    this.activePromptText = null;

    this.warps = [
      { pos: new THREE.Vector3(-3.5, 0.17, -7.2), yaw: uYaw(90), label: 'Minato Shōten' },
      { pos: u2t(-12.0, 0.30, -7.2), yaw: Math.atan2(-(6.0 - -12.0), -(-10.5 - 7.2)), label: 'Main Street' },
      { pos: u2t(8.0, 0.18, 5.8), yaw: uYaw(0), label: 'R-WASH Laundry' },
      { pos: u2t(25.5, 0.12, 4.2), yaw: uYaw(18), label: 'Fisheries Co-op' },
      { pos: u2t(-2.6, 0.12, -21.0), yaw: uYaw(16), label: 'Arrival Boat Quay' },
      { pos: u2t(44.3, 0.12, 2.4), yaw: uYaw(0), label: 'Empty Lot (空き地)' },
      { pos: new THREE.Vector3(-36.50, 0.13, -7.25), yaw: 0, label: 'Marine Electrical School' },
    ];

    this.bindEvents();
    this.applyCamera();
  }

  bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      this.keys.add(e.code);
      if (e.code === 'KeyL') this.cb.onToggleDusk?.();
      if (e.code === 'KeyR') this.cb.onToggleRain?.();
      if (e.code === 'KeyH') this.cb.onToggleHud?.();
      if (e.code === 'KeyE') this.tryInteract();
      if (e.code === 'Escape') this.cb.onCloseDialogue?.();
      if (e.code.startsWith('Digit')) {
        const n = parseInt(e.code.slice(5), 10);
        if (n >= 1 && n <= 7) this.warpTo(n - 1);
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));

    this.dom.addEventListener('mousedown', (e) => {
      if (e.button === 0 || e.button === 2) {
        this.dragging = true;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.cb.onUserInteract?.();
      }
    });
    window.addEventListener('mouseup', () => { this.dragging = false; });
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === this.dom) {
        this.yaw -= e.movementX * 0.0022;
        this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.0022, -1.25, 1.25);
      } else if (this.dragging && !this.frozen) {
        const dx = e.clientX - this.lastX;
        const dy = e.clientY - this.lastY;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.yaw -= dx * 0.004;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.004, -1.25, 1.25);
      }
    });
    this.dom.addEventListener('contextmenu', (e) => e.preventDefault());

    // Touch look on canvas right half / non-joystick touches
    let lookTouchId = null;
    this.dom.addEventListener('touchstart', (e) => {
      this.cb.onUserInteract?.();
      for (const t of e.changedTouches) {
        if (t.clientX > window.innerWidth * 0.35 && lookTouchId === null) {
          lookTouchId = t.identifier;
          this.lastX = t.clientX;
          this.lastY = t.clientY;
        }
      }
    }, { passive: true });
    this.dom.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === lookTouchId && !this.frozen) {
          const dx = t.clientX - this.lastX;
          const dy = t.clientY - this.lastY;
          this.lastX = t.clientX;
          this.lastY = t.clientY;
          this.yaw -= dx * 0.005;
          this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.005, -1.15, 1.15);
        }
      }
    }, { passive: true });
    this.dom.addEventListener('touchend', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === lookTouchId) lookTouchId = null;
      }
    }, { passive: true });
  }

  warpTo(index) {
    const w = this.warps[index];
    if (!w) return;
    this.cb.onBeforeWarp?.(index);
    this.pos.set(w.pos.x, w.pos.y + this.eyeHeight, w.pos.z);
    this.yaw = w.yaw;
    this.pitch = -0.02;
    this.cb.onSubtitle?.(`Location: ${w.label}`, 2.2);
    this.applyCamera();
  }

  setPose(pos, yaw, pitch = -0.02) {
    this.pos.copy(pos);
    this.yaw = yaw;
    this.pitch = pitch;
    this.applyCamera();
  }

  tryInteract() {
    if (!this.activeInteractable) return false;
    this.cb.onInteract?.(this.activeInteractable);
    this.syncPrompt();
    return true;
  }

  syncPrompt() {
    let best = null;
    let bestD = Infinity;
    for (const it of this.interactables) {
      const d = this.pos.distanceTo(it.pos);
      if (d < it.range && d < bestD) {
        best = it;
        bestD = d;
      }
    }
    const nextPrompt = best ? best.prompt : null;
    if (best !== this.activeInteractable || nextPrompt !== this.activePromptText) {
      this.activeInteractable = best;
      this.activePromptText = nextPrompt;
      this.cb.onPromptChange?.(nextPrompt);
    }
  }

  groundHeightAt(tx, tz) {
    // Unity uz = -tz
    const uz = -tz;
    // Lower east boarding stage (uX=+0.8..+3.5, uZ=-11.7..-24.3)
    if (tx >= 1.9 && tx <= 3.6 && uz <= -11.7 && uz >= -24.3) return -0.52;
    if (tx >= 0.8 && tx < 1.9 && uz <= -10.4 && uz >= -12.8) {
      return THREE.MathUtils.lerp(0.06, -0.52, (tx - 0.8) / 1.1);
    }
    if (uz <= -8.5) return 0.06;
    // Relocated Empty Lot (空き地) on East parcel X[37.6..51.0], uZ[4.2..17.0]
    if (tx >= 37.6 && tx <= 51.0 && uz >= 4.2 && uz <= 17.0) return 0.11;
    // Marine Electrical School interior floor (W2: X[-48.05..-31.34], uZ[6.22..17.58])
    if (tx >= -48.05 && tx <= -31.34 && uz >= 6.22 && uz <= 17.58) return 0.12;
    if (uz >= 2.2) return 0.08;
    return 0.03;
  }

  resolveHorizontalCollisions(nextX, nextZ) {
    const footY = this.pos.y - this.eyeHeight;
    let x = THREE.MathUtils.clamp(nextX, -54.0, 56.0);
    let z = nextZ;
    for (const c of this.colliders) {
      const b = c.box;
      if (footY > b.max.y || footY + 1.5 < b.min.y) continue;
      const cx = THREE.MathUtils.clamp(x, b.min.x, b.max.x);
      const cz = THREE.MathUtils.clamp(z, b.min.z, b.max.z);
      const dx = x - cx;
      const dz = z - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq < this.radius * this.radius) {
        if (dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          x += (dx / d) * (this.radius - d);
          z += (dz / d) * (this.radius - d);
        } else {
          z += this.radius;
        }
      }
    }
    return { x, z };
  }

  applyCamera() {
    this.camera.position.copy(this.pos);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.z = 0;
  }

  update(dt, elapsed) {
    // Narrative Motorway Soft-Boundary Turnback (uX > 52.5 near East approach curve)
    if (this.pos.x > 52.5 && -this.pos.z > -6.0 && -this.pos.z < 10.0) {
      this.turnBackTimer = 1.2;
      this.cb.onSubtitle?.("Better not walk up the coastal motorway — it's too dangerous on foot.", 3.6);
      this.pos.x = 46.2;
      this.pos.z = 1.8;
      this.yaw = Math.PI / 2;
      this.applyCamera();
      return;
    }

    if (!this.frozen) {
      let fwd = 0;
      let side = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) side += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) side -= 1;
      fwd += this.touchMove.y;
      side += this.touchMove.x;

      const moving = Math.abs(fwd) > 0.05 || Math.abs(side) > 0.05;
      if (moving) {
        const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 1.85 : 1.0;
        const speed = 3.2 * sprint;
        const fDir = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        const rDir = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
        const delta = fDir.multiplyScalar(fwd).addScaledVector(rDir, side);
        if (delta.lengthSq() > 1) delta.normalize();
        const res = this.resolveHorizontalCollisions(
          this.pos.x + delta.x * speed * dt,
          this.pos.z + delta.z * speed * dt
        );
        this.pos.x = res.x;
        this.pos.z = res.z;

        const targetY = this.groundHeightAt(this.pos.x, this.pos.z) + this.eyeHeight;
        this.pos.y = THREE.MathUtils.lerp(this.pos.y, targetY, Math.min(1, dt * 12));

        this.stepTimer -= dt * (sprint > 1 ? 1.45 : 1.0);
        if (this.stepTimer <= 0) {
          this.stepTimer = 0.46;
          const insideShop = this.pos.x >= -7.8 && this.pos.x <= 2.4 && -this.pos.z >= 4.8 && -this.pos.z <= 19.2;
          const insideSchool = this.pos.x >= -48.05 && this.pos.x <= -31.34 && -this.pos.z >= 6.22 && -this.pos.z <= 17.58;
          this.cb.onFootstep?.(insideShop || insideSchool);
        }
      }
    }

    // Minato Shoten South-facing sliding doorway chime trigger
    const dc = this.shopDoorCenter;
    const inShop = Math.abs(this.pos.x - dc.x) < 1.8 && Math.abs(this.pos.z - dc.z) < 1.1;
    if (inShop && !this.inShopBefore && elapsed - this.lastChimeTime > 5.0) {
      this.lastChimeTime = elapsed;
      this.cb.onDoorChime?.();
    }
    this.inShopBefore = inShop;

    this.syncPrompt();

    this.applyCamera();
  }
}

import * as THREE from '../vendor/three.module.js';
import { u2t } from './coords.js';

export class AtmosphereSystem {
  constructor(scene, renderer, envMaps, oceanUniforms, lampLights, buildingLights) {
    this.scene = scene;
    this.renderer = renderer;
    this.envMaps = envMaps;
    this.oceanUniforms = oceanUniforms;
    this.lampLights = lampLights;
    this.buildingLights = buildingLights;
    this.isDusk = false;
    this.isRaining = false;
    this.time = 0;

    // Directional Sun
    this.sun = new THREE.DirectionalLight(0xfff4e0, 2.1);
    this.sun.position.copy(u2t(-28, 38, -32));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 5;
    this.sun.shadow.camera.far = 160;
    const sc = 56;
    this.sun.shadow.camera.left = -sc;
    this.sun.shadow.camera.right = sc;
    this.sun.shadow.camera.top = sc;
    this.sun.shadow.camera.bottom = -sc;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.03;
    scene.add(this.sun);

    this.hemi = new THREE.HemisphereLight(0xc2d2e0, 0x3f4338, 0.85);
    scene.add(this.hemi);

    this.fog = new THREE.FogExp2(0x9aa6b0, 0.0046);
    scene.fog = this.fog;

    // ── Coastal Drizzle Rain Streaks (crisp elongated LineSegments instead of square dots!) ──
    const rainCount = 900;
    const rainPos = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 44;
      const ry = Math.random() * 20;
      const rz = (Math.random() - 0.5) * 44;
      const o = i * 6;
      rainPos[o] = rx; rainPos[o + 1] = ry; rainPos[o + 2] = rz;
      rainPos[o + 3] = rx + 0.04; rainPos[o + 4] = ry - 0.68; rainPos[o + 5] = rz + 0.02;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    this.rainPoints = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({
        color: 0xd8e8f5,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    this.rainPoints.visible = false;
    this.rainPoints.frustumCulled = false;
    scene.add(this.rainPoints);

    // ── Dusk Fireflies over Doraemon Empty Lot (空き地) ──
    const ffCount = 28;
    const ffPos = new Float32Array(ffCount * 3);
    this.ffSeeds = [];
    const ffCenter = u2t(43.6, 1.35, 12.2);
    for (let i = 0; i < ffCount; i++) {
      const s = {
        bx: ffCenter.x + (Math.random() - 0.5) * 9.5,
        by: ffCenter.y + (Math.random() - 0.3) * 1.6,
        bz: ffCenter.z + (Math.random() - 0.5) * 8.5,
        ph: Math.random() * Math.PI * 2,
        sp: 0.6 + Math.random() * 0.9,
      };
      this.ffSeeds.push(s);
      ffPos[i * 3] = s.bx;
      ffPos[i * 3 + 1] = s.by;
      ffPos[i * 3 + 2] = s.bz;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    this.fireflies = new THREE.Points(
      ffGeo,
      new THREE.PointsMaterial({
        color: 0xffe478,
        size: 0.18,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    scene.add(this.fireflies);

    // ── 6 Articulated Circling Seagulls over the Cove ──
    this.gulls = [];
    const gullMat = new THREE.MeshStandardMaterial({ color: 0xedeef0, roughness: 0.72, side: THREE.DoubleSide });
    const bayCenter = u2t(4, 17, -26);
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.55, 6), gullMat);
      body.rotation.x = Math.PI / 2;
      g.add(body);
      const wingGeo = new THREE.PlaneGeometry(0.65, 0.22);
      const wL = new THREE.Mesh(wingGeo, gullMat);
      wL.rotation.x = -Math.PI / 2;
      wL.position.set(-0.34, 0, 0);
      const wR = new THREE.Mesh(wingGeo, gullMat);
      wR.rotation.x = -Math.PI / 2;
      wR.position.set(0.34, 0, 0);
      const pivotL = new THREE.Group(); pivotL.add(wL);
      const pivotR = new THREE.Group(); pivotR.add(wR);
      g.add(pivotL, pivotR);
      scene.add(g);
      this.gulls.push({
        group: g, pivotL, pivotR,
        center: bayCenter,
        radius: 16 + i * 4.5,
        height: i * 1.4,
        speed: 0.18 + i * 0.025,
        angle: (i / 6) * Math.PI * 2,
      });
    }

    this.applyMood(false);
  }

  setEnvMap(kind, em) {
    if (!em) return;
    this.envMaps[kind] = em;
    if ((kind === 'dusk') === this.isDusk) {
      this.scene.background = em.bg;
      this.scene.environment = em.env;
      this.scene.environmentIntensity = this.isDusk ? 0.88 : 0.92;
    }
  }

  applyMood(dusk) {
    this.isDusk = dusk;
    const em = dusk ? this.envMaps.dusk : this.envMaps.overcast;
    if (em) {
      this.scene.background = em.bg;
      this.scene.environment = em.env;
      this.scene.environmentIntensity = dusk ? 0.88 : 0.92;
    } else {
      this.scene.background = new THREE.Color(dusk ? 0x1b2235 : 0x9aa9b8);
    }

    if (dusk) {
      this.sun.color.setHex(0xffab66);
      this.sun.intensity = 1.45;
      this.sun.position.copy(u2t(-58, 22, -36));
      this.hemi.color.setHex(0x6c80ad);
      this.hemi.groundColor.setHex(0x3a3228);
      this.hemi.intensity = 0.92;
      this.fog.color.setHex(0x3a3f54);
      this.renderer.toneMappingExposure = 1.02;
      this.oceanUniforms.uSunColor.value.setHex(0xffab66);
      this.oceanUniforms.uSkyColor.value.setHex(0x464e70);
      this.oceanUniforms.uDeepColor.value.setHex(0x071426);
      this.oceanUniforms.uShallowColor.value.setHex(0x133340);
      this.oceanUniforms.uFogColor.value.setHex(0x3a3f54);
    } else {
      this.sun.color.setHex(0xfff4e0);
      this.sun.intensity = 2.05;
      this.sun.position.copy(u2t(-28, 38, -32));
      this.hemi.color.setHex(0xc8d8e6);
      this.hemi.groundColor.setHex(0x4a4d42);
      this.hemi.intensity = 0.88;
      this.fog.color.setHex(0x9aa8b4);
      this.renderer.toneMappingExposure = 1.0;
      this.oceanUniforms.uSunColor.value.setHex(0xfff4e0);
      this.oceanUniforms.uSkyColor.value.setHex(0x8899a8);
      this.oceanUniforms.uDeepColor.value.setHex(0x092434);
      this.oceanUniforms.uShallowColor.value.setHex(0x1b565b);
      this.oceanUniforms.uFogColor.value.setHex(0x9aa8b4);
    }
    this.oceanUniforms.uSunDir.value.copy(this.sun.position).normalize();

    const lampMul = dusk ? 1.0 : 0.08;
    for (const l of this.lampLights) l.light.intensity = l.baseIntensity * lampMul;
    for (const b of this.buildingLights) b.light.intensity = b.baseIntensity * (dusk ? 1.0 : 0.0);
    this.fireflies.material.opacity = dusk ? 0.92 : 0.0;
    this.updateFogDensity();
  }

  setRain(raining) {
    this.isRaining = raining;
    this.rainPoints.visible = raining;
    this.updateFogDensity();
  }

  updateFogDensity() {
    const base = this.isDusk ? 0.0058 : 0.0044;
    const dens = base + (this.isRaining ? 0.0052 : 0.0);
    this.fog.density = dens;
    this.oceanUniforms.uFogDensity.value = dens;
  }

  update(dt, cameraPos, boatObj, buoyObj) {
    this.time += dt;
    this.oceanUniforms.uTime.value = this.time;

    // Gentle wave bobbing on 第三港丸 & channel buoy
    if (boatObj) {
      boatObj.position.y = -1.21 + Math.sin(this.time * 0.85) * 0.055;
      boatObj.rotation.x = THREE.MathUtils.degToRad(Math.sin(this.time * 0.72) * 1.1);
      boatObj.rotation.z = THREE.MathUtils.degToRad(Math.cos(this.time * 0.92) * 1.6);
    }
    if (buoyObj) {
      buoyObj.position.y = -1.80 + Math.sin(this.time * 1.12 + 1.7) * 0.095;
      buoyObj.rotation.x = THREE.MathUtils.degToRad(Math.sin(this.time * 1.1) * 4.2);
      buoyObj.rotation.z = THREE.MathUtils.degToRad(Math.cos(this.time * 0.95) * 4.8);
    }

    // Rain falling relative to player camera (LineSegments pairs!)
    if (this.isRaining) {
      const pos = this.rainPoints.geometry.attributes.position;
      const arr = pos.array;
      const fall = 16.5 * dt;
      for (let i = 0; i < arr.length; i += 6) {
        let y = arr[i + 1] - fall;
        if (y < cameraPos.y - 1.5) {
          const rx = cameraPos.x + (Math.random() - 0.5) * 40;
          y = cameraPos.y + 14 + Math.random() * 6;
          const rz = cameraPos.z + (Math.random() - 0.5) * 40;
          arr[i] = rx; arr[i + 2] = rz;
          arr[i + 3] = rx + 0.04; arr[i + 5] = rz + 0.02;
        }
        arr[i + 1] = y;
        arr[i + 4] = y - 0.68;
      }
      pos.needsUpdate = true;
    }

    // Dusk fireflies
    if (this.isDusk) {
      const pos = this.fireflies.geometry.attributes.position;
      for (let i = 0; i < this.ffSeeds.length; i++) {
        const s = this.ffSeeds[i];
        pos.setXYZ(
          i,
          s.bx + Math.sin(this.time * s.sp + s.ph) * 0.9,
          s.by + Math.sin(this.time * s.sp * 1.4 + s.ph) * 0.45,
          s.bz + Math.cos(this.time * s.sp * 0.8 + s.ph) * 0.9
        );
      }
      pos.needsUpdate = true;
    }

    // Seagulls circling + wing flapping
    for (const g of this.gulls) {
      g.angle += g.speed * dt;
      const gx = g.center.x + Math.cos(g.angle) * g.radius;
      const gz = g.center.z + Math.sin(g.angle) * g.radius;
      const gy = g.center.y + g.height + Math.sin(this.time * 0.9 + g.angle) * 0.9;
      g.group.position.set(gx, gy, gz);
      g.group.rotation.y = -g.angle;
      const flap = Math.sin(this.time * 5.2 + g.angle * 2) * 0.42;
      g.pivotL.rotation.z = flap;
      g.pivotR.rotation.z = -flap;
    }
  }
}

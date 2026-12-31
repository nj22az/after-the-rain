import * as THREE from '../vendor/three.module.js';
import { CSM } from '../vendor/three-csm.js';
import { u2t } from './coords.js';

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uGroundColor;
  uniform vec3 uCloudColor;
  uniform vec3 uCloudShadowColor;
  uniform float uCloudCover;
  uniform float uDuskMix;
  uniform float uRainMix;
  varying vec3 vDir;

  float sHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  float sNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(sHash(i), sHash(i + vec2(1.0, 0.0)), f.x),
      mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
  float sFbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * sNoise(p);
      p = rot * p * 2.05 + vec2(4.2, -2.7);
      a *= 0.48;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float up = max(dir.y, 0.0);

    // Rayleigh zenith-to-horizon coastal atmospheric gradient
    float gradPow = mix(0.48, 0.36, uDuskMix);
    vec3 sky = mix(uHorizonColor, uZenithColor, pow(up, gradPow));

    // Mie sun scattering halo & soft golden disc
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float horizonGlow = pow(1.0 - up, 4.2) * pow(sunDot, 1.6);
    float mieHalo = pow(sunDot, mix(7.0, 5.0, uDuskMix)) * mix(0.32, 0.68, uDuskMix);
    float sunDisc = smoothstep(0.9968, 0.9994, sunDot) * (1.0 - uRainMix * 0.78);
    sky += uSunColor * (mieHalo * (1.0 - uRainMix * 0.55) + horizonGlow * mix(0.18, 0.62, uDuskMix) + sunDisc * 1.65);

    // Subtle twilight indigo zenith / soft rose-apricot coastal horizon band near dusk (Makoto Shinkai balance!)
    if (uDuskMix > 0.01) {
      float band = exp(-pow((dir.y - 0.07) * 7.2, 2.0));
      sky += vec3(0.30, 0.14, 0.11) * band * uDuskMix * (0.22 + 0.45 * sunDot);
    }

    // Drifting multi-octave coastal clouds projected onto curved sky plane
    if (dir.y > -0.02) {
      vec2 cuv = dir.xz / (max(dir.y, 0.0) + 0.17);
      vec2 drift = vec2(uTime * 0.011, uTime * 0.005);
      float n1 = sFbm(cuv * 1.15 + drift);
      float n2 = sFbm(cuv * 2.4 - drift * 1.3 + n1 * 0.65);
      float density = smoothstep(1.0 - uCloudCover, 1.0 - uCloudCover + 0.36, n1 * 0.72 + n2 * 0.34);

      // Forward-lit silver/golden rims toward sun
      vec2 sOff = normalize(uSunDir.xz + vec2(0.0001)) * 0.09;
      float nLit = sFbm((cuv + sOff) * 1.15 + drift);
      float lit = clamp((n1 - nLit) * 3.8 + 0.55 + sunDot * 0.45, 0.0, 1.0);
      vec3 cCol = mix(uCloudShadowColor, uCloudColor, lit);
      cCol += uSunColor * pow(sunDot, 4.0) * (1.0 - density * 0.5) * mix(0.18, 0.52, uDuskMix);

      float horFade = smoothstep(0.0, 0.19, dir.y);
      sky = mix(sky, cCol, density * horFade * mix(0.84, 0.94, uRainMix));
    }

    // Soft coastal sea-mist horizon band
    float mistBand = exp(-abs(dir.y) * mix(9.0, 6.2, uRainMix));
    sky = mix(sky, uHorizonColor, mistBand * mix(0.45, 0.78, uRainMix));

    // Lower hemisphere ocean-bounce blend (for reflections & steep down-angles)
    if (dir.y < 0.0) {
      sky = mix(uHorizonColor, uGroundColor, smoothstep(0.0, -0.26, dir.y));
    }

    gl_FragColor = vec4(sky, 1.0);
  }
`;

function createSkyUniforms(dusk = false) {
  return {
    uTime: { value: 12.0 },
    uSunDir: { value: u2t(dusk ? -58 : -28, dusk ? 16 : 38, dusk ? -36 : -32).normalize() },
    uZenithColor: { value: new THREE.Color(dusk ? 0x162448 : 0x3b638a) },
    uHorizonColor: { value: new THREE.Color(dusk ? 0x564c6c : 0xb3c2ce) },
    uSunColor: { value: new THREE.Color(dusk ? 0xffb278 : 0xfff0d4) },
    uGroundColor: { value: new THREE.Color(dusk ? 0x111a2a : 0x3b4e5a) },
    uCloudColor: { value: new THREE.Color(dusk ? 0xb98a88 : 0xeaf0f5) },
    uCloudShadowColor: { value: new THREE.Color(dusk ? 0x262944 : 0x6b7b8c) },
    uCloudCover: { value: dusk ? 0.52 : 0.62 },
    uDuskMix: { value: dusk ? 1.0 : 0.0 },
    uRainMix: { value: 0.0 },
  };
}

/**
 * Generate crisp overcast & dusk PMREM cubemaps directly on the GPU in < 15 ms (0 KB network download!).
 */
function generateProceduralEnvMaps(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(20, 32, 16);

  const bake = (dusk) => {
    const uniforms = createSkyUniforms(dusk);
    uniforms.uTime.value = 18.0;
    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    envScene.add(mesh);
    const rt = pmrem.fromScene(envScene, 0.02);
    envScene.remove(mesh);
    mat.dispose();
    return rt.texture;
  };

  const overcast = bake(false);
  const dusk = bake(true);
  geo.dispose();
  pmrem.dispose();
  return { overcast, dusk };
}

export class AtmosphereSystem {
  constructor(scene, renderer, camera, oceanUniforms, roadUniforms, windUniforms, lampGlows, lampAnchors, isTouchDevice = false) {
    this.scene = scene;
    this.renderer = renderer;
    this.camera = camera;
    this.oceanUniforms = oceanUniforms;
    this.roadUniforms = roadUniforms;
    this.windUniforms = windUniforms;
    this.lampGlows = lampGlows || [];
    this.lampAnchors = lampAnchors || [];
    this.isDusk = false;
    this.isRaining = false;
    this.indoorShop = false;
    this.time = 12.0;

    // ── Instant Procedural GPU IBL (0 KB downloaded!) ──
    this.envMaps = generateProceduralEnvMaps(renderer);

    // ── Real-Time Procedural Atmospheric Sky Dome + Drifting Coastal Clouds ──
    this.skyUniforms = createSkyUniforms(false);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(420, 36, 20), skyMat);
    this.skyDome.name = 'Sky_Procedural_Atmosphere';
    this.skyDome.frustumCulled = false;
    this.skyDome.renderOrder = -10;
    scene.add(this.skyDome);

    // ── Cascaded Shadow Maps (three-csm): razor-sharp foreground + crisp distant ridges! ──
    const initSunPos = u2t(-64, 23, -38);
    this.csm = new CSM({
      maxFar: isTouchDevice ? 95 : 115,
      cascades: 2,
      mode: 'practical',
      parent: scene,
      shadowMapSize: isTouchDevice ? 1024 : 2048,
      lightDirection: initSunPos.clone().negate().normalize(),
      lightIntensity: 2.75,
      lightColor: new THREE.Color(0xffe6be),
      camera,
      shadowBias: isTouchDevice ? -0.0004 : -0.00025,
      shadowNormalBias: 0.03,
      lightMargin: isTouchDevice ? 30 : 40,
      fade: false,
    });
    for (const l of this.csm.lights) {
      l.shadow.normalBias = 0.03;
    }
    this.csm.update();
    // Point godrays to the widest cascade shadow map (zero extra shadow render cost!)
    this.godraysLight = this.csm.lights[this.csm.lights.length - 1];
    this.sun = this.csm.lights[0];
    this.sunPos = initSunPos.clone();
    this.shadowsEnabled = true;

    this.hemi = new THREE.HemisphereLight(0x9ec4e8, 0x333b35, 0.90);
    scene.add(this.hemi);

    // ── FIXED 4-Light Pool added on Frame 1 (ZERO dynamic scene.add(PointLight) -> ZERO shader recompiles!) ──
    this.poolLights = [];
    for (let i = 0; i < 4; i++) {
      const pl = new THREE.PointLight(0xffe0b2, 0, 16, 1.6);
      pl.position.set(0, -50, 0);
      scene.add(pl);
      this.poolLights.push(pl);
    }
    this._sortedBuf = [];

    this.fog = new THREE.FogExp2(0xaab8c4, 0.0040);
    scene.fog = this.fog;

    // ── Coastal Drizzle Rain Streaks ──
    const rainCount = isTouchDevice ? 550 : 900;
    const rainPos = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 44;
      const ry = Math.random() * 20;
      const rz = (Math.random() - 0.5) * 44;
      const o = i * 6;
      rainPos[o] = rx; rainPos[o + 1] = ry; rainPos[o + 2] = rz;
      rainPos[o + 3] = rx + 0.05; rainPos[o + 4] = ry - 0.72; rainPos[o + 5] = rz + 0.02;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    this.rainPoints = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({
        color: 0xd8e8f5,
        transparent: true,
        opacity: 0.36,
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

  applyIndoorLightingBalance() {
    if (this.indoorShop) {
      // Attenuate outdoor sun & IBL indoors so sunlight never blasts through the roof or blows out Thuan/walls!
      const sunI = this.isDusk ? 0.18 : (this.shadowsEnabled ? 0.42 : 0.14);
      for (const l of this.csm.lights) {
        l.intensity = sunI;
      }
      this.scene.environmentIntensity = this.isDusk ? 0.42 : 0.52;
      this.hemi.color.setHex(this.isDusk ? 0x7786ab : 0xede5d6);
      this.hemi.groundColor.setHex(0x463e32);
      this.hemi.intensity = this.isDusk ? 0.50 : 0.68;
    } else if (this.isDusk) {
      for (const l of this.csm.lights) {
        l.intensity = this.shadowsEnabled ? 1.85 : 1.70;
      }
      this.scene.environmentIntensity = 0.92;
      this.hemi.color.setHex(0x6379b2);
      this.hemi.groundColor.setHex(0x2a2422);
      this.hemi.intensity = this.shadowsEnabled ? 0.88 : 0.95;
    } else {
      for (const l of this.csm.lights) {
        l.intensity = this.shadowsEnabled ? 2.75 : 2.35;
      }
      this.scene.environmentIntensity = 0.98;
      this.hemi.color.setHex(0x9ec4e8);
      this.hemi.groundColor.setHex(0x333b35);
      this.hemi.intensity = this.shadowsEnabled ? 0.90 : 1.05;
    }
  }

  setIndoorShop(inside) {
    const next = Boolean(inside);
    if (this.indoorShop === next) return;
    this.indoorShop = next;
    this.applyIndoorLightingBalance();
  }

  applyMood(dusk) {
    this.isDusk = dusk;
    this.scene.environment = dusk ? this.envMaps.dusk : this.envMaps.overcast;
    this.scene.background = new THREE.Color(dusk ? 0x1e2538 : 0xa3b4c2);

    if (dusk) {
      this.sunPos.copy(u2t(-64, 15, -36));
      this.csm.lightDirection.copy(this.sunPos).negate().normalize();
      for (const l of this.csm.lights) l.color.setHex(0xff9f58);
      this.fog.color.setHex(0x333754);
      this.renderer.toneMappingExposure = 1.0;

      this.skyUniforms.uZenithColor.value.setHex(0x0d1936);
      this.skyUniforms.uHorizonColor.value.setHex(0x744d62);
      this.skyUniforms.uSunColor.value.setHex(0xffa45e);
      this.skyUniforms.uGroundColor.value.setHex(0x0d1524);
      this.skyUniforms.uCloudColor.value.setHex(0xc88878);
      this.skyUniforms.uCloudShadowColor.value.setHex(0x1f223d);
      this.skyUniforms.uCloudCover.value = this.isRaining ? 0.78 : 0.50;
      this.skyUniforms.uDuskMix.value = 1.0;

      this.oceanUniforms.uSunColor.value.setHex(0xffab62);
      this.oceanUniforms.uSkyColor.value.setHex(0x524c6f);
      this.oceanUniforms.uDeepColor.value.setHex(0x061224);
      this.oceanUniforms.uShallowColor.value.setHex(0x143648);
      this.oceanUniforms.uFogColor.value.setHex(0x333754);
    } else {
      // Dramatic "After the Rain Sun-Break": low ~19° raking golden sunlight breaking through storm clouds!
      this.sunPos.copy(u2t(-64, 23, -38));
      this.csm.lightDirection.copy(this.sunPos).negate().normalize();
      for (const l of this.csm.lights) l.color.setHex(0xffe6be);
      this.fog.color.setHex(0x9cb4c8);
      this.renderer.toneMappingExposure = 1.0;

      this.skyUniforms.uZenithColor.value.setHex(0x225288);
      this.skyUniforms.uHorizonColor.value.setHex(0xc9d8e2);
      this.skyUniforms.uSunColor.value.setHex(0xffe9bf);
      this.skyUniforms.uGroundColor.value.setHex(0x283e4e);
      this.skyUniforms.uCloudColor.value.setHex(0xf6f8fb);
      this.skyUniforms.uCloudShadowColor.value.setHex(0x586b82);
      this.skyUniforms.uCloudCover.value = this.isRaining ? 0.80 : 0.56;
      this.skyUniforms.uDuskMix.value = 0.0;

      this.oceanUniforms.uSunColor.value.setHex(0xffe8be);
      this.oceanUniforms.uSkyColor.value.setHex(0x88adc4);
      this.oceanUniforms.uDeepColor.value.setHex(0x072336);
      this.oceanUniforms.uShallowColor.value.setHex(0x17626a);
      this.oceanUniforms.uFogColor.value.setHex(0x9cb4c8);
    }

    this.applyIndoorLightingBalance();

    const sDir = this.sunPos.clone().normalize();
    this.oceanUniforms.uSunDir.value.copy(sDir);
    this.skyUniforms.uSunDir.value.copy(sDir);
    this.csm.update();
    if (this.roadUniforms) this.roadUniforms.uDusk.value = dusk ? 1.0 : 0.0;

    for (const g of this.lampGlows) {
      g.mat.opacity = dusk ? g.duskAlpha : g.dayAlpha;
      g.obj.visible = g.mat.opacity > 0.01;
    }

    this.fireflies.material.opacity = dusk ? 0.92 : 0.0;
    this.updateFogDensity();
  }

  setRain(raining) {
    this.isRaining = raining;
    this.rainPoints.visible = raining;
    this.skyUniforms.uRainMix.value = raining ? 1.0 : 0.0;
    this.skyUniforms.uCloudCover.value = raining ? 0.84 : (this.isDusk ? 0.56 : 0.62);
    if (this.roadUniforms) this.roadUniforms.uRain.value = raining ? 1.0 : 0.0;
    if (this.windUniforms) this.windUniforms.uWindStrength.value = raining ? 0.95 : 0.38;
    this.updateFogDensity();
  }

  updateFogDensity() {
    const base = this.isDusk ? 0.0036 : 0.0025;
    const dens = base + (this.isRaining ? 0.0034 : 0.0);
    this.fog.density = dens;
    this.oceanUniforms.uFogDensity.value = dens;
  }

  updateLightPool(playerPos, ctx) {
    if (!ctx) return;
    const setLight = (i, pos, colorHex, intensity, distance) => {
      const l = this.poolLights[i];
      if (!l) return;
      l.position.copy(pos);
      l.color.setHex(colorHex);
      l.intensity = intensity;
      l.distance = distance;
    };

    const dusk = this.isDusk;
    // Zone 1: Inside Marine Electrical School (classroom + workshop crisp natural + warm contrast!)
    if (ctx.insideSchool && ctx.schoolPos) {
      const sp = ctx.schoolPos;
      setLight(0, { x: sp.x + 3.8, y: sp.y + 2.4, z: sp.z + 0.0 }, dusk ? 0x5d78a6 : 0xe4f1ff, dusk ? 3.5 : 14.0, 16.0);
      setLight(1, { x: sp.x - 7.9, y: sp.y + 2.5, z: sp.z - 4.2 }, dusk ? 0x5d78a6 : 0xe4f1ff, dusk ? 3.5 : 14.0, 15.0);
      setLight(2, { x: sp.x + 0.2, y: sp.y + 3.35, z: sp.z + 0.4 }, 0xfff1d8, dusk ? 22.0 : 12.5, 16.0);
      setLight(3, { x: sp.x - 7.9, y: sp.y + 3.35, z: sp.z - 0.8 }, 0xfff1d8, dusk ? 24.0 : 14.0, 15.0);
      return;
    }

    // Zone 2: Inside or right at Minato Shōten doorway (balanced warm-east vs cool-west fill, zero ceiling hotspot!)
    if (ctx.shopDoor) {
      const sd = ctx.shopDoor;
      if (Math.hypot(playerPos.x - sd.x, playerPos.z - sd.z) < 13.5 && playerPos.z <= sd.z + 2.4) {
        const nk = ctx.shopNeko || sd;
        setLight(0, { x: sd.x, y: 2.25, z: sd.z + 0.9 }, 0xeef4fa, dusk ? 2.6 : 4.8, 12.0);
        setLight(1, { x: sd.x, y: 2.32, z: sd.z - 2.6 }, 0xffe4be, 10.6, 13.5);
        setLight(2, { x: nk.x - 1.35, y: 2.32, z: nk.z - 0.5 }, 0xffe8c8, 8.8, 11.5);
        setLight(3, { x: sd.x - 1.2, y: 2.35, z: sd.z - 5.8 }, 0xe0f0ff, 9.2, 15.5);
        return;
      }
    }

    // Zone 3: Inside or directly in front of R-WASH Coin Laundry
    if (ctx.rwashCenter) {
      const rw = ctx.rwashCenter;
      if (Math.hypot(playerPos.x - rw.x, playerPos.z - rw.z) < 9.5) {
        setLight(0, { x: rw.x, y: 2.45, z: rw.z - 1.6 }, 0xf0f7ff, 9.0, 12.0);
        setLight(1, { x: rw.x, y: 2.45, z: rw.z + 1.4 }, 0xf0f7ff, 8.5, 12.0);
        const vf = ctx.vendingFlash?.intensity ?? 2.2;
        setLight(2, { x: 11.20, y: 2.28, z: -6.70 }, 0xeef6ff, dusk ? vf * 1.8 : vf * 0.75, 10.0);
        setLight(3, { x: rw.x, y: 2.9, z: rw.z + 5.6 }, 0xffd08e, dusk ? 8.5 : 0.6, 16.0);
        return;
      }
    }

    // Zone 4: Outdoors — assign the 4 nearest active lamp/storefront anchors sorted by squared distance
    const buf = this._sortedBuf;
    buf.length = 0;
    for (let i = 0; i < this.lampAnchors.length; i++) {
      const a = this.lampAnchors[i];
      let inten = dusk ? a.duskI : a.dayI;
      if (a.isVending && ctx.vendingFlash) inten = Math.max(inten, ctx.vendingFlash.intensity);
      if (inten <= 0.05) continue;
      const dx = a.pos.x - playerPos.x;
      const dz = a.pos.z - playerPos.z;
      buf.push({ a, inten, d2: dx * dx + dz * dz });
    }
    buf.sort((p, q) => p.d2 - q.d2);
    for (let i = 0; i < 4; i++) {
      if (i < buf.length) {
        const { a, inten } = buf[i];
        setLight(i, a.pos, a.color, inten, a.distance);
      } else {
        this.poolLights[i].intensity = 0;
      }
    }
  }

  patchSceneMaterialsForCSM(root) {
    if (!root || !this.csm) return;
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m || m.userData?.__csmPatched) continue;
        if (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.isMeshPhongMaterial || m.isMeshLambertMaterial) {
          m.userData = m.userData || {};
          m.userData.__csmPatched = true;
          this.csm.setupMaterial(m);
          m.needsUpdate = true;
        }
      }
    });
  }

  setShadowsEnabled(enabled) {
    const next = Boolean(enabled);
    if (this.shadowsEnabled === next) return;
    this.shadowsEnabled = next;
    this.renderer.shadowMap.enabled = next;
    this.renderer.shadowMap.autoUpdate = next;
    if (this.csm) {
      for (const l of this.csm.lights) {
        l.castShadow = next;
      }
    }
    this.applyMood(this.isDusk);
  }

  onResize() {
    this.csm?.updateFrustums();
  }

  update(dt, cameraPos, boatObj, buoyObj, lightCtx = null) {
    this.time += dt;
    this.oceanUniforms.uTime.value = this.time;
    this.skyUniforms.uTime.value = this.time;
    if (this.roadUniforms) this.roadUniforms.uTime.value = this.time;
    if (this.windUniforms) this.windUniforms.uTime.value = this.time;

    // Keep procedural sky dome centered on camera XZ & update CSM cascades (skipped in fast cel mode!)
    this.skyDome.position.set(cameraPos.x, 0, cameraPos.z);
    if (this.shadowsEnabled) this.csm?.update();

    // Update fixed 4-light pool with zero allocations/recompiles
    this.updateLightPool(cameraPos, lightCtx);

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

    // Rain falling relative to player camera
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
          arr[i + 3] = rx + 0.05; arr[i + 5] = rz + 0.02;
        }
        arr[i + 1] = y;
        arr[i + 4] = y - 0.72;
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

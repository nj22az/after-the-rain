import * as THREE from '../vendor/three.module.js';

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const BRIGHT_FRAG = /* glsl */ `
  uniform sampler2D tColor;
  uniform float uThreshold;
  uniform float uKnee;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tColor, vUv).rgb;
    float lum = max(c.r, max(c.g, c.b));
    float soft = clamp((lum - uThreshold + uKnee) / max(0.001, 2.0 * uKnee), 0.0, 1.0);
    soft = soft * soft * (3.0 - 2.0 * soft);
    float contrib = max(lum - uThreshold, 0.0) + soft * uKnee * 0.45;
    contrib /= max(lum, 0.0001);
    vec3 outCol = clamp(c * contrib, 0.0, 6.0);
    gl_FragColor = vec4(outCol, 1.0);
  }
`;

const BLUR_FRAG = /* glsl */ `
  uniform sampler2D tInput;
  uniform vec2 uDir;
  varying vec2 vUv;
  void main() {
    vec3 sum = texture2D(tInput, vUv).rgb * 0.227027;
    sum += texture2D(tInput, vUv + uDir * 1.384615).rgb * 0.316216;
    sum += texture2D(tInput, vUv - uDir * 1.384615).rgb * 0.316216;
    sum += texture2D(tInput, vUv + uDir * 3.230769).rgb * 0.070270;
    sum += texture2D(tInput, vUv - uDir * 3.230769).rgb * 0.070270;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

const COMPOSITE_FRAG = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform sampler2D tBloom;
  uniform vec2 uTexelSize;
  uniform float uNear;
  uniform float uFar;
  uniform float uBloomStrength;
  uniform float uAoStrength;
  uniform float uMistDensity;
  uniform vec3 uMistColor;
  uniform float uExposure;
  uniform float uDuskMix;
  uniform float uIsMobile;
  varying vec2 vUv;

  float linearizeDepth(float d) {
    float z = d * 2.0 - 1.0;
    return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec3 acesFilm(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  vec3 linearToSrgb(vec3 c) {
    vec3 lo = c * 12.92;
    vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), c));
  }

  void main() {
    vec3 col = texture2D(tColor, vUv).rgb;
    float rawD = texture2D(tDepth, vUv).r;
    float viewZ = linearizeDepth(rawD);

    // 1. Subtle Depth-Based Screen-Space Contact AO (skipped on sky & far ridges)
    float ao = 1.0;
    if (rawD < 0.9994 && viewZ < 52.0 && uAoStrength > 0.01) {
      float radiusPx = clamp(24.0 / max(1.0, viewZ), 2.5, 11.0);
      float rot = hash12(gl_FragCoord.xy) * 6.28318;
      float occ = 0.0;
      float taps = uIsMobile > 0.5 ? 4.0 : 8.0;
      for (int i = 0; i < 8; i++) {
        if (float(i) >= taps) break;
        float ang = rot + float(i) * (6.28318 / taps);
        float distRing = (i == 0 || i == 2 || i == 4 || i == 6) ? 1.0 : 0.55;
        vec2 suv = vUv + vec2(cos(ang), sin(ang)) * uTexelSize * radiusPx * distRing;
        float sd = texture2D(tDepth, clamp(suv, 0.0, 1.0)).r;
        float sz = linearizeDepth(sd);
        float dz = viewZ - sz;
        float rangeCheck = smoothstep(1.35, 0.08, abs(dz));
        occ += step(0.055, dz) * rangeCheck;
      }
      occ /= taps;
      float distFade = 1.0 - smoothstep(26.0, 52.0, viewZ);
      ao = 1.0 - clamp(occ * uAoStrength * distFade, 0.0, 0.36);
      col *= ao;
    }

    // 2. Subtle Coastal Aerial Perspective Haze (separates mountain ridges from harbour!)
    if (rawD < 0.9994) {
      float haze = 1.0 - exp(-max(0.0, viewZ - 32.0) * uMistDensity);
      col = mix(col, uMistColor, clamp(haze * mix(0.42, 0.52, uDuskMix), 0.0, 0.58));
    }

    // 3. Soft Separable HDR Bloom Add
    vec3 bloom = texture2D(tBloom, vUv).rgb;
    col += bloom * uBloomStrength;

    // 4. Exposure + ACES Filmic Tone Mapping
    col *= uExposure;
    col = acesFilm(col);

    // 5. Japanese Cinema Split-Tone Color Grade (cool teal-slate shadows, gentle warm highlights!)
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 shadowTint = mix(vec3(0.95, 0.99, 1.04), vec3(0.92, 0.94, 1.06), uDuskMix);
    vec3 highlightTint = mix(vec3(1.03, 1.01, 0.96), vec3(1.06, 0.98, 0.92), uDuskMix);
    col *= mix(shadowTint, highlightTint, smoothstep(0.18, 0.82, lum));

    // Subtle filmic S-curve contrast & saturation poise
    col = clamp(mix(vec3(0.5), col, 1.05), 0.0, 1.0);
    float gLum = dot(col, vec3(0.299, 0.587, 0.114));
    col = clamp(mix(vec3(gLum), col, 1.08), 0.0, 1.0);

    // Soft cinema vignette
    vec2 vig = vUv - 0.5;
    float vAmt = 1.0 - dot(vig, vig) * mix(0.32, 0.44, uDuskMix);
    col *= clamp(vAmt, 0.78, 1.0);

    gl_FragColor = vec4(linearToSrgb(col), 1.0);
  }
`;

export class CinemaPostFX {
  constructor(renderer, isMobile = false) {
    this.renderer = renderer;
    this.isMobile = isMobile;
    this.enabled = true;
    this.failed = false;

    const isGL2 = renderer.capabilities.isWebGL2;
    this.texType = isGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.bloomScale = isMobile ? 0.25 : 0.5;

    this.orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const triGeo = new THREE.BufferGeometry();
    triGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    triGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));

    this.sceneRT = null;
    this.bloomA = null;
    this.bloomB = null;

    this.brightMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BRIGHT_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: null },
        uThreshold: { value: 0.92 },
        uKnee: { value: 0.35 },
      },
    });
    this.blurMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLUR_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tInput: { value: null },
        uDir: { value: new THREE.Vector2(1 / 512, 0) },
      },
    });
    this.compMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMPOSITE_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: null },
        tDepth: { value: null },
        tBloom: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
        uNear: { value: 0.08 },
        uFar: { value: 650.0 },
        uBloomStrength: { value: 0.34 },
        uAoStrength: { value: 0.32 },
        uMistDensity: { value: 0.0042 },
        uMistColor: { value: new THREE.Color(0x9fb8cc) },
        uExposure: { value: 1.05 },
        uDuskMix: { value: 0.0 },
        uIsMobile: { value: isMobile ? 1.0 : 0.0 },
      },
    });

    this.brightScene = new THREE.Scene();
    this.brightScene.add(new THREE.Mesh(triGeo, this.brightMat));
    this.blurScene = new THREE.Scene();
    this.blurScene.add(new THREE.Mesh(triGeo, this.blurMat));
    this.compScene = new THREE.Scene();
    this.compScene.add(new THREE.Mesh(triGeo, this.compMat));

    this.setSize(window.innerWidth, window.innerHeight, renderer.getPixelRatio());
    this.setMood(false, false);
  }

  setSize(cssW, cssH, dpr = 1) {
    const w = Math.max(16, Math.floor(cssW * dpr));
    const h = Math.max(16, Math.floor(cssH * dpr));
    const bw = Math.max(8, Math.floor(w * this.bloomScale));
    const bh = Math.max(8, Math.floor(h * this.bloomScale));

    this.sceneRT?.dispose();
    this.bloomA?.dispose();
    this.bloomB?.dispose();

    const depthTex = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    depthTex.format = THREE.DepthFormat;

    this.sceneRT = new THREE.WebGLRenderTarget(w, h, {
      type: this.texType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
      depthTexture: depthTex,
    });
    this.bloomA = new THREE.WebGLRenderTarget(bw, bh, {
      type: this.texType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });
    this.bloomB = new THREE.WebGLRenderTarget(bw, bh, {
      type: this.texType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });

    this.compMat.uniforms.uTexelSize.value.set(1 / w, 1 / h);
    this.bloomTexelX = 1 / bw;
    this.bloomTexelY = 1 / bh;
  }

  setMood(dusk, raining = false) {
    const u = this.compMat.uniforms;
    u.uDuskMix.value = dusk ? 1.0 : 0.0;
    u.uBloomStrength.value = dusk ? 0.48 : (raining ? 0.22 : 0.24);
    u.uExposure.value = dusk ? 1.04 : (raining ? 0.96 : 0.98);
    u.uMistColor.value.setHex(dusk ? 0x3b3f5a : (raining ? 0x8ea0b0 : 0xa6c0d4));
    u.uMistDensity.value = (dusk ? 0.0048 : 0.0034) + (raining ? 0.0042 : 0.0);
    this.brightMat.uniforms.uThreshold.value = dusk ? 0.92 : 1.32;
  }

  render(scene, camera) {
    if (!this.enabled || this.failed || !this.sceneRT) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.setRenderTarget(null);
      this.renderer.render(scene, camera);
      return;
    }
    try {
      const r = this.renderer;
      r.toneMapping = THREE.NoToneMapping;

      // Pass 1: HDR scene + hardware depth buffer
      r.setRenderTarget(this.sceneRT);
      r.clear();
      r.render(scene, camera);

      // Pass 2: Bright-pass extract into half/quarter bloomA
      this.brightMat.uniforms.tColor.value = this.sceneRT.texture;
      r.setRenderTarget(this.bloomA);
      r.render(this.brightScene, this.orthoCam);

      // Pass 3: 2-iteration separable Gaussian blur (silky wide cinema glow!)
      for (let it = 0; it < 2; it++) {
        const spread = it === 0 ? 1.0 : 2.15;
        this.blurMat.uniforms.tInput.value = this.bloomA.texture;
        this.blurMat.uniforms.uDir.value.set(this.bloomTexelX * spread, 0);
        r.setRenderTarget(this.bloomB);
        r.render(this.blurScene, this.orthoCam);

        this.blurMat.uniforms.tInput.value = this.bloomB.texture;
        this.blurMat.uniforms.uDir.value.set(0, this.bloomTexelY * spread);
        r.setRenderTarget(this.bloomA);
        r.render(this.blurScene, this.orthoCam);
      }

      // Pass 4: Final Contact AO + Aerial Mist + Bloom + ACES + Split-Tone Composite to screen
      const u = this.compMat.uniforms;
      u.tColor.value = this.sceneRT.texture;
      u.tDepth.value = this.sceneRT.depthTexture;
      u.tBloom.value = this.bloomA.texture;
      u.uNear.value = camera.near;
      u.uFar.value = camera.far;
      r.setRenderTarget(null);
      r.render(this.compScene, this.orthoCam);
    } catch (err) {
      console.warn('[ATR-POSTFX] Falling back to direct render:', err);
      this.failed = true;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.setRenderTarget(null);
      this.renderer.render(scene, camera);
    }
  }
}

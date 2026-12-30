import * as THREE from '../vendor/three.module.js';
import {
  EffectComposer,
  RenderPass,
  EffectPass,
  BloomEffect,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
  BrightnessContrastEffect,
  HueSaturationEffect,
  N8AOPostPass,
  GodraysPass,
  GodraysUpsampleQuality,
} from '../vendor/aaa-postfx-bundle.js';

const CEL_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Single-pass Coastal Anime Cel-Shading Shader (Studio Ghibli / Makoto Shinkai feel)
// Zero N8AO, zero Godrays, zero Bloom, zero SMAA -> ultra-fast fallback tier!
const CEL_FRAG = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform vec2 uTexelSize;
  uniform float uNear;
  uniform float uFar;
  uniform float uDuskMix;
  uniform float uRainMix;
  uniform vec3 uMistColor;
  varying vec2 vUv;

  float linearizeDepth(float d) {
    float z = d * 2.0 - 1.0;
    return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
  }

  float lum(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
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

  // Soft-stepped 4-band cel luminance staircase (gentle top ceiling prevents indoor skin/white blowout!)
  float celBand(float l) {
    float s1 = smoothstep(0.14, 0.21, l);
    float s2 = smoothstep(0.36, 0.44, l);
    float s3 = smoothstep(0.68, 0.78, l);
    return mix(0.13, 0.32, s1) + (0.56 - 0.32) * s2 + (0.84 - 0.56) * s3;
  }

  void main() {
    vec3 raw = texture2D(tColor, vUv).rgb;
    float rawD = texture2D(tDepth, vUv).r;
    float viewZ = linearizeDepth(rawD);

    // 1. Clean painted sky bypass (zero ink outlines on clouds/sky dome!)
    vec3 col = acesFilm(raw * mix(0.95, 1.06, uDuskMix));
    if (rawD >= 0.9994) {
      float sl = lum(col);
      col = clamp(mix(vec3(sl), col, 1.16), 0.0, 1.0);
      vec2 vigSky = vUv - 0.5;
      col *= clamp(1.0 - dot(vigSky, vigSky) * mix(0.18, 0.28, uDuskMix), 0.82, 1.0);
      gl_FragColor = vec4(linearToSrgb(col), 1.0);
      return;
    }

    // 2. Texture-preserving soft-stepped cel luminance bands (protects bright indoor skin & packaging)
    float lOrig = max(lum(col), 0.001);
    float lCel = mix(lOrig, celBand(lOrig), 0.54);
    float ratio = clamp(lCel / lOrig, 0.55, 1.22);
    vec3 celCol = col * ratio;

    // 3. Cool-shadow / warm-highlight anime split-tone
    vec3 shadowTint = mix(vec3(0.84, 0.92, 1.08), vec3(0.82, 0.84, 1.14), uDuskMix);
    vec3 litTint = mix(vec3(1.03, 1.00, 0.95), vec3(1.10, 0.95, 0.86), uDuskMix);
    celCol *= mix(shadowTint, litTint, smoothstep(0.18, 0.72, lCel));

    // Anime vibrancy poise
    float cLum = lum(celCol);
    celCol = clamp(mix(vec3(cLum), celCol, mix(1.14, 1.10, uRainMix)), 0.0, 1.0);

    // 4. Subtle coastal aerial perspective mist (separates hills cleanly like painted anime backgrounds)
    float haze = 1.0 - exp(-max(0.0, viewZ - 36.0) * mix(0.0032, 0.0052, uRainMix));
    celCol = mix(celCol, uMistColor, clamp(haze * mix(0.42, 0.56, uDuskMix), 0.0, 0.55));

    // 5. Crisp distance-faded Depth + gentle Luma ink outlines
    vec2 stepUv = uTexelSize * 1.15;
    float dN = linearizeDepth(texture2D(tDepth, clamp(vUv + vec2(0.0, stepUv.y), 0.0, 1.0)).r);
    float dS = linearizeDepth(texture2D(tDepth, clamp(vUv - vec2(0.0, stepUv.y), 0.0, 1.0)).r);
    float dE = linearizeDepth(texture2D(tDepth, clamp(vUv + vec2(stepUv.x, 0.0), 0.0, 1.0)).r);
    float dW = linearizeDepth(texture2D(tDepth, clamp(vUv - vec2(stepUv.x, 0.0), 0.0, 1.0)).r);
    float depthGrad = (abs(dN - dS) + abs(dE - dW)) / max(1.0, viewZ);
    float depthEdge = smoothstep(0.06, 0.16, depthGrad);

    // Low-weight luma crease edge so signage text stays crisp & un-muddy
    float lN = lum(acesFilm(texture2D(tColor, clamp(vUv + vec2(0.0, stepUv.y), 0.0, 1.0)).rgb));
    float lS = lum(acesFilm(texture2D(tColor, clamp(vUv - vec2(0.0, stepUv.y), 0.0, 1.0)).rgb));
    float lE = lum(acesFilm(texture2D(tColor, clamp(vUv + vec2(stepUv.x, 0.0), 0.0, 1.0)).rgb));
    float lW = lum(acesFilm(texture2D(tColor, clamp(vUv - vec2(stepUv.x, 0.0), 0.0, 1.0)).rgb));
    float lumaEdge = smoothstep(0.28, 0.52, abs(lN - lS) + abs(lE - lW)) * 0.24;

    float distFade = 1.0 - smoothstep(18.0, 44.0, viewZ);
    float edge = clamp(max(depthEdge, lumaEdge) * distFade, 0.0, 1.0);
    vec3 inkCol = mix(vec3(0.098, 0.129, 0.188), vec3(0.078, 0.082, 0.149), uDuskMix);
    celCol = mix(celCol, inkCol, edge * 0.72);

    // Soft cinema vignette
    vec2 vig = vUv - 0.5;
    celCol *= clamp(1.0 - dot(vig, vig) * mix(0.22, 0.34, uDuskMix), 0.80, 1.0);

    gl_FragColor = vec4(linearToSrgb(celCol), 1.0);
  }
`;

export class CinemaPostFX {
  constructor(renderer, scene, camera, godraysLight, isMobile = false, initialTier = null) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.godraysLight = godraysLight;
    this.isMobile = isMobile;
    const valid = ['high', 'mobile', 'cel'];
    this.tier = valid.includes(initialTier) ? initialTier : (isMobile ? 'mobile' : 'high');
    this.isDusk = false;
    this.isRaining = false;
    this.isIndoor = false;
    this.enabled = true;
    this.failed = false;

    this.composer = null;
    this.renderPass = null;
    this.n8aoPass = null;
    this.godraysPass = null;
    this.effectPass = null;
    this.bloomEffect = null;
    this.vignetteEffect = null;
    this.bcEffect = null;
    this.hsEffect = null;
    this.toneMappingEffect = null;
    this.smaaEffect = null;

    // Lightweight single-pass cel-shading resources
    this.celRT = null;
    this.celScene = null;
    this.celCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.celMat = null;

    this._buildPipeline();
    this.setMood(false, false);
  }

  _disposeComposer() {
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    this.renderPass = null;
    this.n8aoPass = null;
    this.godraysPass = null;
    this.effectPass = null;
    this.bloomEffect = null;
    this.vignetteEffect = null;
    this.bcEffect = null;
    this.hsEffect = null;
    this.toneMappingEffect = null;
    this.smaaEffect = null;
  }

  _disposeCel() {
    if (this.celRT) {
      this.celRT.depthTexture?.dispose();
      this.celRT.dispose();
      this.celRT = null;
    }
  }

  _buildCelTarget(cssW, cssH, dpr = 1) {
    this._disposeCel();
    const w = Math.max(16, Math.floor(cssW * dpr));
    const h = Math.max(16, Math.floor(cssH * dpr));
    const depthTex = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    depthTex.format = THREE.DepthFormat;

    this.celRT = new THREE.WebGLRenderTarget(w, h, {
      type: this.renderer.capabilities.isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
      depthTexture: depthTex,
    });

    if (!this.celMat) {
      const triGeo = new THREE.BufferGeometry();
      triGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
      triGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
      this.celMat = new THREE.ShaderMaterial({
        vertexShader: CEL_VERT,
        fragmentShader: CEL_FRAG,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tColor: { value: null },
          tDepth: { value: null },
          uTexelSize: { value: new THREE.Vector2(1 / w, 1 / h) },
          uNear: { value: this.camera.near },
          uFar: { value: this.camera.far },
          uDuskMix: { value: this.isDusk ? 1.0 : 0.0 },
          uRainMix: { value: this.isRaining ? 1.0 : 0.0 },
          uMistColor: { value: new THREE.Color(0x9cb4c8) },
        },
      });
      this.celScene = new THREE.Scene();
      this.celScene.add(new THREE.Mesh(triGeo, this.celMat));
    } else {
      this.celMat.uniforms.uTexelSize.value.set(1 / w, 1 / h);
    }
  }

  _buildPipeline() {
    try {
      const w = Math.max(16, window.innerWidth);
      const h = Math.max(16, window.innerHeight);

      if (this.tier === 'cel') {
        this._disposeComposer();
        this.renderer.toneMapping = THREE.NoToneMapping;
        this._buildCelTarget(w, h, this.renderer.getPixelRatio());
        this.failed = false;
        this.setMood(this.isDusk, this.isRaining);
        return;
      }

      this._disposeCel();
      this._disposeComposer();
      const isHigh = this.tier === 'high';

      this.renderer.toneMapping = THREE.NoToneMapping;

      this.composer = new EffectComposer(this.renderer, {
        frameBufferType: this.renderer.capabilities.isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType,
        multisampling: 0,
      });

      this.renderPass = new RenderPass(this.scene, this.camera);
      this.composer.addPass(this.renderPass);

      // High-precision denoised Ambient Occlusion (N8AO, CC0) — halfRes + depth-aware upsample = 2x faster!
      this.n8aoPass = new N8AOPostPass(this.scene, this.camera, w, h);
      this.n8aoPass.configuration.aoRadius = isHigh ? 1.40 : 1.30;
      this.n8aoPass.configuration.distanceFalloff = 0.85;
      this.n8aoPass.configuration.intensity = isHigh ? 1.95 : 1.80;
      this.n8aoPass.configuration.halfRes = true;
      this.n8aoPass.configuration.aoSamples = isHigh ? 8 : 6;
      this.n8aoPass.configuration.denoiseSamples = 4;
      this.n8aoPass.configuration.denoiseRadius = 10;
      this.n8aoPass.configuration.color = new THREE.Color(0x16202a);
      this.n8aoPass.configuration.depthAwareUpsampling = true;
      this.composer.addPass(this.n8aoPass);

      // Screen-space raymarched volumetric light shafts (subtle crisp film beams, zero pea-soup fog!)
      this.godraysPass = null;
      if (isHigh && this.godraysLight) {
        this.godraysPass = new GodraysPass(this.godraysLight, this.camera, {
          density: 1 / 460,
          maxDensity: 0.11,
          distanceAttenuation: 3.4,
          color: new THREE.Color(0xfff0d4),
          raymarchSteps: 28,
          blur: true,
          gammaCorrection: false,
          resolutionScale: 0.35,
          upsampleQuality: GodraysUpsampleQuality.LOW,
        });
        this.godraysPass.enabled = !this.isIndoor;
        this.composer.addPass(this.godraysPass);
      }

      // Mipmap HDR Bloom (soft cinema glow, crisp signage & zero chalkboard/white blowout)
      this.bloomEffect = new BloomEffect({
        mipmapBlur: true,
        luminanceThreshold: 1.45,
        luminanceSmoothing: 0.28,
        intensity: 0.22,
        radius: 0.56,
      });

      this.hsEffect = new HueSaturationEffect({
        hue: 0.0,
        saturation: 0.06,
      });

      this.bcEffect = new BrightnessContrastEffect({
        brightness: 0.0,
        contrast: 0.06,
      });

      this.vignetteEffect = new VignetteEffect({
        eskil: false,
        offset: 0.28,
        darkness: 0.34,
      });

      this.toneMappingEffect = new ToneMappingEffect({
        mode: ToneMappingMode.ACES_FILMIC,
      });

      const effects = [];
      if (isHigh) {
        this.smaaEffect = new SMAAEffect({ preset: SMAAPreset.MEDIUM });
        effects.push(this.smaaEffect);
      } else {
        this.smaaEffect = null;
      }
      effects.push(this.bloomEffect, this.hsEffect, this.bcEffect, this.vignetteEffect, this.toneMappingEffect);

      this.effectPass = new EffectPass(this.camera, ...effects);
      this.composer.addPass(this.effectPass);

      this.composer.setSize(w, h);
      this.failed = false;
      this.setMood(this.isDusk, this.isRaining);
    } catch (err) {
      console.warn('[ATR-POSTFX] Pipeline build failed, falling back to direct render:', err);
      this.failed = true;
    }
  }

  setQualityTier(tier) {
    const next = ['high', 'mobile', 'cel'].includes(tier) ? tier : 'high';
    if (next === this.tier) return;
    this.tier = next;
    this._buildPipeline();
  }

  setIndoorState(insideSchool, insideShop) {
    this.isIndoor = Boolean(insideSchool || insideShop);
    if (this.godraysPass) {
      this.godraysPass.enabled = this.tier === 'high' && !this.isIndoor && !this.isRaining;
    }
  }

  setSize(cssW, cssH, dpr = 1) {
    if (this.tier === 'cel') {
      this._buildCelTarget(cssW, cssH, dpr);
      return;
    }
    if (!this.composer) return;
    const w = Math.max(16, Math.floor(cssW));
    const h = Math.max(16, Math.floor(cssH));
    this.composer.setSize(w, h);
  }

  setMood(dusk, raining = false) {
    this.isDusk = Boolean(dusk);
    this.isRaining = Boolean(raining);

    if (this.celMat) {
      this.celMat.uniforms.uDuskMix.value = this.isDusk ? 1.0 : 0.0;
      this.celMat.uniforms.uRainMix.value = this.isRaining ? 1.0 : 0.0;
      this.celMat.uniforms.uMistColor.value.setHex(
        this.isDusk ? 0x3f3e60 : (this.isRaining ? 0x8ea2b4 : 0xa8c4dc)
      );
    }

    if (this.bloomEffect) {
      this.bloomEffect.luminanceMaterial.threshold = this.isDusk ? 0.96 : 1.45;
      this.bloomEffect.intensity = this.isDusk ? 0.44 : (this.isRaining ? 0.18 : 0.22);
    }
    if (this.vignetteEffect) {
      this.vignetteEffect.darkness = this.isDusk ? 0.42 : 0.28;
    }
    if (this.bcEffect) {
      this.bcEffect.contrast = this.isDusk ? 0.08 : 0.06;
    }
    if (this.godraysPass) {
      this.godraysPass.setParams({
        density: this.isDusk ? 1 / 380 : 1 / 460,
        maxDensity: this.isDusk ? 0.14 : 0.11,
        distanceAttenuation: this.isDusk ? 3.2 : 3.4,
        color: new THREE.Color(this.isDusk ? 0xffb878 : 0xfff0d4),
        raymarchSteps: 28,
        blur: true,
        gammaCorrection: false,
        resolutionScale: 0.35,
        upsampleQuality: GodraysUpsampleQuality.LOW,
      });
      this.godraysPass.enabled = this.tier === 'high' && !this.isIndoor && !this.isRaining;
    }
  }

  render(scene, camera) {
    if (!this.enabled || this.failed) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.setRenderTarget(null);
      this.renderer.render(scene, camera);
      return;
    }
    if (this.tier === 'cel') {
      if (!this.celRT || !this.celMat) {
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.setRenderTarget(null);
        this.renderer.render(scene, camera);
        return;
      }
      try {
        const r = this.renderer;
        r.toneMapping = THREE.NoToneMapping;
        r.setRenderTarget(this.celRT);
        r.clear();
        r.render(scene, camera);

        const u = this.celMat.uniforms;
        u.tColor.value = this.celRT.texture;
        u.tDepth.value = this.celRT.depthTexture;
        u.uNear.value = camera.near;
        u.uFar.value = camera.far;
        r.setRenderTarget(null);
        r.render(this.celScene, this.celCam);
      } catch (err) {
        console.warn('[ATR-POSTFX] Cel render failed, falling back to direct render:', err);
        this.failed = true;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.setRenderTarget(null);
        this.renderer.render(scene, camera);
      }
      return;
    }

    if (!this.composer) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.setRenderTarget(null);
      this.renderer.render(scene, camera);
      return;
    }
    try {
      this.renderer.toneMapping = THREE.NoToneMapping;
      this.composer.render();
    } catch (err) {
      console.warn('[ATR-POSTFX] Falling back to direct render:', err);
      this.failed = true;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.setRenderTarget(null);
      this.renderer.render(scene, camera);
    }
  }
}

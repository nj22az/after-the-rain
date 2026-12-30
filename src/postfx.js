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

export class CinemaPostFX {
  constructor(renderer, scene, camera, godraysLight, isMobile = false) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.godraysLight = godraysLight;
    this.isMobile = isMobile;
    this.tier = isMobile ? 'mobile' : 'high';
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

    this._buildPipeline();
    this.setMood(false, false);
  }

  _buildPipeline() {
    try {
      if (this.composer) {
        this.composer.dispose();
        this.composer = null;
      }

      const w = Math.max(16, window.innerWidth);
      const h = Math.max(16, window.innerHeight);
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
    const next = tier === 'mobile' ? 'mobile' : 'high';
    if (next === this.tier) return;
    this.tier = next;
    this._buildPipeline();
  }

  setIndoorState(insideSchool, insideShop) {
    this.isIndoor = Boolean(insideSchool || insideShop);
    if (this.godraysPass) {
      this.godraysPass.enabled = this.tier === 'high' && !this.isIndoor;
    }
  }

  setSize(cssW, cssH, dpr = 1) {
    void dpr;
    if (!this.composer) return;
    const w = Math.max(16, Math.floor(cssW));
    const h = Math.max(16, Math.floor(cssH));
    this.composer.setSize(w, h);
  }

  setMood(dusk, raining = false) {
    this.isDusk = Boolean(dusk);
    this.isRaining = Boolean(raining);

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
    if (!this.enabled || this.failed || !this.composer) {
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

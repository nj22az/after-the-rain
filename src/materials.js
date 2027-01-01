import * as THREE from '../vendor/three.module.js';

function applyWetAsphaltShader(mat, roadUniforms) {
  mat.customProgramCacheKey = () => 'atr-wet-asphalt-r06';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = roadUniforms.uTime;
    shader.uniforms.uRain = roadUniforms.uRain;
    shader.uniforms.uDusk = roadUniforms.uDusk;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vRoadWorldPos;
varying vec3 vRoadUpView;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vRoadWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vRoadUpView = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
uniform float uRain;
uniform float uDusk;
varying vec3 vRoadWorldPos;
varying vec3 vRoadUpView;

float atrHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float atrNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = atrHash(i);
  float b = atrHash(i + vec2(1.0, 0.0));
  float c = atrHash(i + vec2(0.0, 1.0));
  float d = atrHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float atrFbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * atrNoise(p);
    p *= 2.07;
    a *= 0.5;
  }
  return v;
}
vec2 atrRainRipples(vec2 wp, float t) {
  vec2 g = wp * 1.15;
  vec2 cell = floor(g);
  vec2 lv = fract(g) - 0.5;
  vec2 grad = vec2(0.0);
  float h = atrHash(cell);
  float ph = fract(t * 0.85 + h);
  vec2 off = vec2(atrHash(cell + 17.3) - 0.5, atrHash(cell + 41.9) - 0.5) * 0.42;
  vec2 d = lv - off;
  float r = length(d);
  float ring = sin((r - ph * 0.48) * 52.0) * exp(-abs(r - ph * 0.48) * 16.0) * (1.0 - ph);
  grad += normalize(d + vec2(0.0001)) * ring * step(r, 0.48);

  vec2 g2 = wp * 1.85 + vec2(7.3, -3.1);
  vec2 cell2 = floor(g2);
  vec2 lv2 = fract(g2) - 0.5;
  float h2 = atrHash(cell2 + 9.2);
  float ph2 = fract(t * 1.12 + h2);
  vec2 d2 = lv2 - vec2(atrHash(cell2 + 5.7) - 0.5, atrHash(cell2 + 23.1) - 0.5) * 0.4;
  float r2 = length(d2);
  float ring2 = sin((r2 - ph2 * 0.45) * 58.0) * exp(-abs(r2 - ph2 * 0.45) * 18.0) * (1.0 - ph2);
  grad += normalize(d2 + vec2(0.0001)) * ring2 * step(r2, 0.45) * 0.7;
  return grad;
}`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
float _atrMacro = atrFbm(vRoadWorldPos.xz * 0.14 + vec2(3.1, -1.7));
float _atrDetail = atrNoise(vRoadWorldPos.xz * 0.65);
float _atrRaw = _atrMacro * 0.78 + _atrDetail * 0.22;
float _atrThresh = mix(0.51, 0.36, uRain);
float _atrPuddle = smoothstep(_atrThresh, _atrThresh + 0.15, _atrRaw);
float _atrDamp = smoothstep(_atrThresh - 0.18, _atrThresh + 0.04, _atrRaw);
diffuseColor.rgb *= mix(1.0, 0.78, _atrDamp * 0.55 + uRain * 0.28);
diffuseColor.rgb *= mix(1.0, 0.62, _atrPuddle);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
float _atrWetRough = mix(roughnessFactor, min(roughnessFactor, 0.30), _atrDamp * 0.72 + uRain * 0.45);
roughnessFactor = mix(_atrWetRough, 0.04, _atrPuddle);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
normal = normalize(mix(normal, vRoadUpView, _atrPuddle * 0.88));
if (uRain > 0.01 && _atrPuddle > 0.08) {
  vec2 _rip = atrRainRipples(vRoadWorldPos.xz, uTime) * uRain * _atrPuddle * 0.18;
  normal = normalize(normal + vec3(_rip.x, _rip.y, 0.0));
}`
      );
  };
  mat.needsUpdate = true;
}

export async function createMaterialLibrary(renderer) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const texLoader = new THREE.TextureLoader();

  const loadTex = (url, isSRGB, repeatX = 1, repeatY = 1) =>
    new Promise((resolve) => {
      texLoader.load(
        url,
        (t) => {
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.repeat.set(repeatX, repeatY);
          t.anisotropy = maxAniso;
          t.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          resolve(t);
        },
        undefined,
        () => resolve(null)
      );
    });

  const loadClampTex = (url, isSRGB = true) =>
    new Promise((resolve) => {
      texLoader.load(
        url,
        (t) => {
          t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
          t.anisotropy = maxAniso;
          t.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          resolve(t);
        },
        undefined,
        () => resolve(null)
      );
    });

  // Load ALL textures (including pre-baked PBR, decals, bark & botanical foliage) in parallel — ZERO CPU pixel loops!
  const [
    asphaltDiff, asphaltNor, asphaltRough,
    planksDiff, planksNor, planksRough,
    plasterDiff, plasterNor, plasterRough,
    mossDiff, grassDiff, grassNor, cliffDiff, cliffNor,
    ferrySign, fuelSign, akichiSign,
    decalCrack, decalGrime,
    concDiff, concNor, concRough,
    concDarkDiff, concDarkNor, concDarkRough,
    seawallDiff, seawallNor, seawallRough,
    roofDiff, roofNor, roofRough,
    schoolArchDiff, schoolArchNor, schoolArchRough,
    glowHalo, contactShadow,
    barkDiff, barkNor,
    foliagePine, foliageCedar, foliageBroadleaf,
    grassEmerald,
    vendingRedFront, vendingBlueFront, vendingDrinkLabels, rwashSignboard,
    retroSignCider, retroSignCoffee, hydrangeaBloom,
  ] = await Promise.all([
    loadTex('./assets/textures/pbr/asphalt_diff.webp', true, 1, 1),
    loadTex('./assets/textures/pbr/asphalt_nor.webp', false, 1, 1),
    loadTex('./assets/textures/pbr/asphalt_rough.webp', false, 1, 1),
    loadTex('./assets/textures/pbr/planks_diff.webp', true, 2, 2),
    loadTex('./assets/textures/pbr/planks_nor.webp', false, 2, 2),
    loadTex('./assets/textures/pbr/planks_rough.webp', false, 2, 2),
    loadTex('./assets/textures/pbr/plaster_diff.webp', true, 2, 2),
    loadTex('./assets/textures/pbr/plaster_nor.webp', false, 2, 2),
    loadTex('./assets/textures/pbr/plaster_rough.webp', false, 2, 2),
    loadTex('./assets/textures/env/terrain_forest_moss.webp', true, 26, 26),
    loadTex('./assets/textures/env/terrain_grass_diff.webp', true, 3, 3),
    loadTex('./assets/textures/env/terrain_grass_nor.webp', false, 26, 26),
    loadTex('./assets/textures/env/terrain_cliff_diff.webp', true, 20, 20),
    loadTex('./assets/textures/env/terrain_cliff_nor.webp', false, 20, 20),
    loadClampTex('./assets/textures/signs/ferry_quay_sign.png', true),
    loadClampTex('./assets/textures/signs/fuel_berth_sign.png', true),
    loadClampTex('./assets/textures/signs/akichi_lot_sign.png', true),
    loadClampTex('./assets/textures/decals/decal_asphalt_crack.png', true),
    loadClampTex('./assets/textures/decals/decal_grime_strip.webp', true),
    // Pre-baked R06 textures (zero main-thread JS generation!)
    loadTex('./assets/textures/baked/concrete_diff.webp', true, 1, 1),
    loadTex('./assets/textures/baked/concrete_nor.webp', false, 1, 1),
    loadTex('./assets/textures/baked/concrete_rough.webp', false, 1, 1),
    loadTex('./assets/textures/baked/concrete_dark_diff.webp', true, 1, 1),
    loadTex('./assets/textures/baked/concrete_dark_nor.webp', false, 1, 1),
    loadTex('./assets/textures/baked/concrete_dark_rough.webp', false, 1, 1),
    loadTex('./assets/textures/baked/seawall_diff.webp', true, 1, 1),
    loadTex('./assets/textures/baked/seawall_nor.webp', false, 1, 1),
    loadTex('./assets/textures/baked/seawall_rough.webp', false, 1, 1),
    loadTex('./assets/textures/baked/roof_metal_diff.webp', true, 1, 1),
    loadTex('./assets/textures/baked/roof_metal_nor.webp', false, 1, 1),
    loadTex('./assets/textures/baked/roof_metal_rough.webp', false, 1, 1),
    loadTex('./assets/textures/baked/school_arch_conc_diff.webp', true, 1, 1),
    loadTex('./assets/textures/baked/school_arch_conc_nor.webp', false, 1, 1),
    loadTex('./assets/textures/baked/school_arch_conc_rough.webp', false, 1, 1),
    loadClampTex('./assets/textures/baked/glow_halo.webp', true),
    loadClampTex('./assets/textures/baked/contact_shadow.webp', true),
    loadTex('./assets/textures/baked/bark_coastal_diff.webp', true, 2, 3),
    loadTex('./assets/textures/baked/bark_coastal_nor.webp', false, 2, 3),
    loadClampTex('./assets/textures/baked/foliage_pine_branch.webp', true),
    loadClampTex('./assets/textures/baked/foliage_cedar_branch.webp', true),
    loadClampTex('./assets/textures/baked/foliage_broadleaf_branch.webp', true),
    loadTex('./assets/textures/env/terrain_grass_emerald.webp', true, 1, 1),
    loadClampTex('./assets/textures/realism/vending_red_front.webp', true),
    loadClampTex('./assets/textures/realism/vending_blue_front.webp', true),
    loadClampTex('./assets/textures/realism/vending_drink_labels.webp', true),
    loadClampTex('./assets/textures/realism/rwash_signboard.webp', true),
    loadClampTex('./assets/textures/realism/retro_sign_cider.webp', true),
    loadClampTex('./assets/textures/realism/retro_sign_coffee.webp', true),
    loadTex('./assets/textures/realism/hydrangea_bloom.webp', true, 1, 1),
  ]);

  const cloneRep = (tex, rx, ry) => {
    if (!tex) return null;
    const c = tex.clone();
    c.repeat.set(rx, ry);
    c.needsUpdate = true;
    return c;
  };

  // Shared live uniforms for wet after-rain puddle asphalt + raindrop ripples
  const roadUniforms = {
    uTime: { value: 0 },
    uRain: { value: 0 },
    uDusk: { value: 0 },
  };

  const asphaltWet = new THREE.MeshStandardMaterial({
    map: cloneRep(asphaltDiff, 24, 2.2),
    normalMap: cloneRep(asphaltNor, 24, 2.2),
    roughnessMap: cloneRep(asphaltRough, 24, 2.2),
    color: 0x7c838b,
    roughness: 0.48,
    metalness: 0.08,
    envMapIntensity: 1.75,
  });
  applyWetAsphaltShader(asphaltWet, roadUniforms);

  const asphaltCurve = new THREE.MeshStandardMaterial({
    map: asphaltDiff,
    normalMap: asphaltNor,
    roughnessMap: asphaltRough,
    color: 0xb0b4ba,
    roughness: 0.58,
    metalness: 0.05,
    envMapIntensity: 1.1,
    side: THREE.DoubleSide,
  });
  applyWetAsphaltShader(asphaltCurve, roadUniforms);

  return {
    roadUniforms,
    raw: { mossDiff, grassDiff, grassEmerald, grassNor, cliffDiff, cliffNor, plasterDiff },
    baked: {
      schoolArchDiff, schoolArchNor, schoolArchRough,
      glowHalo, contactShadow,
      barkDiff, barkNor,
      foliagePine, foliageCedar, foliageBroadleaf,
    },
    realism: {
      vendingRedFront,
      vendingBlueFront,
      vendingDrinkLabels,
      rwashSignboard,
      retroSignCider,
      retroSignCoffee,
      hydrangeaBloom,
    },
    asphaltWet,
    asphaltCurve,
    asphaltDry: new THREE.MeshStandardMaterial({
      map: cloneRep(asphaltDiff, 20, 6),
      normalMap: cloneRep(asphaltNor, 20, 6),
      roughnessMap: cloneRep(asphaltRough, 20, 6),
      color: 0xbdbdb9,
      roughness: 0.78,
      metalness: 0.02,
    }),
    wharfConcrete: new THREE.MeshStandardMaterial({
      map: cloneRep(concDiff, 14, 1),
      normalMap: cloneRep(concNor, 14, 1),
      roughnessMap: cloneRep(concRough, 14, 1),
      color: 0xd0d0cc,
      roughness: 0.80,
      metalness: 0.0,
    }),
    quayConcrete: new THREE.MeshStandardMaterial({
      map: cloneRep(concDiff, 2, 3.5),
      normalMap: cloneRep(concNor, 2, 3.5),
      roughnessMap: cloneRep(concRough, 2, 3.5),
      color: 0xd0d0cc,
      roughness: 0.80,
      metalness: 0.0,
    }),
    concreteWall: new THREE.MeshStandardMaterial({
      map: cloneRep(concDiff, 3, 2),
      normalMap: cloneRep(concNor, 3, 2),
      roughnessMap: cloneRep(concRough, 3, 2),
      color: 0xc8c7c1,
      roughness: 0.88,
      metalness: 0.0,
    }),
    concreteDark: new THREE.MeshStandardMaterial({
      map: cloneRep(concDarkDiff, 2, 1),
      normalMap: cloneRep(concDarkNor, 2, 1),
      roughnessMap: cloneRep(concDarkRough, 2, 1),
      color: 0xc6c8c6,
      roughness: 0.90,
      metalness: 0.0,
    }),
    seawall: new THREE.MeshStandardMaterial({
      map: cloneRep(seawallDiff, 18, 1),
      normalMap: cloneRep(seawallNor, 18, 1),
      roughnessMap: cloneRep(seawallRough, 18, 1),
      color: 0xcfd2ce,
      roughness: 0.72,
      metalness: 0.0,
    }),
    plasterWall: new THREE.MeshStandardMaterial({
      map: plasterDiff,
      normalMap: plasterNor,
      roughnessMap: plasterRough,
      color: 0xcfc9be,
      roughness: 0.92,
      metalness: 0.0,
    }),
    roofMetal: new THREE.MeshStandardMaterial({
      map: cloneRep(roofDiff, 5, 3),
      normalMap: cloneRep(roofNor, 5, 3),
      roughnessMap: cloneRep(roofRough, 5, 3),
      color: 0xbac4cc,
      roughness: 0.52,
      metalness: 0.55,
    }),
    galvSteel: new THREE.MeshStandardMaterial({
      color: 0x7a8085,
      roughness: 0.45,
      metalness: 0.78,
    }),
    oldSteel: new THREE.MeshStandardMaterial({
      color: 0x484d52,
      roughness: 0.62,
      metalness: 0.68,
    }),
    marineDoor: new THREE.MeshStandardMaterial({
      color: 0x4f687a,
      roughness: 0.55,
      metalness: 0.45,
    }),
    rubberBlack: new THREE.MeshStandardMaterial({
      color: 0x1d1f21,
      roughness: 0.88,
      metalness: 0.05,
    }),
    fuelTankPaint: new THREE.MeshStandardMaterial({
      color: 0xd4dad6,
      roughness: 0.48,
      metalness: 0.35,
    }),
    woodCrate: new THREE.MeshStandardMaterial({
      map: planksDiff,
      normalMap: planksNor,
      roughnessMap: planksRough,
      color: 0xc2ab8e,
      roughness: 0.88,
      metalness: 0.0,
    }),
    roadLineWhite: new THREE.MeshStandardMaterial({
      color: 0xd8d8d0,
      roughness: 0.78,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    rope: new THREE.MeshStandardMaterial({
      color: 0x7a6440,
      roughness: 0.94,
      metalness: 0.0,
    }),
    wireDark: new THREE.MeshStandardMaterial({
      color: 0x121315,
      roughness: 0.65,
      metalness: 0.25,
    }),
    akichiEarth: new THREE.MeshStandardMaterial({
      map: grassDiff,
      normalMap: cloneRep(grassNor, 0.2, 0.2),
      color: 0xcab892,
      roughness: 0.96,
      metalness: 0.0,
    }),
    lampBulb: new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffc670,
      emissiveIntensity: 0.45,
      roughness: 0.22,
    }),
    signFerry: new THREE.MeshStandardMaterial({ map: ferrySign, roughness: 0.58, metalness: 0.05 }),
    signFuel: new THREE.MeshStandardMaterial({ map: fuelSign, roughness: 0.58, metalness: 0.05 }),
    signAkichi: new THREE.MeshStandardMaterial({ map: akichiSign, roughness: 0.66, metalness: 0.0 }),
    contactShadowMat: new THREE.MeshBasicMaterial({
      map: contactShadow,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    decalCrack: new THREE.MeshStandardMaterial({
      map: decalCrack,
      transparent: true,
      opacity: 0.68,
      roughness: 0.90,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    decalGrime: new THREE.MeshStandardMaterial({
      map: decalGrime,
      transparent: true,
      opacity: 0.52,
      roughness: 0.88,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  };
}

/**
 * Fix URP->Three.js material fidelity on loaded GLBs:
 *  - Thuan_Hair_Cards: strict cutout alphaTest=0.34, double-sided, depthWrite=true (zero translucent halo!)
 *  - Natural matte cloth & skin roughness (non-plastic!)
 *  - Clear glass transparency on shop, R-WASH & vending machines
 *  - Preserve vertex colors where geometry provides COLOR_0
 */
export function enhanceGltfMaterials(root, label = '', castShadow = false, receiveShadow = true) {
  const isActor = /thuan|maggie/i.test(label);
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = castShadow;
    obj.receiveShadow = receiveShadow;
    const hasVCol = Boolean(obj.geometry?.attributes?.color);
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!m) continue;
      const mn = `${m.name || ''} ${obj.name || ''}`.toLowerCase();

      if (mn.includes('thuan_hair_cards') || mn.includes('hair_card')) {
        m.alphaTest = 0.34;
        m.transparent = false;
        m.depthWrite = true;
        m.side = THREE.DoubleSide;
        if (m.roughness !== undefined) m.roughness = 0.56;
        if (m.metalness !== undefined) m.metalness = 0.04;
        m.needsUpdate = true;
        continue;
      }

      if (mn.includes('hair') || mn.includes('plait') || mn.includes('braid')) {
        if (m.roughness !== undefined) m.roughness = 0.58;
        if (m.metalness !== undefined) m.metalness = 0.04;
        m.side = THREE.DoubleSide;
        m.needsUpdate = true;
        continue;
      }

      if (hasVCol && !m.map && m.vertexColors !== undefined) {
        m.vertexColors = true;
      }

      if (mn.includes('glass') || mn.includes('vending_glass') || mn.includes('doorglass')) {
        m.transparent = true;
        m.opacity = mn.includes('vending') ? 0.16 : 0.24;
        m.roughness = 0.08;
        m.metalness = 0.1;
        m.depthWrite = false;
        obj.castShadow = false;
        m.needsUpdate = true;
        continue;
      }

      // Soften blank outer R-WASH siding so dusk lights never create a mirror hotspot
      if (label === 'rwash' && !mn.includes('glass') && !mn.includes('chrome') && !mn.includes('drum')) {
        if (m.roughness !== undefined) m.roughness = Math.max(m.roughness, 0.78);
        if (m.metalness !== undefined) m.metalness = Math.min(m.metalness, 0.12);
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.55;
      }

      if (isActor) {
        if ((mn.includes('skin') || mn.includes('face') || mn.includes('arm') || mn.includes('leg') || mn.includes('body'))
            && !mn.includes('socket') && !mn.includes('teeth') && !mn.includes('lash') && !mn.includes('mouth') && !mn.includes('tongue')) {
          m.roughness = 0.58;
          m.metalness = 0.0;
          if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.85;
          if (!m.userData?.__skinSssPatched) {
            m.userData = m.userData || {};
            m.userData.__skinSssPatched = true;
            const prevCompile = m.onBeforeCompile;
            m.customProgramCacheKey = () => 'atr-actor-skin-sss-r10';
            m.onBeforeCompile = (shader, renderer) => {
              if (prevCompile) prevCompile(shader, renderer);
              shader.fragmentShader = shader.fragmentShader.replace(
                '#include <emissivemap_fragment>',
                `#include <emissivemap_fragment>
vec3 _atrSssV = normalize(vViewPosition);
float _atrSssNdotV = clamp(dot(normalize(normal), _atrSssV), 0.0, 1.0);
float _atrSssRim = pow(1.0 - _atrSssNdotV, 2.8);
totalEmissiveRadiance += diffuseColor.rgb * vec3(0.08, 0.028, 0.018) * (0.18 + 0.82 * _atrSssRim);`
              );
            };
          }
        } else if (mn.includes('jumper') || mn.includes('roll neck') || mn.includes('pleated') || mn.includes('dress') || mn.includes('collar') || mn.includes('sash') || mn.includes('bow')) {
          m.roughness = 0.90;
          m.metalness = 0.0;
          m.side = THREE.DoubleSide;
        } else if (mn.includes('boot')) {
          m.roughness = 0.42;
          m.metalness = 0.08;
        } else if ((mn.includes('eye') || mn.includes('cornea')) && !mn.includes('socket')) {
          m.roughness = 0.04;
          m.metalness = 0.04;
          if (m.envMapIntensity !== undefined) m.envMapIntensity = 1.85;
          if (m.isMeshPhysicalMaterial) {
            m.clearcoat = 1.0;
            m.clearcoatRoughness = 0.03;
          }
        } else if (mn.includes('teeth')) {
          m.roughness = 0.25;
          m.metalness = 0.0;
        } else if (mn.includes('mouth') || mn.includes('tongue')) {
          m.roughness = 0.35;
          m.metalness = 0.0;
        } else if (mn.includes('lash')) {
          m.roughness = 0.72;
          m.alphaTest = 0.25;
          m.side = THREE.DoubleSide;
        }
        m.needsUpdate = true;
      }

      if (mn.includes('leaf') || mn.includes('leaves') || mn.includes('needle') || mn.includes('fern') || mn.includes('shrub') || mn.includes('branch') || mn.includes('twig') || mn.includes('foliage')) {
        if (m.map || m.alphaMap) {
          m.alphaTest = 0.36;
          m.transparent = false;
          m.depthWrite = true;
          m.side = THREE.DoubleSide;
          if (m.roughness !== undefined) m.roughness = 0.85;
        }
        m.needsUpdate = true;
      }
    }
  });
}

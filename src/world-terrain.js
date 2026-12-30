import * as THREE from '../vendor/three.module.js';
import {
  SEA_LEVEL_Y,
  TERRAIN_SIZE_XZ,
  u2t,
  computeIslandHeightU,
  distanceToApproachRoadU,
  getApproachRoadSamples,
  smoothStep,
} from './coords.js';

export function buildTerrainAndRoads(scene, mats) {
  const group = new THREE.Group();
  group.name = 'Coastal_Island_Terrain_And_Roads';

  // ── 1. Sculpted Coastal Island Terrain with vertex-blended biome color + moss/cliff PBR ──
  const segs = 160;
  const geom = new THREE.PlaneGeometry(TERRAIN_SIZE_XZ, TERRAIN_SIZE_XZ, segs, segs);
  geom.rotateX(-Math.PI / 2);
  const pos = geom.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const tx = pos.getX(i);
    const tz = pos.getZ(i);
    // Map Three.js (tx, tz) -> Unity (ux = tx, uz = -tz)
    const ux = tx;
    const uz = -tz;
    const h = computeIslandHeightU(ux, uz);
    pos.setY(i, h);
  }
  geom.computeVertexNormals();
  const nrm = geom.attributes.normal;

  const cGrass = new THREE.Color(0x4c6238);
  const cMoss = new THREE.Color(0x3a502d);
  const cTown = new THREE.Color(0x7a7870);
  const cCliff = new THREE.Color(0x63675d);
  const cShore = new THREE.Color(0x4e4a40);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = -pos.getZ(i);
    const slope = Math.acos(THREE.MathUtils.clamp(nrm.getY(i), -1, 1)) * (180 / Math.PI);
    const { dist: rDist, roadU } = distanceToApproachRoadU(ux, uz);
    const isTown = (ux >= -56 && ux <= 58 && uz >= -8.8 && uz <= 31 && slope < 14) || (roadU > 0.01 && rDist < 5.2);

    if (isTown) {
      tmp.copy(cTown);
    } else {
      const cliffM = THREE.MathUtils.clamp((slope - 32) / 18, 0, 1);
      const shoreM = uy < 0.2 ? THREE.MathUtils.clamp((0.2 - uy) / 1.5, 0, 1) : 0;
      const altT = smoothStep(4, 34, uy);
      tmp.copy(cMoss).lerp(cGrass, altT);
      tmp.lerp(cCliff, cliffM);
      tmp.lerp(cShore, shoreM * (1 - cliffM * 0.5));
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const terrainMat = new THREE.MeshStandardMaterial({
    map: mats.raw.mossDiff,
    normalMap: mats.raw.grassNor,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    color: 0xe6ece0,
  });
  // Pass 2: Multi-texture world-space Slope + Elevation + Macro-Breakup Biome Splat Shader!
  terrainMat.customProgramCacheKey = () => 'atr-terrain-splat-r07';
  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uMossTex = { value: mats.raw.mossDiff };
    shader.uniforms.uGrassTex = { value: mats.raw.grassEmerald || mats.raw.grassDiff };
    shader.uniforms.uCliffTex = { value: mats.raw.cliffDiff };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vTerWorldPos;
varying vec3 vTerWorldNorm;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vTerWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vTerWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uMossTex;
uniform sampler2D uGrassTex;
uniform sampler2D uCliffTex;
varying vec3 vTerWorldPos;
varying vec3 vTerWorldNorm;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
vec2 _tuv1 = vTerWorldPos.xz * 0.085;
vec2 _tuv2 = vTerWorldPos.xz * 0.021 + vec2(0.37, -0.53);
vec2 _cuv = vTerWorldPos.xz * 0.068 + vec2(0.11, 0.29);
vec3 _tMoss = texture2D(uMossTex, _tuv1).rgb;
vec3 _tGrass = texture2D(uGrassTex, _tuv1 * 1.15).rgb;
vec3 _tMacro = texture2D(uMossTex, _tuv2).rgb;
vec3 _tCliff = texture2D(uCliffTex, _cuv).rgb;

float _slope = 1.0 - clamp(vTerWorldNorm.y, 0.0, 1.0);
float _rockMask = smoothstep(0.28, 0.48, _slope);
float _grassPatch = smoothstep(0.24, 0.64, _tMacro.g * 1.45 + sin(vTerWorldPos.x * 0.05) * 0.16);
float _shoreMask = 1.0 - smoothstep(-0.3, 1.3, vTerWorldPos.y);
float _inTown = smoothstep(-58.0, -52.0, vTerWorldPos.x) * (1.0 - smoothstep(54.0, 60.0, vTerWorldPos.x))
              * smoothstep(-32.0, -27.0, vTerWorldPos.z) * (1.0 - smoothstep(6.0, 10.0, vTerWorldPos.z));

vec3 _forestCol = mix(_tMoss * vec3(1.12, 1.32, 0.96), _tGrass * vec3(1.18, 1.42, 0.98), _grassPatch);
_forestCol *= mix(0.84, 1.34, _tMacro.g);
vec3 _rockCol = _tCliff * vec3(1.06, 1.04, 0.98);
vec3 _shoreCol = _tCliff * vec3(0.46, 0.48, 0.45);
vec3 _splat = mix(_forestCol, _rockCol, _rockMask);
_splat = mix(_splat, _shoreCol, _shoreMask * 0.85);
diffuseColor.rgb = mix(_splat, diffuseColor.rgb, _inTown * 0.92);`
      );
  };
  terrainMat.needsUpdate = true;
  const terrainMesh = new THREE.Mesh(geom, terrainMat);
  terrainMesh.name = 'Coastal_Island_Terrain';
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = false;
  group.add(terrainMesh);

  // ── 2. Animated Coastal Ocean (custom fresnel + rippling GLSL shader) ──
  const oceanUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.35, 0.52, -0.78).normalize() },
    uSunColor: { value: new THREE.Color(0xfff4e0) },
    uDeepColor: { value: new THREE.Color(0x092434) },
    uShallowColor: { value: new THREE.Color(0x1b565b) },
    uSkyColor: { value: new THREE.Color(0x8899a8) },
    uFoamColor: { value: new THREE.Color(0xc5d6dc) },
    uFogColor: { value: new THREE.Color(0x9aa6b0) },
    uFogDensity: { value: 0.0048 },
  };
  const oceanMat = new THREE.ShaderMaterial({
    uniforms: oceanUniforms,
    transparent: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float w1 = sin(p.x * 0.14 + uTime * 1.1) * cos(p.y * 0.18 + uTime * 0.85) * 0.09;
        float w2 = sin(p.x * 0.31 - p.y * 0.24 + uTime * 1.65) * 0.045;
        p.z += w1 + w2;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyColor;
      uniform vec3 uFoamColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec3 vWorldPos;

      float waveH(vec2 p) {
        return sin(p.x * 0.28 + uTime * 1.15) * 0.35
             + cos(p.y * 0.36 - uTime * 0.92) * 0.30
             + sin((p.x + p.y) * 0.62 + uTime * 1.85) * 0.18
             + cos((p.x * 1.1 - p.y * 0.85) - uTime * 2.2) * 0.12
             + sin((p.x * 2.1 + p.y * 1.7) + uTime * 2.9) * 0.05;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float eps = 0.22;
        float hL = waveH(p - vec2(eps, 0.0));
        float hR = waveH(p + vec2(eps, 0.0));
        float hD = waveH(p - vec2(0.0, eps));
        float hU = waveH(p + vec2(0.0, eps));
        vec3 N = normalize(vec3((hL - hR) * 0.42, 1.0, (hD - hU) * 0.42));
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);

        // Shallow turquoise near seawall (Three.js z ~ +8.5m) & quay/pier stem
        float shoreDist = abs(vWorldPos.z - 8.5);
        float inQuayX = smoothstep(-9.5, -6.5, vWorldPos.x) * (1.0 - smoothstep(2.8, 6.2, vWorldPos.x));
        float inQuayZ = smoothstep(8.0, 9.5, vWorldPos.z) * (1.0 - smoothstep(30.5, 34.5, vWorldPos.z));
        float quayDist = inQuayX * inQuayZ;
        float shallow = max(exp(-shoreDist * 0.048), quayDist * 0.92);
        vec3 col = mix(uDeepColor, uShallowColor, shallow * 0.90);
        col = mix(col, uSkyColor, clamp(fresnel * 0.86 + 0.08, 0.0, 0.90));

        // Sun & golden-hour specular sparkle
        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(N, H), 0.0), 220.0);
        float broad = pow(max(dot(N, H), 0.0), 24.0);
        col += uSunColor * (spec * 1.75 + broad * 0.18);

        // Animated shoreline foam along seawall (+Z = 8.5..9.8) AND around quay/pier edges
        float wallBand = smoothstep(2.2, 0.0, max(0.0, vWorldPos.z - 8.55)) * smoothstep(-0.6, 0.4, vWorldPos.z - 8.55);
        float pierXDist = min(abs(vWorldPos.x - (-6.8)), abs(vWorldPos.x - 0.85));
        float pierEdge = smoothstep(1.9, 0.0, pierXDist) * smoothstep(8.2, 9.2, vWorldPos.z) * (1.0 - smoothstep(29.8, 32.0, vWorldPos.z));
        float pierEnd = smoothstep(2.0, 0.0, abs(vWorldPos.z - 30.8)) * smoothstep(-7.5, -5.8, vWorldPos.x) * (1.0 - smoothstep(0.6, 2.4, vWorldPos.x));
        float foamNoise = 0.5 + 0.5 * sin(vWorldPos.x * 1.45 + uTime * 1.55) * cos(vWorldPos.z * 2.15 - uTime * 1.15);
        float lapWave = 0.5 + 0.5 * sin(vWorldPos.z * 3.1 - uTime * 2.1 + vWorldPos.x * 0.4);
        float foam = clamp(max(wallBand, max(pierEdge, pierEnd)), 0.0, 1.0) * smoothstep(0.28, 0.78, foamNoise * 0.65 + lapWave * 0.45) * 0.54;
        col = mix(col, uFoamColor, foam);

        // Exponential squared fog + seamless horizon mist blend into procedural sky
        float dist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        float horizonMist = smoothstep(145.0, 290.0, dist) * 0.72;
        col = mix(col, uFogColor, clamp(max(fogF, horizonMist), 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const oceanGeo = new THREE.PlaneGeometry(580, 580, 96, 96);
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.copy(u2t(0, SEA_LEVEL_Y, -60));
  ocean.name = 'Coastal_Ocean';
  group.add(ocean);

  // ── 3. Main Coastal Road, Sidewalk Apron & Wharf Deck ──
  const addSlabU = (name, x0, x1, z0, z1, yTop, mat, thick = 0.35) => {
    const w = x1 - x0;
    const d = z1 - z0;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, thick, d), mat);
    m.name = name;
    m.position.copy(u2t((x0 + x1) * 0.5, yTop - thick * 0.5, (z0 + z1) * 0.5));
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  addSlabU('Wharf_Apron_Deck', -56, 60, -8.7, -5.8, 0.06, mats.wharfConcrete, 0.6);
  addSlabU('Main_Coastal_Road', -56, 60, -5.8, 2.2, 0.03, mats.asphaltWet, 0.4);
  addSlabU('Town_Sidewalk_Apron', -56, 60, 2.2, 30.0, 0.08, mats.asphaltDry, 0.5);

  // Road cracks & curb grime decals (wet puddles now live directly inside the real-time asphalt shader!)
  const addDecalU = (name, ux, uy, uz, w, d, mat) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.name = name;
    m.rotation.x = -Math.PI / 2;
    m.position.copy(u2t(ux, uy, uz));
    group.add(m);
  };
  addDecalU('Crack_1', -6.0, 0.041, -3.1, 6.2, 4.0, mats.decalCrack);
  addDecalU('Crack_2', 15.5, 0.041, -0.5, 5.5, 3.6, mats.decalCrack);
  addDecalU('Grime_Curb_W', -16.0, 0.091, 2.35, 24.0, 1.3, mats.decalGrime);
  addDecalU('Grime_Curb_E', 22.0, 0.091, 2.35, 26.0, 1.3, mats.decalGrime);

  // ── 4. Lofted East Mountain Approach Road + Concrete Skirts + Japanese Road Markings ──
  const samples = getApproachRoadSamples();
  const n = samples.length;
  const halfW = 4.0;
  const skirtDepth = 4.2;

  const rPos = [];
  const rUv = [];
  const rIdx = [];
  for (let i = 0; i < n; i++) {
    const s = samples[i];
    const pL = u2t(s.posU.x - s.rightU.x * halfW, s.posU.y, s.posU.z - s.rightU.z * halfW);
    const pR = u2t(s.posU.x + s.rightU.x * halfW, s.posU.y, s.posU.z + s.rightU.z * halfW);
    const v = s.arcLen / 4.2;
    rPos.push(pL.x, pL.y, pL.z, pR.x, pR.y, pR.z);
    rUv.push(-halfW / 4.2, v, halfW / 4.2, v);
  }
  for (let i = 0; i < n - 1; i++) {
    const b = i * 2;
    rIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUv, 2));
  roadGeo.setIndex(rIdx);
  roadGeo.computeVertexNormals();
  const approachMat = mats.asphaltCurve.clone();
  approachMat.side = THREE.DoubleSide;
  const approachMesh = new THREE.Mesh(roadGeo, approachMat);
  approachMesh.name = 'East_Mountain_Approach_Road';
  approachMesh.receiveShadow = true;
  group.add(approachMesh);

  // Concrete retaining curb skirts
  const skPos = [];
  const skUv = [];
  const skIdx = [];
  for (const sign of [-1, 1]) {
    const base = skPos.length / 3;
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      const ex = s.posU.x + s.rightU.x * sign * halfW;
      const ez = s.posU.z + s.rightU.z * sign * halfW;
      const top = u2t(ex, s.posU.y + 0.16, ez);
      const bot = u2t(ex, s.posU.y - skirtDepth, ez);
      skPos.push(top.x, top.y, top.z, bot.x, bot.y, bot.z);
      skUv.push(s.arcLen / 4, 0, s.arcLen / 4, 1.2);
    }
    for (let i = 0; i < n - 1; i++) {
      const b = base + i * 2;
      skIdx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
    }
  }
  const skGeo = new THREE.BufferGeometry();
  skGeo.setAttribute('position', new THREE.Float32BufferAttribute(skPos, 3));
  skGeo.setAttribute('uv', new THREE.Float32BufferAttribute(skUv, 2));
  skGeo.setIndex(skIdx);
  skGeo.computeVertexNormals();
  const skMat = mats.concreteWall.clone();
  skMat.side = THREE.DoubleSide;
  const skirtMesh = new THREE.Mesh(skGeo, skMat);
  skirtMesh.name = 'Approach_Road_CurbSkirt';
  skirtMesh.receiveShadow = true;
  group.add(skirtMesh);

  // White Japanese dashed centerline on Main Street + curve + solid edge lines
  const dashGeo = new THREE.BoxGeometry(3.0, 0.015, 0.16);
  for (let mx = -45; mx <= 44; mx += 6.0) {
    const d = new THREE.Mesh(dashGeo, mats.roadLineWhite);
    d.position.copy(u2t(mx + 1.5, 0.042, -1.8));
    group.add(d);
  }
  for (let i = 0; i < n - 1; i++) {
    const s0 = samples[i];
    const s1 = samples[i + 1];
    const p0 = s0.pos;
    const p1 = s1.pos;
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    const segLen = p0.distanceTo(p1);
    const yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);
    const pitch = -Math.asin(THREE.MathUtils.clamp((p1.y - p0.y) / Math.max(0.01, segLen), -0.5, 0.5));

    if (Math.floor(s0.arcLen / 3.0) % 2 === 0) {
      const dm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.014, segLen * 0.96), mats.roadLineWhite);
      dm.position.set(mid.x, mid.y + 0.025, mid.z);
      dm.rotation.set(pitch, yaw, 0, 'YXZ');
      group.add(dm);
    }
    for (const edgeSign of [-1, 1]) {
      const em = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.014, segLen * 1.04), mats.roadLineWhite);
      const rOff = u2t(s0.rightU.x * edgeSign * 3.55, 0.025, s0.rightU.z * edgeSign * 3.55);
      em.position.copy(mid).add(rOff);
      em.rotation.set(pitch, yaw, 0, 'YXZ');
      group.add(em);
    }
  }

  // ── Pass 2: Iconic Japanese Precast Concrete Hillside Retaining Wall (擁壁) along uZ = 27.8 ──
  const retWall = new THREE.Group();
  retWall.name = 'Hillside_Retaining_Wall';
  const rwLen = 104;
  const rwH = 2.65;
  const rwZ = 27.8;
  // Slightly battered (10° tilt back) board-formed concrete wall
  const wallBody = new THREE.Mesh(new THREE.BoxGeometry(rwLen, rwH, 0.48), mats.concreteWall);
  wallBody.position.copy(u2t(0.0, 0.08 + rwH * 0.47, rwZ));
  wallBody.rotation.x = THREE.MathUtils.degToRad(9);
  wallBody.castShadow = true;
  wallBody.receiveShadow = true;
  retWall.add(wallBody);
  // Overhanging dark concrete coping cap
  const rwCap = new THREE.Mesh(new THREE.BoxGeometry(rwLen + 0.4, 0.16, 0.68), mats.concreteDark);
  rwCap.position.copy(u2t(0.0, 0.08 + rwH * 0.96, rwZ + 0.20));
  retWall.add(rwCap);
  // Concrete stormwater drainage gutter along base toe
  const gutterBase = new THREE.Mesh(new THREE.BoxGeometry(rwLen, 0.06, 0.48), mats.concreteDark);
  gutterBase.position.copy(u2t(0.0, 0.09, rwZ - 0.36));
  gutterBase.receiveShadow = true;
  retWall.add(gutterBase);
  // Vertical expansion-joint buttress ribs + circular drainage weep holes (水抜き穴)
  const holeGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.14, 10);
  holeGeo.rotateX(Math.PI / 2);
  for (let wx = -48; wx <= 48; wx += 6.0) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.24, rwH, 0.18), mats.concreteDark);
    rib.position.copy(u2t(wx, 0.08 + rwH * 0.47, rwZ - 0.24));
    rib.rotation.x = THREE.MathUtils.degToRad(9);
    retWall.add(rib);
    const hole = new THREE.Mesh(holeGeo, mats.rubberBlack);
    hole.position.copy(u2t(wx + 3.0, 0.52, rwZ - 0.18));
    retWall.add(hole);
  }
  // Slender galvanized safety fence along retaining wall crest
  for (let fx = -48; fx <= 48; fx += 4.0) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.95, 6), mats.galvSteel);
    post.position.copy(u2t(fx, 0.08 + rwH + 0.42, rwZ + 0.38));
    retWall.add(post);
  }
  for (const ry of [0.38, 0.84]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(rwLen - 4, 0.032, 0.032), mats.galvSteel);
    rail.position.copy(u2t(0.0, 0.08 + rwH + ry, rwZ + 0.38));
    retWall.add(rail);
  }
  // ── Pass 3: Segmented Sidewalk Curb Stones (歩道縁石) + Storm Drain Grates + Zebra Crosswalk (横断歩道) + Parking Bays ──
  const curbGeo = new THREE.BoxGeometry(1.94, 0.14, 0.24);
  for (let cx = -50; cx <= 52; cx += 2.0) {
    // Drop flush across quay driveway entrance (-6.5..+0.5)
    if (cx >= -6.5 && cx <= 0.5) continue;
    const cm = new THREE.Mesh(curbGeo, cx % 4 === 0 ? mats.wharfConcrete : mats.concreteWall);
    cm.position.copy(u2t(cx + 0.97, 0.04, 2.24));
    cm.receiveShadow = true;
    group.add(cm);
  }
  // Cast-iron storm drain grates (側溝グレーチング) every 12m along Main Street gutter
  const grateMat = new THREE.MeshStandardMaterial({ color: 0x3a3e42, roughness: 0.65, metalness: 0.72 });
  for (let gx = -44; gx <= 44; gx += 12) {
    const gr = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.02, 0.42), grateMat);
    gr.position.copy(u2t(gx, 0.036, 1.92));
    group.add(gr);
  }
  // Weathered Japanese zebra crosswalk (横断歩道) connecting Minato Shōten to Arrival Boat Quay
  const stripeGeo = new THREE.BoxGeometry(0.48, 0.014, 6.2);
  for (let xi = 0; xi < 5; xi++) {
    const sm = new THREE.Mesh(stripeGeo, mats.roadLineWhite);
    sm.position.copy(u2t(-5.0 + xi * 0.95, 0.043, -1.8));
    group.add(sm);
  }
  // Stop bars flanking crosswalk
  for (const sx of [-6.8, 0.8]) {
    const sb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.014, 3.2), mats.roadLineWhite);
    sb.position.copy(u2t(sx, 0.043, sx < 0 ? -3.4 : -0.2));
    group.add(sb);
  }
  // Parking bay lines + precast wheel stops (車止め) between School & Minato Shōten
  for (let pi = 0; pi < 3; pi++) {
    const px = -26.5 + pi * 2.8;
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.014, 4.8), mats.roadLineWhite);
    line.position.copy(u2t(px, 0.088, 17.5));
    group.add(line);
    if (pi < 2) {
      const stop = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.11, 0.16), mats.concreteDark);
      stop.position.copy(u2t(px + 1.4, 0.135, 19.35));
      stop.castShadow = true;
      group.add(stop);
    }
  }
  const endLine = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.014, 4.8), mats.roadLineWhite);
  endLine.position.copy(u2t(-26.5 + 2 * 2.8 + 2.8, 0.088, 17.5));
  group.add(endLine);

  group.add(retWall);

  scene.add(group);
  return { group, oceanUniforms, terrainMesh };
}

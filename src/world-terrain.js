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
    color: 0xd8dfd0,
  });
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

  scene.add(group);
  return { group, oceanUniforms, terrainMesh };
}

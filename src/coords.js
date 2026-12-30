import * as THREE from '../vendor/three.module.js';

/**
 * Right-Handed Three.js coordinate conversion from Unity Left-Handed world space:
 *   Unity (ux, uy, uz) -> Three.js (ux, uy, -uz)
 * West = -X, East = +X, Up = +Y, North (mountain/buildings) = -Z, South (ocean/pier) = +Z.
 */
export const SEA_LEVEL_Y = -1.25;
export const TERRAIN_SIZE_XZ = 320;
export const TERRAIN_ORIGIN_Y = -10;

export function u2t(ux, uy, uz) {
  return new THREE.Vector3(ux, uy, -uz);
}

export function uYaw(unityDeg) {
  return -THREE.MathUtils.degToRad(unityDeg);
}

export function smoothStep(a, b, x) {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

// Deterministic 2D value noise matching Unity Mathf.PerlinNoise range [0..1]
function hash2(ix, iy) {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function perlinLike(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

// Deterministic PRNG for forest, boulders, and understory placement
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Shared East Coastal Mountain Approach Road (Single source of truth — Unity coordinates!)
export function evaluateApproachRoad(u) {
  u = THREE.MathUtils.clamp(u, 0, 1);
  const pivotX = 46.0;
  const pivotZ = 24.2;
  const radius = 26.0;
  const maxDeg = 105.0;
  const curveEndU = 0.68;
  const straightLen = 30.0;

  let px, pz, dirX, dirZ;
  if (u <= curveEndU) {
    const ang = THREE.MathUtils.degToRad((u / curveEndU) * maxDeg);
    px = pivotX + Math.sin(ang) * radius;
    pz = pivotZ - Math.cos(ang) * radius;
    dirX = Math.cos(ang);
    dirZ = Math.sin(ang);
  } else {
    const angEnd = THREE.MathUtils.degToRad(maxDeg);
    const pEndX = pivotX + Math.sin(angEnd) * radius;
    const pEndZ = pivotZ - Math.cos(angEnd) * radius;
    dirX = Math.cos(angEnd);
    dirZ = Math.sin(angEnd);
    const s = ((u - curveEndU) / (1.0 - curveEndU)) * straightLen;
    px = pEndX + dirX * s;
    pz = pEndZ + dirZ * s;
  }
  const py = 0.03 + smoothStep(0.18, 1.0, u) * 7.8;
  // Unity Cross(up, dirXZ) = (dirZ, 0, -dirX)
  const rightX = dirZ;
  const rightZ = -dirX;
  return {
    posU: new THREE.Vector3(px, py, pz),
    pos: u2t(px, py, pz),
    tangentU: new THREE.Vector3(dirX, 0, dirZ).normalize(),
    rightU: new THREE.Vector3(rightX, 0, rightZ).normalize(),
    u,
    arcLen: 0,
  };
}

let _roadSamples = null;
export function getApproachRoadSamples() {
  if (_roadSamples) return _roadSamples;
  const count = 65;
  _roadSamples = [];
  let arc = 0;
  for (let i = 0; i < count; i++) {
    const s = evaluateApproachRoad(i / (count - 1));
    if (i > 0) arc += s.posU.distanceTo(_roadSamples[i - 1].posU);
    s.arcLen = arc;
    _roadSamples.push(s);
  }
  return _roadSamples;
}

export function distanceToApproachRoadU(ux, uz) {
  const samples = getApproachRoadSamples();
  let bestSq = Infinity;
  let roadY = 0.03;
  let roadU = 0;
  for (let i = 0; i < samples.length; i++) {
    const dx = ux - samples[i].posU.x;
    const dz = uz - samples[i].posU.z;
    const sq = dx * dx + dz * dz;
    if (sq < bestSq) {
      bestSq = sq;
      roadY = samples[i].posU.y;
      roadU = samples[i].u;
    }
  }
  return { dist: Math.sqrt(bestSq), roadY, roadU };
}

export function computeIslandHeightU(ux, uz) {
  const n1 = perlinLike(ux * 0.015 + 13.7, uz * 0.015 + 41.2) - 0.5;
  const n2 = perlinLike(ux * 0.042 + 7.1, uz * 0.042 + 19.3) - 0.5;
  const n3 = perlinLike(ux * 0.095 + 29.4, uz * 0.095 + 3.8) - 0.5;
  const ridge = n1 * 12 + n2 * 4.5 + n3 * 1.4;

  const northT = smoothStep(29, 124, uz);
  const backHill = Math.pow(northT, 1.32) * 46 + northT * (n1 * 14 + n2 * 5);

  const absX = Math.abs(ux - 2);
  const headlandX = smoothStep(54, 98, absX);
  const headlandZ = smoothStep(-94, 24, uz);
  let headland = headlandX * headlandZ * (22 + Math.max(0, ridge));
  headland *= 1 - smoothStep(-130, -155, uz);

  const townX = smoothStep(60, 52, Math.abs(ux - 2));
  const townZ = smoothStep(-10.0, -8.1, uz) * smoothStep(33, 26, uz);
  const townMask = townX * townZ;

  const seaT = smoothStep(-7.8, -15.5, uz);
  const coveClear = 1 - smoothStep(48, 76, Math.abs(ux - 2));
  const seabed = -seaT * coveClear * 6.8;
  const outerSea = smoothStep(-65, -110, uz) * (1 - headlandX * 0.45) * -8.5;

  let h = backHill + headland + seabed + outerSea;
  h = THREE.MathUtils.lerp(h, 0.0, townMask);

  const { dist: rDist, roadY, roadU } = distanceToApproachRoadU(ux, uz);
  if (roadU > 0.01 && rDist < 12.0) {
    const blend = smoothStep(12.0, 4.8, rDist) * smoothStep(0.01, 0.1, roadU);
    h = THREE.MathUtils.lerp(h, roadY - 0.14, blend);
  }
  return THREE.MathUtils.clamp(h, -9.2, 54.0);
}

// Walkable Village & Shop Collision Physics + 1,731-Object Precision Crosshair Raycaster
// Uses exact Unity-verified millimeter coordinates (wx, wy, wz), bridged to Three.js via (-wx, wy, wz).

import { COOLER_SUBTITLES } from './catalog.js?v=20261223r04-public-names';

export class WorldPhysics {
  constructor() {
    this.walkBoxes = [];   // Solid AABBs: { id, x0, x1, y0, y1, z0, z1 }
    this.lookTargets = []; // Static + dynamic look targets
    this.coolerDoorTargets = [];
    this.frontDoorTargets = [];
    this.companionTargets = [];
    this.frontDoorBlocker = null;
  }

  initColliders(shopFixtureBoxesMm, lookTargetsJson) {
    this.walkBoxes = [];
    const solid = (id, x, X, z, Z, y, Y) => {
      const bx = {
        id,
        x0: Math.min(x, X) * 0.001,
        x1: Math.max(x, X) * 0.001,
        y0: Math.min(y, Y) * 0.001,
        y1: Math.max(y, Y) * 0.001,
        z0: Math.min(z, Z) * 0.001,
        z1: Math.max(z, Z) * 0.001,
        enabled: true,
      };
      this.walkBoxes.push(bx);
      return bx;
    };
    const solidClipped = (id, x, X, z, Z, left, right) => {
      const cx0 = Math.max(x, left);
      const cx1 = Math.min(X, right);
      if (cx0 < cx1) solid(id, cx0, cx1, z, Z, 150, 2000);
    };

    // 1. Core Shop & Front Street Colliders
    solid('asphalt', 0, 24000, -6750, -2550, -160, 0);
    solid('curb', 0, 24000, -2550, -2370, -10, 150);
    solid('walk', 0, 24000, -2370, 0, -10, 150);
    solid('apron', 3200, 12800, 0, 5000, -10, 150);
    solid('terrazzo', 3800, 12200, 5000, 17000, 50, 150);
    solid('brass_sill', 7100, 8900, 4965, 5195, 150, 188);

    // 2. Expanded Walkable Village District Colliders
    solid('street_full_asphalt', -56200, 40000, -6750, -2550, -200, 0);
    solid('street_full_curb', -56200, 40000, -2550, -2370, -60, 150);
    solid('street_full_south_walk', -56200, 40000, -2370, 0, -60, 150);
    solid('street_full_north_walk', -56200, 40000, -9600, -6750, -60, 150);
    solid('east_machiya_apron', 16000, 40000, 0, 1800, -60, 150);

    solid('guard_north_buildings', -56500, 40500, -10100, -9550, 0, 2600);
    solid('guard_east_end', 39700, 40300, -10000, 3000, 0, 2600);
    solid('guard_east_houses', 16800, 40000, 1650, 2200, 0, 2600);

    solid('lot_east_strip_front', 12800, 16000, 0, 5000, -60, 136);
    solid('lot_east_strip_side', 12200, 16000, 5000, 24500, -60, 136);
    solid('lot_west_alley_front', -4500, 3200, 0, 5000, -60, 145);
    solid('lot_west_alley', -4500, 3800, 5000, 17000, -60, 136);
    solid('lot_back_yard', -4500, 12200, 17000, 24500, -60, 136);
    solid('shop_rear_exterior_blocker', 3800, 12200, 16850, 17200, 136, 2600);
    solid('backlot_pallet_crates', 1850, 3050, 20050, 22550, 136, 1350);
    solid('backlot_east_fence', 15900, 16300, 0, 25000, 0, 2400);
    solid('backlot_west_cedar_fence', -4550, -4280, 2400, 46500, -50, 1250);
    solid('backlot_south_east_meadow_guard', 2800, 16000, 24450, 24800, 0, 2200);

    solid('meadow_front_verge', -32000, -4500, 0, 2400, -60, 150);
    solid('meadow_south_guard', -32000, -4500, 2400, 2750, 0, 2200);

    solid('rwash_forecourt', -56200, -32000, 0, 16000, -60, 150);
    solid('rwash_building_shell', -46600, -34400, 3200, 15450, 150, 4400);
    solid('rwash_rear_wall_guard', -56000, -32000, 15800, 16200, 150, 2400);

    solid('port_quay_deck', -81900, -56000, -2550, 44000, -60, 150);
    solid('port_north_guard', -82200, -56000, -2900, -2550, 0, 2400);
    solid('port_south_guard', -82200, -56000, 43800, 44200, 0, 2400);
    solid('port_seawall_guard', -82250, -81800, -2600, 44000, 150, 1450);
    solid('port_waiting_house', -79200, -74200, 17750, 24400, 150, 3800);
    solid('port_vermilion_vending', -75650, -74480, 17250, 18300, 150, 2050);

    solid('rear_receiving_lane_flat', -4400, 3100, 30900, 48100, -200, 0);
    solid('rear_lane_east_guard', 2850, 3200, 24500, 48100, 0, 2000);

    solid('rear_fields_country_lane', -4600, 4200, 48000, 94200, -200, 0);
    solid('rear_fields_canal_guard', -4900, -4550, 48000, 94200, 0, 1600);
    solid('rear_fields_furrow_guard', 4150, 4500, 48000, 94200, 0, 1600);
    solid('rear_fields_south_end_guard', -4900, 4500, 94000, 94400, 0, 2200);

    // 3. Shop Interior Gondola & Partition Colliders (with fixed-open Stores & Office doorways!)
    for (let i = 0; i < shopFixtureBoxesMm.length; i++) {
      const b = shopFixtureBoxesMm[i];
      const x = 3800 + b[0], X = 3800 + b[1], z = 5000 + b[2], Z = 5000 + b[3];
      const id = 'fixture_' + i;
      if (z >= 12880 && z < 13040) {
        solidClipped(id, x, X, z, Z, 3800, 5330);
        solidClipped(id, x, X, z, Z, 6350, 9550);
        solidClipped(id, x, X, z, Z, 10550, 12200);
      } else if (z >= 13220 && z <= 13300 && x < 10550 && X > 9550) {
        solidClipped(id, x, X, z, Z, 3800, 9550);
        solidClipped(id, x, X, z, Z, 10550, 12200);
        solid('office_cedar_sill', 9550, 10550, z, Z, 150, 292);
      } else {
        solid(id, x, X, z, Z, 150, 2000);
      }
    }
    solid('stores_door_fixed_open', 5299, 5361, 13000, 14020, 150, 2250);
    solid('office_door_fixed_open', 9519, 9581, 13000, 14000, 150, 2250);

    this.frontDoorBlocker = solid('storefront_door_blocker', 7040, 8960, 4780, 4920, 150, 2200);
    this.frontDoorBlocker.enabled = false;

    // 4. Register all 1,721 Static 3D Look Targets + Dynamic Doors & Companions
    this.lookTargets = [];
    for (const e of lookTargetsJson) {
      const ex = Math.max(0.028, e.e[0]);
      const ey = Math.max(0.028, e.e[1]);
      const ez = Math.max(0.028, e.e[2]);
      this.lookTargets.push({
        title: e.t || '',
        subtitle: e.s || '',
        itemId: e.i || '',
        hotspotId: e.h || '',
        coolerBay: e.b ?? -1,
        actionLabel: e.a || '',
        cx: e.c[0], cy: e.c[1], cz: e.c[2],
        ex, ey, ez,
        vol: (ex * 2) * (ey * 2) * (ez * 2),
        isLiveClock: (e.t || '').toLowerCase().includes('railway wall clock'),
        isCoolerDoor: false,
        isStorefrontDoor: false,
        companionIndex: -1,
      });
    }

    this.coolerDoorTargets = [];
    for (let b = 0; b < 6; b++) {
      const t = {
        title: `Cooler ${b + 1} Glass Door`,
        subtitle: COOLER_SUBTITLES[b],
        itemId: '',
        hotspotId: `cooler_${b}`,
        coolerBay: b,
        actionLabel: `Open Cooler ${b + 1}`,
        cx: 4.73, cy: 1.18, cz: 5.6985 + 1.03 * b + 0.48,
        ex: 0.035, ey: 0.83, ez: 0.48,
        vol: 0.07 * 1.66 * 0.96,
        isLiveClock: false,
        isCoolerDoor: true,
        isStorefrontDoor: false,
        companionIndex: -1,
      };
      this.coolerDoorTargets.push(t);
    }

    this.frontDoorTargets = [
      {
        title: 'Storefront Sliding Glass Door',
        subtitle: 'Weathered Aluminium Entrance · みなと商店',
        itemId: '', hotspotId: 'front_door', coolerBay: -1, actionLabel: 'Slide Doors',
        cx: 6.57, cy: 1.17, cz: 4.845, ex: 0.48, ey: 1.01, ez: 0.05,
        vol: 0.96 * 2.02 * 0.10, isLiveClock: false, isCoolerDoor: false, isStorefrontDoor: true, companionIndex: -1,
      },
      {
        title: 'Storefront Sliding Glass Door',
        subtitle: 'Weathered Aluminium Entrance · みなと商店',
        itemId: '', hotspotId: 'front_door', coolerBay: -1, actionLabel: 'Slide Doors',
        cx: 9.43, cy: 1.17, cz: 4.845, ex: 0.48, ey: 1.01, ez: 0.05,
        vol: 0.96 * 2.02 * 0.10, isLiveClock: false, isCoolerDoor: false, isStorefrontDoor: true, companionIndex: -1,
      },
    ];

    this.companionTargets = [
      {
        title: 'Sue', subtitle: 'Shop Owner · Minato Shōten',
        itemId: '', hotspotId: '', coolerBay: -1, actionLabel: 'Talk to Sue',
        cx: 9.25, cy: 0.90, cz: 6.33, ex: 0.27, ey: 0.75, ez: 0.27,
        vol: 0.22, isLiveClock: false, isCoolerDoor: false, isStorefrontDoor: false, companionIndex: 1,
      },
      {
        title: 'Elisabeth', subtitle: 'R-WASH Coin Laundry',
        itemId: '', hotspotId: '', coolerBay: -1, actionLabel: 'Talk to Elisabeth',
        cx: 8.0, cy: 0.99, cz: 3.45, ex: 0.27, ey: 0.84, ez: 0.27,
        vol: 0.22, isLiveClock: false, isCoolerDoor: false, isStorefrontDoor: false, companionIndex: 2,
      },
    ];
  }

  updateDynamicTargets(coolerAnglesDeg, frontDoorSlide, thuanPos, rutaPos) {
    if (this.coolerDoorTargets.length < 6 || this.frontDoorTargets.length < 2 || this.companionTargets.length < 2) return;
    // Update 6 hinged cooler door AABBs as they swing 0..74 deg around (4.727, 5.6985 + 1.03*b)
    for (let b = 0; b < 6; b++) {
      const ang = (coolerAnglesDeg[b] || 0) * Math.PI / 180;
      const hx = 4.727;
      const hz = 5.6985 + 1.03 * b;
      const endX = hx + Math.sin(ang) * 0.96;
      const endZ = hz + Math.cos(ang) * 0.96;
      const ct = this.coolerDoorTargets[b];
      ct.cx = 0.5 * (hx + endX);
      ct.cz = 0.5 * (hz + endZ);
      ct.ex = Math.max(0.035, 0.5 * Math.abs(endX - hx) + 0.03);
      ct.ez = Math.max(0.035, 0.5 * Math.abs(endZ - hz) + 0.03);
    }
    this.frontDoorTargets[0].cx = (7.05 + frontDoorSlide) - 0.48;
    this.frontDoorTargets[1].cx = (8.95 - frontDoorSlide) + 0.48;
    if (thuanPos) {
      this.companionTargets[0].cx = thuanPos.x;
      this.companionTargets[0].cy = thuanPos.y + 0.75;
      this.companionTargets[0].cz = thuanPos.z;
    }
    if (rutaPos) {
      this.companionTargets[1].cx = rutaPos.x;
      this.companionTargets[1].cy = rutaPos.y + 0.84;
      this.companionTargets[1].cz = rutaPos.z;
    }
  }

  // Smooth 250mm-radius CharacterController capsule movement with stepOffset = 170mm & sloped back-lot ramp
  movePlayer(pos, vx, vz, dt) {
    const R = 0.25;
    const STEP = 0.175;
    const H = 1.60;

    let nx = Math.max(-81.6, Math.min(39.4, pos.x + vx * dt));
    let nz = Math.max(-9.35, Math.min(93.6, pos.z + vz * dt));
    let ny = pos.y;

    // Resolve horizontal circle-vs-AABB pushout against walls/fixtures taller than ny + STEP
    const resolveXZ = (px, pz, py) => {
      let x = px, z = pz;
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < this.walkBoxes.length; i++) {
          const b = this.walkBoxes[i];
          if (!b.enabled) continue;
          if (b.y1 <= py + STEP || b.y0 >= py + H) continue;
          const cx = Math.max(b.x0, Math.min(x, b.x1));
          const cz = Math.max(b.z0, Math.min(z, b.z1));
          const dx = x - cx;
          const dz = z - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 < R * R) {
            if (d2 > 1e-8) {
              const d = Math.sqrt(d2);
              const push = R - d;
              x += (dx / d) * push;
              z += (dz / d) * push;
            } else {
              // Center inside box: push out along shallowest axis
              const penL = Math.abs(x - b.x0), penR = Math.abs(b.x1 - x);
              const penF = Math.abs(z - b.z0), penB = Math.abs(b.z1 - z);
              const m = Math.min(penL, penR, penF, penB);
              if (m === penL) x = b.x0 - R;
              else if (m === penR) x = b.x1 + R;
              else if (m === penF) z = b.z0 - R;
              else z = b.z1 + R;
            }
          }
        }
      }
      return [x, z];
    };

    [nx, nz] = resolveXZ(nx, nz, ny);

    // Compute floor support height under (nx, nz) including the 4.2m sloped backlot receiving ramp (Z=24.5..31.0)
    let floorY = -10;
    if (nx >= -4.3 && nx <= 3.1 && nz >= 24.4 && nz <= 31.1) {
      const t = Math.max(0, Math.min(1, (nz - 24.5) / (31.0 - 24.5)));
      floorY = Math.max(floorY, 0.136 * (1 - t));
    }
    for (let i = 0; i < this.walkBoxes.length; i++) {
      const b = this.walkBoxes[i];
      if (!b.enabled) continue;
      if (b.y1 > ny + STEP + 0.04) continue;
      if (nx + R * 0.65 >= b.x0 && nx - R * 0.65 <= b.x1 && nz + R * 0.65 >= b.z0 && nz - R * 0.65 <= b.z1) {
        if (b.y1 > floorY) floorY = b.y1;
      }
    }
    if (floorY > -5) {
      ny += (floorY - ny) * Math.min(1, dt * 18);
      if (Math.abs(floorY - ny) < 0.003) ny = floorY;
    } else {
      ny -= 6.0 * dt;
    }

    pos.x = nx;
    pos.y = ny;
    pos.z = nz;
  }

  static _rayHitsAABB(ox, oy, oz, dx, dy, dz, cx, cy, cz, ex, ey, ez, maxDist) {
    let tMin = 0.06;
    let tMax = maxDist;

    const axes = [
      [ox, dx, cx - ex, cx + ex],
      [oy, dy, cy - ey, cy + ey],
      [oz, dz, cz - ez, cz + ez],
    ];
    for (let a = 0; a < 3; a++) {
      const o = axes[a][0], d = axes[a][1], mn = axes[a][2], mx = axes[a][3];
      if (Math.abs(d) < 1e-6) {
        if (o < mn || o > mx) return -1;
      } else {
        const inv = 1.0 / d;
        let t1 = (mn - o) * inv;
        let t2 = (mx - o) * inv;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        if (t1 > tMin) tMin = t1;
        if (t2 < tMax) tMax = t2;
        if (tMin > tMax) return -1;
      }
    }
    return tMin;
  }

  static isBlockedByOpaqueWall(ex, ey, ez, tx, ty, tz) {
    const crossZ = (pz) => {
      const dz = tz - ez;
      if (Math.abs(dz) < 1e-5) return null;
      const t = (pz - ez) / dz;
      if (t <= 0.015 || t >= 0.985) return null;
      return [ex + (tx - ex) * t, ey + (ty - ey) * t];
    };
    const crossX = (px) => {
      const dx = tx - ex;
      if (Math.abs(dx) < 1e-5) return null;
      const t = (px - ex) / dx;
      if (t <= 0.015 || t >= 0.985) return null;
      return [ey + (ty - ey) * t, ez + (tz - ez) * t];
    };

    const r = crossZ(12.96);
    if (r && r[0] >= 3.80 && r[0] <= 12.20 && r[1] >= 0.14 && r[1] <= 2.95) {
      const inStores = r[0] >= 5.33 && r[0] <= 6.35 && r[1] <= 2.25;
      const inOffice = r[0] >= 9.55 && r[0] <= 10.55 && r[1] <= 2.25;
      if (!inStores && !inOffice) return true;
    }

    const d = crossX(8.00);
    if (d && d[1] >= 12.96 && d[1] <= 17.00 && d[0] >= 0.14 && d[0] <= 2.95) return true;

    const w = crossX(3.84);
    if (w && w[1] >= 4.95 && w[1] <= 17.00 && w[0] >= 0.14 && w[0] <= 3.10) return true;

    const e = crossX(12.16);
    if (e && e[1] >= 4.95 && e[1] <= 17.00 && e[0] >= 0.14 && e[0] <= 3.10) {
      const inWin = e[1] >= 14.15 && e[1] <= 16.25 && e[0] >= 0.95 && e[0] <= 2.15;
      if (!inWin) return true;
    }

    const s = crossZ(16.92);
    if (s && s[0] >= 3.80 && s[0] <= 12.20 && s[1] >= 0.14 && s[1] <= 3.10) return true;

    return false;
  }

  // Ray in Unity-equivalent world coordinates (ox, oy, oz) + unit direction (dx, dy, dz)
  raycastLook(ox, oy, oz, dx, dy, dz, maxDist, coolerOpen, activeLeadMode) {
    let best = null;
    let bestDist = Infinity;
    let bestVol = Infinity;

    const testList = (arr) => {
      for (let i = 0; i < arr.length; i++) {
        const lt = arr[i];
        if (lt.companionIndex === 1 && activeLeadMode === 1) continue;
        if (lt.companionIndex === 2 && activeLeadMode === 2) continue;
        if (lt.coolerBay >= 0 && !lt.isCoolerDoor && !coolerOpen[lt.coolerBay]) continue;

        const tHit = WorldPhysics._rayHitsAABB(ox, oy, oz, dx, dy, dz, lt.cx, lt.cy, lt.cz, lt.ex, lt.ey, lt.ez, maxDist);
        if (tHit < 0) continue;

        const hx = ox + dx * tHit;
        const hy = oy + dy * tHit;
        const hz = oz + dz * tHit;
        if (WorldPhysics.isBlockedByOpaqueWall(ox, oy, oz, hx, hy, hz)) continue;

        let take = false;
        if (!best) {
          take = true;
        } else if (best.isCoolerDoor && !lt.isCoolerDoor && lt.coolerBay >= 0) {
          take = true;
        } else if (lt.isCoolerDoor && !best.isCoolerDoor && best.coolerBay >= 0) {
          take = false;
        } else {
          const delta = tHit - bestDist;
          if (delta < -0.08) take = true;
          else if (Math.abs(delta) <= 0.08 && lt.vol < bestVol * 0.55) take = true;
        }

        if (take) {
          best = lt;
          bestDist = tHit;
          bestVol = lt.vol;
        }
      }
    };

    testList(this.companionTargets);
    testList(this.coolerDoorTargets);
    testList(this.frontDoorTargets);
    testList(this.lookTargets);

    return best ? { target: best, distance: bestDist } : null;
  }
}

import * as THREE from '../vendor/three.module.js';

function cloneRepeat(tex, rx, ry, isSRGB = false) {
  if (!tex) return null;
  const c = tex.clone();
  c.wrapS = c.wrapT = THREE.RepeatWrapping;
  c.repeat.set(rx, ry);
  c.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  c.needsUpdate = true;
  return c;
}

function createSoftShadowStripTex() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 32);
  g.addColorStop(0.0, 'rgba(18, 12, 8, 0.56)');
  g.addColorStop(0.45, 'rgba(18, 12, 8, 0.22)');
  g.addColorStop(1.0, 'rgba(18, 12, 8, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 32);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

function createWispySteamTex() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(245, 248, 250, 0.42)');
  g.addColorStop(0.45, 'rgba(235, 242, 246, 0.16)');
  g.addColorStop(1.0, 'rgba(235, 242, 246, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/**
 * Pass 3: Upgrade exterior-owned interior shell (plaster walls, VCT floor, wood ceiling,
 * pendant lamps, cooler glass, back-stockroom brown bottles, front blank poster backing).
 */
export async function polishShopExterior(extModel, exteriorGroup, mats, renderer) {
  const maxAniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  const loader = new THREE.TextureLoader();

  const loadTex = (url, isSRGB, rx, ry) =>
    loader.loadAsync(url).then((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rx, ry);
      t.anisotropy = maxAniso;
      t.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.needsUpdate = true;
      return t;
    }).catch(() => null);

  const [vctDiff, vctNor, vctRough] = await Promise.all([
    loadTex('./assets/textures/shop/shop_vct_diff.webp', true, 7, 10),
    loadTex('./assets/textures/shop/shop_vct_nor.webp', false, 7, 10),
    loadTex('./assets/textures/shop/shop_vct_rough.webp', false, 7, 10),
  ]);

  const plasterNor = cloneRepeat(mats.plasterWall?.normalMap, 8, 3, false);
  const plasterRough = cloneRepeat(mats.plasterWall?.roughnessMap, 8, 3, false);
  const woodNor = cloneRepeat(mats.woodCrate?.normalMap, 4, 4, false);
  const woodRough = cloneRepeat(mats.woodCrate?.roughnessMap, 4, 4, false);

  extModel.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const ms = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of ms) {
      if (!m) continue;
      const mn = m.name || '';

      // 30cm Showa VCT Floor (Floor_00894 / M0000)
      if (obj.name === 'Floor_00894' || /M0000 East R26/i.test(mn)) {
        if (vctDiff) m.map = vctDiff;
        if (vctNor) { m.normalMap = vctNor; m.normalScale?.set(0.85, 0.85); }
        if (vctRough) m.roughnessMap = vctRough;
        m.color?.setHex(0xedece6);
        m.roughness = 0.60;
        m.metalness = 0.02;
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.56;
        m.needsUpdate = true;
      }
      // Interior Ochre Plaster Walls (M0002 Lime, M0041 East plaster)
      else if (/M0002 Lime|M0041 East R26/i.test(mn)) {
        if (plasterNor && !m.normalMap) { m.normalMap = plasterNor; m.normalScale?.set(0.95, 0.95); }
        if (plasterRough && !m.roughnessMap) m.roughnessMap = plasterRough;
        m.color?.multiplyScalar(0.82); // rich earthy Showa juraku plaster, never flat mustard!
        m.roughness = 0.92;
        m.metalness = 0.0;
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.28;
        m.needsUpdate = true;
      }
      // Wood ceiling planks & beams — eliminate blinding specular reflection blob, warm inviting walnut shelving!
      else if (/M0012 Cypress plank|M0003 Oiled walnut|M0001 Smoked cedar|M0013 East R26|M0016 East R26/i.test(mn)) {
        if (woodNor && !m.normalMap) { m.normalMap = woodNor; m.normalScale?.set(0.65, 0.65); }
        if (woodRough && !m.roughnessMap) m.roughnessMap = woodRough;
        if (/M0013|M0016/i.test(mn)) m.color?.multiplyScalar(1.24);
        m.roughness = Math.max(m.roughness ?? 0.54, 0.78);
        m.metalness = 0.0;
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.30;
        m.needsUpdate = true;
      }
      // Pendant lamp bulb disc (warm soft tungsten, never harsh white clip)
      else if (/M0019 Tungsten/i.test(mn)) {
        m.color?.setHex(0xffdfad);
        if (m.emissive) {
          m.emissive.setHex(0xffd28c);
          m.emissiveIntensity = 0.72;
        }
        m.roughness = 0.35;
        m.needsUpdate = true;
      }
      // Pendant lamp moss enamel shade
      else if (/M0006 Painted moss/i.test(mn)) {
        m.roughness = 0.34;
        m.metalness = 0.18;
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.55;
        m.needsUpdate = true;
      }
      // West Cooler interior light strips — soften glare blobs
      else if (/M0011 Cooler light|M0383 West chiller/i.test(mn)) {
        m.color?.setHex(0xb8dce8);
        if (m.emissive) {
          m.emissive.setHex(0xcbe8f2);
          m.emissiveIntensity = 0.38;
        }
        m.roughness = 0.55;
        m.needsUpdate = true;
      }
      // Back-stockroom brown returnable bottles (rich backlit amber glass glinting in stockroom crates!)
      else if (/M0042 Brown glass/i.test(mn)) {
        m.color?.setHex(0x7c3c16);
        m.transparent = false;
        m.opacity = 1.0;
        m.roughness = 0.08;
        m.metalness = 0.08;
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 1.75;
        m.needsUpdate = true;
      }
      // De-clip AC shroud & aged cream window trim
      else if (/M0122 East R26|M0132 Minato AC|M0004 Worn enamel/i.test(mn)) {
        m.color?.multiplyScalar(0.80);
        m.roughness = Math.max(m.roughness ?? 0.5, 0.72);
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.35;
        m.needsUpdate = true;
      }
      // Hide blank cream backing card (`ShopPoster_01254`) & render actual window notices DoubleSide (soft backlit paper!)
      else if (obj.name === 'ShopPoster_01254' || /M0758 PosterCreamPaperBack/i.test(mn)) {
        obj.visible = false;
        obj.castShadow = false;
        obj.receiveShadow = false;
      }
      else if (obj.name === 'ShopPoster_01253' || obj.name === 'ShopPoster_01255' || obj.name === 'ShopPoster_01256' || /M0757|M0759|M0760/i.test(mn)) {
        m.side = THREE.DoubleSide;
        m.color?.setRGB(0.84, 0.80, 0.72);
        m.roughness = 0.88;
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.22;
        m.needsUpdate = true;
      }
      // Tone down bright aged ivory price rail channel
      else if (/M0231 East R26/i.test(mn)) {
        m.color?.multiplyScalar(0.74);
        m.roughness = 0.68;
        m.needsUpdate = true;
      }
    }
  });

  // Add subtle ceiling-cove & baseboard AO grime strips inside the main shop walls (local GLB coords)
  const aoTex = createSoftShadowStripTex();
  const aoMat = new THREE.MeshBasicMaterial({
    map: aoTex,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const aoGroup = new THREE.Group();
  aoGroup.name = 'Shop_Wall_AO_Strips';

  const addAo = (w, h, x, y, z, rx, ry, rz) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), aoMat);
    p.position.set(x, y, z);
    p.rotation.set(rx, ry, rz);
    aoGroup.add(p);
  };
  // Ceiling edge AO along East, North, South walls
  addAo(11.8, 0.34, 8.23, 2.86, -6.0, 0, -Math.PI / 2, 0);
  addAo(8.2, 0.34, 4.18, 2.86, -7.91, 0, 0, 0);
  addAo(8.2, 0.34, 4.18, 2.86, -0.10, 0, Math.PI, 0);
  exteriorGroup.add(aoGroup);
}

/**
 * Pass 3 & Pass 4: Fix glitches, upgrade packaging, refine counter steamer/register,
 * reduce West Cooler glass haze, add under-shelf AO strips & wispy hot-water steam.
 */
export async function polishShopInterior(intModel, interiorGroup, renderer) {
  const maxAniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  const loader = new THREE.TextureLoader();

  const loadTex = (url) =>
    loader.loadAsync(url).then((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = maxAniso;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.needsUpdate = true;
      return t;
    }).catch(() => null);

  const [senbeiTex, tissueTex, senbeiData] = await Promise.all([
    loadTex('./assets/textures/shop/shop_senbei_pack.webp'),
    loadTex('./assets/textures/shop/shop_tissue_box.webp'),
    fetch('./assets/data/shop_senbei.json').then((r) => r.ok ? r.json() : null).catch(() => null),
  ]);

  let steamHidden = false;
  let seafoodFlipped = false;
  let senbeiPouchesPlaced = 0;

  intModel.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;

    // Glitch 1: Hide opaque white monolith pretending to be rising steam on hot-water ramen cup!
    if (obj.name === 'Aisle1_00303') {
      obj.visible = false;
      obj.castShadow = false;
      obj.receiveShadow = false;
      steamHidden = true;
      return;
    }

    // Pass 4: Hide ugly flat-dot senbei bags (replaced below with crisp Nano Banana pouches!)
    if (senbeiData?.pouches?.length && (obj.name === 'Stock_00182' || obj.name === 'Stock_01374')) {
      obj.visible = false;
      obj.castShadow = false;
      obj.receiveShadow = false;
      return;
    }

    const ms = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of ms) {
      if (!m) continue;
      const mn = m.name || '';

      // Glitch 1 fallback by material name
      if (/M0221 Minato R25/i.test(mn)) {
        obj.visible = false;
        steamHidden = true;
        continue;
      }

      // Glitch 2: Flip mirrored Seafood Noodle cup label horizontally & center シーフード!
      if (obj.name === 'Stock_00153' || /M_Cup_SeafoodNoodle/i.test(mn)) {
        if (m.map) {
          m.map = m.map.clone();
          m.map.wrapS = THREE.RepeatWrapping;
          m.map.repeat.x = -1;
          m.map.offset.x = 1.12;
          m.map.needsUpdate = true;
          seafoodFlipped = true;
        }
        m.roughness = 0.72;
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.32;
        m.needsUpdate = true;
      }

      // Glitch 3: Blank white slip under cooler shelf rail (`Front0_00990`)
      else if (obj.name === 'Front0_00990' || /M0692 R52 coffee/i.test(mn)) {
        m.color?.setRGB(0.82, 0.78, 0.72);
        m.roughness = 0.85;
        m.needsUpdate = true;
      }

      // Pass 3: West Cooler glass — crystal clear with subtle specular edge sheen (reads as glass without milky glare!)
      else if (obj.name === 'CoolerPane0_00871' || /M0053 Minato R33/i.test(mn)) {
        m.transparent = true;
        m.opacity = 0.082;
        m.roughness = 0.05;
        m.metalness = 0.12;
        m.depthWrite = false;
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.95;
        m.needsUpdate = true;
      }

      // Pass 3: Cooler interior light bars softened
      else if (/M0011 Cooler light|M0383 West chiller/i.test(mn)) {
        m.color?.setHex(0xbadde8);
        if (m.emissive) { m.emissive.setHex(0xcce8f2); m.emissiveIntensity = 0.34; }
        m.roughness = 0.55;
        m.needsUpdate = true;
      }

      // Pass 3: Nikuman Counter Steamer — deep Showa crimson enamel + warm buns + clear glass!
      else if (/M_Steamer_RedBase/i.test(mn)) {
        m.color?.setHex(0x7a161a);
        m.roughness = 0.28;
        m.metalness = 0.16;
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.75;
        m.needsUpdate = true;
      } else if (/M_Steamer_Warm_Lamp/i.test(mn)) {
        m.color?.setHex(0xffdfa8);
        if (m.emissive) { m.emissive.setHex(0xffc068); m.emissiveIntensity = 0.65; }
        m.needsUpdate = true;
      } else if (/M_Fluffy_Nikuman_Dough/i.test(mn)) {
        m.color?.setHex(0xefe2cc);
        m.roughness = 0.86;
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.28;
        m.needsUpdate = true;
      } else if (/M_Steamer_Clear_PET_Plastic/i.test(mn)) {
        m.transparent = true;
        m.opacity = 0.09;
        m.roughness = 0.06;
        m.depthWrite = false;
        m.needsUpdate = true;
      }

      // Pass 3: Cash Register — crisp tactile matte ABS + glowing green VFD digits
      else if (/M0357 R41 tactile ABS|M0363 Minato R30/i.test(mn)) {
        m.color?.multiplyScalar(0.84);
        m.roughness = 0.58;
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.35;
        m.needsUpdate = true;
      } else if (/M0362 Minato R30/i.test(mn)) {
        m.color?.setHex(0x2ce0a0);
        if (m.emissive) { m.emissive.setHex(0x26d496); m.emissiveIntensity = 0.30; }
        m.needsUpdate = true;
      }

      // Pass 3: De-clip North wall clock, calendar, door signs & price rails
      else if (/M0768 Print • Clock|M0029 Print • calendar|M0028 Print • office|M0051 Print • arrival|M0562/i.test(mn)) {
        m.color?.setRGB(0.80, 0.78, 0.74);
        m.roughness = 0.82;
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.25;
        m.needsUpdate = true;
      }

      // Pass 3: Maneki Neko — preserve glossy porcelain charm without white blowout in Cel/High
      else if (/M_ManekiNeko_OriginalRepaired/i.test(mn)) {
        m.color?.setRGB(0.88, 0.86, 0.82);
        m.roughness = 0.22;
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.65;
        m.needsUpdate = true;
      }

      // Pass 3: Beverage cans — richer sheen & subtle anti-glare
      else if (/M_Can_(UjiMatchaLatte|TokuseiCoffee|SakuraDraftBeer|SetouchiLemonSour)/i.test(mn)) {
        m.roughness = 0.26;
        m.metalness = 0.42;
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.85;
        m.needsUpdate = true;
      }

      // Pass 4: Upgrade Soy Senbei (Stock_00182) with crisp Nano Banana photo-real cellophane pack!
      else if (senbeiTex && (obj.name === 'Stock_00182' || /M_Food_SoySenbei/i.test(mn))) {
        m.map = senbeiTex;
        m.color?.setHex(0xe8e2d8);
        m.roughness = 0.34;
        m.metalness = 0.04;
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.48;
        m.needsUpdate = true;
      }

      // Pass 4: Upgrade Facial Tissue Pack (Stock_01382) with crisp coastal hydrangea box!
      else if (tissueTex && (obj.name === 'Stock_01382' || /M_Daily_FacialTissue_Pack/i.test(mn))) {
        m.map = tissueTex;
        m.color?.setHex(0xe6e6e0);
        m.roughness = 0.72;
        m.metalness = 0.0;
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.30;
        m.needsUpdate = true;
      }

      // Pass 4: De-clip ALL white/cream untextured SakuraBody_* packaging shells
      else if (/SakuraBody_(sakura-bread|sakura-biscuit|sakura-candy|sakura-soap|sakura-toothpaste|sakura-peaches|sakura-yogurt|sakura-pudding)/i.test(mn)) {
        m.color?.multiplyScalar(0.78);
        m.roughness = 0.82;
        m.metalness = 0.0;
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.28;
        m.needsUpdate = true;
      }
      // De-clip Sakura sticker front textures slightly so white backgrounds never clip!
      else if (/Sakura_Sakura (shelf packaging|fictional packaging)/i.test(mn)) {
        m.color?.setRGB(0.84, 0.82, 0.78);
        m.roughness = 0.78;
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.26;
        m.needsUpdate = true;
      }
      // Pass 4: Enrich cooler bento/onigiri/sando deli foods
      else if (/M_Food_(OnigiriNori|TamagoHamSando|RiceUmeboshi|GrilledSalmon|Tamagoyaki|Yakisoba|CurryRoux)/i.test(mn)) {
        m.color?.setRGB(0.92, 0.89, 0.84);
        m.roughness = 0.74;
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.32;
        m.needsUpdate = true;
      }
      // Tone down bright white/cream chip bags, noodle cups & cartons slightly
      else if (/M_Snack_|M_Bowl_|M_Cup_|M_Carton_|M_Grocery_/i.test(mn)) {
        m.color?.setRGB(0.90, 0.88, 0.85);
        m.roughness = Math.max(m.roughness ?? 0.4, 0.56);
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.34;
        m.needsUpdate = true;
      }
    }
  });

  // ── Pass 4: Replace flat-dot senbei bags with 46 crisp photoreal Nano Banana cellophane pouches ──
  if (senbeiTex && senbeiData?.pouches?.length) {
    const pouches = senbeiData.pouches;
    const pGeo = new THREE.BoxGeometry(1, 1, 1);
    const frontMat = new THREE.MeshPhysicalMaterial({
      map: senbeiTex,
      color: 0xd8cfc0,
      roughness: 0.44,
      metalness: 0.02,
      clearcoat: 0.22,
      clearcoatRoughness: 0.32,
      envMapIntensity: 0.32,
    });
    const sideMat = new THREE.MeshStandardMaterial({
      color: 0x8f6234,
      roughness: 0.45,
      metalness: 0.02,
      envMapIntensity: 0.35,
    });
    const topMat = new THREE.MeshStandardMaterial({
      color: 0x8c1e1e, // crimson Showa header top
      roughness: 0.55,
      metalness: 0.02,
    });
    const im = new THREE.InstancedMesh(pGeo, [sideMat, sideMat, topMat, sideMat, frontMat, frontMat], pouches.length);
    im.name = 'Shop_Senbei_Pouches_Instanced';
    im.receiveShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < pouches.length; i++) {
      const [x, y, z, w, h, d, yaw] = pouches[i];
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
    interiorGroup.add(im);
    senbeiPouchesPlaced = pouches.length;
  }

  // ── Under-shelf Ambient Occlusion shadow strips along East Wall & Back Shelves ──
  const aoTex = createSoftShadowStripTex();
  const aoMat = new THREE.MeshBasicMaterial({
    map: aoTex,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shelfAo = new THREE.Group();
  shelfAo.name = 'Shop_Shelf_AO_Strips';
  const shelfYs = [0.42, 0.70, 0.99, 1.32, 1.65];
  for (const sy of shelfYs) {
    // East wall shelf bays (south + north bays flanking hot-water alcove)
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(2.75, 0.14), aoMat);
    p1.position.set(8.08, sy - 0.075, -1.96);
    p1.rotation.y = -Math.PI / 2;
    shelfAo.add(p1);
    const p2 = new THREE.Mesh(new THREE.PlaneGeometry(3.45, 0.14), aoMat);
    p2.position.set(8.08, sy - 0.075, -5.68);
    p2.rotation.y = -Math.PI / 2;
    shelfAo.add(p2);
  }
  // Subtle dark contact strip along front edge of counter base
  const ctrBase = new THREE.Mesh(new THREE.PlaneGeometry(1.98, 0.16), aoMat);
  ctrBase.position.set(6.05, 0.008, -1.36);
  ctrBase.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  shelfAo.add(ctrBase);
  interiorGroup.add(shelfAo);

  // ── Soft Wispy Animated Steam Sprites above Hot-Water Cup (replaces white monolith!) ──
  const steamTex = createWispySteamTex();
  const steamSprites = [];
  const steamGroup = new THREE.Group();
  steamGroup.name = 'HotWater_Wispy_Steam';
  for (let i = 0; i < 3; i++) {
    const sm = new THREE.SpriteMaterial({
      map: steamTex,
      color: 0xf4f7fa,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(sm);
    const phase = i / 3;
    sp.position.set(7.69, 1.07 + phase * 0.20, -3.52);
    sp.scale.set(0.055 + phase * 0.06, 0.055 + phase * 0.06, 1);
    steamGroup.add(sp);
    steamSprites.push({ sprite: sp, mat: sm, phase });
  }
  interiorGroup.add(steamGroup);

  return { steamHidden, seafoodFlipped, senbeiUpgraded: senbeiPouchesPlaced > 0, senbeiPouchesPlaced, tissueUpgraded: Boolean(tissueTex), steamSprites };
}

export function updateShopSteam(steamSprites, elapsedSec) {
  if (!steamSprites?.length) return;
  for (let i = 0; i < steamSprites.length; i++) {
    const s = steamSprites[i];
    const t = (elapsedSec * 0.38 + s.phase) % 1.0;
    s.sprite.position.set(
      7.69 + Math.sin(elapsedSec * 1.4 + i * 2.1) * 0.012,
      1.06 + t * 0.22,
      -3.52 + Math.cos(elapsedSec * 1.1 + i * 1.7) * 0.010
    );
    const sz = 0.05 + t * 0.075;
    s.sprite.scale.set(sz, sz, 1);
    s.mat.opacity = Math.sin(t * Math.PI) * 0.14;
  }
}

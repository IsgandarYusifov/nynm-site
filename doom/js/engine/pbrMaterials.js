/* ==========================================================================
   NYNM ENGINE // ZERO-PAPER DARK ATMOSPHERIC PBR MATERIAL SYSTEM
   Real Poly Haven PBR Maps + Auto Sobel Normal/Roughness + Object-Space
   Shadow-Terminator Engraving + Cold Moonlit Rim + Wet Road Puddles
   ========================================================================== */
import * as THREE from 'three';

const _texLoader = new THREE.TextureLoader();

// Seamless 3-channel fine copperplate engraving atlas (injected ONLY inside
// object-space shadow terminators — NEVER as a flat screen-space filter!)
export function makeEngravingHatchAtlas() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');

  const drawLayer = (mode) => {
    const lc = document.createElement('canvas');
    lc.width = S; lc.height = S;
    const lg = lc.getContext('2d');
    lg.fillStyle = '#ffffff';
    lg.fillRect(0, 0, S, S);
    lg.strokeStyle = '#000000';
    lg.lineCap = 'round';
    const strokeSet = (angle, step, width, wobbleAmp, density) => {
      lg.save();
      lg.translate(S / 2, S / 2);
      lg.rotate(angle);
      lg.translate(-S / 2, -S / 2);
      lg.lineWidth = width;
      for (let y = -S; y <= S * 2; y += step) {
        lg.beginPath();
        let started = false;
        for (let x = -S; x <= S * 2; x += 24) {
          const jitter = Math.sin(x * 0.045 + y * 0.13) * wobbleAmp;
          const skip = Math.sin(x * 0.09 + y * 0.37) > density;
          if (skip) { started = false; continue; }
          if (!started) { lg.moveTo(x, y + jitter); started = true; }
          else lg.lineTo(x, y + jitter);
        }
        lg.stroke();
      }
      lg.restore();
    };
    if (mode === 0) {
      strokeSet(Math.PI * 0.24, 12, 1.35, 1.1, 0.88);
    } else if (mode === 1) {
      strokeSet(Math.PI * 0.24, 10, 1.5, 1.2, 0.94);
      strokeSet(-Math.PI * 0.24, 11, 1.35, 1.1, 0.85);
    } else {
      strokeSet(Math.PI * 0.24, 8.5, 1.65, 1.2, 0.98);
      strokeSet(-Math.PI * 0.24, 9.0, 1.55, 1.2, 0.95);
      strokeSet(0.05, 9.5, 1.4, 1.0, 0.82);
    }
    return lg.getImageData(0, 0, S, S).data;
  };

  const dR = drawLayer(0), dG = drawLayer(1), dB = drawLayer(2);
  const out = g.createImageData(S, S);
  for (let i = 0; i < out.data.length; i += 4) {
    out.data[i]     = dR[i];
    out.data[i + 1] = dG[i];
    out.data[i + 2] = dB[i];
    out.data[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  return tex;
}

export const ENGRAVING_HATCH_TEX = makeEngravingHatchAtlas();

// Procedural seamless puddle / wetness mask (dark glossy rain & slush pools on streets!)
export function makeWetPuddleRoughnessTex(size = 512) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  // Base damp asphalt roughness ~0.78
  g.fillStyle = 'rgb(200,200,200)';
  g.fillRect(0, 0, size, size);

  // Subtle macro moisture variation
  for (let i = 0; i < 42; i++) {
    const x = (i * 137) % size;
    const y = (i * 223) % size;
    const r = 28 + (i % 7) * 18;
    const grad = g.createRadialGradient(x, y, r * 0.15, x, y, r);
    const wet = i % 3 === 0 ? 34 : 118; // glossy rain puddles (roughness ~0.13) vs damp stone (~0.46)
    grad.addColorStop(0.0, `rgba(${wet},${wet},${wet},0.92)`);
    grad.addColorStop(0.55, `rgba(${wet + 35},${wet + 35},${wet + 35},0.55)`);
    grad.addColorStop(1.0, 'rgba(200,200,200,0.0)');
    g.fillStyle = grad;
    // Tile wrap across edges
    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        g.beginPath();
        g.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  // Micro asphalt stone grain
  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const px = (i >> 2) % size, py = (i >> 2) / size | 0;
    const n = (((px * 73856093 ^ py * 19349663) & 255) - 128) * 0.16;
    const v = Math.max(24, Math.min(242, d[i] + n));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

// Compute real OpenGL (+Y) Normal Map + Roughness Map from any grayscale/illustrated image
export function deriveNormalAndRoughnessFromImage(img, normalStrength = 2.6, minRough = 0.28, maxRough = 0.92) {
  const maxDim = 512;
  const scale = Math.min(1, maxDim / Math.max(img.width || 512, img.height || 512));
  const w = Math.max(16, Math.round((img.width || 512) * scale));
  const h = Math.max(16, Math.round((img.height || 512) * scale));

  const srcC = document.createElement('canvas');
  srcC.width = w; srcC.height = h;
  const sg = srcC.getContext('2d', { willReadFrequently: true });
  sg.drawImage(img, 0, 0, w, h);
  const sd = sg.getImageData(0, 0, w, h).data;

  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    lum[i] = (sd[o] * 0.299 + sd[o + 1] * 0.587 + sd[o + 2] * 0.114) / 255;
  }

  const nrmC = document.createElement('canvas');
  nrmC.width = w; nrmC.height = h;
  const ng = nrmC.getContext('2d');
  const nImg = ng.createImageData(w, h);
  const nd = nImg.data;

  const rghC = document.createElement('canvas');
  rghC.width = w; rghC.height = h;
  const rg = rghC.getContext('2d');
  const rImg = rg.createImageData(w, h);
  const rd = rImg.data;

  const sample = (x, y) => lum[((y + h) % h) * w + ((x + w) % w)];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1), t = sample(x, y - 1), tr = sample(x + 1, y - 1);
      const l  = sample(x - 1, y),     c = sample(x, y),     r  = sample(x + 1, y);
      const bl = sample(x - 1, y + 1), b = sample(x, y + 1), br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dX * normalStrength;
      let ny =  dY * normalStrength; // OpenGL +Y up
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen; ny *= invLen; nz *= invLen;

      const o = (y * w + x) * 4;
      nd[o]     = Math.round((nx * 0.5 + 0.5) * 255);
      nd[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nd[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nd[o + 3] = 255;

      // Dark crevices/ink lines = high matte roughness; bright glass/stone rims = glossy specular!
      const rv = Math.round((maxRough - c * (maxRough - minRough)) * 255);
      rd[o] = rd[o + 1] = rd[o + 2] = Math.max(20, Math.min(248, rv));
      rd[o + 3] = 255;
    }
  }
  ng.putImageData(nImg, 0, 0);
  rg.putImageData(rImg, 0, 0);

  const normalMap = new THREE.CanvasTexture(nrmC);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.colorSpace = THREE.NoColorSpace;

  const roughnessMap = new THREE.CanvasTexture(rghC);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.colorSpace = THREE.NoColorSpace;

  return { normalMap, roughnessMap };
}

// Load a complete Poly Haven PBR texture set (diff + nor + rough) from textures/pbr/
export function loadPolyHavenPbrSet(baseName, rx = 1, ry = 1, anisotropy = 8) {
  const prep = (t, isColor) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = anisotropy;
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return t;
  };
  return {
    map:          prep(_texLoader.load(`textures/pbr/${baseName}_diff.jpg?v=46`), true),
    normalMap:    prep(_texLoader.load(`textures/pbr/${baseName}_nor.jpg?v=46`), false),
    roughnessMap: prep(_texLoader.load(`textures/pbr/${baseName}_rough.jpg?v=46`), false)
  };
}

// =========================================================================
// ZERO-PAPER PBR SHADER PATCH (onBeforeCompile on MeshStandardMaterial)
// Keeps 100% physical GGX specular, normalMap, roughnessMap & PMREM IBL!
// Injects ONLY:
//   1. Object/World-space triplanar fine engraving ONLY in shadow terminators
//      (0.05..0.34 luminance) — ZERO screen-space swimming!
//   2. Cold moonlit Fresnel rim light gated by smoothness — crisp silhouettes!
//   3. Subtle ground-hugging atmospheric mist!
// =========================================================================
export function patchNoirPbrShader(mat, opts = {}) {
  if (!mat || !mat.isMeshStandardMaterial || mat.userData._noirPatched) return mat;
  const hatchStrength = opts.hatchStrength ?? 0.24;
  const hatchScale    = opts.hatchScale ?? 0.42;
  const rimStrength   = opts.rimStrength ?? 0.28;
  const rimColor      = opts.rimColor || new THREE.Color(0x5a7fa6);
  const heightFog     = opts.heightFog ?? 0.32;

  mat.userData._noirPatched = true;
  const cacheKey = `nynm_noir_pbr_v46_${Math.round(hatchStrength * 100)}_${Math.round(rimStrength * 100)}_${Math.round(heightFog * 100)}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uEngraveTex  = { value: ENGRAVING_HATCH_TEX };
    shader.uniforms.uHatchStr    = { value: hatchStrength };
    shader.uniforms.uHatchScale  = { value: hatchScale };
    shader.uniforms.uRimStr      = { value: rimStrength };
    shader.uniforms.uRimCol      = { value: rimColor };
    shader.uniforms.uHeightFog   = { value: heightFog };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `
        #include <common>
        varying vec3 vNoirWorldPos;
        varying vec3 vNoirWorldNormal;
      `)
      .replace('#include <worldpos_vertex>', `
        #include <worldpos_vertex>
        vec4 noirWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          noirWp = instanceMatrix * noirWp;
        #endif
        noirWp = modelMatrix * noirWp;
        vNoirWorldPos = noirWp.xyz;
        vec3 noirWn = objectNormal;
        #ifdef USE_INSTANCING
          noirWn = mat3(instanceMatrix) * noirWn;
        #endif
        vNoirWorldNormal = normalize(mat3(modelMatrix) * noirWn);
      `);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `
        #include <common>
        uniform sampler2D uEngraveTex;
        uniform float uHatchStr;
        uniform float uHatchScale;
        uniform float uRimStr;
        uniform vec3 uRimCol;
        uniform float uHeightFog;
        varying vec3 vNoirWorldPos;
        varying vec3 vNoirWorldNormal;
      `)
      .replace('#include <dithering_fragment>', `
        // 1. World-space triplanar engraving strictly inside shadow terminator (ZERO swimming!)
        float fragLum = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        if (uHatchStr > 0.01) {
          vec3 wn = abs(normalize(vNoirWorldNormal));
          wn = pow(wn, vec3(4.0));
          wn /= max(0.0001, wn.x + wn.y + wn.z);
          vec3 wp = vNoirWorldPos * uHatchScale;
          vec3 hX = texture2D(uEngraveTex, wp.zy).rgb;
          vec3 hY = texture2D(uEngraveTex, wp.xz).rgb;
          vec3 hZ = texture2D(uEngraveTex, wp.xy).rgb;
          vec3 hTri = hX * wn.x + hY * wn.y + hZ * wn.z;
          // Fade out engraving on sunlit/flashlight specular highlights so PBR glints stay razor-clean
          float shadowBand = (1.0 - smoothstep(0.05, 0.34, fragLum)) * smoothstep(0.008, 0.055, fragLum);
          float hatchMask = mix(hTri.r, hTri.g, 1.0 - smoothstep(0.03, 0.16, fragLum));
          gl_FragColor.rgb *= mix(1.0, hatchMask, shadowBand * uHatchStr);
        }

        // 2. Cold moonlit Fresnel rim (carves 3D silhouettes out of pitch-black alleys!)
        if (uRimStr > 0.01) {
          vec3 vDir = normalize(vViewPosition);
          vec3 vNrm = normalize(normal);
          float fres = pow(1.0 - clamp(dot(vNrm, vDir), 0.0, 1.0), 3.2);
          float specGate = mix(0.35, 1.15, 1.0 - clamp(roughnessFactor, 0.0, 1.0));
          gl_FragColor.rgb += uRimCol * fres * uRimStr * specGate;
        }

        // 3. Subtle ground-hugging noir mist in sunken trenches & street canyons
        if (uHeightFog > 0.01) {
          float camDist = length(vViewPosition);
          float lowMist = (1.0 - smoothstep(-3.0, 11.5, vNoirWorldPos.y)) * smoothstep(10.0, 88.0, camDist);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.032, 0.042, 0.058), lowMist * uHeightFog);
        }

        #include <dithering_fragment>
      `);
  };
  mat.customProgramCacheKey = () => cacheKey;
  mat.needsUpdate = true;
  return mat;
}

// =========================================================================
// CREATE FULL CITY DARK-ATMOSPHERIC PBR MATERIAL SUITE (ALL 18 POLY HAVEN MAPS!)
// =========================================================================
export function createNoirCityMaterials(IS_MOBILE = false) {
  const aniso = IS_MOBILE ? 2 : 8;

  // 1. Sculpted snowy cobblestone/asphalt terrain (Poly Haven asphalt_snow PBR!)
  const pbrSnowRoad = loadPolyHavenPbrSet('asphalt_snow', 36, 36, aniso);
  const terrainMat = patchNoirPbrShader(new THREE.MeshStandardMaterial({
    color: 0x8d95a0,
    map: pbrSnowRoad.map,
    normalMap: pbrSnowRoad.normalMap,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: pbrSnowRoad.roughnessMap,
    roughness: 0.88,
    metalness: 0.06,
    envMapIntensity: 0.85
  }), { hatchStrength: 0.16, rimStrength: 0.18, heightFog: 0.36 });

  // 2. Wet dark boulevard asphalt with rain/slush specular puddles!
  const pbrBoulevardNS = loadPolyHavenPbrSet('asphalt_snow', 2.2, 24, aniso);
  const puddleRoughNS = makeWetPuddleRoughnessTex(512);
  puddleRoughNS.repeat.set(2, 20);
  const asphaltNSMat = patchNoirPbrShader(new THREE.MeshStandardMaterial({
    color: 0x454d58,
    map: pbrBoulevardNS.map,
    normalMap: pbrBoulevardNS.normalMap,
    normalScale: new THREE.Vector2(1.6, 1.6),
    roughnessMap: puddleRoughNS,
    roughness: 0.92, // modulated by puddleRoughNS down to ~0.12 in puddles!
    metalness: 0.14,
    envMapIntensity: 1.35
  }), { hatchStrength: 0.12, rimStrength: 0.22, heightFog: 0.36 });

  const pbrBoulevardEW = loadPolyHavenPbrSet('asphalt_snow', 24, 2.2, aniso);
  const puddleRoughEW = makeWetPuddleRoughnessTex(512);
  puddleRoughEW.repeat.set(20, 2);
  const asphaltEWMat = patchNoirPbrShader(new THREE.MeshStandardMaterial({
    color: 0x454d58,
    map: pbrBoulevardEW.map,
    normalMap: pbrBoulevardEW.normalMap,
    normalScale: new THREE.Vector2(1.6, 1.6),
    roughnessMap: puddleRoughEW,
    roughness: 0.92,
    metalness: 0.14,
    envMapIntensity: 1.35
  }), { hatchStrength: 0.12, rimStrength: 0.22, heightFog: 0.36 });

  // 3. Real Poly Haven Weathered Brick (brick_wall_005)
  const pbrBrick = loadPolyHavenPbrSet('brick_wall_005', 3.5, 2.8, aniso);
  const brickPbrMat = patchNoirPbrShader(new THREE.MeshStandardMaterial({
    color: 0x767370,
    map: pbrBrick.map,
    normalMap: pbrBrick.normalMap,
    normalScale: new THREE.Vector2(1.85, 1.85),
    roughnessMap: pbrBrick.roughnessMap,
    roughness: 0.92,
    metalness: 0.04,
    envMapIntensity: 0.72
  }), { hatchStrength: 0.26, rimStrength: 0.22 });

  // 4. Real Poly Haven Anti-Slip Architectural Concrete (anti_slip_concrete)
  const pbrConcrete = loadPolyHavenPbrSet('anti_slip_concrete', 2, 2, aniso);
  const concreteMat = patchNoirPbrShader(new THREE.MeshStandardMaterial({
    color: 0x7b8089,
    map: pbrConcrete.map,
    normalMap: pbrConcrete.normalMap,
    normalScale: new THREE.Vector2(1.5, 1.5),
    roughnessMap: pbrConcrete.roughnessMap,
    roughness: 0.86,
    metalness: 0.08,
    envMapIntensity: 0.82
  }), { hatchStrength: 0.22, rimStrength: 0.26 });

  // 5. Real Poly Haven Dark Corrugated Iron / Steel Girders & Plinths (corrugated_iron_02)
  const pbrIron = loadPolyHavenPbrSet('corrugated_iron_02', 2, 2, aniso);
  const inkIronMat = patchNoirPbrShader(new THREE.MeshStandardMaterial({
    color: 0x2d333c,
    map: pbrIron.map,
    normalMap: pbrIron.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: pbrIron.roughnessMap,
    roughness: 0.56,
    metalness: 0.72,
    envMapIntensity: 1.25
  }), { hatchStrength: 0.16, rimStrength: 0.42 });

  // 6. Real Poly Haven Stone Tiles / Steps / Sidewalk Plinths (floor_tiles_02)
  const pbrStoneTile = loadPolyHavenPbrSet('floor_tiles_02', 3, 3, aniso);
  const curbMat = patchNoirPbrShader(new THREE.MeshStandardMaterial({
    color: 0x5c626b,
    map: pbrStoneTile.map,
    normalMap: pbrStoneTile.normalMap,
    normalScale: new THREE.Vector2(1.5, 1.5),
    roughnessMap: pbrStoneTile.roughnessMap,
    roughness: 0.72,
    metalness: 0.10,
    envMapIntensity: 0.95
  }), { hatchStrength: 0.20, rimStrength: 0.24 });

  // 7. Pale Carved Limestone Trim / Stair Nosing / Cornices (grey_cartago_01)
  const pbrCartago = loadPolyHavenPbrSet('grey_cartago_01', 2, 2, aniso);
  const inkLightMat = patchNoirPbrShader(new THREE.MeshStandardMaterial({
    color: 0xbac0ca,
    map: pbrCartago.map,
    normalMap: pbrCartago.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: pbrCartago.roughnessMap,
    roughness: 0.78,
    metalness: 0.06,
    envMapIntensity: 0.85
  }), { hatchStrength: 0.18, rimStrength: 0.30 });

  // 8. Packed Dirty Winter Snowbanks (gritty relief normal + crisp crystalline glint!)
  const snowDriftMat = patchNoirPbrShader(new THREE.MeshStandardMaterial({
    color: 0xaab4c4,
    map: pbrSnowRoad.map,
    normalMap: pbrSnowRoad.normalMap,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: pbrSnowRoad.roughnessMap,
    roughness: 0.72,
    metalness: 0.04,
    envMapIntensity: 0.75
  }), { hatchStrength: 0.14, rimStrength: 0.28 });

  // 9. Illustrated Gothic Tenement / Skyscraper Facades upgraded with LIVE auto-derived Normal + Roughness!
  const makeFacadePbr = (url, tintHex, rx, ry, emissiveStrength = 0.0) => {
    const mat = patchNoirPbrShader(new THREE.MeshStandardMaterial({
      color: tintHex,
      roughness: 0.84,
      metalness: 0.12,
      envMapIntensity: 0.95
    }), { hatchStrength: 0.22, rimStrength: 0.24 });

    const diff = _texLoader.load(url, (tex) => {
      try {
        const { normalMap, roughnessMap } = deriveNormalAndRoughnessFromImage(tex.image, 2.8, 0.22, 0.94);
        normalMap.repeat.set(rx, ry);
        roughnessMap.repeat.set(rx, ry);
        normalMap.anisotropy = aniso;
        roughnessMap.anisotropy = aniso;
        mat.normalMap = normalMap;
        mat.normalScale.set(1.55, 1.55);
        mat.roughnessMap = roughnessMap;
        if (emissiveStrength > 0) {
          mat.emissive = new THREE.Color(0xd9a868);
          mat.emissiveMap = diff;
          mat.emissiveIntensity = emissiveStrength;
        }
        mat.needsUpdate = true;
      } catch (e) { /* keep base diffuse */ }
    });
    diff.wrapS = diff.wrapT = THREE.RepeatWrapping;
    diff.repeat.set(rx, ry);
    diff.colorSpace = THREE.SRGBColorSpace;
    diff.anisotropy = aniso;
    mat.map = diff;
    return mat;
  };

  const bldgLightMat = makeFacadePbr('ink/tex_dore_facade_lit.jpg?v=46', 0xa7aeb8, 1, 1.5, 0.22);
  const bldgDarkMat  = makeFacadePbr('ink/tex_dore_facade_dark.jpg?v=46', 0x767d88, 1, 1.5, 0.08);

  return {
    terrainMat,
    asphaltNSMat,
    asphaltEWMat,
    brickMat: brickPbrMat,
    concreteMat,
    inkIronMat,
    curbMat,
    inkLightMat,
    snowDriftMat,
    bldgLightMat,
    bldgDarkMat
  };
}

// =========================================================================
// PBR-PRESERVING GLB UPGRADER (REPLACES DESTRUCTIVE TOON OVERWRITE!)
// Keeps every GLB's real normalMap, roughnessMap, metalnessMap & color!
// =========================================================================
export function upgradeGlbToNoirPbr(root, opts = {}) {
  const castsShadow = opts.castsShadow ?? true;
  const rimBoost    = opts.rimBoost ?? false;
  const isShotgun   = opts.isShotgun ?? false;

  root.traverse((o) => {
    if (!o.isMesh || o.userData.isOutline || o.name === 'MemePlate' || o.name === 'ShieldPlate' || o.name === 'BossWojakHead') return;
    o.castShadow = castsShadow;
    o.receiveShadow = !isShotgun;

    const old = o.material;
    if (!old) return;

    // Preserve real MeshStandardMaterial / MeshPhysicalMaterial — NEVER downgrade to MeshToonMaterial!
    if (old.isMeshStandardMaterial) {
      const nm = o.name || '';
      const isEmissive = old.emissiveIntensity > 0.45 && (old.emissive.r + old.emissive.g + old.emissive.b) > 0.12;
      const isAccentPart = /Eyes|PanicCore|VenomVein|HeartEmblem|BoulderGlow|HeadGlow|StaffCandle|ScytheBlade|LampGlass|Bulb|Headlight/i.test(nm);

      if (isEmissive || isAccentPart) {
        const ec = isEmissive ? old.emissive : (old.color || new THREE.Color(0xffe0b2));
        let colHex = 0xffe4b8;
        if (/VenomVein|HeartEmblem/i.test(nm) || (ec.g > ec.r + 0.12 && ec.g > ec.b + 0.08)) colHex = 0x26ff74;
        else if (/PanicCore|HeadEyes|HeadGlow|ScytheBlade|StaffCandle/i.test(nm) || (ec.r > ec.g + 0.15 && ec.r > ec.b + 0.12)) colHex = 0xff2820;
        else if (/BoulderGlow/i.test(nm) || (ec.r > 0.55 && ec.g > 0.42 && ec.b < 0.32)) colHex = 0xffca42;
        old.color.setHex(colHex);
        old.emissive.setHex(colHex);
        old.emissiveIntensity = 2.1; // Triggers crisp HDR mipmap bloom!
        old.roughness = 0.25;
        old.metalness = 0.0;
        old.toneMapped = false;
        return;
      }

      if (isShotgun) {
        // Keep shotgun's beloved silhouette 100% intact with rich oiled gunmetal PBR (zero chrome blowout!)
        old.color.multiplyScalar(0.68);
        old.roughness = Math.min(0.68, Math.max(0.36, old.roughness ?? 0.48));
        old.metalness = Math.min(0.55, Math.max(0.28, old.metalness ?? 0.42));
        old.envMapIntensity = 0.85;
        patchNoirPbrShader(old, { hatchStrength: 0.14, rimStrength: 0.18, heightFog: 0.0 });
        return;
      }

      // Enhance PBR surface discipline so metal gleams & stone/concrete reads heavy and grounded
      if (old.metalness > 0.35) {
        old.roughness = Math.min(0.55, Math.max(0.18, old.roughness));
        old.envMapIntensity = 1.35;
      } else {
        old.roughness = Math.min(0.92, Math.max(0.35, old.roughness ?? 0.78));
        old.envMapIntensity = 0.95;
      }

      patchNoirPbrShader(old, {
        hatchStrength: rimBoost ? 0.24 : 0.18,
        rimStrength: rimBoost ? 0.46 : 0.22,
        heightFog: rimBoost ? 0.22 : 0.32
      });
    }
  });
}

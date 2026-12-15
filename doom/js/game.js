/* ==========================================================================
   NYNM // PURGE 2026 — 180×180m OPEN-WORLD WINTER NOIR CITY FPS (v10)
   5 Connected Districts · 3 Destructible 2026 Anchors · 7 Sculpted 3D Meme Mobs
   Snow Slide-Jump · Double Jump · Auto-Mantle · 2× Air-Dash · Horizon Compass
   Spider-Verse Ink Toon + Outlines · City Reverb Audio · Pure Black Ink ESC Menu
   ========================================================================== */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { InkMenuTransition } from './inkMenu.js?v=12';
import { ComicEscMenu } from './comicEscMenu.js?v=12';
import { ComicDialogueRenderer } from './comicDialogue.js?v=24';
import {
  evalPoseTrack, WALK_DOOMER, WALK_HEAVY, WALK_AGILE, WALK_SISYPHUS, WALK_PHANTOM,
  ATK_SMASH, ATK_SCYTHE, ATK_CAST,
  evalWeaponTrack, WPN_REV_FIRE, WPN_REV_RELOAD, WPN_NAGA_COMBO
} from './animEngine.js?v=40';

const EYE_H = 2.15;
const WORLD_HALF = 134;
const MAX_HP = 200; // Doubled Wojak Max HP (2.0x!)
const GREEN_CANDLE_BASE_DMG = 90;         // Effective 252 dmg while Awakened (2.8x); +6 flat per kill -> +63 (+70% exact!)
const GREEN_CANDLE_TARGET_BONUS = 63;     // +70% above 90 base (11 valley mob kills x +6 flat!)
const BEST_KEY = 'nynm_openworld_v10_best';
// Strictly detect phones/tablets ONLY (NEVER treat Windows touchscreen laptops as touch-only!)
const IS_COARSE_ONLY = Boolean(window.matchMedia?.('(pointer: coarse) and (hover: none)').matches);
const IS_TOUCH = IS_COARSE_ONLY;
const IS_MOBILE = IS_COARSE_ONLY && Math.min(window.innerWidth, window.innerHeight) <= 920;

function makeSpring(v = 0) { return { v, d: 0 }; }
function updateSpring(sp, target, stiffness, damping, dt) {
  const h = Math.min(dt, 0.033);
  const acc = (target - sp.v) * stiffness - sp.d * damping;
  sp.d += acc * h;
  sp.v += sp.d * h;
  return sp.v;
}

function damp(cur, target, lambda, dt) {
  return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
}
function dampAngle(cur, target, lambda, dt, maxTurnRate = 99) {
  let diff = target - cur;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) < 0.012) return cur;
  const smoothStep = diff * (1 - Math.exp(-lambda * dt));
  const cap = maxTurnRate * dt;
  const clamped = Math.abs(smoothStep) > cap ? Math.sign(smoothStep) * cap : smoothStep;
  return cur + clamped;
}

const SPAWN_PRESETS = {
  avenue: { name: 'MIDNIGHT PLAZA BASIN', pos: [0, 0, 14], yaw: 0, accent: 0.0 },
  alley:  { name: 'WEST HILLSIDE ALLEYS', pos: [-78, 0, 12], yaw: -0.35, accent: 0.0 }
};

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

// =========================================================================
// TRUE CONTINUOUS SCULPTED 280×280M NON-FLAT URBAN TERRAIN HEIGHTFIELD!
// Central Basin (0m) -> North Acropolis (+10.5m) · South Sunken Trench (-4.2m)
// West Hillside Alleys (+5.2m) · East Industrial Ridge (+5.8m)
// =========================================================================
function getTerrainHeight(x, z) {
  // Keep Central Crossroads Plaza Basin & Gregor's Sanctuary cleanly level around 0m
  const plazaDist = Math.hypot(x, z);
  const plazaMask = smoothstep(20, 34, plazaDist);

  // 1. NORTH ACROPOLIS ASCENT (z: -28 -> -82 gentle boulevard climb to +7.5m,
  //    then z: -84 -> -96 solid monumental stone staircase to +10.5m Red Abyss Terrace!)
  const northRoad = smoothstep(-26, -82, z) * 7.5;
  const northAcropolisStep = smoothstep(-84, -95, z) * 3.0;
  // Blend north height smoothly across X so side ridges merge naturally into the northern bluff
  const northBlend = 1.0 - smoothstep(42, 92, Math.abs(x)) * 0.35;
  const northH = (northRoad + northAcropolisStep) * northBlend;

  // 2. SOUTH SUNKEN RED CANDLE SUBWAY TRENCH (z: +28 -> +78 slopes down to -4.2m basin!)
  const southTrenchMask = 1.0 - smoothstep(32, 64, Math.abs(x));
  const southH = -smoothstep(26, 74, z) * 4.2 * southTrenchMask;

  // 3. WEST HILLSIDE CATACOMB ALLEYS (x: -28 -> -112 climbs to +5.2m with subtle organic alley undulation)
  const westSlope = smoothstep(-28, -110, x) * 5.2;
  const westUndul = smoothstep(-34, -68, x) * Math.sin(z * 0.055) * 0.55 * (1.0 - smoothstep(40, 88, Math.abs(z)));

  // 4. EAST INDUSTRIAL RIDGE & AMPHITHEATER (x: +28 -> +112 climbs to +5.8m)
  const eastSlope = smoothstep(28, 110, x) * 5.8;
  const eastUndul = smoothstep(34, 68, x) * Math.cos(z * 0.05) * 0.60 * (1.0 - smoothstep(40, 88, Math.abs(z)));

  // 5. Subtle organic ruined snow/earth micro-undulation outside main flat road centers
  const onRoad = (Math.abs(x) < 12.5 || Math.abs(z) < 12.5) ? 0.15 : 1.0;
  const micro = (Math.sin(x * 0.085) * Math.cos(z * 0.085) * 0.42 + Math.sin((x + z) * 0.045) * 0.28) * plazaMask * onRoad;

  return northH + southH + westSlope + westUndul + eastSlope + eastUndul + micro;
}

// DOM References
const viewport = document.getElementById('viewport');
const fxOverlay = document.getElementById('fxOverlay');
const lowHpVignette = document.getElementById('lowHpVignette');
const hudHpWrap = document.querySelector('.hud-hp-wrap');
const speedLines = document.getElementById('speedLines');
const menuOverlay = document.getElementById('menuOverlay');
const loadStatus = document.getElementById('loadStatus');
const startBestLine = document.getElementById('startBestLine');
const playBtns = Array.from(document.querySelectorAll('.play-map-btn'));

const gameHud = document.getElementById('gameHud');
const hudMapName = document.getElementById('hudMapName');
const hudAnchors = document.getElementById('hudAnchors');
const hudKills = document.getElementById('hudKills');
const hudTimer = document.getElementById('hudTimer');
const compassCanvas = document.getElementById('compassCanvas');
const cctx = compassCanvas.getContext('2d');
const hudHp = document.getElementById('hudHp');
const hpBarFill = document.getElementById('hpBarFill');
const hudClip = document.getElementById('hudClip');
const hudReserve = document.getElementById('hudReserve');
const shellIconsEl = document.getElementById('shellIcons');
const reloadNote = document.getElementById('reloadNote');
const wpnTabs = Array.from(document.querySelectorAll('.w-tab[data-w]'));
const nagaTab = document.getElementById('nagaTab');
const boulderBadge = document.getElementById('boulderBadge');
const candleBadge = document.getElementById('candleBadge');
const pepeBadge = document.getElementById('pepeBadge');
const statusWarn = document.getElementById('statusWarn');
const armorRow = document.getElementById('armorRow');
const hudArmor = document.getElementById('hudArmor');
const armorBarFill = document.getElementById('armorBarFill');
const questKicker = document.getElementById('questKicker');
const questTitle = document.getElementById('questTitle');
const questSub = document.getElementById('questSub');
const interactPrompt = document.getElementById('interactPrompt');
const gregorModal = document.getElementById('gregorModal');
const comicDialogue = new ComicDialogueRenderer(
  document.getElementById('dialogueInkCanvas'),
  document.getElementById('dialoguePortraitCanvas')
);
const gregorSpeaker = document.querySelector('.gregor-speaker');
const gregorStageTag = document.getElementById('gregorStageTag');
const gregorTitle = document.getElementById('gregorTitle');
const gregorBody = document.getElementById('gregorBody');
const gregorQuestPreview = document.getElementById('gregorQuestPreview');
const gregorStepInd = document.getElementById('gregorStepInd');
const gregorAcceptBtn = document.getElementById('gregorAcceptBtn');
const cinemaOverlay = document.getElementById('cinemaOverlay');
const dawnFlareOverlay = document.getElementById('dawnFlareOverlay');
const cinemaSubtitle = document.getElementById('cinemaSubtitle');
const cinemaSkipBtn = document.getElementById('cinemaSkipBtn');
const achievementToast = document.getElementById('achievementToast');
const achTitle = document.getElementById('achTitle');
const achSub = document.getElementById('achSub');
const bossBarWrap = document.getElementById('bossBarWrap');
const bossNameEl = document.getElementById('bossName');
const bossFill = document.getElementById('bossFill');
const alertBanner = document.getElementById('alertBanner');
const cinematicBanner = document.getElementById('cinematicBanner');
const edgeMarker = document.getElementById('edgeMarker');
const edgeArrow = document.getElementById('edgeArrow');
const edgeLabel = document.getElementById('edgeLabel');
const killFeed = document.getElementById('killFeed');
const crosshairEl = document.querySelector('.crosshair');
const hitmarker = document.getElementById('hitmarker');
const musicBtn = document.getElementById('musicToggle');
const switchMapBtn = document.getElementById('switchMapBtn');
const pauseScreen = document.getElementById('pauseScreen');
const endScreen = document.getElementById('endScreen');

// =========================================================================
// GUSTAVE DORÉ x SIN CITY 3D GRAPHIC NOVEL POST-SHADER (v41)
// True Depth + View-Space Normal Sobel Edge Detection (zero snow-noise speckles!),
// Hand-Drawn 3-Channel Tonal Art Map (TAM) Woodcut Cross-Hatching,
// Depth-Banded Chiaroscuro Gothic Mist & Selective Sin City Color Pop!
// =========================================================================
function makeWoodcutHatchAtlas() {
  const S = 512;
  const c = document.createElement('canvas'); c.width = S; c.height = S;
  const g = c.getContext('2d');
  // Base pure white (1.0 = paper, 0.0 = ink stroke) encoded per channel:
  // R = fine diagonal Doré strokes | G = dense cross-hatch | B = heavy woodcut shadow grid
  const drawLayer = (mode) => {
    const lc = document.createElement('canvas'); lc.width = S; lc.height = S;
    const lg = lc.getContext('2d');
    lg.fillStyle = '#ffffff'; lg.fillRect(0, 0, S, S);
    lg.strokeStyle = '#000000'; lg.lineCap = 'round';
    const strokeSet = (angle, step, width, wobbleAmp, density) => {
      lg.save();
      lg.translate(S / 2, S / 2); lg.rotate(angle); lg.translate(-S / 2, -S / 2);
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
      strokeSet(Math.PI * 0.24, 11, 1.55, 1.4, 0.88);
    } else if (mode === 1) {
      strokeSet(Math.PI * 0.24, 9.5, 1.65, 1.5, 0.94);
      strokeSet(-Math.PI * 0.24, 10.5, 1.50, 1.4, 0.86);
    } else {
      strokeSet(Math.PI * 0.24, 8.0, 1.85, 1.6, 0.98);
      strokeSet(-Math.PI * 0.24, 8.5, 1.75, 1.5, 0.96);
      strokeSet(0.04, 9.0, 1.60, 1.3, 0.85);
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
const WOODCUT_HATCH_TEX = makeWoodcutHatchAtlas();

const LovecraftComicInkShader = {
  uniforms: {
    tDiffuse: { value: null },
    tNormal: { value: null },
    tDepth: { value: null },
    tHatch: { value: WOODCUT_HATCH_TEX },
    uRes: { value: new THREE.Vector2(1440, 900) },
    uCamNear: { value: 0.12 },
    uCamFar: { value: 275.0 },
    uTime: { value: 0.0 },
    uRealmMode: { value: 0.0 }, // 0 = Doré ink monochrome, +1 = Bobo Blood Red, -1 = Pepe Emerald, -2 = Dawn!
    uChroma: { value: 0.0 },
    uShock: { value: 0.0 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform sampler2D tNormal;
    uniform sampler2D tDepth;
    uniform sampler2D tHatch;
    uniform vec2 uRes;
    uniform float uCamNear;
    uniform float uCamFar;
    uniform float uTime;
    uniform float uRealmMode;
    uniform float uChroma;
    uniform float uShock;
    varying vec2 vUv;

    float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
    vec3 toSRGB(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)); }

    float linDepth(float zBuf) {
      float zNdc = zBuf * 2.0 - 1.0;
      return (2.0 * uCamNear * uCamFar) / max(0.0001, (uCamFar + uCamNear - zNdc * (uCamFar - uCamNear)));
    }

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    void main() {
      float boilT = floor(uTime * 7.0);
      vec2 px = vUv * uRes;
      vec2 tx = 1.0 / uRes;

      vec2 uv = vUv;
      if (uShock > 0.002) {
        vec2 sc = uv - 0.5;
        float sd = length(sc);
        float wave = sin(sd * 26.0 - uTime * 16.0) * exp(-sd * 3.0) * uShock * 0.032;
        uv = clamp(uv + normalize(sc + vec2(0.0001)) * wave, 0.0, 1.0);
      }

      vec3 raw = toSRGB(texture2D(tDiffuse, uv).rgb);
      if (uChroma > 0.002) {
        vec2 caOff = (uv - 0.5) * uChroma * 0.035 + vec2(uChroma * 0.008, 0.0);
        float cR = toSRGB(texture2D(tDiffuse, clamp(uv + caOff, 0.0, 1.0)).rgb).r;
        float cB = toSRGB(texture2D(tDiffuse, clamp(uv - caOff, 0.0, 1.0)).rgb).b;
        raw = vec3(cR, raw.g, cB);
      }
      float y = luma(raw);

      // 1. ULTRA-FAST 3-TAP DEPTH + NORMAL EDGE KERNEL (HALF THE TEXTURE FETCHES, ZERO SNOW SPECKLES!)
      float rawD = texture2D(tDepth, uv).r;
      float dC = linDepth(rawD);
      float isSky = step(0.9988, rawD);

      float distW = mix(1.45, 0.85, smoothstep(6.0, 80.0, dC));
      // Ultra-cheap analytic dip-pen wobble (zero per-pixel fbm2 loops!)
      float wobble = sin(px.x * 0.055 + px.y * 0.037) * cos(px.y * 0.049 - px.x * 0.031);
      vec2 ox = vec2(tx.x * distW, 0.0);
      vec2 oy = vec2(0.0, tx.y * distW);

      float dR = linDepth(texture2D(tDepth, uv + ox).r);
      float dT = linDepth(texture2D(tDepth, uv + oy).r);
      float dGrad = (abs(dR - dC) + abs(dT - dC)) / max(0.85, dC * 0.15);
      float depthEdge = smoothstep(0.28, 0.72, dGrad);

      vec3 nC = texture2D(tNormal, uv).rgb * 2.0 - 1.0;
      vec3 nR = texture2D(tNormal, uv + ox).rgb * 2.0 - 1.0;
      vec3 nT = texture2D(tNormal, uv + oy).rgb * 2.0 - 1.0;
      float nGrad = length(nR - nC) + length(nT - nC);
      float normalEdge = smoothstep(0.46, 0.96, nGrad) * (1.0 - smoothstep(52.0, 118.0, dC));

      float inkEdge = max(depthEdge, normalEdge * 0.90) * (1.0 - isSky * 0.94);

      // 2. GUSTAVE DORÉ WOODCUT TONAL ART MAP (TAM) ENGRAVING SHADING (1 TEXTURE FETCH!)
      float fineGrain = hash21(floor(px * 0.5) + boilT * 1.3) - 0.5;
      float distressedY = clamp(y * 1.15 + 0.03 + wobble * 0.025, 0.0, 1.0);
      float tone = pow(smoothstep(0.015, 0.95, distressedY), 0.90);

      float hatchScale = mix(0.0029, 0.0038, smoothstep(8.0, 90.0, dC));
      vec3 tam = texture2D(tHatch, px * hatchScale + vec2(wobble * 0.008)).rgb;

      float worldMask = 1.0 - isSky;
      float w1 = (1.0 - smoothstep(0.38, 0.72, tone)) * worldMask;
      float w2 = (1.0 - smoothstep(0.18, 0.44, tone)) * worldMask;
      float w3 = (1.0 - smoothstep(0.06, 0.22, tone)) * worldMask;
      float blackPool = (1.0 - smoothstep(0.015, 0.08, tone + wobble * 0.02)) * worldMask;

      float finalVal = tone;
      finalVal = mix(finalVal, finalVal * mix(1.0, tam.r, 0.50), w1);
      finalVal = mix(finalVal, finalVal * mix(1.0, tam.g, 0.66), w2);
      finalVal = mix(finalVal, finalVal * mix(1.0, tam.b, 0.78), w3);
      finalVal = mix(finalVal, 0.0, clamp(blackPool * 0.86, 0.0, 1.0));

      // 3. DEPTH-BANDED CHIAROSCURO GOTHIC MIST + CRISP INK OUTLINES
      float midMist = smoothstep(38.0, 130.0, dC) * worldMask;
      finalVal = mix(finalVal, mix(0.14, 0.34, finalVal), midMist * 0.40);
      finalVal = mix(finalVal, 0.0, clamp(inkEdge * 0.92, 0.0, 1.0));
      finalVal = clamp(finalVal + fineGrain * 0.028, 0.0, 1.0);

      // Cheap organic ink comic-panel edge vignette (zero fbm2!)
      vec2 vc = vUv - 0.5;
      float edgeMask = smoothstep(0.56, 0.86, length(vc) + wobble * 0.035);
      finalVal *= (1.0 - edgeMask * 0.44);

      // 4. WARM VINTAGE DORÉ PARCHMENT PALETTE + SIN CITY SELECTIVE COLOR ACCENTS!
      vec3 monoCol = mix(vec3(0.01, 0.01, 0.012), vec3(0.935, 0.912, 0.860), finalVal);
      vec3 redCol  = mix(vec3(0.03, 0.0, 0.0), vec3(0.96, 0.22, 0.18), pow(finalVal, 0.85));
      vec3 grnCol  = mix(vec3(0.0, 0.03, 0.01), vec3(0.32, 0.92, 0.52), pow(finalVal, 0.88));
      vec3 dawnCol = mix(vec3(0.16, 0.18, 0.14), vec3(1.0, 0.96, 0.82), pow(clamp(finalVal * 1.15 + 0.08, 0.0, 1.0), 0.78));
      vec3 outCol  = monoCol;
      if (uRealmMode > 0.01) outCol = mix(monoCol, redCol, clamp(uRealmMode, 0.0, 1.0) * 0.78);
      else if (uRealmMode < -1.01) outCol = mix(grnCol, dawnCol, clamp(-uRealmMode - 1.0, 0.0, 1.0));
      else if (uRealmMode < -0.01) outCol = mix(monoCol, grnCol, clamp(-uRealmMode, 0.0, 1.0) * 0.68);
      if (uChroma > 0.01) {
        outCol.r = min(1.0, outCol.r + uChroma * 0.26 * (raw.r - y + 0.35));
        outCol.g = min(1.0, outCol.g + uChroma * 0.18 * (raw.g - y + 0.25));
      }

      // Vivid Sin City Selective Color Pop (Bobo/Dark Wojak Crimson, Pepe/Naga Emerald, 2027/Sisyphus Gold!)
      float greenPop = smoothstep(0.12, 0.32, raw.g - max(raw.r, raw.b));
      float redPop   = smoothstep(0.14, 0.36, raw.r - max(raw.g, raw.b));
      float goldPop  = smoothstep(0.20, 0.44, min(raw.r, raw.g) - raw.b);
      outCol = mix(outCol, vec3(0.14, 0.98, 0.46) * max(0.42, finalVal), greenPop * 0.94);
      outCol = mix(outCol, vec3(0.99, 0.18, 0.16) * max(0.42, finalVal), redPop * 0.94);
      outCol = mix(outCol, vec3(1.00, 0.82, 0.24) * max(0.48, finalVal), goldPop * 0.94);
      gl_FragColor = vec4(outCol, 1.0);
    }
  `
};

// =========================================================================
// THREE.JS RENDERER (OPTIMIZED PIXEL RATIO + SHADOW BUDGET), CAMERA & WEAPON RIG
// =========================================================================
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(IS_MOBILE ? Math.min(window.devicePixelRatio || 1, 0.85) : Math.min(window.devicePixelRatio || 1, 1.0)); // Native 1.0x crisp comic ink (36% fewer shaded pixels than 1.25x!)
renderer.setSize(viewport.clientWidth, viewport.clientHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false; // ZERO double-shadow-rendering! Updated cleanly at 15Hz ONLY on main pass!
renderer.shadowMap.needsUpdate = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
viewport.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x131311, IS_MOBILE ? 0.0062 : 0.0052);

const camera = new THREE.PerspectiveCamera(IS_MOBILE ? 80 : 75, viewport.clientWidth / Math.max(1, viewport.clientHeight), 0.12, IS_MOBILE ? 245 : 275);
camera.rotation.order = 'YXZ';
scene.add(camera);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const inkPass = new ShaderPass(LovecraftComicInkShader);
inkPass.uniforms.uRes.value.set(viewport.clientWidth, viewport.clientHeight);
inkPass.uniforms.uCamNear.value = camera.near;
inkPass.uniforms.uCamFar.value = camera.far;
composer.addPass(inkPass);

// Half-Resolution Depth + Normal G-Buffer (70% less fillrate, identical crisp ink outlines!)
const gbufScale = IS_MOBILE ? 0.45 : 0.55;
const normalDepthRT = new THREE.WebGLRenderTarget(
  Math.max(2, Math.floor(viewport.clientWidth * gbufScale)),
  Math.max(2, Math.floor(viewport.clientHeight * gbufScale)),
  { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat }
);
normalDepthRT.depthTexture = new THREE.DepthTexture();
normalDepthRT.depthTexture.type = THREE.UnsignedIntType;
const normalOverrideMat = new THREE.MeshNormalMaterial({ side: THREE.FrontSide });
inkPass.uniforms.tNormal.value = normalDepthRT.texture;
inkPass.uniforms.tDepth.value = normalDepthRT.depthTexture;

let _renderFrameIdx = 0;
let _avgFrameMs = 16.6;
let _curDynScale = IS_MOBILE ? 0.85 : 1.0;
let _dynScaleCD = 0;
let _lastFrameNow = performance.now();

function renderComicFrame() {
  const fNow = performance.now();
  const fMs = Math.min(80, Math.max(4, fNow - _lastFrameNow));
  _lastFrameNow = fNow;
  _avgFrameMs = _avgFrameMs * 0.92 + fMs * 0.08;
  _renderFrameIdx = (_renderFrameIdx + 1) & 1023;

  // Automatic smooth dynamic resolution guard: guarantees smooth ~60 FPS on integrated laptops & phones!
  if (_dynScaleCD > 0) _dynScaleCD--;
  else if (_renderFrameIdx > 45) {
    const maxScale = IS_MOBILE ? 0.85 : 1.0;
    const minScale = IS_MOBILE ? 0.60 : 0.72;
    if (_avgFrameMs > 22.5 && _curDynScale > minScale) {
      _curDynScale = Math.max(minScale, +(_curDynScale - 0.08).toFixed(2));
      renderer.setPixelRatio(_curDynScale);
      const w = viewport.clientWidth || window.innerWidth;
      const h = Math.max(1, viewport.clientHeight || window.innerHeight);
      composer.setSize(w, h);
      _dynScaleCD = 90;
    } else if (_avgFrameMs < 13.5 && _curDynScale < maxScale) {
      _curDynScale = Math.min(maxScale, +(_curDynScale + 0.06).toFixed(2));
      renderer.setPixelRatio(_curDynScale);
      const w = viewport.clientWidth || window.innerWidth;
      const h = Math.max(1, viewport.clientHeight || window.innerHeight);
      composer.setSize(w, h);
      _dynScaleCD = 120;
    }
  }

  // 1. Half-res G-Buffer pass with shadows OFF (eliminates redundant 2nd shadow pass!)
  const skyVis = state.skyDome ? state.skyDome.visible : false;
  const dustVis = worldDust.visible;
  const snowVis = state.snow ? state.snow.visible : false;
  const muzVis = muzzleGroup.visible;
  if (state.skyDome) state.skyDome.visible = false;
  worldDust.visible = false;
  if (state.snow) state.snow.visible = false;
  muzzleGroup.visible = false;
  if (state.volCones) for (let i = 0; i < state.volCones.length; i++) state.volCones[i].visible = false;

  const prevOv = scene.overrideMaterial;
  const prevBg = scene.background;
  scene.overrideMaterial = normalOverrideMat;
  scene.background = null;
  renderer.shadowMap.enabled = false;
  renderer.setRenderTarget(normalDepthRT);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  scene.overrideMaterial = prevOv;
  scene.background = prevBg;
  renderer.shadowMap.enabled = true;

  if (state.skyDome) {
    state.skyDome.position.set(camera.position.x, 0, camera.position.z);
    state.skyDome.visible = skyVis;
  }
  worldDust.visible = dustVis;
  if (state.snow) state.snow.visible = snowVis;
  muzzleGroup.visible = muzVis;
  if (state.volCones) for (let i = 0; i < state.volCones.length; i++) state.volCones[i].visible = true;

  // 2. Refresh stationary directional shadow map at 15Hz (every 4th frame = -83% shadow GPU cost!)
  if ((_renderFrameIdx & 3) === 0) renderer.shadowMap.needsUpdate = true;

  composer.render();
}
window.__perf = () => ({
  fps: Math.round(1000 / Math.max(1, _avgFrameMs)),
  frameMs: +_avgFrameMs.toFixed(1),
  dynScale: _curDynScale,
  calls: renderer.info.render.calls,
  triangles: renderer.info.render.triangles
});

const weaponRig = new THREE.Group();
weaponRig.position.set(0.20, -0.31, -0.48);
camera.add(weaponRig);

const wpnKeyLight = new THREE.PointLight(0xffffff, 2.1, 4.5, 1);
wpnKeyLight.position.set(-0.35, 0.55, 0.1);
camera.add(wpnKeyLight);

const muzzleGroup = new THREE.Group();
const flashCoreMat = new THREE.MeshBasicMaterial({ color: 0xf4ece0 });
const flashEdgeMat = new THREE.MeshBasicMaterial({ color: 0x111318, side: THREE.BackSide });
for (let i = 0; i < 6; i++) {
  const sp = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.36, 4), flashCoreMat);
  sp.rotation.z = (Math.PI * 2 * i) / 6;
  sp.position.set(Math.sin(sp.rotation.z) * 0.12, Math.cos(sp.rotation.z) * 0.12, 0);
  muzzleGroup.add(sp);
  const ol = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.39, 4), flashEdgeMat);
  ol.position.copy(sp.position); ol.rotation.copy(sp.rotation);
  muzzleGroup.add(ol);
}
muzzleGroup.position.set(0, 0.06, -1.18);
muzzleGroup.visible = false;
weaponRig.add(muzzleGroup);

const muzzleLight = new THREE.PointLight(0xebe7dc, 0, 22, 1);
muzzleLight.position.set(0, 0.1, -1.2);
camera.add(muzzleLight);

// =========================================================================
// UNSETTLING FUNCTIONAL FLASHLIGHT — LIGHT AGAINST THE VOID ([L] Toggle)
// Dirty pale-white beam · Ragged hand-inked projection map · Deep black shadows · Dust motes
// =========================================================================
function makeFlashlightGoboTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#000000'; g.fillRect(0, 0, 256, 256);
  // Dirty, slightly off-center aged incandescent lens glow
  const gr = g.createRadialGradient(128, 128, 14, 128, 128, 118);
  gr.addColorStop(0.0, '#f2ede0');
  gr.addColorStop(0.46, '#d6d0c2');
  gr.addColorStop(0.76, '#5a574f');
  gr.addColorStop(1.0, '#000000');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  // Rough, irregular hand-inked boundary notches & lens scratches (NO smooth circular spotlight!)
  g.fillStyle = '#000000';
  for (let i = 0; i < 42; i++) {
    const a = (Math.PI * 2 * i) / 42 + Math.sin(i * 3.7) * 0.14;
    const rad = 88 + (i % 5) * 9;
    const r = 10 + (i % 7) * 4;
    g.beginPath(); g.arc(128 + Math.cos(a) * rad, 128 + Math.sin(a) * rad, r, 0, Math.PI * 2); g.fill();
  }
  // Faint cracked lens hairline & dirty smudges inside cone
  g.strokeStyle = 'rgba(0,0,0,0.48)'; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(48, 86); g.lineTo(134, 124); g.lineTo(192, 184); g.stroke();
  g.beginPath(); g.moveTo(134, 124); g.lineTo(162, 62); g.stroke();
  for (let k = 0; k < 24; k++) {
    const a = k * 2.399, d = 18 + (k * 3.8);
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.beginPath(); g.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 2 + (k % 5), 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  storefrontMatCache.set(key, t);
  return t;
}

// Fixed Physical Handheld Flashlight: mounted forward of weapon rig, zero self-shadowing, clean bias!
const flashlight = new THREE.SpotLight(0xeee8d6, 7.2, 78, 0.54, 0.48, 0.65);
flashlight.position.set(0.14, -0.10, -0.26);
flashlight.map = makeFlashlightGoboTex();
flashlight.castShadow = !IS_MOBILE; // Saves full 2nd shadow pass on mobile GPUs while keeping full 3D beam lighting!
flashlight.shadow.mapSize.set(512, 512);
flashlight.shadow.camera.near = 0.5;
flashlight.shadow.camera.far = 74;
flashlight.shadow.bias = -0.0006;
flashlight.shadow.normalBias = 0.05;
const flashTarget = new THREE.Object3D();
flashTarget.position.set(0.0, -0.06, -24);
camera.add(flashlight);
camera.add(flashTarget);
flashlight.target = flashTarget;
const _flashWorldPos = new THREE.Vector3();
const _flashWorldDir = new THREE.Vector3();

// TRUE WORLD-SPACE GPU TOROIDAL DUST VOLUME (Never glued to screen! Real parallax, wind & flashlight illumination!)
function createWorldDustSystem() {
  const count = IS_MOBILE ? 140 : 340;
  const boxXZ = 44.0, boxY = 14.0;
  const pos = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3]     = (Math.random() - 0.5) * boxXZ;
    pos[i * 3 + 1] = Math.random() * boxY;
    pos[i * 3 + 2] = (Math.random() - 0.5) * boxXZ;
    seeds[i * 3]     = Math.random() * 6.283;
    seeds[i * 3 + 1] = 0.5 + Math.random() * 1.1; // particle size variation
    seeds[i * 3 + 2] = 0.4 + Math.random() * 0.8; // drift speed
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uPlayerPos: { value: new THREE.Vector3() },
      uFlashPos: { value: new THREE.Vector3() },
      uFlashDir: { value: new THREE.Vector3(0, 0, -1) },
      uFlashOn: { value: 1.0 },
      uPixelRatio: { value: renderer.getPixelRatio() }
    },
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform vec3 uPlayerPos;
      uniform vec3 uFlashPos;
      uniform vec3 uFlashDir;
      uniform float uFlashOn;
      uniform float uPixelRatio;
      varying float vAlpha;

      void main() {
        vec3 box = vec3(44.0, 14.0, 44.0);
        // World-space wind + slow turbulent thermal float (completely independent of camera!)
        vec3 drift = vec3(
          uTime * 0.42 * aSeed.z + sin(uTime * 0.55 + aSeed.x) * 0.65,
          -uTime * 0.22 * aSeed.z + cos(uTime * 0.45 + aSeed.x * 1.3) * 0.35,
          uTime * 0.18 * aSeed.z + sin(uTime * 0.40 + aSeed.x * 0.7) * 0.55
        );
        // Wrap particles smoothly in world coordinates around player so air is always filled everywhere
        vec3 rel = mod((position + drift) - uPlayerPos + box * 0.5, box) - box * 0.5;
        vec3 worldPos = vec3(uPlayerPos.x + rel.x, max(0.25, rel.y + uPlayerPos.y + 3.2), uPlayerPos.z + rel.z);

        // React naturally to the 3D flashlight cone (dim in ambient air, bright inside flashlight beam!)
        vec3 toP = worldPos - uFlashPos;
        float dist = length(toP);
        vec3 dirToP = toP / max(0.001, dist);
        float coneDot = dot(dirToP, normalize(uFlashDir));
        float inBeam = uFlashOn * smoothstep(0.84, 0.96, coneDot) * (1.0 - smoothstep(14.0, 36.0, dist));

        float distFade = smoothstep(1.2, 3.2, dist) * (1.0 - smoothstep(16.0, 23.0, dist));
        vAlpha = distFade * (0.14 + inBeam * 0.74);

        vec4 mvPos = viewMatrix * vec4(worldPos, 1.0);
        gl_Position = projectionMatrix * mvPos;
        float sz = (2.2 + aSeed.y * 2.4 + inBeam * 2.0) * uPixelRatio;
        gl_PointSize = clamp(sz * (9.5 / max(1.0, -mvPos.z)), 1.0, 8.5);
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float soft = smoothstep(0.5, 0.12, d);
        gl_FragColor = vec4(0.90, 0.88, 0.82, vAlpha * soft);
      }
    `
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false; // Wrapped dynamically around player on GPU!
  return pts;
}
const worldDust = createWorldDustSystem();
scene.add(worldDust);

// Readable Oppressive Lighting Balance (Recovers dark architecture & midtones, keeps deep ink shadows!)
const ambLight = new THREE.AmbientLight(0xd8d3c5, 0.62);
scene.add(ambLight);
const hemiLight = new THREE.HemisphereLight(0xe6e1d3, 0x1b1a18, 0.50);
scene.add(hemiLight);
const dirLight = new THREE.DirectionalLight(0xf2ede0, 1.55);
dirLight.position.set(48, 86, 44);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(IS_MOBILE ? 512 : 768, IS_MOBILE ? 512 : 768); // Crisp 512px mobile / 768px desktop shadows (-44% shadow texels!)
dirLight.shadow.bias = -0.0005;
dirLight.shadow.camera.left = -142; dirLight.shadow.camera.right = 142;
dirLight.shadow.camera.top = 142; dirLight.shadow.camera.bottom = -142;
dirLight.shadow.camera.near = 5; dirLight.shadow.camera.far = 320;
scene.add(dirLight);
const rimLight = new THREE.DirectionalLight(0xdcd7c9, 0.72);
rimLight.position.set(-48, 40, -54);
scene.add(rimLight);

function handleViewportResize() {
  const w = viewport.clientWidth || window.innerWidth;
  const h = Math.max(1, viewport.clientHeight || window.innerHeight);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.setSize(w, h); composer.setSize(w, h);
  normalDepthRT.setSize(Math.max(2, Math.floor(w * gbufScale)), Math.max(2, Math.floor(h * gbufScale)));
  inkPass.uniforms.uRes.value.set(w, h);
}
window.addEventListener('resize', handleViewportResize);
window.addEventListener('orientationchange', () => setTimeout(handleViewportResize, 180));

// =========================================================================
// LOVECRAFTIAN HARSH 4-BAND INK TOON + ROUGH WOBBLED INK-BLEED OUTLINES
// =========================================================================
function make4BandToonGradient() {
  // Harsh chiaroscuro horror comic steps: Pitch Black -> Soot Ink -> Weathered Ash -> Dirty White!
  const data = new Uint8Array([0, 0, 0, 255, 36, 35, 32, 255, 142, 138, 130, 255, 240, 236, 226, 255]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter; tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
  return tex;
}
const TOON_GRADIENT = make4BandToonGradient();

// Distressed hand-inked surface texture applied to untextured 3D geometry so NOTHING looks plastic!
function makeDistressedInkSurfaceTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#dcd8cc'; g.fillRect(0, 0, 256, 256);
  // Rough scratchboard cross-hatching & paper grain baked directly into surface albedo!
  for (let i = 0; i < 620; i++) {
    const x = (i * 53) % 256, y = (i * 97) % 256;
    g.fillStyle = i % 3 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.18)';
    g.fillRect(x, y, 2 + (i % 2), 2);
  }
  g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 1.4;
  for (let s = 0; s < 140; s++) {
    const x = (s * 71) % 256, y = (s * 113) % 256;
    const len = 10 + (s % 18);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (s % 2 ? len : -len), y + len * 0.85); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const DISTRESSED_INK_MAP = makeDistressedInkSurfaceTex();

// Cached World-Space Wobbled Pure #000000 Hand-Inked Outline Shader (ZERO duplicate WebGL shader compiles!)
const outlineMatCache = new Map();
function makeOutlineMat(thickness = 0.024) {
  const key = Math.round(thickness * 1000);
  if (outlineMatCache.has(key)) return outlineMatCache.get(key);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uThick: { value: thickness } },
    vertexShader: `
      uniform float uThick;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float wobble = 0.68 + 0.72 * (0.5 + 0.5 * sin(wp.x * 7.3 + wp.y * 11.1 + wp.z * 5.7) * cos(wp.y * 4.9 - wp.z * 8.3));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * (uThick * wobble), 1.0);
      }
    `,
    fragmentShader: `void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); }`
  });
  outlineMatCache.set(key, m);
  return m;
}

function applySpiderVerseToonAndOutline(root, outlineThick = 0.024, castsShadow = true, rimBoost = false) {
  const outlineMat = outlineThick > 0 ? makeOutlineMat(outlineThick) : null;
  const toAdd = [];
  root.traverse((o) => {
    if (!o.isMesh || o.userData.isOutline || o.name === 'MemePlate' || o.name === 'ShieldPlate' || o.name === 'BossWojakHead') return;
    o.castShadow = castsShadow; o.receiveShadow = true;
    const old = o.material;
    if (old && old.isMeshStandardMaterial) {
      const isEmissive = old.emissiveIntensity > 0.45 && (old.emissive.r + old.emissive.g + old.emissive.b) > 0.1;
      const nm = o.name || '';
      const isAccentPart = /Eyes|PanicCore|VenomVein|HeartEmblem|BoulderGlow|HeadGlow|StaffCandle|ScytheBlade/i.test(nm);
      if (isEmissive || isAccentPart) {
        // Sin City Selective Color Accent Preservation: Crimson (Bobo/Golem/Liquidator), Emerald (Pepe/Naga), Gold (Sisyphus/2027)!
        const ec = isEmissive ? old.emissive : (old.color || new THREE.Color(0xebe6d8));
        let colHex = 0xf4efe2;
        if (/VenomVein|HeartEmblem/i.test(nm) || (ec.g > ec.r + 0.12 && ec.g > ec.b + 0.08)) colHex = 0x26f568;
        else if (/PanicCore|HeadEyes|HeadGlow|ScytheBlade|StaffCandle/i.test(nm) || (ec.r > ec.g + 0.15 && ec.r > ec.b + 0.12)) colHex = 0xff2620;
        else if (/BoulderGlow/i.test(nm) || (ec.r > 0.55 && ec.g > 0.42 && ec.b < 0.32)) colHex = 0xf8ca36;
        o.material = new THREE.MeshBasicMaterial({ color: colHex });
      } else {
        // Strict distressed Gustave Doré monochrome matte ink with scratchboard surface grain!
        const c = old.color ? old.color.clone() : new THREE.Color(0xc8c4b8);
        const lum = Math.min(1, Math.max(0.08, c.r * 0.30 + c.g * 0.59 + c.b * 0.11));
        const mono = new THREE.Color(lum, lum * 0.985, lum * 0.95);
        const tMat = new THREE.MeshToonMaterial({
          color: mono,
          map: old.map || DISTRESSED_INK_MAP,
          gradientMap: TOON_GRADIENT
        });
        if (rimBoost) {
          // MadWorld / Sin City White Comic Fresnel Rim-Light: makes characters POP against pitch-black alleys!
          tMat.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <dithering_fragment>',
              `float nDotV = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0);
               float comicRim = smoothstep(0.46, 0.78, pow(1.0 - nDotV, 2.35));
               gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.95, 0.93, 0.87), comicRim * 0.68);
               #include <dithering_fragment>`
            );
          };
          tMat.customProgramCacheKey = () => 'nynm_madworld_rim_v41';
        }
        o.material = tMat;
      }
    }
    if (outlineMat && o.geometry) {
      const ol = new THREE.Mesh(o.geometry, outlineMat);
      ol.userData.isOutline = true; ol.castShadow = false; ol.receiveShadow = false;
      toAdd.push([o, ol]);
    }
  });
  toAdd.forEach(([parent, ol]) => parent.add(ol));
}

// =========================================================================
// TEXTURES (SKY FIREWORKS, SNOWY CITY STREETS, SKYSCRAPERS, MONSTER PLATES)
// =========================================================================
const texLoader = new THREE.TextureLoader();
const gltfLoader = new GLTFLoader();

function loadTex(url, rx = 1, ry = 1) {
  const t = texLoader.load(url);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = IS_MOBILE ? 2 : 8;
  if (rx !== 1 || ry !== 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); }
  return t;
}

function makeMonsterPlates() {
  const mk = (fn) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 512;
    fn(c.getContext('2d'), 512, 512);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8;
    return t;
  };
  const phone = mk((g, w, h) => {
    g.fillStyle = '#050505'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(232,227,214,0.55)'; g.lineWidth = 4;
    [[0, 40, 260, 240], [512, 90, 260, 240], [60, 512, 260, 240], [450, 480, 260, 240]].forEach(([x1, y1, x2, y2]) => {
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    });
    g.fillStyle = '#ebe6d8'; g.font = '900 116px "JetBrains Mono", Impact, monospace'; g.textAlign = 'center';
    g.fillText('3:47', w / 2, 265);
    g.fillStyle = '#b4afa2'; g.font = '900 44px "JetBrains Mono", monospace'; g.fillText('AM // 2% BAT', w / 2, 338);
    g.fillStyle = '#ded9cb'; g.font = '900 32px Impact, sans-serif'; g.fillText('JUST 1 MORE REEL', w / 2, 430);
  });
  const alarm = mk((g, w, h) => {
    g.fillStyle = '#dfdace'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#000000'; g.lineWidth = 22; g.beginPath(); g.arc(w / 2, h / 2, 228, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12;
      g.strokeStyle = '#000000'; g.lineWidth = i % 3 === 0 ? 16 : 8;
      g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * 180, h / 2 + Math.sin(a) * 180); g.lineTo(w / 2 + Math.cos(a) * 218, h / 2 + Math.sin(a) * 218); g.stroke();
    }
    g.fillStyle = '#000000'; g.beginPath(); g.ellipse(w / 2, 335, 118, 84, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ebe6d8'; g.font = '900 46px Impact, sans-serif'; g.textAlign = 'center'; g.fillText('SNOOZE x9', w / 2, 352);
  });
  const slot = mk((g, w, h) => {
    g.fillStyle = '#050505'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e4dfd0'; g.lineWidth = 14; g.strokeRect(14, 14, w - 28, h - 28);
    g.fillStyle = '#ebe6d8'; g.font = '900 40px Impact, sans-serif'; g.textAlign = 'center'; g.fillText('DOPAMINE JACKPOT', w / 2, 78);
    ['REEL', '777', 'FEED'].forEach((txt, i) => {
      const rx = 38 + i * 150;
      g.fillStyle = i === 1 ? '#ebe6d8' : '#b8b3a6'; g.fillRect(rx, 130, 136, 210);
      g.strokeStyle = '#000000'; g.lineWidth = 8; g.strokeRect(rx, 130, 136, 210);
      g.fillStyle = '#000000'; g.font = '900 48px Impact, sans-serif'; g.fillText(txt, rx + 68, 250);
    });
    g.fillStyle = '#ded9cb'; g.font = '900 36px monospace'; g.fillText('SHOOT FOR LOOT', w / 2, 435);
  });
  const tank = mk((g, w, h) => {
    g.fillStyle = '#ded9cb'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#000000'; g.fillRect(24, 68, w - 48, h - 136);
    g.fillStyle = '#ebe6d8'; g.font = '900 76px Impact, sans-serif'; g.textAlign = 'center'; g.fillText("I'LL START", w / 2, 225);
    g.fillStyle = '#ffffff'; g.font = '900 88px Impact, sans-serif'; g.fillText('MONDAY', w / 2, 330);
    g.fillStyle = '#a8a397'; g.font = '800 28px monospace'; g.fillText('GYM STREAK: 0 DAYS', w / 2, 400);
  });
  const shield = mk((g, w, h) => {
    g.fillStyle = '#080808'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e4dfd0'; g.lineWidth = 20; g.strokeRect(16, 16, w - 32, h - 32);
    g.fillStyle = '#ebe6d8'; g.font = '900 74px Impact, sans-serif'; g.textAlign = 'center'; g.fillText('MAYBE', w / 2, 180);
    g.fillStyle = '#ded9cb'; g.fillText('TOMORROW', w / 2, 285);
    g.fillStyle = '#9c988d'; g.font = '900 44px Impact, sans-serif'; g.fillText('(FLANK ME)', w / 2, 385);
  });
  return { phone, alarm, slot, tank, shield };
}

function makeInkNightSkyTex() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024;
  const g = c.getContext('2d');
  // Vast oppressive silent cosmic-horror ink void (NO party fireworks!)
  const grad = g.createLinearGradient(0, 0, 0, 1024);
  grad.addColorStop(0.0, '#000000'); grad.addColorStop(0.36, '#050505');
  grad.addColorStop(0.50, '#2e2d2a'); grad.addColorStop(0.60, '#0c0c0b'); grad.addColorStop(1.0, '#000000');
  g.fillStyle = grad; g.fillRect(0, 0, 2048, 1024);

  // Faint, unsettling non-Euclidean concentric ink arcs barely etched into the dead upper sky
  g.strokeStyle = 'rgba(220,215,202,0.065)'; g.lineWidth = 2;
  for (let r = 1; r <= 7; r++) {
    g.beginPath(); g.arc(1024, 110, r * 115, 0, Math.PI * 2); g.stroke();
  }
  // Swirling heavy scratchboard cross-hatched storm clouds swallowing the horizon
  g.strokeStyle = 'rgba(0,0,0,0.68)'; g.lineWidth = 2.6;
  for (let i = 0; i < 820; i++) {
    const x = Math.random() * 2048, y = 120 + Math.random() * 480;
    const len = 40 + Math.random() * 110;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y + (i % 2 ? len * 0.42 : -len * 0.34)); g.stroke();
  }
  // Sparse cold dead pinpricks in the ink void
  g.fillStyle = 'rgba(218, 213, 200, 0.48)';
  for (let i = 0; i < 160; i++) g.fillRect(Math.random() * 2048, Math.random() * 420, 1.6, 1.6);

  // Pale Fractured Dead Horror-Comic Moon (high and lonely)
  const mx = 1140, my = 235;
  g.fillStyle = '#ddd8c9'; g.beginPath(); g.arc(mx, my, 46, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#000000'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(mx - 16, my - 45); g.lineTo(mx + 6, my - 2); g.lineTo(mx - 10, my + 43); g.stroke();
  g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(mx + 6, my - 2); g.lineTo(mx + 34, my + 14); g.stroke();

  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makeInkSkyscraperTex(darkVariant = false) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 1024;
  const g = c.getContext('2d');
  // Heavily distressed dirty-paper tenement/skyscraper stone covered in scratchy ink & rain streaks!
  g.fillStyle = darkVariant ? '#22211f' : '#7a766c'; g.fillRect(0, 0, 512, 1024);

  // Aggressive diagonal cross-hatching & vertical ink grime dripping down the entire facade!
  g.strokeStyle = 'rgba(0, 0, 0, 0.48)'; g.lineWidth = 2;
  for (let i = 0; i < 380; i++) {
    const x = (i * 59) % 512, y = (i * 107) % 1024;
    const len = 28 + (i % 42);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (i % 2 ? len : -len), y + len * 0.75); g.stroke();
  }
  for (let s = 0; s < 54; s++) {
    const sx = (s * 43) % 512;
    g.fillStyle = 'rgba(0,0,0,0.40)'; g.fillRect(sx, 0, 2 + (s % 4), 1024);
  }

  for (let r = 0; r < 14; r++) {
    const wy = 24 + r * 70;
    if (r % 2 === 0) {
      g.fillStyle = '#000000'; g.fillRect(0, wy - 16, 512, 12);
      g.fillStyle = '#bcb7aa'; g.fillRect(0, wy - 18, 512, 4);
    }
    for (let col = 0; col < 6; col++) {
      const wx = 22 + col * 80;
      // Mostly dead pitch-black void windows; sparse pale windows hold strange barely-recognizable shapes!
      const roll = ((r * 13 + col * 7) % 19) / 19;
      const lit = roll < (darkVariant ? 0.14 : 0.22);
      g.fillStyle = lit ? '#d4cfc1' : '#000000';
      g.fillRect(wx, wy, 48, 48);
      g.strokeStyle = '#000000'; g.lineWidth = 6; g.strokeRect(wx - 1, wy - 1, 50, 50);
      g.fillStyle = '#000000';
      g.fillRect(wx - 4, wy + 46, 56, 9);
      g.fillRect(wx + 4, wy + 54, 6, 14 + ((r + col) % 16));
      g.fillRect(wx + 36, wy + 54, 4, 10 + ((r * 3 + col) % 14));
      if (lit) {
        // Strange barely-recognizable silhouette inside occasional pale window (watching form or crooked blinds!)
        g.fillStyle = '#070707';
        if ((r + col) % 3 === 0) {
          // Elongated motionless standing figure watching from behind glass
          g.beginPath(); g.ellipse(wx + 24, wy + 18, 6.5, 8.5, 0, 0, Math.PI * 2); g.fill();
          g.fillRect(wx + 14, wy + 26, 20, 22);
        } else {
          // Crooked hanging blinds & diagonal shadow
          g.fillRect(wx, wy, 48, 12);
          g.beginPath(); g.moveTo(wx, wy + 12); g.lineTo(wx + 48, wy + 22); g.lineTo(wx + 48, wy + 48); g.lineTo(wx + 26, wy + 48); g.fill();
        }
        g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(wx, wy + 24); g.lineTo(wx + 48, wy + 24); g.moveTo(wx + 24, wy); g.lineTo(wx + 24, wy + 48); g.stroke();
      }
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// Organic Rorschach-like Living Ink Stain Decal (disturbing, ambiguous, never literal!)
function makeLivingInkStainTex(seed = 1) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#000000';
  // Semi-symmetrical organic Rorschach ink bleed with trailing drips
  for (let i = 0; i < 28; i++) {
    const a = (i * 1.9 + seed * 3.1) % 6.28;
    const d = 14 + ((i * 23 + seed * 17) % 62);
    const rx = 8 + ((i * 11) % 24), ry = 10 + ((i * 13) % 30);
    const ox = Math.cos(a) * d * 0.72, oy = Math.sin(a) * d * 0.9;
    g.beginPath(); g.ellipse(128 + ox, 118 + oy, rx, ry, a, 0, Math.PI * 2); g.fill();
    if (i < 12) { g.beginPath(); g.ellipse(128 - ox, 118 + oy, rx * 0.85, ry * 0.9, -a, 0, Math.PI * 2); g.fill(); }
  }
  // Thin vertical ink drips bleeding downward
  for (let k = 0; k < 14; k++) {
    const dx = 68 + ((k * 37 + seed * 13) % 120);
    const len = 30 + ((k * 29 + seed * 7) % 72);
    g.fillRect(dx, 130, 2 + (k % 3), len);
  }
  return new THREE.CanvasTexture(c);
}

// Hidden Scratched Wall Illustration (Low-albedo matte ink — ONLY revealed when flashlight sweeps across!)
function makeHiddenInkMuralTex(variant = 0) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 512);
  // Subtle dark ink-ash lines that blend into darkness until flashlight illuminates the surface!
  g.strokeStyle = 'rgba(176, 171, 158, 0.52)';
  g.fillStyle = 'rgba(0, 0, 0, 0.86)';
  g.lineWidth = 4;
  if (variant === 0) {
    // Impossible recursive spiral & scratched tally marks
    g.beginPath();
    for (let i = 0; i < 160; i++) {
      const a = i * 0.24, r = i * 1.35;
      const x = 256 + Math.cos(a) * r, y = 256 + Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
    for (let t = 0; t < 24; t++) {
      const tx = 70 + (t % 12) * 32, ty = 430 + Math.floor(t / 12) * 36;
      g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + 4, ty + 24); g.stroke();
    }
  } else if (variant === 1) {
    // Distorted clock face with far too many hands & "00:00" scratched repeatedly
    g.beginPath(); g.arc(256, 230, 150, 0, Math.PI * 2); g.stroke();
    for (let h = 0; h < 19; h++) {
      const a = h * 0.41;
      g.beginPath(); g.moveTo(256, 230); g.lineTo(256 + Math.cos(a) * (95 + (h % 3) * 24), 230 + Math.sin(a) * (95 + (h % 3) * 24)); g.stroke();
    }
    g.fillStyle = 'rgba(195,190,178,0.58)'; g.font = '900 42px "JetBrains Mono", monospace'; g.textAlign = 'center';
    g.fillText('IT NEVER TURNED 2027', 256, 440);
  } else {
    // Tall distorted shadowy silhouette scratched into the brick with concentric head halo
    g.fillRect(216, 190, 80, 290);
    g.beginPath(); g.ellipse(256, 130, 38, 56, 0, 0, Math.PI * 2); g.fill();
    for (let r = 1; r <= 5; r++) { g.beginPath(); g.arc(256, 130, 48 + r * 26, 0, Math.PI * 2); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  storefrontMatCache.set(key, t);
  return t;
}

function makeComicBillboardMat(lines, fontSize = 112, _border = '#000000', _accent = '#000000', bg = '#dad5c7') {
  const c = document.createElement('canvas'); c.width = 768; c.height = 384;
  const g = c.getContext('2d');
  const darkBg = (bg === '#14161b' || bg === '#000000');
  const baseBg = darkBg ? '#060606' : '#dcd7c9';
  const fg = darkBg ? '#ebe6d8' : '#000000';
  g.fillStyle = baseBg; g.fillRect(0, 0, 768, 384);
  // Distressed ink border, corner splatters, paper scratches & cross-hatched grime!
  g.strokeStyle = fg; g.lineWidth = 20; g.strokeRect(10, 10, 748, 364);
  g.lineWidth = 5; g.strokeRect(24, 24, 720, 336);
  g.fillStyle = fg;
  for (let i = 0; i < 42; i++) {
    const sx = (i * 97) % 768, sy = (i < 21 ? 14 + (i % 34) : 335 + (i % 34));
    g.beginPath(); g.arc(sx, sy, 4 + (i % 10), 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = darkBg ? 'rgba(230,226,214,0.18)' : 'rgba(0,0,0,0.22)'; g.lineWidth = 2;
  for (let k = 0; k < 65; k++) {
    const x = (k * 67) % 768, y = (k * 43) % 384;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 26, y + 22); g.stroke();
  }
  g.fillStyle = fg; g.font = `900 ${fontSize}px "Archivo", Impact, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (lines.length === 1) g.fillText(lines[0], 384, 198);
  else { g.fillText(lines[0], 384, 134); g.fillText(lines[1], 384, 258); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshBasicMaterial({ map: t });
}

function makeInkSplatterDecalTex(hex = '#14161b') {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = hex;
  g.beginPath(); g.arc(64, 64, 24, 0, Math.PI * 2); g.fill();
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2, d = 18 + Math.random() * 34, r = 3 + Math.random() * 9;
    g.beginPath(); g.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, r, 0, Math.PI * 2); g.fill();
  }
  return new THREE.CanvasTexture(c);
}

function makeInkAsphaltTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  // Gritty hand-inked dark winter asphalt with tire ruts, slush edges & cracks!
  g.fillStyle = '#3c4049'; g.fillRect(0, 0, 512, 512);
  // Subtle snowy slush drifts along left/right edges of roadway
  const gl = g.createLinearGradient(0, 0, 96, 0);
  gl.addColorStop(0, 'rgba(225,223,216,0.68)'); gl.addColorStop(1, 'rgba(225,223,216,0)');
  g.fillStyle = gl; g.fillRect(0, 0, 96, 512);
  const gr = g.createLinearGradient(512, 0, 416, 0);
  gr.addColorStop(0, 'rgba(225,223,216,0.68)'); gr.addColorStop(1, 'rgba(225,223,216,0)');
  g.fillStyle = gr; g.fillRect(416, 0, 96, 512);
  // Tire-track slush streaks running lengthwise
  g.fillStyle = 'rgba(22,24,30,0.34)';
  [128, 176, 336, 384].forEach((tx) => g.fillRect(tx, 0, 26, 512));
  // Hand-inked asphalt speckles, winter salt & cross-hatch cracks
  for (let i = 0; i < 1600; i++) {
    const x = (i * 97) % 512, y = (i * 193) % 512;
    g.fillStyle = i % 3 === 0 ? 'rgba(232,230,224,0.28)' : 'rgba(18,20,25,0.36)';
    g.fillRect(x, y, 2 + (i % 3), 2);
  }
  g.strokeStyle = 'rgba(16,18,24,0.58)'; g.lineWidth = 2;
  for (let k = 0; k < 18; k++) {
    let cx = (k * 83) % 440 + 36, cy = (k * 131) % 440 + 36;
    g.beginPath(); g.moveTo(cx, cy);
    for (let s = 0; s < 4; s++) { cx += ((k + s) % 2 ? 14 : -12); cy += 16; g.lineTo(cx, cy); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 10); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeSteamPuffTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 8, 64, 64, 58);
  gr.addColorStop(0, 'rgba(235,233,226,0.48)');
  gr.addColorStop(0.55, 'rgba(195,196,202,0.22)');
  gr.addColorStop(1, 'rgba(195,196,202,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const storefrontMatCache = new Map();
function makeStorefrontTex(title, sub = 'OPEN 24H', accent = '#e4dfd0') {
  const key = `${title}|${sub}|${accent}`;
  if (storefrontMatCache.has(key)) return storefrontMatCache.get(key);
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  // Distressed horror-comic iron storefront frame + scratched dirty-paper display glass!
  g.fillStyle = '#060606'; g.fillRect(0, 0, 512, 256);
  // Top sign fascia bar
  g.fillStyle = '#000000'; g.fillRect(10, 8, 492, 58);
  g.strokeStyle = '#e2ddd0'; g.lineWidth = 5; g.strokeRect(12, 10, 488, 54);
  g.fillStyle = '#ebe6d8'; g.font = '900 32px "Archivo", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(title, 256, 38);

  // Two scratched ink-washed shop display windows + recessed doorway center
  const drawWin = (wx, ww) => {
    const gr = g.createLinearGradient(0, 80, 0, 232);
    gr.addColorStop(0, '#e2ddd0'); gr.addColorStop(0.68, '#969184'); gr.addColorStop(1, '#1c1b19');
    g.fillStyle = gr; g.fillRect(wx, 82, ww, 148);
    // Hand-inked interior silhouette shelving + aggressive diagonal grime hatching!
    g.fillStyle = 'rgba(0,0,0,0.62)';
    g.fillRect(wx + 12, 160, ww - 24, 10);
    g.fillRect(wx + 12, 194, ww - 24, 10);
    for (let k = 0; k < 5; k++) {
      g.fillRect(wx + 18 + k * 28, 138 + (k % 2) * 8, 16, 22 - (k % 2) * 8);
    }
    g.strokeStyle = '#000000'; g.lineWidth = 7; g.strokeRect(wx, 82, ww, 148);
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(wx + ww * 0.5, 82); g.lineTo(wx + ww * 0.5, 230); g.stroke();
    // Distressed ink cracks & scratch streaks across glass
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(wx + 14, 92); g.lineTo(wx + 48, 134); g.moveTo(wx + 120, 88); g.lineTo(wx + 94, 144); g.stroke();
  };
  drawWin(16, 168);
  drawWin(328, 168);

  // Center recessed dark doorway + stark monochrome OPEN sign
  g.fillStyle = '#0d0d0c'; g.fillRect(202, 84, 108, 166);
  g.fillStyle = '#c8c3b6'; g.fillRect(216, 98, 80, 82);
  g.fillStyle = '#000000'; g.fillRect(226, 126, 60, 22);
  g.fillStyle = '#ebe6d8'; g.font = '900 13px "JetBrains Mono", monospace';
  g.fillText(sub, 256, 138);
  g.strokeStyle = '#000000'; g.lineWidth = 6; g.strokeRect(202, 84, 108, 166);

  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  storefrontMatCache.set(key, t);
  return t;
}

const TEX = {
  alleyWall: loadTex('ink/tex_dore_facade_dark.jpg?v=41', 2, 1.25),
  snowGround: loadTex('ink/tex_dore_cobble_snow.jpg?v=41', 28, 28),
  skyLight: loadTex('ink/tex_dore_facade_lit.jpg?v=41', 1, 1.5),
  skyDark: loadTex('ink/tex_dore_facade_dark.jpg?v=41', 1, 1.5),
  skyDome: loadTex('ink/tex_dore_sky_night.jpg?v=41', 2, 1),
  plates: makeMonsterPlates(),
  inkDecal: makeInkSplatterDecalTex('#000000'),
  redDecal: makeInkSplatterDecalTex('#080808'),
  steamPuff: makeSteamPuffTex()
};

// =========================================================================
// LOAD ALL 19 OPEN-WORLD 3D MODELS (WEAPONS + 7 MEME MOBS + CITY SETPIECES!)
// =========================================================================
const MODELS = {};
const ASSET_LIST = [
  ['wpn_shotgun', 'models/gen/wpn_shotgun_3d.glb?v=8'],
  ['wpn_revolver', 'models/gen/wpn_revolver_3d.glb?v=8'],
  // Active Lovecraftian Mobs
  ['mob_doomer', 'models/gen/mob_doomer_3d.glb?v=10'],
  ['mob_bear', 'models/gen/mob_bear_3d.glb?v=10'],
  // City Hero Setpieces & Photorealistic Poly Haven CC0 Props!
  ['prop_sedan', 'models/gen/prop_sedan_hq.glb?v=8'],
  ['prop_streetlamp', 'models/prop_streetlamp.glb?v=4'],
  ['prop_subway_car', 'models/prop_subway_car.glb?v=4'],
  ['prop_gym_rack', 'models/prop_gym_rack.glb?v=4'],
  ['prop_arch2027', 'models/prop_arch2027.glb?v=4'],
  ['ph_trashcan', 'models/props/metal_trash_can.glb?v=4'],
  ['ph_trashbag', 'models/props/trashbag.glb?v=4'],
  ['ph_barrier', 'models/props/concrete_road_barrier.glb?v=4'],
  ['ph_hydrant', 'models/props/fire_hydrant.glb?v=4'],
  ['ph_crate', 'models/prop_crate.glb?v=4'],
  ['ph_bench', 'models/props/painted_wooden_bench.glb?v=4'],
  ['ph_barrel', 'models/props/Barrel_01.glb?v=4'],
  // Living-City Blender 5.3 Modular Architectural & Street-Life Kit (v13)!
  ['arch_fire_escape', 'models/city/arch_fire_escape.glb?v=13'],
  ['arch_water_tower', 'models/city/arch_water_tower.glb?v=13'],
  ['arch_rooftop_hvac', 'models/city/arch_rooftop_hvac.glb?v=13'],
  ['arch_awning', 'models/city/arch_awning.glb?v=13'],
  ['prop_traffic_gantry', 'models/city/prop_traffic_gantry.glb?v=13'],
  ['prop_bus_shelter', 'models/city/prop_bus_shelter.glb?v=13'],
  ['prop_phone_booth', 'models/city/prop_phone_booth.glb?v=13'],
  ['prop_winter_tree', 'models/city/prop_winter_tree.glb?v=13'],
  ['prop_newsbox_cluster', 'models/city/prop_newsbox_cluster.glb?v=13'],
  ['prop_burn_barrel', 'models/city/prop_burn_barrel.glb?v=13'],
  ['prop_manhole', 'models/city/prop_manhole.glb?v=13'],
  // Wojak · 4chan Heart of Pepe · Gregor · Ouroboros · Sisyphus · Acolyte · BOBO · Master Pepe (Sculta-3D v21)!
  ['npc_gregor', 'models/lore/npc_gregor_bedbug.glb?v=19'],
  ['npc_pepe', 'models/lore/npc_pepe.glb?v=21'],
  ['mob_ouroboros', 'models/lore/mob_ouroboros.glb?v=21'],
  ['mob_sisyphus', 'models/lore/mob_sisyphus.glb?v=19'],
  ['mob_acolyte', 'models/lore/mob_bear_acolyte.glb?v=19'],
  ['boss_fud_golem', 'models/lore/boss_fud_golem.glb?v=19'],
  ['boss_liquidator', 'models/lore/boss_liquidator.glb?v=19'],
  ['boss_bobo_king', 'models/lore/boss_bobo_king.glb?v=19'],
  ['wpn_naga_fang', 'models/lore/wpn_naga_fang.glb?v=19'],
  ['prop_sisyphus_boulder', 'models/lore/prop_sisyphus_boulder.glb?v=19'],
  ['arch_gothic_ruin', 'models/lore/arch_gothic_ruin.glb?v=19']
];

// =========================================================================
// RUNTIME HUMANOID RIG AUTO-ARTICULATOR (TRUE UPPER-BODY PARENTING +
// EXACT TRIANGLE-BISECT KNEE & ELBOW JOINTS ON ALL MOB & BOSS GLB MODELS!)
// =========================================================================
function splitGeometryAtY(srcGeo, splitY) {
  const g = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo;
  const pos = g.getAttribute('position');
  if (!pos || pos.count < 3) return null;
  const nrm = g.getAttribute('normal');
  const uv = g.getAttribute('uv');
  const upPos = [], upNrm = [], upUv = [];
  const loPos = [], loNrm = [], loUv = [];
  const readV = (idx) => ({
    x: pos.getX(idx), y: pos.getY(idx), z: pos.getZ(idx),
    nx: nrm ? nrm.getX(idx) : 0, ny: nrm ? nrm.getY(idx) : 1, nz: nrm ? nrm.getZ(idx) : 0,
    u: uv ? uv.getX(idx) : 0, v: uv ? uv.getY(idx) : 0
  });
  const lerpV = (a, b, t) => ({
    x: a.x + (b.x - a.x) * t, y: splitY, z: a.z + (b.z - a.z) * t,
    nx: a.nx + (b.nx - a.nx) * t, ny: a.ny + (b.ny - a.ny) * t, nz: a.nz + (b.nz - a.nz) * t,
    u: a.u + (b.u - a.u) * t, v: a.v + (b.v - a.v) * t
  });
  const pushV = (arrP, arrN, arrU, v) => {
    arrP.push(v.x, v.y, v.z);
    if (nrm) arrN.push(v.nx, v.ny, v.nz);
    if (uv) arrU.push(v.u, v.v);
  };
  for (let i = 0; i < pos.count; i += 3) {
    const vs = [readV(i), readV(i + 1), readV(i + 2)];
    const above = [vs[0].y >= splitY, vs[1].y >= splitY, vs[2].y >= splitY];
    const cnt = (above[0] ? 1 : 0) + (above[1] ? 1 : 0) + (above[2] ? 1 : 0);
    if (cnt === 3) {
      pushV(upPos, upNrm, upUv, vs[0]); pushV(upPos, upNrm, upUv, vs[1]); pushV(upPos, upNrm, upUv, vs[2]);
    } else if (cnt === 0) {
      pushV(loPos, loNrm, loUv, vs[0]); pushV(loPos, loNrm, loUv, vs[1]); pushV(loPos, loNrm, loUv, vs[2]);
    } else {
      const loneAbove = (cnt === 1);
      const li = above.findIndex((a) => a === loneAbove);
      const v0 = vs[li], v1 = vs[(li + 1) % 3], v2 = vs[(li + 2) % 3];
      const t01 = (splitY - v0.y) / ((v1.y - v0.y) || 1e-6);
      const t02 = (splitY - v0.y) / ((v2.y - v0.y) || 1e-6);
      const i01 = lerpV(v0, v1, t01), i02 = lerpV(v0, v2, t02);
      const [loneP, loneN, loneU] = loneAbove ? [upPos, upNrm, upUv] : [loPos, loNrm, loUv];
      const [pairP, pairN, pairU] = loneAbove ? [loPos, loNrm, loUv] : [upPos, upNrm, upUv];
      pushV(loneP, loneN, loneU, v0); pushV(loneP, loneN, loneU, i01); pushV(loneP, loneN, loneU, i02);
      pushV(pairP, pairN, pairU, i01); pushV(pairP, pairN, pairU, v1); pushV(pairP, pairN, pairU, v2);
      pushV(pairP, pairN, pairU, i01); pushV(pairP, pairN, pairU, v2); pushV(pairP, pairN, pairU, i02);
    }
  }
  const build = (arrP, arrN, arrU) => {
    if (arrP.length < 9) return null;
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(arrP, 3));
    if (nrm && arrN.length === arrP.length) bg.setAttribute('normal', new THREE.Float32BufferAttribute(arrN, 3));
    else bg.computeVertexNormals();
    if (uv && arrU.length > 0) bg.setAttribute('uv', new THREE.Float32BufferAttribute(arrU, 2));
    return bg;
  };
  return { upper: build(upPos, upNrm, upUv), lower: build(loPos, loNrm, loUv) };
}

function articulateLimbPivot(limbNode, lowerName, isArm = false, key = '') {
  if (!limbNode || limbNode.getObjectByName(lowerName)) return;
  limbNode.updateMatrixWorld(true);
  const invLimb = new THREE.Matrix4().copy(limbNode.matrixWorld).invert();
  const bodyMeshes = [], propMeshes = [];
  const box = new THREE.Box3();
  const tmpBox = new THREE.Box3();
  const tmpMat = new THREE.Matrix4();

  limbNode.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    if (/Staff|Scythe|Shield|Weapon|Candle|Blade/i.test(o.name || '')) {
      propMeshes.push(o);
      return;
    }
    bodyMeshes.push(o);
    o.geometry.computeBoundingBox();
    tmpBox.copy(o.geometry.boundingBox);
    tmpMat.multiplyMatrices(invLimb, o.matrixWorld);
    tmpBox.applyMatrix4(tmpMat);
    box.union(tmpBox);
  });
  if (bodyMeshes.length === 0 || box.isEmpty()) return;

  const dropH = -box.min.y;
  const spanZ = box.max.z - box.min.z;
  // Skip horizontal pushing arms (e.g. Sisyphus braced into his boulder)
  if (isArm && (dropH < 0.56 || spanZ > dropH * 1.45)) return;
  if (!isArm && dropH < 0.50) return;

  let splitY = box.min.y * 0.50;
  // For staff/scythe casters whose arm mesh extends low, anchor elbow right at true anatomical elbow height
  if (isArm && (key === 'mob_acolyte' || key === 'boss_liquidator')) {
    splitY = Math.max(splitY, -0.58);
  }
  const cx = (box.min.x + box.max.x) * 0.5;
  const cz = (box.min.z + box.max.z) * 0.5;
  const jointRad = Math.max(0.06, Math.min(box.max.x - box.min.x, box.max.z - box.min.z) * 0.36);

  const lowerPivot = new THREE.Group();
  lowerPivot.name = lowerName;
  lowerPivot.position.set(cx, splitY, cz);
  limbNode.add(lowerPivot);
  lowerPivot.updateMatrixWorld(true);

  let jointMat = null;
  for (const m of bodyMeshes) {
    tmpMat.multiplyMatrices(invLimb, m.matrixWorld);
    const baked = m.geometry.clone();
    baked.applyMatrix4(tmpMat);
    const parts = splitGeometryAtY(baked, splitY);
    if (!parts) continue;
    jointMat = jointMat || m.material;
    if (parts.upper) {
      const um = new THREE.Mesh(parts.upper, m.material);
      um.name = `${m.name}_Upper`;
      limbNode.add(um);
    }
    if (parts.lower) {
      parts.lower.translate(-cx, -splitY, -cz);
      const lm = new THREE.Mesh(parts.lower, m.material);
      lm.name = `${m.name}_Lower`;
      lowerPivot.add(lm);
    }
    m.parent?.remove(m);
  }
  // Sculpted joint-cap sphere inside the knee/elbow seam prevents any visual gap when bending deeply!
  if (jointMat) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(jointRad, 10, 8), jointMat);
    cap.name = `${lowerName}_JointCap`;
    lowerPivot.add(cap);
  }
  // Attach held props (StaffCandle, ScytheBlade) to the articulated forearm so they swing with the elbow!
  for (const pm of propMeshes) {
    lowerPivot.attach(pm);
  }
}

const HUMANOID_RIG_KEYS = new Set([
  'mob_doomer', 'mob_bear', 'mob_sisyphus', 'mob_acolyte',
  'boss_fud_golem', 'boss_liquidator', 'boss_bobo_king'
]);

function articulateHumanoidRig(root, key) {
  if (!HUMANOID_RIG_KEYS.has(key)) return;
  root.updateMatrixWorld(true);
  const torso = root.getObjectByName('Torso');
  const head = root.getObjectByName('Head');
  const armL = root.getObjectByName('ArmL');
  const armR = root.getObjectByName('ArmR');
  const legL = root.getObjectByName('LegL');
  const legR = root.getObjectByName('LegR');

  // 1. Connect floating lore-model upper bodies cleanly onto Torso so leaning/twisting moves Head & Arms together!
  if (torso) {
    if (head && head.parent !== torso) torso.attach(head);
    if (armL && armL.parent !== torso) torso.attach(armL);
    if (armR && armR.parent !== torso) torso.attach(armR);
  }
  // 2. Bisect straight legs & arms into true articulated Thigh+Knee (ShinL/R) and UpperArm+Elbow (ForearmL/R)!
  articulateLimbPivot(legL, 'ShinL', false, key);
  articulateLimbPivot(legR, 'ShinR', false, key);
  articulateLimbPivot(armL, 'ForearmL', true, key);
  articulateLimbPivot(armR, 'ForearmR', true, key);
}

// =========================================================================
// ZERO-DEPENDENCY STATIC GLB MERGER + AUTO-INSTANCER (50x FEWER DRAW CALLS!)
// Merges 91-mesh fire escapes, 44-mesh cars, 28-mesh trees, 23-mesh awnings
// into 1-2 merged geometries per prop, then renders ALL city instances in 1 draw call!
// =========================================================================
function mergeGeometriesArray(geos) {
  let totalVerts = 0;
  for (let i = 0; i < geos.length; i++) {
    const p = geos[i].getAttribute('position');
    if (p) totalVerts += p.count;
  }
  if (totalVerts < 3) return null;
  const posArr = new Float32Array(totalVerts * 3);
  const nrmArr = new Float32Array(totalVerts * 3);
  const uvArr  = new Float32Array(totalVerts * 2);
  let off3 = 0, off2 = 0;
  for (let i = 0; i < geos.length; i++) {
    const g = geos[i];
    const p = g.getAttribute('position');
    if (!p) continue;
    const n = g.getAttribute('normal');
    const u = g.getAttribute('uv');
    posArr.set(p.array, off3);
    if (n && n.count === p.count) nrmArr.set(n.array, off3);
    else { for (let k = 0; k < p.count; k++) nrmArr[off3 + k * 3 + 1] = 1; }
    if (u && u.count === p.count) uvArr.set(u.array, off2);
    off3 += p.count * 3;
    off2 += p.count * 2;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(nrmArr, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  merged.computeBoundingSphere();
  return merged;
}

const MERGED_STATIC_PROP_PARTS = new Map();
function getMergedStaticPropParts(key) {
  if (MERGED_STATIC_PROP_PARTS.has(key)) return MERGED_STATIC_PROP_PARTS.get(key);
  const proto = MODELS[key].clone(true);
  applySpiderVerseToonAndOutline(proto, 0, false, false);
  proto.updateMatrixWorld(true);

  const buckets = new Map(); // matSignature -> { mat, geos: [] }
  proto.traverse((o) => {
    if (!o.isMesh || !o.geometry || o.userData.isOutline) return;
    const mat = o.material;
    const colHex = (mat && mat.color) ? (mat.color.getHex() & 0xe0e0e0) : 0xc0c0c0;
    const isBasic = mat && mat.isMeshBasicMaterial ? 1 : 0;
    const mapId = (mat && mat.map) ? mat.map.uuid : 'none';
    const sig = `${isBasic}_${colHex}_${mapId}`;
    let b = buckets.get(sig);
    if (!b) { b = { mat, geos: [] }; buckets.set(sig, b); }
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    b.geos.push(g);
  });

  const parts = [];
  buckets.forEach((b) => {
    const mg = mergeGeometriesArray(b.geos);
    for (let i = 0; i < b.geos.length; i++) b.geos[i].dispose();
    if (mg) parts.push({ geo: mg, mat: b.mat });
  });
  MERGED_STATIC_PROP_PARTS.set(key, parts);
  return parts;
}

function cloneStylized3D(key, outlineThick = 0.022, castsShadow = true, rimBoost = false) {
  const root = MODELS[key].clone(true);
  root.traverse((o) => { if (o.isMesh && o.material) o.material = o.material.clone(); });
  applySpiderVerseToonAndOutline(root, outlineThick, castsShadow, rimBoost);
  return root;
}

// =========================================================================
// GAME STATE (OPEN-WORLD MOVEMENT: SLIDE-JUMP, DOUBLE JUMP, MANTLE, 2x DASH!)
// =========================================================================
let levelGroup = new THREE.Group();
scene.add(levelGroup);
const wpnMeshes = { shotgun: null, revolver: null, naga: null };
const wpnParts = {};

const state = {
  mode: 'loading',
  spawnKey: 'avenue',
  district: 'MIDNIGHT FIREWORKS PLAZA',
  px: 0, py: 0, pz: 14, vx: 0, vy: 0, vz: 0, smoothPy: 0,
  onGround: true, coyoteT: 0, jumpBufT: 0, jumpsLeft: 1,
  sliding: false, slideT: 0, slideDirX: 0, slideDirZ: 0,
  dashCharges: 2, dashRechargeT: 0, dashTime: 0, dashDirX: 0, dashDirZ: 0,
  strafeTilt: 0, landDip: 0, stepDist: 0,
  yaw: 0, pitch: 0,
  hp: MAX_HP, maxHp: MAX_HP, armor: 0, score: 0, time: 0, kills: 0, totalEnemies: 0, anchorsBroken: 0,
  // WOJAK · 4CHAN HEART OF PEPE · GREGOR 4-STAGE QUESTLINE + SECRET 101% ENDING!
  pepeLevel: 1,
  lastHurtT: -99,
  poisonT: 0,
  panicAura: false,
  questStage: 0,         // 0=Meet Gregor, 1=Q1 Sisyphus, 2=Q2 10 Naga Eye Shards, 3=Q3 Forge Eye of Naga, 4=Bobo Boss, 5=Post-Bobo (Gate/Green Candle), 6=Final Secret Talk, 7=101% Complete
  ouroKilled: 0,
  nagaShards: 0,
  ouroRespawnT: 0,
  ambientRespawnT: 0,
  recentSpawnSpots: [],
  sisyphus1Defeated: false,
  sisyphusSpawned1: false,
  sisyphusSpawned2: false,
  sisyphusTruceDone: false,
  hasEyeOfNaga: false,
  hasNagaFang: false,
  hasBoulder: false,
  boulderCD: 0,
  hasGreenCandle: false,
  candleCD: 0,
  awakened: false,
  slowMoT: 0,
  boboSpawned: false,
  boboDefeatedOnce: false,
  boboRespawnT: 0,
  completed101: false,
  greenCandleBonus: 0,
  darkWojakSpawned: false,
  trueEndingUnlocked: false,
  activeDialogueType: 'gregor',
  cutscene: null,
  realmMode: 0,
  realmTarget: 0,
  chromaFlash: 0,
  shockWave: 0,
  trauma: 0,
  traumaDirX: 0,
  traumaDirZ: 0,
  candleRainT: 0,
  gregorNpc: null,
  wpn: 0, clips: [2, 6, 1], maxClips: [2, 6, 1], reserves: [26, 36, 999],
  reloading: 0, reloadDur: 0.90, shellsEjected: false,
  fireCD: 0, flashTime: 0, recoil: 0, revCylRot: 0, meleeT: 0, bobPhase: 0,
  // Procedural Second-Order Spring-Damper FP Feel (Eye, Land, Tilt, Mouse Sway, Air Lag, Equip, Naga Slash)
  eyeSpring: makeSpring(EYE_H),
  landSpring: makeSpring(0),
  tiltSpring: makeSpring(0),
  wpnSwayX: makeSpring(0),
  wpnSwayY: makeSpring(0),
  wpnAirSpring: makeSpring(0),
  wpnTiltSpring: makeSpring(0),
  wpnPushSpring: makeSpring(0),
  camKickSpring: makeSpring(0),
  camRollKickSpring: makeSpring(0),
  fovPunch: 0, chBloom: 0,
  revFireT: 0, revBaseCyl: 0, revCasingsDumped: false,
  nagaComboIdx: 0, nagaComboResetT: 0,
  lookDeltaX: 0, lookDeltaY: 0, moveBlend: 0, wpnEquipT: 0, nagaSwingDir: 1, nagaSlashT: 0,
  muzzleSmokes: [], bulletHoles: [], slashSmears: [], volCones: [], skyDome: null,
  hitstop: 0, shake: 0, bossAwake: false, portalUnlocked: false,
  colliders: [], losColliders: [], colliderGrid: new Map(), ramps: [], anchors: [], enemies: [], pickups: [],
  projectiles: [], shockwaves: [], particles: [], shells: [], decals: [],
  steamPuffs: [], embers: [], watchers: [], boulders: [], enemyBoulders: [],
  meteors: [], greenCandles: [], redCandles: [], trails: [], lightningArcs: [], pixelHearts: [],
  flashlightOn: true, flashFlickerT: 0,
  fwTimer: 0, snow: null
};

// =========================================================================
// BUILD 280×280M EXPANDED NON-FLAT SCULPTED LOVECRAFTIAN RUINED CITY!
// Central Basin (0m) · North Red Abyss Acropolis (+10.5m) · South Sunken Trench (-4.2m)
// West Hillside Catacomb Alleys (+5.2m) · East Industrial Ridge (+5.8m)
// =========================================================================
function buildOpenWorldCity() {
  scene.remove(levelGroup);
  levelGroup = new THREE.Group();
  scene.add(levelGroup);

  state.colliders = []; state.losColliders = []; state.colliderGrid = new Map(); state.ramps = []; state.anchors = [];
  state.enemies = []; state.pickups = []; state.projectiles = [];
  state.shockwaves = []; state.particles = []; state.shells = []; state.decals = [];
  state.steamPuffs = []; state.embers = []; state.watchers = [];
  state.boulders = []; state.enemyBoulders = []; state.meteors = [];
  state.greenCandles = []; state.redCandles = []; state.trails = [];
  state.lightningArcs = []; state.pixelHearts = []; state.muzzleSmokes = []; state.bulletHoles = []; state.slashSmears = []; state.volCones = [];
  state.gregorNpc = null; state.gateMarker = null; state.cutscene = null; state.skyDome = null;
  state.bossAwake = false; state.portalUnlocked = false; state.anchorsBroken = 0;

  // 360° Museum-Grade Gustave Doré Woodcut Engraving Moonlit Sky Dome!
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(235, 28, 16),
    new THREE.MeshBasicMaterial({ map: TEX.skyDome, side: THREE.BackSide, fog: false })
  );
  skyDome.rotation.y = Math.PI * 0.5;
  levelGroup.add(skyDome);
  state.skyDome = skyDome;

  const inkIronMat = new THREE.MeshToonMaterial({ color: 0x161614, map: DISTRESSED_INK_MAP, gradientMap: TOON_GRADIENT });
  const inkLightMat = new THREE.MeshToonMaterial({ color: 0xded9cb, map: DISTRESSED_INK_MAP, gradientMap: TOON_GRADIENT });
  const concreteMat = new THREE.MeshToonMaterial({ color: 0x8f8b80, map: DISTRESSED_INK_MAP, gradientMap: TOON_GRADIENT });
  const brickMat = new THREE.MeshStandardMaterial({ map: TEX.alleyWall, roughness: 0.96, metalness: 0.0 });
  const bldgLightMat = new THREE.MeshStandardMaterial({ map: TEX.skyLight, roughness: 0.96, metalness: 0.0 });
  const bldgDarkMat = new THREE.MeshStandardMaterial({ map: TEX.skyDark, roughness: 0.98, metalness: 0.0 });

  // Shared Unit Box Geometry + Automatic GPU InstancedMesh Batching (Collapses ~400 static draw calls into ~10!)
  const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
  const boxBatchMap = new Map();
  const addBox = (w, h, d, x, y, z, mat, collide = false, blocksLOS = false, casts = false, rx = 0, ry = 0, rz = 0) => {
    const batchKey = `${mat.uuid}_${casts ? 1 : 0}`;
    let entry = boxBatchMap.get(batchKey);
    if (!entry) { entry = { mat, casts, items: [] }; boxBatchMap.set(batchKey, entry); }
    entry.items.push([x, y, z, w, h, d, rx, ry, rz]);
    if (collide) {
      state.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, topY: y + h / 2, blocksLOS });
    }
  };

  // SOLID CARVED STONE MONUMENTAL STAIRCASE (Every step extends solidly below ground — ZERO floating planks!)
  const addSolidStaircase = (x1, x2, z1, z2, yStart, yEnd, steps = 14, mat = concreteMat) => {
    state.ramps.push({ minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2), z1, z2, x1, x2, yStart, yEnd, axis: 'z' });
    const w = Math.abs(x2 - x1), cx = (x1 + x2) / 2;
    const stepD = Math.abs(z2 - z1) / steps;
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const topY = yStart + (yEnd - yStart) * t;
      const sz = z1 + (z2 - z1) * t;
      const h = (topY - (yStart - 2.4));
      addBox(w, h, stepD + 0.14, cx, topY - h * 0.5, sz, mat, false, false, true);
      // Crisp pale snow/chalk nosing lip on each monumental stair riser
      addBox(w + 0.08, 0.09, 0.20, cx, topY - 0.03, sz + (z2 < z1 ? stepD * 0.45 : -stepD * 0.45), inkLightMat);
    }
    // Flanking heavy carved stone balustrades anchored into the hillside!
    const midZ = (z1 + z2) / 2, lenZ = Math.abs(z2 - z1) + 1.2;
    const wallH = (yEnd - yStart) + 3.6;
    const wallY = yEnd + 1.2 - wallH * 0.5;
    addBox(1.8, wallH, lenZ, Math.min(x1, x2) - 0.9, wallY, midZ, inkIronMat, true, false, true);
    addBox(1.8, wallH, lenZ, Math.max(x1, x2) + 0.9, wallY, midZ, inkIronMat, true, false, true);
  };

  // Terrain-Conforming Road Ribbon Mesh (smoothly hugs hills & sunken trench with zero Z-fighting!)
  const addTerrainRoadRibbon = (x1, x2, z1, z2, segX, segZ, mat, yOffset = 0.055) => {
    const w = x2 - x1, d = z2 - z1;
    const geo = new THREE.PlaneGeometry(w, d, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const cx = (x1 + x2) * 0.5, cz = (z1 + z2) * 0.5;
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + cx, wz = pos.getZ(i) + cz;
      pos.setY(i, getTerrainHeight(wx, wz) + yOffset);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.position.set(cx, 0, cz); m.receiveShadow = true;
    levelGroup.add(m);
    return m;
  };

  // Place prop flush onto sculpted terrain height (unless yOverride is explicit)
  const staticPropQueues = new Map(); // key -> Array<{ x, y, z, scale, rotY, castShadow }>
  const addProp = (key, x, yOff, z, scale = 1, rotY = 0, colR = 0, outlineT = 0.018, topY = 1.45, absoluteY = false) => {
    const y = absoluteY ? yOff : (getTerrainHeight(x, z) + yOff);
    let q = staticPropQueues.get(key);
    if (!q) { q = []; staticPropQueues.set(key, q); }
    q.push({ x, y, z, scale, rotY, castShadow: colR >= 1.6 });
    if (colR > 0) {
      state.colliders.push({ minX: x - colR, maxX: x + colR, minZ: z - colR, maxZ: z + colR, topY: y + topY, blocksLOS: colR > 1.3 });
    }
    return null;
  };

  const lampConeGeo = new THREE.ConeGeometry(2.6, 5.8, 12, 1, true);
  const lampConeMat = new THREE.MeshBasicMaterial({ color: 0xebeae4, transparent: true, opacity: 0.075, side: THREE.DoubleSide, depthWrite: false });
  const addStreetlamp = (x, yOff, z, rotY) => {
    const y = getTerrainHeight(x, z) + yOff;
    addProp('prop_streetlamp', x, y, z, 1.05, rotY, 0.3, 0.014, 6.0, true);
    const fx = Math.sin(rotY) * 1.55, fz = Math.cos(rotY) * 1.55;
    const cone = new THREE.Mesh(lampConeGeo, lampConeMat);
    cone.position.set(x + fx, y + 3.0, z + fz);
    cone.updateMatrix(); cone.matrixAutoUpdate = false;
    levelGroup.add(cone);
    state.volCones.push(cone);
  };

  // ---- LIVING-CITY ARCHITECTURAL & ATMOSPHERIC HELPERS ----
  const curbMat = new THREE.MeshToonMaterial({ color: 0x6b6860, map: DISTRESSED_INK_MAP, gradientMap: TOON_GRADIENT });
  const snowDriftMat = new THREE.MeshToonMaterial({ color: 0xe2ddd0, map: DISTRESSED_INK_MAP, gradientMap: TOON_GRADIENT });
  const cableMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const driftGeo = new THREE.SphereGeometry(1, 10, 7);
  const pennantGeo = new THREE.PlaneGeometry(0.42, 0.56);
  const pennantLightMat = new THREE.MeshBasicMaterial({ color: 0xe0dbd0, side: THREE.DoubleSide });
  const pennantDarkMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
  const pennantRedMat = new THREE.MeshBasicMaterial({ color: 0x5c5952, side: THREE.DoubleSide });

  const driftTransforms = [];
  const addSnowDrift = (x, yOff, z, rx = 1.6, ry = 0.45, rz = 1.1, rotY = 0) => {
    const y = getTerrainHeight(x, z) + yOff;
    driftTransforms.push([x, y + ry * 0.22, z, rx, ry, rz, rotY]);
  };
  const beamTransforms = [];
  const addSteelBeam = (x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => {
    beamTransforms.push([x, y, z, sx, sy, sz, rx, ry, rz]);
  };
  const rubbleTransforms = [];
  const addRubbleChunk = (x, yOff, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, absoluteY = false) => {
    const y = absoluteY ? yOff : (getTerrainHeight(x, z) + yOff);
    rubbleTransforms.push([x, y, z, sx, sy, sz, rx, ry, rz]);
  };

  const addCatenaryCable = (p1, p2, sag = 1.6, withPennants = false, accentRed = false) => {
    const pts = [];
    const segs = 12;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = p1[0] + (p2[0] - p1[0]) * t;
      const z = p1[2] + (p2[2] - p1[2]) * t;
      const y = p1[1] + (p2[1] - p1[1]) * t - Math.sin(t * Math.PI) * sag;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.035, 4, false), cableMat);
    levelGroup.add(tube);
    if (withPennants) {
      const ang = Math.atan2(p2[0] - p1[0], p2[2] - p1[2]);
      for (let i = 2; i <= segs - 2; i++) {
        const pt = pts[i];
        const mat = (accentRed && i % 3 === 0) ? pennantRedMat : (i % 2 === 0 ? pennantLightMat : pennantDarkMat);
        const flag = new THREE.Mesh(pennantGeo, mat);
        flag.position.set(pt.x, pt.y - 0.30, pt.z);
        flag.rotation.y = ang + Math.PI * 0.5;
        flag.rotation.z = (i % 2 === 0 ? 0.08 : -0.08);
        levelGroup.add(flag);
      }
    }
  };

  const steamGeo = new THREE.PlaneGeometry(1.5, 1.5);
  const sharedSteamMat = new THREE.MeshBasicMaterial({ map: TEX.steamPuff, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide });
  const addSteamManhole = (x, yOff, z, includeGrate = true, absoluteY = false) => {
    const y = absoluteY ? yOff : (getTerrainHeight(x, z) + yOff);
    if (includeGrate) addProp('prop_manhole', x, y, z, 1.0, 0, 0, 0.012, 0.1, true);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(steamGeo, sharedSteamMat);
      const phase = i / 6;
      m.position.set(x, y + 0.4 + phase * 4.5, z);
      levelGroup.add(m);
      state.steamPuffs.push({ mesh: m, ox: x, oy: y + 0.35, oz: z, phase, speed: 0.24 + (i % 3) * 0.04, maxH: 4.8 + (i % 2) * 1.4 });
    }
  };

  const emberGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xebe6d8 });
  const addBurnBarrel = (x, yOff, z) => {
    const y = getTerrainHeight(x, z) + yOff;
    addProp('prop_burn_barrel', x, y, z, 1.05, Math.random() * 6, 0.55, 0.016, 1.15, true);
    addSteamManhole(x, y + 0.9, z, false, true);
    for (let i = 0; i < 7; i++) {
      const em = new THREE.Mesh(emberGeo, emberMat);
      em.position.set(x, y + 1.1, z);
      levelGroup.add(em);
      state.embers.push({ mesh: em, ox: x, oy: y + 1.08, oz: z, phase: i / 7, speed: 0.48 + (i % 3) * 0.14, swirl: (i % 2 ? 1 : -1) * (0.25 + i * 0.04) });
    }
  };

  const addBladeSign = (x, y, z, rotY, text, accent = '#e6e4de', bg = '#12141a') => {
    const c = document.createElement('canvas'); c.width = 160; c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 160, 512);
    g.strokeStyle = accent; g.lineWidth = 10; g.strokeRect(10, 10, 140, 492);
    g.fillStyle = accent; g.font = '900 58px "Archivo", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const chars = text.split('');
    const step = 420 / Math.max(1, chars.length);
    chars.forEach((ch, idx) => g.fillText(ch, 80, 52 + step * (idx + 0.5)));
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    const grp = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.4, 1.35), [mat, mat, inkIronMat, inkIronMat, inkIronMat, inkIronMat]);
    grp.add(box);
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.9), inkIronMat); b1.position.set(0, 1.5, -0.95); grp.add(b1);
    const b2 = b1.clone(); b2.position.y = -1.5; grp.add(b2);
    grp.position.set(x, y, z); grp.rotation.y = rotY;
    levelGroup.add(grp);
  };

  // MULTI-LAYERED DETAILED NOIR BUILDING WITH DEEP FOUNDATION SKIRT (ZERO FLOATING ON SLOPES!)
  const buildDetailedNoirBuilding = (bx, bz, bw, bh, bd, baseMat, opts = {}) => {
    const by = getTerrainHeight(bx, bz);
    const skirt = 8.5; // Deep stone foundation extending below sloped hillsides!
    // 1. Deep Grounded Foundation Plinth + Raised Sidewalk Apron
    addBox(bw + 3.6, skirt + 0.35, bd + 3.6, bx, by - skirt * 0.5 + 0.12, bz, curbMat);
    // 2. Main Structural Tower Core (Collider + LOS Blocker)
    addBox(bw, bh, bd, bx, by + bh * 0.5, bz, baseMat, true, true);
    // 3. Heavy Ground-Floor Dark Masonry Plinth + Vertical Corner Stone Pilasters!
    addBox(bw + 0.26, 4.1 + skirt * 0.4, bd + 0.26, bx, by + 2.05 - skirt * 0.2, bz, inkIronMat);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      addBox(0.85, bh + 0.4, 0.85, bx + sx * (bw * 0.5 - 0.15), by + bh * 0.5, bz + sz * (bd * 0.5 - 0.15), concreteMat);
      addSnowDrift(bx + sx * (bw * 0.5 + 1.1), 0.14, bz + sz * (bd * 0.5 + 1.1), 1.5, 0.42, 1.3, sx * sz);
    });
    // 4. Protruding Horizontal Stone Floor Belt-Courses & Ledges every ~4.2m!
    for (let ly = 4.25; ly < bh - 1.2; ly += 4.2) {
      addBox(bw + 0.56, 0.36, bd + 0.56, bx, by + ly, bz, concreteMat);
      addBox(bw + 0.60, 0.11, bd + 0.60, bx, by + ly + 0.22, bz, snowDriftMat);
    }
    // 5. Stepped Heavy Overhanging Roof Cornice + Parapet Wall + Thick Snow Cap!
    addBox(bw + 1.1, 0.62, bd + 1.1, bx, by + bh - 0.15, bz, concreteMat);
    addBox(bw + 0.7, 1.05, bd + 0.7, bx, by + bh + 0.55, bz, inkIronMat);
    addBox(bw + 0.9, 0.26, bd + 0.9, bx, by + bh + 1.14, bz, snowDriftMat);

    // 6. Ground-Floor Distressed Storefronts + 3D Awnings + 3D Fire Escapes!
    const faces = opts.faces || ['N', 'S', 'E', 'W'];
    const shops = opts.shops || ['24H BODEGA', 'MIDNIGHT CAFE', 'NOIR DINER', 'NEW YEAR CLUB'];
    faces.forEach((f, fi) => {
      const shopTitle = shops[fi % shops.length];
      const accent = (fi % 2 === 0) ? '#ebe6d8' : '#dcd7c9';
      const sfMat = new THREE.MeshBasicMaterial({ map: makeStorefrontTex(shopTitle, '24H', accent) });
      const sfW = (f === 'N' || f === 'S') ? Math.min(12.5, bw - 3.6) : Math.min(12.5, bd - 3.6);
      const sfMesh = new THREE.Mesh(new THREE.PlaneGeometry(sfW, 3.6), sfMat);

      let fx = bx, fz = bz, rotY = 0, awX = bx, awZ = bz, feX = bx, feZ = bz;
      if (f === 'N') {
        fz = bz - bd * 0.5 - 0.18; sfMesh.rotation.y = Math.PI;
        awZ = bz - bd * 0.5 - 0.12; feX = bx - bw * 0.22; feZ = bz - bd * 0.5 - 0.10; rotY = 0;
      } else if (f === 'S') {
        fz = bz + bd * 0.5 + 0.18; sfMesh.rotation.y = 0;
        awZ = bz + bd * 0.5 + 0.12; feX = bx + bw * 0.22; feZ = bz + bd * 0.5 + 0.10; rotY = Math.PI;
      } else if (f === 'W') {
        fx = bx - bw * 0.5 - 0.18; sfMesh.rotation.y = -Math.PI / 2;
        awX = bx - bw * 0.5 - 0.12; feX = bx - bw * 0.5 - 0.10; feZ = bz + bd * 0.22; rotY = Math.PI / 2;
      } else {
        fx = bx + bw * 0.5 + 0.18; sfMesh.rotation.y = Math.PI / 2;
        awX = bx + bw * 0.5 + 0.12; feX = bx + bw * 0.5 + 0.10; feZ = bz - bd * 0.22; rotY = -Math.PI / 2;
      }
      sfMesh.position.set(fx, by + 2.02, fz);
      levelGroup.add(sfMesh);

      addProp('arch_awning', awX, by + 3.72, awZ, 1.15, rotY, 0, 0.014, 0.4, true);
      if (bh >= 14 && fi < 2) {
        addProp('arch_fire_escape', feX, by + 0.6, feZ, 1.0, rotY, 0, 0.012, 12, true);
      }
    });

    if (opts.blade) {
      addBladeSign(opts.blade.x, by + opts.blade.y, opts.blade.z, opts.blade.rotY, opts.blade.text, opts.blade.accent || '#e4dfd0');
    }
    if (opts.waterTower) {
      addProp('arch_water_tower', bx + opts.waterTower[0], by + bh + 1.0, bz + opts.waterTower[1], 1.15, 0.4, 0, 0.018, 10, true);
    }
    if (opts.hvac) {
      addProp('arch_rooftop_hvac', bx + opts.hvac[0], by + bh + 1.0, bz + opts.hvac[1], 1.2, opts.hvac[2] || 0, 0, 0.018, 4, true);
      addSteamManhole(bx + opts.hvac[0] + 2.2, by + bh + 4.4, bz + opts.hvac[1], false, true);
    }
    return by + bh;
  };

  // =========================================================================
  // 1. TRUE 316×316M SUBDIVIDED SCULPTED NON-FLAT TERRAIN HEIGHTFIELD!
  // =========================================================================
  const terrainGeo = new THREE.PlaneGeometry(316, 316, 128, 128);
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    tPos.setY(i, getTerrainHeight(tPos.getX(i), tPos.getZ(i)));
  }
  terrainGeo.computeVertexNormals();
  TEX.snowGround.repeat.set(34, 34);
  const terrainMesh = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({ map: TEX.snowGround, roughness: 0.90, metalness: 0.0 })
  );
  terrainMesh.receiveShadow = true;
  levelGroup.add(terrainMesh);

  // Terrain-Conforming Sloped Asphalt Boulevards (N-S climbs to Acropolis & descends to Sunken Trench; E-W climbs both ridges!)
  const asphaltNS = new THREE.MeshStandardMaterial({ map: makeInkAsphaltTex(), roughness: 0.90 });
  asphaltNS.map.repeat.set(1, 16);
  const asphaltEW = new THREE.MeshStandardMaterial({ map: makeInkAsphaltTex(), roughness: 0.90 });
  asphaltEW.map.repeat.set(1, 16);
  asphaltEW.map.rotation = Math.PI / 2;
  addTerrainRoadRibbon(-11, 11, -85, 118, 4, 48, asphaltNS, 0.06);
  addTerrainRoadRibbon(-118, 118, -11, 11, 48, 4, asphaltEW, 0.055);

  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xd8d6cf });
  const stripeTransforms = [];
  for (let i = -80; i <= 110; i += 8) {
    if (Math.abs(i) < 20) continue;
    const hN = getTerrainHeight(0, i);
    const slopeN = Math.atan2(getTerrainHeight(0, i + 1) - getTerrainHeight(0, i - 1), 2);
    stripeTransforms.push([0, hN + 0.11, i, 0.36, 3.8, -Math.PI / 2 - slopeN, 0, 0]);
  }
  for (let i = -110; i <= 110; i += 8) {
    if (Math.abs(i) < 20) continue;
    const hE = getTerrainHeight(i, 0);
    const slopeE = Math.atan2(getTerrainHeight(i + 1, 0) - getTerrainHeight(i - 1, 0), 2);
    stripeTransforms.push([i, hE + 0.11, 0, 3.8, 0.36, -Math.PI / 2, slopeE, 0]);
  }
  // Crisp NYC Zebra Crosswalks framing all 4 entrances of Central Plaza Basin (Batched into 1 GPU Draw Call!)
  for (let s = -9; s <= 9; s += 2.2) {
    [[-19.5, s, true], [19.5, s, true], [s, -19.5, false], [s, 19.5, false]].forEach(([zx, zz, horiz]) => {
      stripeTransforms.push([zx, getTerrainHeight(zx, zz) + 0.09, zz, horiz ? 3.2 : 1.05, horiz ? 1.05 : 3.2, -Math.PI / 2, 0, 0]);
    });
  }
  if (stripeTransforms.length) {
    const sIm = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), stripeMat, stripeTransforms.length);
    const sd = new THREE.Object3D();
    stripeTransforms.forEach(([x, y, z, sx, sy, rx, ry, rz], idx) => {
      sd.position.set(x, y, z); sd.rotation.set(rx, ry, rz); sd.scale.set(sx, sy, 1); sd.updateMatrix();
      sIm.setMatrixAt(idx, sd.matrix);
    });
    sIm.instanceMatrix.needsUpdate = true;
    sIm.matrixAutoUpdate = false;
    levelGroup.add(sIm);
  }

  // ---- 4 FULLY DETAILED HERO CORNER BLOCKS + 8 OUTER DISTRICT TENEMENTS (Deep Foundation Skirts!) ----
  buildDetailedNoirBuilding(-38, -36, 22, 18, 18, brickMat, {
    faces: ['E', 'S', 'W'], shops: ['MIDNIGHT COFFEE', '24H BODEGA', '3AM ARCADE'],
    blade: { x: -26.0, y: 9.0, z: -26.0, rotY: Math.PI * 0.25, text: 'CAFE', accent: '#ebe6d8' },
    waterTower: [-4.5, -3.0], hvac: [4.5, 2.5, 0.4]
  });
  buildDetailedNoirBuilding(38, -36, 22, 20, 18, bldgLightMat, {
    faces: ['W', 'S', 'E'], shops: ['NEW YEAR CLUB', 'NOIR DINER', 'IRON GYM'],
    blade: { x: 26.0, y: 9.6, z: -26.0, rotY: -Math.PI * 0.25, text: 'HOTEL', accent: '#f2f0ea' },
    waterTower: [4.0, -3.5], hvac: [-4.2, 3.0, -0.5]
  });
  buildDetailedNoirBuilding(-38, 36, 22, 16, 18, brickMat, {
    faces: ['E', 'N', 'W'], shops: ['LIQUOR · 2026', 'CLOCKWORK', 'PAWN SHOP'],
    blade: { x: -26.0, y: 8.4, z: 26.0, rotY: -Math.PI * 0.25, text: 'BAR', accent: '#dcd7c9' },
    waterTower: [-5.0, 3.5], hvac: [4.0, -3.0, 0.2]
  });
  buildDetailedNoirBuilding(38, 36, 22, 18, 18, bldgLightMat, {
    faces: ['W', 'N', 'E'], shops: ['SUBWAY DELI', '24H LAUNDRY', 'NYNM PRESS'],
    blade: { x: 26.0, y: 8.8, z: 26.0, rotY: Math.PI * 0.25, text: '24H', accent: '#ebe6d8' },
    waterTower: [4.8, 3.2], hvac: [-4.0, -2.8, 0.7]
  });

  // Outer Expanded District Ruined Tenements framing the 280×280m hillsides & avenues!
  buildDetailedNoirBuilding(-78, -34, 20, 22, 18, bldgDarkMat, { faces: ['S', 'E'], shops: ['CATACOMB INN', 'INK BINDERY'], waterTower: [-3, -2] });
  buildDetailedNoirBuilding(-84, 34, 20, 19, 18, brickMat, { faces: ['N', 'E'], shops: ['3AM LAUNDROMAT', 'NOIR MOTEL'], hvac: [3, -2, 0.3] });
  buildDetailedNoirBuilding(80, -36, 22, 24, 18, bldgDarkMat, { faces: ['S', 'W'], shops: ['FOUNDRY 09', 'IRON PRESS'], waterTower: [4, -3] });
  buildDetailedNoirBuilding(82, 36, 20, 21, 18, brickMat, { faces: ['N', 'W'], shops: ['BEAR WAREHOUSE', 'OLD GARAGE'], hvac: [-3, 2, -0.4] });
  buildDetailedNoirBuilding(-40, -76, 22, 26, 20, bldgDarkMat, { faces: ['E', 'S'], shops: ['VOID CHAPEL', 'ASH ARCHIVE'], waterTower: [-4, 2] });
  buildDetailedNoirBuilding(40, -76, 22, 28, 20, bldgLightMat, { faces: ['W', 'S'], shops: ['BELL TOWER', 'DEAD EXCHANGE'], hvac: [4, 2, 0.2] });
  buildDetailedNoirBuilding(-38, 80, 22, 20, 20, bldgDarkMat, { faces: ['E', 'N'], shops: ['SUBWAY NORTH', 'RED TICKER'] });
  buildDetailedNoirBuilding(38, 80, 22, 22, 20, brickMat, { faces: ['W', 'N'], shops: ['DUMP STATION', 'LAST TRAIN'] });

  // =========================================================================
  // 4 MONUMENTAL SCULPTED GOTHIC RUIN ARCHWAYS (Sculta-3D!) + SOLID PIER COLLIDERS!
  // =========================================================================
  const addGothicArch = (ax, az, scale, rotY) => {
    const ay = getTerrainHeight(ax, az);
    addProp('arch_gothic_ruin', ax, ay - 0.4, az, scale, rotY, 0, 0.022, 14, true);
    // Solid colliders for LEFT & RIGHT stone piers (center walkway stays 100% open & walkable!)
    const off = 6.2 * scale, pw = 2.6 * scale, pd = 2.6 * scale;
    const c = Math.cos(rotY), s = Math.sin(rotY);
    [-off, off].forEach((lx) => {
      const px = ax + lx * c, pz = az - lx * s;
      state.colliders.push({ minX: px - pw, maxX: px + pw, minZ: pz - pd, maxZ: pz + pd, topY: ay + 14 * scale, blocksLOS: true });
    });
  };
  addGothicArch(0, -56, 1.35, 0);             // Grand North Acropolis Ascent Arch!
  addGothicArch(-54, 0, 1.15, Math.PI / 2);   // West Hillside Alleys Arch!
  addGothicArch( 54, 0, 1.15, Math.PI / 2);   // East Industrial Ridge Arch!
  addGothicArch(0,  48, 1.20, 0);             // South Sunken Subway Trench Arch!

  // =========================================================================
  // DISTRICT 1 (CENTER): MIDNIGHT PLAZA BASIN (X: -28..+28, Z: -28..+28)
  // =========================================================================
  const bbNYNM = new THREE.Mesh(new THREE.PlaneGeometry(14, 6.4), makeComicBillboardMat(['NEW YEAR,', 'NEW ME.'], 102));
  bbNYNM.position.set(-29, 23.0, -25); bbNYNM.rotation.y = Math.PI * 0.22; levelGroup.add(bbNYNM);
  const bbTicker = new THREE.Mesh(new THREE.PlaneGeometry(14, 6.4), makeComicBillboardMat(['$NYNM'], 150));
  bbTicker.position.set(29, 24.8, -25); bbTicker.rotation.y = -Math.PI * 0.22; levelGroup.add(bbTicker);

  // Clean Center Plaza Stone Island + Corner Bollards (no weird floating blocks!)
  addBox(8.8, 0.35, 8.8, 0, 0.175, 0, concreteMat, true, false);
  addBox(5.4, 0.35, 5.4, 0, 0.525, 0, inkLightMat, true, false);
  [[-3.9, -3.9], [3.9, -3.9], [-3.9, 3.9], [3.9, 3.9]].forEach(([px, pz]) => {
    addBox(0.55, 1.15, 0.55, px, 0.75, pz, inkIronMat, true, false);
    addBox(0.65, 0.16, 0.65, px, 1.38, pz, snowDriftMat);
  });
  addSnowDrift(-5.5, 0, 3.4, 1.5, 0.44, 1.0, 0.4);
  addSnowDrift(5.6, 0, -2.8, 1.6, 0.42, 1.1, -0.3);

  // Overhead Avenue Gantry Arch spanning North Boulevard Entrance
  const gY = getTerrainHeight(0, -26);
  addBox(0.75, 10.6, 0.75, -15, gY + 5.1, -26, inkIronMat, true, false);
  addBox(0.75, 10.6, 0.75,  15, gY + 5.1, -26, inkIronMat, true, false);
  addBox(31.2, 0.65, 0.75, 0, gY + 9.9, -26, inkIronMat);
  const plazaSign = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 2.8), makeComicBillboardMat(['$NYNM // RED ABYSS NORTH'], 48));
  plazaSign.position.set(0, gY + 9.9, -25.55); levelGroup.add(plazaSign);

  // 4 Intersection Traffic Light Gantries + Sidewalk Furniture grounded to terrain
  addProp('prop_traffic_gantry', -13.5, 0, -18.5, 1.15, 0, 0.4, 0.016, 7.5);
  addProp('prop_traffic_gantry',  13.5, 0,  18.5, 1.15, Math.PI, 0.4, 0.016, 7.5);
  addProp('prop_traffic_gantry', -18.5, 0,  13.5, 1.15, Math.PI / 2, 0.4, 0.016, 7.5);
  addProp('prop_traffic_gantry',  18.5, 0, -13.5, 1.15, -Math.PI / 2, 0.4, 0.016, 7.5);
  addProp('prop_bus_shelter', -22.2, 0.05, -6, 1.15, -Math.PI / 2, 1.5, 0.016, 3.1);
  addProp('prop_bus_shelter',  22.2, 0.05,  6, 1.15,  Math.PI / 2, 1.5, 0.016, 3.1);
  addProp('prop_phone_booth', -21.8, 0.05, 11.5, 1.15, -Math.PI / 2, 0.7, 0.016, 2.8);
  addProp('prop_phone_booth',  21.8, 0.05, -11.5, 1.15, Math.PI / 2, 0.7, 0.016, 2.8);
  addProp('prop_newsbox_cluster', -21.0, 0.05, -12.5, 1.15, -Math.PI / 2, 0.8, 0.014, 1.3);
  addProp('prop_newsbox_cluster',  21.0, 0.05,  12.5, 1.15,  Math.PI / 2, 0.8, 0.014, 1.3);
  addProp('ph_hydrant', -16.5, 0, -16.5, 1.35, 0, 0.4, 0.014, 0.9);
  addProp('ph_hydrant',  16.5, 0,  16.5, 1.35, 0, 0.4, 0.014, 0.9);

  // Bare Winter Street Trees lining Plaza & Sloped Boulevards
  [[-20.5, -20.5, 0.4], [20.5, -20.5, 1.8], [-20.5, 20.5, 2.9], [20.5, 20.5, 4.1],
   [-16.5, -42, 0.9], [16.5, -42, 2.2], [-16.5, -70, 1.5], [16.5, -70, 4.4],
   [-15.5, 34, 3.5], [15.5, 34, 5.1], [-44, 15, 1.2], [44, -15, 2.8]].forEach(([tx, tz, ry]) => {
    addProp('prop_winter_tree', tx, 0, tz, 1.18, ry, 0.55, 0.015, 5.5);
  });

  addSteamManhole(-6.5, 0.04, -9.5);
  addSteamManhole(7.5, 0.04, 8.5);
  addSteamManhole(-9.5, 0.04, 16.5);
  addSteamManhole(8.5, 0.04, -21.0);
  addBurnBarrel(-17.8, 0, 2.5);

  addCatenaryCable([-26, 10.5, -24], [26, 10.5, -24], 1.8, true, true);
  addCatenaryCable([-26, 10.2,  24], [26, 10.2,  24], 1.8, true, false);
  addCatenaryCable([-26, 11.0, -18], [-26, 11.0, 18], 1.5, true, false);
  addCatenaryCable([ 26, 11.0, -18], [ 26, 11.0, 18], 1.5, true, false);

  [[-16, -14, Math.PI * 0.25], [16, -14, -Math.PI * 0.25], [-16, 16, Math.PI * 0.75], [16, 16, -Math.PI * 0.75]].forEach(([lx, lz, ry]) => {
    addStreetlamp(lx, 0, lz, ry);
  });
  [[-12, -8, 0.25], [13, -10, -0.32], [-14, 12, -0.18], [12, 14, 0.42], [-6.2, -23.5, 1.38]].forEach(([cx, cz, ry]) => {
    addProp('prop_sedan', cx, 0, cz, 1.08, ry, 1.8, 0.022, 1.55);
    addSnowDrift(cx + 1.5, 0, cz + 1.1, 1.4, 0.36, 0.9, ry);
  });
  addProp('ph_barrier', -8, 0, 8, 1.15, 0.3, 1.05, 0.018, 0.95);
  addProp('ph_barrier', 8, 0, -4, 1.15, -0.4, 1.05, 0.018, 0.95);

  // =========================================================================
  // DISTRICT 2 (WEST HILLSIDE): CATACOMB ALLEYS & LIQUIDATOR COURTYARD (X: -34..-126)
  // Smooth organic hillside ascent up to Y = +5.2m — ZERO random box-ramps!
  // =========================================================================
  addBurnBarrel(-64, 0, 8);
  addBurnBarrel(-92, 0, -6);
  addBurnBarrel(-108, 0, 10);
  addSteamManhole(-72, 0.04, -4);
  addSteamManhole(-98, 0.04, 4);
  addProp('prop_phone_booth', -62, 0, -16, 1.15, 0, 0.7, 0.016, 2.8);
  addProp('prop_sedan', -76, 0, -8, 1.08, 0.65, 1.8, 0.022, 1.55);
  addProp('prop_sedan', -104, 0, 14, 1.08, -0.45, 1.8, 0.022, 1.55);
  addProp('prop_winter_tree', -84, 0, 18, 1.2, 2.4, 0.55, 0.015, 5.5);
  addProp('prop_winter_tree', -112, 0, -14, 1.25, 0.7, 0.55, 0.015, 5.5);

  [[-66, -14], [-86, 12], [-108, -16]].forEach(([dx, dz]) => {
    addProp('ph_crate', dx, 0, dz, 1.6, 0.2, 1.0, 0.018, 1.2);
    addProp('ph_trashcan', dx + 2.2, 0, dz + 1.2, 1.45, 0, 0.5, 0.015, 1.1);
    addProp('ph_trashbag', dx + 1.4, 0, dz + 2.1, 1.3, 0.6, 0.4, 0.014, 0.7);
    addSnowDrift(dx - 1.0, 0, dz + 1.5, 1.5, 0.42, 1.1, 0.5);
  });
  addStreetlamp(-66, 0, 12, 0);
  addStreetlamp(-96, 0, -14, Math.PI);
  addStreetlamp(-116, 0, 6, Math.PI / 2);
  const westSign = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 3.6), makeComicBillboardMat(['WEST HILLSIDE', 'LIQUIDATOR COURTYARD'], 62, '#ebe6d8', '#ebe6d8', '#000000'));
  westSign.position.set(-128, getTerrainHeight(-126, 0) + 7.5, 0); westSign.rotation.y = Math.PI / 2; levelGroup.add(westSign);

  spawnAnchor('ANCHOR I // 3:00 AM', -96, getTerrainHeight(-96, -2), -2);

  // =========================================================================
  // DISTRICT 3 (EAST RIDGE): INDUSTRIAL IRON YARD & FUD-GOLEM SANCTUM (X: +34..+126)
  // Sweeping hillside ascent up to Y = +5.8m — ZERO awkward floating parking slabs!
  // =========================================================================
  [[68, -14], [82, -14], [68, -24], [82, -24], [102, 14], [112, 14]].forEach(([gx, gz]) => {
    addProp('prop_gym_rack', gx, 0, gz, 1.35, 0, 1.25, 0.018, 2.2);
  });
  addBurnBarrel(66, 0, 6);
  addBurnBarrel(98, 0, -8);
  addBurnBarrel(112, 0, 4);
  addSteamManhole(78, 0.04, 2);
  addSteamManhole(104, 0.04, -12);
  addProp('prop_bus_shelter', 64, 0, 16, 1.15, Math.PI, 1.5, 0.016, 3.1);
  addProp('prop_sedan', 92, 0, 14, 1.08, 0.35, 1.8, 0.022, 1.55);
  addProp('prop_sedan', 110, 0, -18, 1.08, -0.8, 1.8, 0.022, 1.55);
  addProp('prop_winter_tree', 64, 0, -24, 1.15, 0.5, 0.55, 0.015, 5.5);
  addProp('prop_winter_tree', 106, 0, -22, 1.25, 2.1, 0.55, 0.015, 5.5);
  addProp('ph_barrier', 66, 0, -2, 1.2, 0.25, 1.05, 0.018, 0.95);
  addProp('ph_barrier', 88, 0, 6, 1.2, -0.35, 1.05, 0.018, 0.95);
  addProp('ph_crate', 76, 0, -6, 1.55, -0.3, 0.95, 0.018, 1.15);
  addStreetlamp(68, 0, 0, Math.PI);
  addStreetlamp(98, 0, 12, -Math.PI / 2);
  addStreetlamp(116, 0, -8, -Math.PI / 2);
  const eastSign = new THREE.Mesh(new THREE.PlaneGeometry(11.0, 3.6), makeComicBillboardMat(['EAST RIDGE', 'FUD-GOLEM FOUNDRY'], 64, '#ebe6d8', '#000000'));
  eastSign.position.set(128, getTerrainHeight(126, -8) + 7.5, -8); eastSign.rotation.y = -Math.PI / 2; levelGroup.add(eastSign);

  spawnAnchor('ANCHOR II // MONDAY', 102, getTerrainHeight(102, -4), -4);

  // =========================================================================
  // DISTRICT 4 (SOUTH TRENCH): SUNKEN RED CANDLE SUBWAY BASIN (Z: +34..+126, Y -> -4.2m!)
  // =========================================================================
  const subY1 = getTerrainHeight(-14, 86), subY2 = getTerrainHeight(14, 86);
  addProp('prop_subway_car', -15, subY1, 86, 1.08, Math.PI / 2, 0, 0.024, 3.6, true);
  state.colliders.push({ minX: -24, maxX: -6, minZ: 83.5, maxZ: 88.5, topY: subY1 + 3.8, blocksLOS: true });
  addProp('prop_subway_car', 15, subY2, 86, 1.08, Math.PI / 2, 0, 0.024, 3.6, true);
  state.colliders.push({ minX: 6, maxX: 24, minZ: 83.5, maxZ: 88.5, topY: subY2 + 3.8, blocksLOS: true });
  addProp('prop_subway_car', 0, getTerrainHeight(0, 108), 108, 1.08, 0.12, 0, 0.024, 3.6, true);
  state.colliders.push({ minX: -3, maxX: 3, minZ: 99, maxZ: 117, topY: getTerrainHeight(0, 108) + 3.8, blocksLOS: true });

  addBurnBarrel(-11, 0, 62);
  addBurnBarrel(11, 0, 62);
  addBurnBarrel(-14, 0, 100);
  addBurnBarrel(14, 0, 100);
  addSteamManhole(-5, 0.04, 72);
  addSteamManhole(5, 0.04, 72);
  addSteamManhole(0, 0.04, 94);
  addProp('prop_bus_shelter', -18, 0, 42, 1.15, -Math.PI / 2, 1.5, 0.016, 3.1);
  addProp('prop_newsbox_cluster', 17, 0, 42, 1.15, Math.PI / 2, 0.8, 0.014, 1.3);
  addProp('prop_winter_tree', -22, 0, 74, 1.2, 1.4, 0.55, 0.015, 5.5);
  addProp('prop_winter_tree',  22, 0, 74, 1.2, 3.8, 0.55, 0.015, 5.5);
  addProp('ph_bench', -16, 0, 64, 1.35, 0, 0.9, 0.016, 0.9);
  addProp('ph_bench',  16, 0, 64, 1.35, 0, 0.9, 0.016, 0.9);
  addProp('ph_barrel', -7, 0, 76, 1.4, 0, 0.55, 0.018, 1.2);
  addProp('ph_barrel',  7, 0, 76, 1.4, 0, 0.55, 0.018, 1.2);
  addStreetlamp(-18, 0, 56, Math.PI / 2);
  addStreetlamp( 18, 0, 56, -Math.PI / 2);
  addStreetlamp(-18, 0, 96, Math.PI / 2);
  addStreetlamp( 18, 0, 96, -Math.PI / 2);
  const southSign = new THREE.Mesh(new THREE.PlaneGeometry(12, 3.8), makeComicBillboardMat(['SUNKEN RED CANDLE', 'SUBWAY TRENCH · -99.4%'], 62, '#ebe6d8', '#ebe6d8', '#000000'));
  southSign.position.set(0, getTerrainHeight(0, 126) + 7.5, 128); southSign.rotation.y = Math.PI; levelGroup.add(southSign);

  spawnAnchor('ANCHOR III // -99.4%', 0, getTerrainHeight(0, 74), 74);

  // =========================================================================
  // DISTRICT 5 (NORTH ACROPOLIS): RED ABYSS CITADEL & GATE OF 2027 (Z: -84..-134, Y = +10.5m!)
  // =========================================================================
  // Monumental Solid Carved Stone Grand Staircase aligned seamlessly to exact terrain heights!
  addSolidStaircase(-16, 16, -83, -96, getTerrainHeight(0, -83), getTerrainHeight(0, -96), 16, concreteMat);
  addBurnBarrel(-18.5, 0, -82);
  addBurnBarrel( 18.5, 0, -82);
  addBurnBarrel(-22.0, 0, -100);
  addBurnBarrel( 22.0, 0, -100);

  // Monumental 3D Golden 2027 Triumphal Arch crowning the +10.5m Acropolis + Solid Pillar Colliders!
  const acropY = getTerrainHeight(0, -124);
  const arch = cloneStylized3D('prop_arch2027', 0.025);
  arch.position.set(0, acropY, -124); arch.rotation.y = Math.PI;
  levelGroup.add(arch);
  state.colliders.push({ minX: -9.5, maxX: -4.8, minZ: -126.5, maxZ: -121.5, topY: acropY + 14, blocksLOS: true });
  state.colliders.push({ minX:  4.8, maxX:  9.5, minZ: -126.5, maxZ: -121.5, topY: acropY + 14, blocksLOS: true });
  // Floating Golden Objective Marker over Gate 2027 (visible once Bobo is defeated!)
  const gateSpr = makeQuestSprite('gate');
  gateSpr.position.set(0, acropY + 11.5, -124);
  gateSpr.visible = false;
  levelGroup.add(gateSpr);
  state.gateMarker = { spr: gateSpr, baseY: acropY + 11.5, x: 0, z: -124 };

  const beamCore = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 5.8, 160, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xf7f1dd, transparent: true, opacity: 0.68, side: THREE.DoubleSide, depthWrite: false, fog: false })
  );
  beamCore.position.set(0, acropY + 75, -142); levelGroup.add(beamCore);
  const beamOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(4.2, 13.5, 165, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xebd7a6, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, fog: false })
  );
  beamOuter.position.set(0, acropY + 75, -142); levelGroup.add(beamOuter);

  // Acropolis Ruined Monolith Pillars framing Bobo's Arena ("Красная Бездна")
  [[-26, -102], [26, -102], [-28, -118], [28, -118]].forEach(([px, pz]) => {
    const py = getTerrainHeight(px, pz);
    addBox(2.4, 14, 2.4, px, py + 5.5, pz, concreteMat, true, true, true);
    addBox(3.0, 0.8, 3.0, px, py + 12.6, pz, inkIronMat);
  });
  addProp('ph_bench', -20, 0, -104, 1.4, Math.PI / 2, 0.9, 0.016, 0.9);
  addProp('ph_bench',  20, 0, -104, 1.4, -Math.PI / 2, 0.9, 0.016, 0.9);
  addProp('prop_winter_tree', -28, 0, -96, 1.25, 0.6, 0.55, 0.015, 5.5);
  addProp('prop_winter_tree',  28, 0, -96, 1.25, 2.5, 0.55, 0.015, 5.5);
  addSteamManhole(-14, 0.05, -108);
  addSteamManhole( 14, 0.05, -108);
  addStreetlamp(-22, 0, -98, Math.PI / 2);
  addStreetlamp( 22, 0, -98, -Math.PI / 2);

  // =========================================================================
  // COLLAPSED ELEVATED HIGHWAY OVERPASSES, EXPOSED STEEL SKELETONS & RUBBLE!
  // =========================================================================
  const buildRuinedOverpass = (cx, hAboveGround, cz, spanLen, rotY = 0) => {
    const cy = getTerrainHeight(cx, cz) + hAboveGround;
    const grp = new THREE.Group();
    grp.position.set(cx, cy, cz); grp.rotation.y = rotY;
    const halfA = new THREE.Mesh(UNIT_BOX, concreteMat);
    halfA.scale.set(spanLen * 0.44, 0.9, 4.6); halfA.position.set(-spanLen * 0.28, 0, 0); halfA.castShadow = true; halfA.receiveShadow = true;
    grp.add(halfA);
    const halfB = new THREE.Mesh(UNIT_BOX, concreteMat);
    halfB.scale.set(spanLen * 0.36, 0.85, 4.4); halfB.position.set(spanLen * 0.31, -0.35, 0); halfB.rotation.z = 0.14; halfB.castShadow = true;
    grp.add(halfB);
    [-2.05, 2.05].forEach((oz) => {
      const rail = new THREE.Mesh(UNIT_BOX, inkIronMat);
      rail.scale.set(spanLen * 0.44, 1.1, 0.28); rail.position.set(-spanLen * 0.28, 0.9, oz);
      grp.add(rail);
    });
    for (let b = 0; b < 5; b++) {
      const g = new THREE.Mesh(UNIT_BOX, inkIronMat);
      g.scale.set(spanLen * 0.34, 0.22, 0.22);
      g.position.set(-spanLen * 0.04 + (b % 2) * 1.4, -0.25 - (b % 3) * 0.15, -1.6 + b * 0.8);
      g.rotation.z = (b % 2 ? -0.18 : 0.12);
      grp.add(g);
    }
    [-spanLen * 0.46, spanLen * 0.46].forEach((px) => {
      const pierH = hAboveGround + 12;
      const pier = new THREE.Mesh(UNIT_BOX, concreteMat);
      pier.scale.set(1.6, pierH, 4.2); pier.position.set(px, -pierH * 0.5, 0); pier.castShadow = true; pier.receiveShadow = true;
      grp.add(pier);
      // Solid collider for concrete highway support pier!
      const cR = Math.cos(rotY), sR = Math.sin(rotY);
      const wx = cx + px * cR, wz = cz - px * sR;
      const hw = Math.abs(cR) > 0.5 ? 1.1 : 2.3;
      const hd = Math.abs(cR) > 0.5 ? 2.3 : 1.1;
      state.colliders.push({ minX: wx - hw, maxX: wx + hw, minZ: wz - hd, maxZ: wz + hd, topY: cy + 1.0, blocksLOS: true });
    });
    levelGroup.add(grp);
  };

  buildRuinedOverpass(0, 14.5, 64, 42, 0);           // Broken Highway Overpass towering over Sunken South Trench!
  buildRuinedOverpass(-74, 14.2, 0, 36, Math.PI/2);  // West Hillside collapsed viaduct (clear of Catacomb Inn!)
  buildRuinedOverpass( 74, 14.2, 0, 36, Math.PI/2);  // East Industrial Ridge collapsed viaduct (clear of Foundry 09!)

  // Exposed Skeletal Steel Skyscraper Girders atop Hero Corner Buildings (grounded to building roof heights!)
  [[-38, 18, -36], [38, 20, -36], [-38, 16, 36], [38, 18, 36]].forEach(([rx, bh, rz], idx) => {
    const ry = getTerrainHeight(rx, rz) + bh + 1.0;
    for (let c = 0; c < 4; c++) {
      const ox = (c % 2 === 0 ? -6.5 : 6.5), oz = (c < 2 ? -5.5 : 5.5);
      const colH = 10 + ((idx + c) % 3) * 5.5;
      addSteelBeam(rx + ox, ry + colH * 0.5, rz + oz, 0.48, colH, 0.48, 0, 0, (c % 2 ? 0.03 : -0.025));
    }
    addSteelBeam(rx, ry + 5.5, rz - 5.5, 13.5, 0.36, 0.36, 0, 0, 0.04);
    addSteelBeam(rx, ry + 9.2, rz + 5.5, 13.5, 0.36, 0.36, 0, 0, -0.09);
    addRubbleChunk(rx + (idx % 2 ? 2.5 : -2.5), ry + 1.8, rz, 6.4, 3.2, 1.1, 0.25, idx * 0.5, -0.22, true);
  });

  // Scattered broken concrete slabs & fallen street rubble along ruined edges (GPU Instanced + Solid Colliders!)
  [[-26, 0.45, -18, 2.6, 0.9, 1.8], [26, 0.5, -18, 2.2, 1.0, 2.1], [-28, 0.55, 16, 3.1, 1.1, 1.7],
   [28, 0.45, 18, 2.4, 0.9, 2.2], [-64, 0.5, -24, 3.4, 1.2, 2.4], [64, 0.5, 24, 2.9, 1.0, 2.0],
   [-16, 0.45, 42, 2.8, 0.9, 1.6], [16, 0.5, 42, 2.5, 1.0, 1.8], [-18, 0.5, -68, 3.0, 1.0, 2.0],
   [18, 0.5, -68, 2.6, 0.9, 1.9], [-92, 0.5, 22, 3.2, 1.1, 2.0], [96, 0.5, -22, 3.0, 1.1, 2.0]].forEach(([x, yOff, z, sx, sy, sz], i) => {
    addRubbleChunk(x, yOff, z, sx, sy, sz, (i % 3) * 0.12, i * 0.7, ((i + 1) % 3) * -0.14);
    const ry = getTerrainHeight(x, z);
    state.colliders.push({ minX: x - sx * 0.45, maxX: x + sx * 0.45, minZ: z - sz * 0.45, maxZ: z + sz * 0.45, topY: ry + yOff + sy * 0.5, blocksLOS: false });
    addSteelBeam(x, ry + yOff + 0.65, z, 2.8, 0.14, 0.14, 0.25, i * 0.9, 0.42);
  });

  // Towering Abandoned Industrial Crane & Giant Smokestacks looming over the enlarged valley
  const craneY = getTerrainHeight(112, -56);
  addSteelBeam(112, craneY + 26, -56, 2.6, 54, 2.6, 0, 0, 0.02);
  addSteelBeam(96, craneY + 50, -56, 40, 1.8, 1.8, 0, 0, -0.06);
  addSteelBeam(78, craneY + 37, -56, 0.20, 26, 0.20);
  addBox(4.8, 66, 4.8, -112, 28, 96, bldgDarkMat);
  addBox(4.8, 58, 4.8, -96, 24, 104, bldgDarkMat);

  // =========================================================================
  // 360° COLOSSAL RUINED MONOLITH SKYLINE (Radius 162–214m, Up to 138m Tall!)
  // =========================================================================
  const voidAbyssMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  for (let i = 0; i < 48; i++) {
    const ang = (Math.PI * 2 * i) / 48;
    const rad = 162 + (i % 4) * 18;
    const bx = Math.cos(ang) * rad, bz = Math.sin(ang) * rad;
    if (bz < -130 && Math.abs(bx) < 22) continue;
    const bw = 18 + (i % 3) * 7;
    const bh = 58 + ((i * 29) % 80);
    const mat = i % 2 === 0 ? bldgDarkMat : bldgLightMat;
    const tiltZ = (i % 3 === 0) ? ((i % 2 === 0 ? 1 : -1) * (0.026 + (i % 4) * 0.008)) : 0;
    const tiltX = (i % 3 === 0) ? (i % 5 === 0 ? 0.020 : -0.018) : 0;
    addBox(bw, bh, bw, bx, bh * 0.5 - 6, bz, mat, false, false, false, tiltX, 0, tiltZ);
    addBox(bw + 1.0, 0.9, bw + 1.0, bx, bh - 5.8, bz, concreteMat);
    if (i % 2 === 0) {
      const sh = 10 + (i % 4) * 6;
      addBox(bw * 0.58, sh, bw * 0.58, bx + (i % 3 - 1) * 2, bh - 6 + sh * 0.5, bz, mat);
      addSteelBeam(bx - bw * 0.22, bh + sh, bz, 0.6, 16 + (i % 4) * 4, 0.6, 0, 0, 0.04);
    } else if (i % 3 === 1) {
      addProp('arch_water_tower', bx, bh - 5.4, bz, 1.35, i, 0, 0.012, 8, true);
    }
    if (i % 2 === 1) {
      const midA = ang + (Math.PI / 48);
      const vx = Math.cos(midA) * (rad + 10), vz = Math.sin(midA) * (rad + 10);
      if (!(vz < -130 && Math.abs(vx) < 24)) {
        addBox(14, 58, 4, vx, 24, vz, voidAbyssMat, false, false, false, 0, -midA, 0);
      }
    }
  }

  // Flush ALL InstancedMesh Batches (Drifts, Steel Beams & Rubble = ONLY 3 GPU Draw Calls!)
  const dummy = new THREE.Object3D();
  if (driftTransforms.length) {
    const im = new THREE.InstancedMesh(driftGeo, snowDriftMat, driftTransforms.length);
    im.receiveShadow = true; im.castShadow = false;
    driftTransforms.forEach(([x, y, z, sx, sy, sz, ry], idx) => {
      dummy.position.set(x, y, z); dummy.rotation.set(0, ry, 0); dummy.scale.set(sx, sy, sz); dummy.updateMatrix();
      im.setMatrixAt(idx, dummy.matrix);
    });
    im.instanceMatrix.needsUpdate = true; levelGroup.add(im);
  }
  if (beamTransforms.length) {
    const im = new THREE.InstancedMesh(UNIT_BOX, inkIronMat, beamTransforms.length);
    im.castShadow = false; im.receiveShadow = true;
    beamTransforms.forEach(([x, y, z, sx, sy, sz, rx, ry, rz], idx) => {
      dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.set(sx, sy, sz); dummy.updateMatrix();
      im.setMatrixAt(idx, dummy.matrix);
    });
    im.instanceMatrix.needsUpdate = true; levelGroup.add(im);
  }
  if (rubbleTransforms.length) {
    const im = new THREE.InstancedMesh(UNIT_BOX, concreteMat, rubbleTransforms.length);
    im.castShadow = false; im.receiveShadow = true;
    rubbleTransforms.forEach(([x, y, z, sx, sy, sz, rx, ry, rz], idx) => {
      dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.set(sx, sy, sz); dummy.updateMatrix();
      im.setMatrixAt(idx, dummy.matrix);
    });
    im.instanceMatrix.needsUpdate = true; levelGroup.add(im);
  }

  // =========================================================================
  // PSYCHOLOGICAL & COSMIC HORROR ENVIRONMENTAL ABNORMALITIES (Subtle, Restrained!)
  // =========================================================================
  const stainSpots = [
    [-26.8, 2.8, -28, Math.PI / 2, 3.6], [26.8, 3.2, -29, -Math.PI / 2, 4.0],
    [-12, 0.08, 6, 'floor', 4.4], [14, 0.08, -18, 'floor', 3.8],
    [-82, 0.08, 4, 'floor', 5.0], [84, 0.08, -6, 'floor', 4.8], [0, 0.08, -106, 'floor', 6.2]
  ];
  stainSpots.forEach(([sx, sy, sz, rot, size], idx) => {
    const sm = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({ map: makeLivingInkStainTex(idx + 3), transparent: true, opacity: 0.88, depthWrite: false })
    );
    const ty = getTerrainHeight(sx, sz);
    sm.position.set(sx, ty + sy, sz);
    if (rot === 'floor') { sm.rotation.x = -Math.PI / 2; sm.rotation.z = idx * 1.1; }
    else sm.rotation.y = rot;
    levelGroup.add(sm);
  });

  // Hidden Scratched Wall Illustrations (Standard lit material -> revealed by Flashlight!)
  const hiddenMurals = [
    [-26.75, 2.8, 28.0, Math.PI / 2, 0],
    [ 26.75, 2.8, 28.0, -Math.PI / 2, 1],
    [-74.0,  2.6, 24.85, 0, 2],
    [ 69.0,  2.6, -26.75, 0, 1]
  ];
  hiddenMurals.forEach(([mx, my, mz, ry, v]) => {
    const hm = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 4.6),
      new THREE.MeshStandardMaterial({ map: makeHiddenInkMuralTex(v), transparent: true, roughness: 0.98, metalness: 0.0, depthWrite: false })
    );
    hm.position.set(mx, getTerrainHeight(mx, mz) + my, mz); hm.rotation.y = ry;
    levelGroup.add(hm);
  });

  // Distant Motionless "Watchers" perched on high ledges & roofs
  const watcherMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const watcherSpots = [
    [-29, getTerrainHeight(-38, -36) + 19.2, -28.0],
    [ 29, getTerrainHeight( 38, -36) + 21.2, -28.0],
    [-78, getTerrainHeight(-78, -34) + 23.2, -26.0],
    [ 80, getTerrainHeight( 80, -36) + 25.2, -28.0]
  ];
  watcherSpots.forEach(([wx, wy, wz]) => {
    const wg = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.44, 2.75, 7), watcherMat);
    body.position.y = 1.38; wg.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), watcherMat);
    head.scale.set(0.85, 1.35, 0.85); head.position.y = 2.98; wg.add(head);
    wg.position.set(wx, wy, wz);
    levelGroup.add(wg);
    state.watchers.push({ grp: wg, x: wx, y: wy, z: wz, seenCount: 0, vanished: false });
  });

  // Solid Perimeter Ruined Concrete Boundary Walls enclosing the 280×280m sculpted city
  addBox(276, 16, 3.0, 0, 2.5, 136, concreteMat, true, true);
  addBox(276, 24, 3.0, 0, 12.0, -136, concreteMat, true, true);
  addBox(3.0, 20, 276, -136, 6.0, 0, concreteMat, true, true);
  addBox(3.0, 20, 276,  136, 6.0, 0, concreteMat, true, true);

  // Flush ALL Static addBox GPU InstancedMesh Batches (Collapses ~400 draw calls -> ~10 draw calls, ZERO visual loss!)
  const boxDummy = new THREE.Object3D();
  boxBatchMap.forEach(({ mat, casts, items }) => {
    const im = new THREE.InstancedMesh(UNIT_BOX, mat, items.length);
    im.receiveShadow = true;
    im.castShadow = casts;
    for (let i = 0; i < items.length; i++) {
      const [x, y, z, w, h, d, rx, ry, rz] = items[i];
      boxDummy.position.set(x, y, z);
      boxDummy.rotation.set(rx, ry, rz);
      boxDummy.scale.set(w, h, d);
      boxDummy.updateMatrix();
      im.setMatrixAt(i, boxDummy.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
    im.frustumCulled = false;
    im.matrixAutoUpdate = false;
    levelGroup.add(im);
  });

  // Flush ALL Static City Props into Merged InstancedMeshes (~5,000+ draw calls -> ~22 draw calls TOTAL!)
  const _propDummy = new THREE.Object3D();
  staticPropQueues.forEach((items, key) => {
    if (!items.length || !MODELS[key]) return;
    const parts = getMergedStaticPropParts(key);
    const anyShadow = items.some((it) => it.castShadow);
    for (let pi = 0; pi < parts.length; pi++) {
      const part = parts[pi];
      const im = new THREE.InstancedMesh(part.geo, part.mat, items.length);
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        _propDummy.position.set(it.x, it.y, it.z);
        _propDummy.rotation.set(0, it.rotY, 0);
        _propDummy.scale.setScalar(it.scale);
        _propDummy.updateMatrix();
        im.setMatrixAt(i, _propDummy.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = anyShadow;
      im.receiveShadow = true;
      im.frustumCulled = false; // Spans valley cleanly
      im.matrixAutoUpdate = false;
      im.updateMatrix();
      levelGroup.add(im);
    }
  });

  // Freeze Static World Matrices (Zero redundant matrixWorld math for terrain/architecture!)
  terrainMesh.updateMatrix(); terrainMesh.matrixAutoUpdate = false;

  // Build Spatial Hash Grid (16m cells) & dedicated LOS Collider List (20x faster collision & raycasts!)
  const rebuildColliderGrid = () => {
    state.colliderGrid.clear();
    state.losColliders = [];
    for (let i = 0; i < state.colliders.length; i++) {
      const c = state.colliders[i];
      c._id = i;
      if (c.blocksLOS) state.losColliders.push(c);
      const gx0 = Math.floor(c.minX / 16), gx1 = Math.floor(c.maxX / 16);
      const gz0 = Math.floor(c.minZ / 16), gz1 = Math.floor(c.maxZ / 16);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const k = (gx << 10) ^ gz;
          let cell = state.colliderGrid.get(k);
          if (!cell) { cell = []; state.colliderGrid.set(k, cell); }
          cell.push(c);
        }
      }
    }
  };

  // World-Space Falling Ash/Snow across expanded valley (220 mobile / 600 desktop)
  const snowN = IS_MOBILE ? 220 : 600;
  const sPos = new Float32Array(snowN * 3);
  for (let i = 0; i < snowN; i++) {
    sPos[i * 3] = (Math.random() - 0.5) * 260;
    sPos[i * 3 + 1] = -4 + Math.random() * 38;
    sPos[i * 3 + 2] = (Math.random() - 0.5) * 260;
  }
  const sGeo = new THREE.BufferGeometry(); sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  state.snow = new THREE.Points(sGeo, new THREE.PointsMaterial({ color: 0xe6e1d3, size: 0.17, transparent: true, opacity: 0.72 }));
  levelGroup.add(state.snow);

  // =========================================================================
  // GREGOR THE BED BUG (ЖУК НА КРОВАТИ — Story NPC in Central Plaza Basin!)
  // =========================================================================
  const gregY = getTerrainHeight(-7.5, 6.2);
  const gregorGrp = cloneStylized3D('npc_gregor', 0.024, true, true);
  gregorGrp.position.set(-7.5, gregY, 6.2);
  gregorGrp.rotation.y = 0.55;
  levelGroup.add(gregorGrp);
  const gregLight = new THREE.PointLight(0xe6e1d3, 5.5, 12, 1.5);
  gregLight.position.set(-7.5, gregY + 3.4, 6.2);
  levelGroup.add(gregLight);
  // Overhead floating golden quest marker (! / ?) above Gregor's iron bed!
  const gregMarker = makeQuestSprite('goldBang');
  gregMarker.position.set(-7.5, gregY + 3.85, 6.2);
  levelGroup.add(gregMarker);
  const gregLegs = [];
  gregorGrp.traverse((o) => {
    if (o.name && /^Leg[LR][0-2]?$/.test(o.name)) gregLegs.push(o);
  });
  state.gregorNpc = {
    root: gregorGrp, x: -7.5, y: gregY, z: 6.2,
    marker: gregMarker, markerKind: 'goldBang',
    body: gregorGrp.getObjectByName('GregorBody'),
    armL: gregorGrp.getObjectByName('ArmL'), armR: gregorGrp.getObjectByName('ArmR'),
    legs: gregLegs
  };
  state.colliders.push({ minX: -9.1, maxX: -5.9, minZ: 4.5, maxZ: 7.9, topY: gregY + 1.55, blocksLOS: false });
  rebuildColliderGrid();

  // =========================================================================
  // SMOOTH EXPLORATION VALLEY POPULATION (16 WELL-SPACED MOBS — 55% FEWER AMBIENT MOBS!)
  // Wide safe radius (>= 50m) around Central Plaza & Gregor — peaceful exploration, zero swarming!
  // CRITICAL: Sisyphus is NOT on the map by default — spawns ONLY when Gregor triggers Quest 1 or Quest 3!
  // =========================================================================
  // 5 Ouroboros Wheel-Serpents widely spaced across outer districts
  [[-56, -14], [56, 14], [-18, -58], [18, 60], [-88, 18]].forEach(([x, z]) => {
    spawnEnemy('ouroboros', x, z);
  });

  // 4 Hollow Doomers patrolling outer side alleys & hillsides
  [[-68, -18], [68, 18], [-104, 10], [104, -12]].forEach(([x, z]) => {
    spawnEnemy('doomer', x, z);
  });

  // 3 Bear Acolytes holding far ridges & northern/southern approaches
  [[-18, -78], [18, -78], [0, 76]].forEach(([x, z]) => {
    spawnEnemy('acolyte', x, z);
  });

  // 2 Liquidation Bears guarding deep outer yards
  [[-86, -10], [18, 102]].forEach(([x, z]) => {
    spawnEnemy('bear', x, z);
  });

  // 2 Far-District Optional Elite Wardens (East Industrial Ridge & West Hillside Catacombs)
  spawnEnemy('fud_golem', 102, -10);
  spawnEnemy('liquidator', -98, -8);

  // Supplies grounded cleanly across all 5 sculpted districts!
  [[-46, 0, 'hp'], [46, 0, 'ammo'], [0, 48, 'hp'], [0, -44, 'ammo'],
   [-104, 8, 'hp'], [-84, -18, 'ammo'], [108, 8, 'hp'], [86, 16, 'ammo'],
   [-14, 92, 'hp'], [14, 92, 'ammo'], [-20, -102, 'hp'], [20, -102, 'ammo']].forEach(([x, z, k]) => {
    spawnPickup(k, x, getTerrainHeight(x, z), z);
  });

  state.totalEnemies = state.enemies.length;
  updateQuestHUD();
  updateHUD();
}

function spawnAnchor(label, x, y, z) {
  const grp = new THREE.Group();
  // Strict monochrome Lovecraftian Anchor (Chalk-White Core + Jagged Pitch-Black Ring + Pale Etched Beacon!)
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 0.6, 8), new THREE.MeshToonMaterial({ color: 0x101010, map: DISTRESSED_INK_MAP, gradientMap: TOON_GRADIENT }));
  base.position.y = 0.3; grp.add(base);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.18, 0), new THREE.MeshBasicMaterial({ color: 0xebe6d8 }));
  core.position.y = 2.4; grp.add(core);
  const coreOl = new THREE.Mesh(new THREE.OctahedronGeometry(1.30, 0), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide }));
  coreOl.position.y = 2.4; grp.add(coreOl);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.12, 8, 24), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  ring.position.y = 2.4; grp.add(ring);
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.28, 52, 8, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xe4dfd0, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })
  );
  beacon.position.y = 26; grp.add(beacon);

  grp.position.set(x, y, z);
  levelGroup.add(grp);
  state.anchors.push({ label, x, y, z, grp, core, ring, hp: 160, maxHp: 160, alive: true });
}

// =========================================================================
// ARTICULATED 3D RIGS: RED-HEART GREATSWORD, DARK WOJAK (SHADOW CLONE), HERO WOJAK CUTSCENE RIG
// =========================================================================
function createRedHeartGreatswordMesh() {
  const g = new THREE.Group();
  g.name = 'RedHeartGreatsword';
  const darkSteel = new THREE.MeshToonMaterial({ color: 0x1e1b1d, map: DISTRESSED_INK_MAP, gradientMap: TOON_GRADIENT });
  const crimsonGlow = new THREE.MeshBasicMaterial({ color: 0xff2420 });
  const brightEdge = new THREE.MeshBasicMaterial({ color: 0xff9a8a });
  const inkOl = makeOutlineMat(0.026);
  const addPart = (geo, mat, px, py, pz, rx = 0, ry = 0, rz = 0, ol = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz); m.rotation.set(rx, ry, rz);
    if (ol) {
      const o = new THREE.Mesh(geo, inkOl); o.userData.isOutline = true; m.add(o);
    }
    g.add(m); return m;
  };
  // Pommel & wrapped hilt
  addPart(new THREE.OctahedronGeometry(0.16, 0), crimsonGlow, 0, -0.55, 0);
  addPart(new THREE.CylinderGeometry(0.06, 0.07, 0.62, 8), darkSteel, 0, -0.20, 0);
  // Winged crimson crossguard + glowing split heart crystal core
  addPart(new THREE.BoxGeometry(0.92, 0.14, 0.16), darkSteel, 0, 0.12, 0);
  addPart(new THREE.ConeGeometry(0.18, 0.36, 4), crimsonGlow, -0.46, 0.14, 0, 0, 0, 1.35);
  addPart(new THREE.ConeGeometry(0.18, 0.36, 4), crimsonGlow,  0.46, 0.14, 0, 0, 0, -1.35);
  addPart(new THREE.OctahedronGeometry(0.20, 0), crimsonGlow, 0, 0.16, 0.06, 0, 0, 0, false);
  // Massive broad crimson-veined blade + tapering tip
  addPart(new THREE.BoxGeometry(0.30, 2.05, 0.08), darkSteel, 0, 1.22, 0);
  addPart(new THREE.BoxGeometry(0.11, 1.92, 0.11), crimsonGlow, 0, 1.20, 0, 0, 0, 0, false);
  addPart(new THREE.BoxGeometry(0.04, 1.75, 0.12), brightEdge, 0, 1.22, 0, 0, 0, 0, false);
  addPart(new THREE.ConeGeometry(0.21, 0.62, 4), crimsonGlow, 0, 2.52, 0, 0, Math.PI * 0.25, 0);
  return g;
}

function createWojakHumanoidRig(isDark = false) {
  const root = new THREE.Group();
  const cloakMat = new THREE.MeshToonMaterial({
    color: isDark ? 0x160708 : 0x2a2926,
    map: DISTRESSED_INK_MAP,
    gradientMap: TOON_GRADIENT
  });
  const skinMat = new THREE.MeshToonMaterial({
    color: isDark ? 0x261214 : 0xe4dfd1,
    map: DISTRESSED_INK_MAP,
    gradientMap: TOON_GRADIENT
  });
  const accentMat = new THREE.MeshBasicMaterial({ color: isDark ? 0xff221d : 0x24f26b });
  const eyeMat = new THREE.MeshBasicMaterial({ color: isDark ? 0xff2820 : 0x050505 });
  const olMat = makeOutlineMat(isDark ? 0.036 : 0.026);
  const mk = (geo, mat, px = 0, py = 0, pz = 0, addOl = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz);
    m.castShadow = true; m.receiveShadow = true;
    if (addOl) { const o = new THREE.Mesh(geo, olMat); o.userData.isOutline = true; m.add(o); }
    return m;
  };

  const torso = new THREE.Group(); torso.name = 'Torso'; torso.position.set(0, 1.38, 0);
  torso.add(mk(new THREE.BoxGeometry(0.92, 1.15, 0.56), cloakMat, 0, 0.25, 0));
  // Hooded shoulders / collar
  torso.add(mk(new THREE.CylinderGeometry(0.56, 0.66, 0.36, 8), cloakMat, 0, 0.72, 0));
  // Chest Heart (Emerald 4chan Heart for Hero Wojak; Dark Crimson Heart + Embedded Greatsword for Dark Wojak!)
  const heart = mk(new THREE.OctahedronGeometry(0.22, 0), accentMat, 0, 0.34, -0.32, false);
  heart.name = 'ChestHeart';
  torso.add(heart);

  if (isDark) {
    const chestSword = createRedHeartGreatswordMesh();
    chestSword.name = 'ChestSword';
    // Embedded diagonally into Dark Wojak's chest!
    chestSword.scale.setScalar(0.86);
    chestSword.position.set(0.06, 0.36, -0.22);
    chestSword.rotation.set(1.18, 0.12, -0.32);
    torso.add(chestSword);
  }

  // Head (classic stark Wojak skull + intense eyes)
  const head = new THREE.Group(); head.name = 'Head'; head.position.set(0, 0.96, 0);
  const skull = mk(new THREE.SphereGeometry(0.38, 12, 10), skinMat, 0, 0.24, 0);
  skull.scale.set(0.90, 1.14, 0.94);
  head.add(skull);
  // Hood shroud around back/top of head
  const hood = mk(new THREE.SphereGeometry(0.43, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.68), cloakMat, 0, 0.26, 0.08);
  hood.rotation.x = 0.28;
  head.add(hood);
  // Eyes facing -Z (standard forward for enemy/cutscene lookAt)
  head.add(mk(new THREE.BoxGeometry(0.14, 0.065, 0.06), eyeMat, -0.13, 0.26, -0.34, false));
  head.add(mk(new THREE.BoxGeometry(0.14, 0.065, 0.06), eyeMat,  0.13, 0.26, -0.34, false));
  head.add(mk(new THREE.BoxGeometry(0.18, 0.035, 0.04), eyeMat, 0, 0.08, -0.34, false));
  torso.add(head);

  // Articulated Arms
  const armL = new THREE.Group(); armL.name = 'ArmL'; armL.position.set(-0.62, 0.72, 0);
  armL.add(mk(new THREE.BoxGeometry(0.28, 0.92, 0.28), cloakMat, 0, -0.38, 0));
  armL.add(mk(new THREE.SphereGeometry(0.14, 8, 6), skinMat, 0, -0.88, 0));
  torso.add(armL);

  const armR = new THREE.Group(); armR.name = 'ArmR'; armR.position.set(0.62, 0.72, 0);
  armR.add(mk(new THREE.BoxGeometry(0.28, 0.92, 0.28), cloakMat, 0, -0.38, 0));
  armR.add(mk(new THREE.SphereGeometry(0.14, 8, 6), skinMat, 0, -0.88, 0));
  torso.add(armR);

  // Articulated Legs
  const legL = new THREE.Group(); legL.name = 'LegL'; legL.position.set(-0.24, 1.15, 0);
  legL.add(mk(new THREE.BoxGeometry(0.32, 1.12, 0.34), cloakMat, 0, -0.56, 0));
  const legR = new THREE.Group(); legR.name = 'LegR'; legR.position.set(0.24, 1.15, 0);
  legR.add(mk(new THREE.BoxGeometry(0.32, 1.12, 0.34), cloakMat, 0, -0.56, 0));

  root.add(torso, legL, legR);
  return root;
}

// Dynamic Trauma Camera Shake + Rich Combat VFX (Ground Cracks, Pixel Hearts, 3D Lightning, Motion Trails!)
function addTrauma(amount, dirX = 0, dirZ = 0) {
  state.trauma = Math.min(1.0, (state.trauma || 0) + amount);
  if (dirX || dirZ) {
    state.traumaDirX = dirX; state.traumaDirZ = dirZ;
  }
}

const crackTex = (() => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);
  const gr = g.createRadialGradient(128, 128, 6, 128, 128, 118);
  gr.addColorStop(0, 'rgba(0,0,0,0.88)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(128, 128, 118, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#000000';
  for (let i = 0; i < 11; i++) {
    let ang = (i / 11) * Math.PI * 2 + (i % 3) * 0.14;
    let cx = 128, cy = 128;
    g.lineWidth = 4.5 - (i % 2) * 1.4;
    g.beginPath(); g.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      ang += ((s % 2 ? 1 : -1) * 0.28);
      cx += Math.cos(ang) * (18 + s * 4);
      cy += Math.sin(ang) * (18 + s * 4);
      g.lineTo(cx, cy);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();

const CRACK_GEO = new THREE.PlaneGeometry(1, 1);
const CRACK_MAT = new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, opacity: 0.92, depthWrite: false });
function addGroundCrackDecal(x, y, z, scale = 3.4) {
  const m = new THREE.Mesh(CRACK_GEO, CRACK_MAT);
  m.scale.set(scale, scale, 1);
  m.rotation.x = -Math.PI / 2; m.rotation.z = Math.random() * 6.28;
  m.position.set(x, y + 0.085, z);
  m.updateMatrix(); m.matrixAutoUpdate = false;
  levelGroup.add(m); state.decals.push(m);
  if (state.decals.length > 56) levelGroup.remove(state.decals.shift());
}

const pixelHeartTex = (() => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const bmp = ['01100110','11111111','11111111','11111111','01111110','00111100','00011000'];
  g.fillStyle = '#000000';
  bmp.forEach((row, ry) => [...row].forEach((ch, rx) => {
    if (ch === '1') g.fillRect(6 + rx * 6, 9 + ry * 6, 8, 8);
  }));
  g.fillStyle = '#36ff80';
  bmp.forEach((row, ry) => [...row].forEach((ch, rx) => {
    if (ch === '1') g.fillRect(7 + rx * 6, 10 + ry * 6, 6, 6);
  }));
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t;
})();

const heartMatCache = new Map();
function getHeartMat(hex) {
  let m = heartMatCache.get(hex);
  if (!m) { m = new THREE.SpriteMaterial({ map: pixelHeartTex, color: hex, transparent: true, opacity: 0.95, depthWrite: false }); heartMatCache.set(hex, m); }
  return m;
}
function spawnPixelHearts(x, y, z, count = 10, colorHex = 0x36ff80) {
  if (state.pixelHearts.length > 48) count = Math.min(count, 3);
  const mat = getHeartMat(colorHex);
  for (let i = 0; i < count; i++) {
    const spr = new THREE.Sprite(mat);
    const sc = 0.42 + Math.random() * 0.42;
    spr.scale.set(sc, sc, 1);
    spr.position.set(x + (Math.random() - 0.5) * 3.2, y + Math.random() * 1.6, z + (Math.random() - 0.5) * 3.2);
    levelGroup.add(spr);
    state.pixelHearts.push({
      spr, baseSc: sc,
      vx: (Math.random() - 0.5) * 2.2,
      vy: 2.2 + Math.random() * 2.6,
      vz: (Math.random() - 0.5) * 2.2,
      life: 1.1 + Math.random() * 0.9,
      maxLife: 2.0
    });
  }
}

function spawnLightningArc(p1, p2, colorHex = 0xff2a24, life = 0.22) {
  const segs = 7;
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const jit = (i === 0 || i === segs) ? 0 : 0.72;
    pts.push(new THREE.Vector3(
      p1.x + (p2.x - p1.x) * t + (Math.random() - 0.5) * jit,
      p1.y + (p2.y - p1.y) * t + (Math.random() - 0.5) * jit,
      p1.z + (p2.z - p1.z) * t + (Math.random() - 0.5) * jit
    ));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 });
  const line = new THREE.Line(geo, mat);
  levelGroup.add(line);
  state.lightningArcs.push({ line, geo, mat, life, maxLife: life });
}

const trailBoxGeo = new THREE.BoxGeometry(1, 1, 1);
const trailMatCache = new Map();
const trailMeshPool = [];
function getTrailMat(hex) {
  let m = trailMatCache.get(hex);
  if (!m) { m = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.38, depthWrite: false }); trailMatCache.set(hex, m); }
  return m;
}
function spawnMotionTrail(x, y, z, sx = 1.2, sy = 1.4, sz = 1.2, colorHex = 0x050505, life = 0.28) {
  if (state.trails.length > 52) return;
  const mat = getTrailMat(colorHex);
  const m = trailMeshPool.length ? trailMeshPool.pop() : new THREE.Mesh(trailBoxGeo, mat);
  m.material = mat;
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(0, Math.random() * 3.14, 0);
  levelGroup.add(m);
  state.trails.push({ mesh: m, life, maxLife: life });
}

function showAchievement(title, sub = '') {
  if (!achievementToast) return;
  if (achTitle) achTitle.textContent = title;
  if (achSub) achSub.textContent = sub;
  achievementToast.hidden = false;
  window.DoomAudio?.sfxJackpot?.();
  setTimeout(() => { achievementToast.hidden = true; }, 7500);
}

// Guaranteed collision-free spawn resolver (spirals outward so NO mob or boss ever spawns inside a building/car!)
function findSafeSpawnPos(x, z, radius = 1.2, minPlayerDist = 0, minEnemyDist = 0) {
  const clearMargin = radius + 0.85;
  const check = (tx, tz) => {
    if (Math.abs(tx) > WORLD_HALF - 8 || Math.abs(tz) > WORLD_HALF - 8) return false;
    const ty = getTerrainHeight(tx, tz);
    if (isBlocked(tx, tz, ty + 0.55, clearMargin)) return false;
    if (minPlayerDist > 0 && Math.hypot(tx - state.px, tz - state.pz) < minPlayerDist) return false;
    if (minEnemyDist > 0) {
      for (const oe of state.enemies) {
        if (oe.alive && Math.hypot(tx - oe.x, tz - oe.z) < minEnemyDist) return false;
      }
    }
    return true;
  };
  if (check(x, z)) return [x, z];
  for (let ring = 2.5; ring <= 28; ring += 2.5) {
    for (let s = 0; s < 16; s++) {
      const a = (s / 16) * Math.PI * 2;
      const tx = x + Math.cos(a) * ring;
      const tz = z + Math.sin(a) * ring;
      if (check(tx, tz)) return [tx, tz];
    }
  }
  return resolveCircleWallSlide(x, z, getTerrainHeight(x, z) + 0.55, clearMargin);
}

function isPathClear(x1, z1, x2, z2, rad = 1.0) {
  const dist = Math.hypot(x2 - x1, z2 - z1);
  if (dist < 0.5) return true;
  const steps = Math.max(2, Math.ceil(dist / 2.2));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = x1 + (x2 - x1) * t;
    const z = z1 + (z2 - z1) * t;
    if (isBlocked(x, z, getTerrainHeight(x, z) + 0.55, rad + 0.35)) return false;
  }
  return true;
}

function pickPatrolWaypoint(homeX, homeZ, rad = 1.2, curX = homeX, curZ = homeZ) {
  for (let tries = 0; tries < 16; tries++) {
    const a = Math.random() * Math.PI * 2;
    const d = 8 + Math.random() * 14;
    const anchorX = tries < 10 ? curX : homeX;
    const anchorZ = tries < 10 ? curZ : homeZ;
    const tx = Math.max(-WORLD_HALF + 12, Math.min(WORLD_HALF - 12, anchorX + Math.cos(a) * d));
    const tz = Math.max(-WORLD_HALF + 12, Math.min(WORLD_HALF - 12, anchorZ + Math.sin(a) * d));
    if (Math.hypot(tx - homeX, tz - homeZ) > 36) continue;
    if (Math.hypot(tx, tz) < 22) continue; // Keep roaming patrols clear of Gregor's central plaza
    if (isBlocked(tx, tz, getTerrainHeight(tx, tz) + 0.55, rad + 1.1)) continue;
    if (!isPathClear(curX, curZ, tx, tz, rad)) continue;
    return [tx, tz];
  }
  return [curX, curZ];
}

function spawnEnemy(kind, x, z, isBoss = false) {
  const defs = {
    doomer:     { name: 'HOLLOW DOOMER', key: 'mob_doomer', scale: 1.12, hp: 115, speed: 6.4, ranged: false, dmg: 13, pts: 240, radius: 0.95, h: 2.3, flank: (Math.random() < 0.5 ? -0.55 : 0.55), teleDur: 0.22, boltCol: 0xebe6d8 },
    acolyte:    { name: 'BEAR ACOLYTE', key: 'mob_acolyte', scale: 1.10, hp: 160, speed: 4.6, ranged: true, dmg: 14, pts: 380, radius: 1.05, h: 2.8, flank: (Math.random() < 0.5 ? -0.32 : 0.32), teleDur: 0.32, boltCol: 0xebe6d8, chaos: true },
    bear:       { name: 'LIQUIDATION BEAR', key: 'mob_bear', scale: 1.16, hp: 270, speed: 5.8, ranged: false, dmg: 21, pts: 520, radius: 1.32, h: 3.1, flank: 0.18, teleDur: 0.28, boltCol: 0xebe6d8, chaos: true },
    ouroboros:  { name: 'OUROBOROS', key: 'mob_ouroboros', scale: 1.10, hp: 135, speed: 7.3, ranged: false, dmg: 15, pts: 340, radius: 1.18, h: 2.3, flank: 0, teleDur: 0.18, boltCol: 0xebe6d8, chaos: true },
    sisyphus:   { name: 'SISYPHUS', key: 'mob_sisyphus', scale: 1.24, hp: 2280, speed: 5.6, ranged: false, dmg: 30, pts: 1800, radius: 1.85, h: 3.3, flank: 0, teleDur: 0.28, boltCol: 0xebe6d8, miniBoss: true },
    fud_golem:  { name: 'FUD-GOLEM', key: 'boss_fud_golem', scale: 1.26, hp: 1472, speed: 4.1, ranged: true, dmg: 38, pts: 2000, radius: 2.0, h: 4.4, flank: 0, teleDur: 0.34, boltCol: 0xebe6d8, chaos: true, miniBoss: true },
    liquidator: { name: 'THE LIQUIDATOR', key: 'boss_liquidator', scale: 1.18, hp: 1184, speed: 8.4, ranged: false, dmg: 38, pts: 2000, radius: 1.38, h: 3.5, flank: 0.52, teleDur: 0.18, boltCol: 0xebe6d8, chaos: true, miniBoss: true },
    bobo:       { name: 'BOBO — BEAR MARKET DESTROYER', key: 'boss_bobo_king', scale: 1.38, hp: 2150, speed: 5.4, ranged: true, dmg: 28, pts: 7500, radius: 2.45, h: 5.5, flank: 0, teleDur: 0.36, boltCol: 0xebe6d8, chaos: true },
    dark_wojak: { name: 'DARK WOJAK — THE SHADOW SELF', key: 'proc_dark_wojak', scale: 1.28, hp: 6450, speed: 12.6, ranged: true, dmg: 34, pts: 15000, radius: 1.35, h: 3.1, flank: 0.58, teleDur: 0.24, boltCol: 0xff2820, chaos: true }
  };
  const d = defs[kind] || defs.doomer;
  const [safeX, safeZ] = findSafeSpawnPos(x, z, d.radius, 0, (isBoss || kind === 'sisyphus') ? 4.0 : 12.0);
  x = safeX; z = safeZ;
  const baseTY = getTerrainHeight(x, z);
  const y = getWorldGroundHeight(x, z, baseTY + 2.0);
  const root = new THREE.Group();
  // Depth+Normal Sobel + MadWorld Rim-Light outline enemies crisply without duplicate inverted-hull submeshes (-50% enemy draw calls!)
  const mesh = (d.key === 'proc_dark_wojak')
    ? createWojakHumanoidRig(true)
    : cloneStylized3D(d.key, 0, true, true);
  mesh.scale.setScalar(d.scale);

  if (TEX.plates[kind]) {
    const mp = mesh.getObjectByName('MemePlate');
    if (mp && mp.isMesh) mp.material = new THREE.MeshBasicMaterial({ map: TEX.plates[kind] });
    if (kind === 'tank') {
      const sp = mesh.getObjectByName('ShieldPlate');
      if (sp && sp.isMesh) sp.material = new THREE.MeshBasicMaterial({ map: TEX.plates.shield });
    }
  }
  root.add(mesh);
  root.position.set(x, y, z);
  levelGroup.add(root);

  // Cache tintable submeshes ONCE (eliminates scene-graph traverse() on every hit-flash!)
  const tintMeshes = [];
  mesh.traverse((o) => {
    if (o.isMesh && !o.userData.isOutline && o.material && o.material.color) {
      o.userData.origCol = o.material.color.getHex();
      tintMeshes.push(o);
    }
  });

  const [patX, patZ] = pickPatrolWaypoint(x, z, d.radius, x, z);
  const initYaw = Math.atan2(patX - x, patZ - z) + Math.PI;
  root.rotation.y = (Math.hypot(patX - x, patZ - z) > 0.5) ? initYaw : (Math.random() * Math.PI * 2);
  const en = {
    ...d, kind, isBoss, maxHp: d.hp, x, y, z, vx: 0, vz: 0, moveVx: 0, moveVz: 0, actualSpeed: 0,
    root, mesh, tintMeshes, lodPhase: (Math.random() * 3) | 0,
    slotAng: (Math.random() - 0.5) * 0.36, avoidSide: Math.random() < 0.5 ? 1 : -1, avoidLockT: 0,
    homeX: x, homeZ: z, patrolX: patX, patrolZ: patZ, patrolWait: 0.6 + Math.random() * 1.8, patrolTimer: 6.0,
    alerted: isBoss || kind === 'sisyphus' || kind === 'dark_wojak', stuckT: 0, lastX: x, lastZ: z,
    squash: 1.0, squashVel: 0.0, trailT: 0,
    stridePhase: Math.random() * Math.PI * 2, hitRecoil: 0, hitSide: 1,
    deathRoll: (Math.random() < 0.5 ? -1 : 1) * (0.28 + Math.random() * 0.28),
    boulderThrowCD: 4.5, boulderWindupT: 0, boulderTeleRing: null, boulderReformT: 0,
    redCandleCD: 5.0, redCandleWindupT: 0, shadowDashCD: 2.6,
    j: {
      torso: mesh.getObjectByName('Torso'), head: mesh.getObjectByName('Head'),
      jaw: mesh.getObjectByName('Jaw'), hammer: mesh.getObjectByName('Hammer'),
      gearL: mesh.getObjectByName('GearL'), gearR: mesh.getObjectByName('GearR'),
      wires: mesh.getObjectByName('Wires'),
      staff: mesh.getObjectByName('StaffCandle'),
      panicCore: mesh.getObjectByName('PanicCore'),
      scythe: mesh.getObjectByName('ScytheBlade'),
      boulderGlow: mesh.getObjectByName('BoulderGlow'),
      armL: mesh.getObjectByName('ArmL') || mesh.getObjectByName('ArmL1'),
      armL2: mesh.getObjectByName('ArmL2'),
      armR: mesh.getObjectByName('ArmR') || mesh.getObjectByName('ArmR1'),
      armR2: mesh.getObjectByName('ArmR2'),
      foreL: mesh.getObjectByName('ForearmL'), foreR: mesh.getObjectByName('ForearmR'),
      legL: mesh.getObjectByName('LegL'), legR: mesh.getObjectByName('LegR'),
      shinL: mesh.getObjectByName('ShinL'), shinR: mesh.getObjectByName('ShinR'),
      ringPivot: mesh.getObjectByName('RingPivot'), boulderPivot: mesh.getObjectByName('BoulderPivot'),
      chestSword: mesh.getObjectByName('ChestSword')
    },
    aiState: 'PATROL', stateT: 0, animT: Math.random() * 6, atkCD: 0.7 + Math.random() * 0.9,
    hitFlash: 0, phase2: false, slamCycle: 0, deathFall: 0, alive: true,
    spinStunT: 0, teleCD: 3.8, roamAng: Math.random() * Math.PI * 2, chargeT: 0
  };
  state.enemies.push(en);
  return en;
}

function spawnPickup(kind, x, y, z) {
  const grp = new THREE.Group();
  const isHp = kind === 'hp';
  const c = document.createElement('canvas'); c.width = 160; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#e2ddd0'; g.fillRect(14, 14, 132, 132);
  g.strokeStyle = '#000000'; g.lineWidth = 10; g.strokeRect(14, 14, 132, 132);
  g.fillStyle = '#000000';
  if (isHp) { g.fillRect(66, 36, 28, 88); g.fillRect(36, 66, 88, 28); }
  else { g.font = '900 44px "Archivo", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('+12', 80, 64); g.font = '800 24px monospace'; g.fillText('AMMO', 80, 108); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  spr.scale.set(1.0, 1.0, 1); spr.position.y = 0.85;
  grp.add(spr); grp.position.set(x, y, z); levelGroup.add(grp);
  state.pickups.push({ kind, x, y, z, grp, spr, taken: false, phase: Math.random() * 6 });
}

// =========================================================================
// OPEN-WORLD ELEVATION, RAMPS, AUTO-MANTLE & DISTRICT DETECTION
// =========================================================================
function getDistrictAt(x, z) {
  if (z < -82) return 'RED ABYSS ACROPOLIS · 2027';
  if (z < -30) return 'NORTH ACROPOLIS ASCENT';
  if (z > 32)  return 'SUNKEN RED CANDLE TRENCH';
  if (x < -32) return 'WEST HILLSIDE ALLEYS';
  if (x > 32)  return 'EAST INDUSTRIAL RIDGE';
  return 'MIDNIGHT PLAZA BASIN';
}

// Fast Spatial Hash Grid Query (replaces O(N) scan of all ~115 colliders with O(1) cell lookup!)
const _nearColOut = [];
const _nearColSeen = new Set();
function getNearbyColliders(x, z, r = 1.0) {
  if (!state.colliderGrid || state.colliderGrid.size === 0) return state.colliders;
  _nearColOut.length = 0;
  _nearColSeen.clear();
  const gx0 = Math.floor((x - r) / 16), gx1 = Math.floor((x + r) / 16);
  const gz0 = Math.floor((z - r) / 16), gz1 = Math.floor((z + r) / 16);
  for (let gx = gx0; gx <= gx1; gx++) {
    for (let gz = gz0; gz <= gz1; gz++) {
      const cell = state.colliderGrid.get((gx << 10) ^ gz);
      if (!cell) continue;
      for (let i = 0; i < cell.length; i++) {
        const c = cell[i];
        if (!_nearColSeen.has(c._id)) { _nearColSeen.add(c._id); _nearColOut.push(c); }
      }
    }
  }
  return _nearColOut;
}

function getWorldGroundHeight(wx, wz, curY = 0, radius = 0.5) {
  let h = getTerrainHeight(wx, wz);
  // Monumental carved stone staircases
  for (const r of state.ramps) {
    if (wx >= r.minX - 0.3 && wx <= r.maxX + 0.3 && wz >= r.minZ - 0.3 && wz <= r.maxZ + 0.3) {
      const t = r.axis === 'z'
        ? Math.max(0, Math.min(1, (wz - r.z1) / (r.z2 - r.z1)))
        : Math.max(0, Math.min(1, (wx - r.x1) / (r.x2 - r.x1)));
      const ry = r.yStart + (r.yEnd - r.yStart) * t;
      if (ry > h) h = ry;
    }
  }
  // Solid jumpable cars, crates, subway roofs & stone ledges (spatial grid!)
  const cols = getNearbyColliders(wx, wz, radius + 0.2);
  for (let i = 0; i < cols.length; i++) {
    const c = cols[i];
    if (wx + radius > c.minX && wx - radius < c.maxX && wz + radius > c.minZ && wz - radius < c.maxZ) {
      if (curY >= c.topY - 0.65 && c.topY > h) h = c.topY;
    }
  }
  return h;
}

// =========================================================================
// DYNAMIC QUEST TARGET MARKERS (WORLD-SPACE OVERHEAD + OFF-SCREEN EDGE ARROW!)
// =========================================================================
function makeQuestMarkerTex(symbol, bgCol, fgCol, ringCol) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  // Outer diamond / circular high-contrast beacon
  g.fillStyle = bgCol;
  g.beginPath(); g.arc(128, 128, 92, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#000000'; g.lineWidth = 14; g.stroke();
  g.strokeStyle = ringCol; g.lineWidth = 8;
  g.beginPath(); g.arc(128, 128, 108, 0, Math.PI * 2); g.stroke();
  // Crisp symbol (! / ? / SKULL / 2027)
  g.fillStyle = fgCol;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = symbol.length > 2 ? '900 58px "Archivo", Impact, sans-serif' : '900 138px "Archivo", Impact, sans-serif';
  g.fillText(symbol, 128, 134);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const QUEST_MARKER_TEX = {
  goldBang:  makeQuestMarkerTex('!', '#f6c945', '#000000', '#f6c945'),
  goldQuery: makeQuestMarkerTex('?', '#f6c945', '#000000', '#f6c945'),
  bossBang:  makeQuestMarkerTex('!', '#ff2e28', '#ffffff', '#ff2e28'),
  bossSkull: makeQuestMarkerTex('☠', '#ff2420', '#ffffff', '#ff2420'),
  gate:      makeQuestMarkerTex('2027', '#f6c945', '#000000', '#f6c945')
};

function makeQuestSprite(kind = 'goldBang') {
  const mat = new THREE.SpriteMaterial({
    map: QUEST_MARKER_TEX[kind] || QUEST_MARKER_TEX.goldBang,
    transparent: true,
    depthTest: false,
    depthWrite: false
  });
  const spr = new THREE.Sprite(mat);
  spr.renderOrder = 999;
  const sz = (kind === 'bossSkull' || kind === 'gate') ? 2.4 : 1.55;
  spr.scale.set(sz, sz, 1);
  return spr;
}

const _projVec = new THREE.Vector3();
function updateQuestMarkers(nowSec) {
  const bob = Math.sin(nowSec * 3.8) * 0.24;
  const pulse = 1.0 + Math.sin(nowSec * 5.2) * 0.09;

  // 1. GREGOR OVERHEAD MARKER (! for new/secret quest, ? for turn-in ready!)
  let gregState = null;
  if (state.questStage === 0 || state.questStage === 5 || state.questStage === 6 || state.questStage === 7) gregState = 'goldBang';
  else if (
    (state.questStage === 1 && state.sisyphus1Defeated) ||
    (state.questStage === 2 && state.nagaShards >= 10) ||
    (state.questStage === 3 && state.hasEyeOfNaga) ||
    (state.questStage === 8 && state.greenCandleBonus >= GREEN_CANDLE_TARGET_BONUS)
  ) gregState = 'goldQuery';

  if (state.gregorNpc && state.gregorNpc.marker) {
    const gm = state.gregorNpc.marker;
    if (gregState) {
      gm.visible = true;
      if (state.gregorNpc.markerKind !== gregState) {
        gm.material.map = QUEST_MARKER_TEX[gregState];
        gm.material.needsUpdate = true;
        state.gregorNpc.markerKind = gregState;
      }
      gm.position.set(state.gregorNpc.x, state.gregorNpc.y + 3.85 + bob, state.gregorNpc.z);
      gm.scale.set(1.55 * pulse, 1.55 * pulse, 1);
    } else {
      gm.visible = false;
    }
  }

  // 2. GATE OF 2027 GOLDEN MARKER (Visible once Bobo is defeated!)
  if (state.gateMarker) {
    state.gateMarker.spr.visible = !!state.portalUnlocked;
    if (state.portalUnlocked) {
      state.gateMarker.spr.position.y = state.gateMarker.baseY + bob * 1.4;
      state.gateMarker.spr.scale.set(2.5 * pulse, 2.5 * pulse, 1);
    }
  }

  // 3. ENEMY OVERHEAD QUEST MARKERS (Sisyphus Q1/Q3, Ouroboros Q2, Bobo Boss!)
  let primaryTarget = null;
  let primaryIsBoss = false;
  let nearestOuroDist = Infinity;

  state.enemies.forEach((e) => {
    const isQ1Sis = e.alive && state.questStage === 1 && e.kind === 'sisyphus';
    const isQ2Ouro = e.alive && state.questStage === 2 && state.nagaShards < 10 && e.kind === 'ouroboros';
    const isQ3Sis = e.alive && state.questStage === 3 && !state.hasEyeOfNaga && e.kind === 'sisyphus';
    const isBobo = e.alive && e.kind === 'bobo';
    const isDarkWojak = e.alive && e.kind === 'dark_wojak';
    const desired = (isBobo || isDarkWojak) ? 'bossSkull' : ((isQ1Sis || isQ2Ouro || isQ3Sis) ? 'bossBang' : null);

    if (desired) {
      if (!e.qMarker) {
        e.qMarker = makeQuestSprite(desired);
        e.qMarkerKind = desired;
        levelGroup.add(e.qMarker);
      } else if (e.qMarkerKind !== desired) {
        e.qMarker.material.map = QUEST_MARKER_TEX[desired];
        e.qMarker.material.needsUpdate = true;
        e.qMarkerKind = desired;
      }
      e.qMarker.visible = true;
      const baseSz = (isBobo || isDarkWojak) ? 2.45 : (e.kind === 'sisyphus' ? 1.85 : 1.35);
      e.qMarker.position.set(e.x, e.y + e.h + 1.15 + bob, e.z);
      e.qMarker.scale.set(baseSz * pulse, baseSz * pulse, 1);

      if (isDarkWojak) {
        primaryTarget = { x: e.x, y: e.y + e.h + 1.0, z: e.z, label: 'DARK WOJAK' };
        primaryIsBoss = true;
      } else if (isBobo && !primaryIsBoss) {
        primaryTarget = { x: e.x, y: e.y + e.h + 1.0, z: e.z, label: 'BOBO' };
        primaryIsBoss = true;
      } else if ((isQ1Sis || isQ3Sis) && !primaryIsBoss) {
        primaryTarget = { x: e.x, y: e.y + e.h + 1.0, z: e.z, label: 'SISYPHUS' };
        primaryIsBoss = true;
      } else if (isQ2Ouro && !primaryIsBoss) {
        const d = Math.hypot(e.x - state.px, e.z - state.pz);
        if (d < nearestOuroDist) {
          nearestOuroDist = d;
          primaryTarget = { x: e.x, y: e.y + e.h + 0.8, z: e.z, label: `OUROBOROS (${state.nagaShards}/10)` };
        }
      }
    } else if (e.qMarker) {
      e.qMarker.visible = false;
    }
  });

  // Fall back to Gregor (!/?) or Gate 2027 as primary off-screen pointer when no quest boss is active!
  if (!primaryTarget) {
    if (gregState && state.gregorNpc) {
      primaryTarget = { x: state.gregorNpc.x, y: state.gregorNpc.y + 2.8, z: state.gregorNpc.z, label: gregState === 'goldQuery' ? 'TURN IN · GREGOR' : 'GREGOR' };
    } else if (state.portalUnlocked && state.gateMarker) {
      primaryTarget = { x: 0, y: state.gateMarker.baseY, z: -124, label: 'GATE 2027' };
    }
  }

  // 4. OFF-SCREEN SCREEN-EDGE DIRECTIONAL INDICATOR ARROW + DISTANCE!
  if (!edgeMarker || state.mode !== 'playing' || !primaryTarget) {
    if (edgeMarker) edgeMarker.hidden = true;
    return;
  }

  _projVec.set(primaryTarget.x, primaryTarget.y, primaryTarget.z);
  _projVec.project(camera);
  const behind = _projVec.z > 1.0;
  let nx = _projVec.x, ny = _projVec.y;
  if (behind) { nx = -nx; ny = -ny; }

  const onScreen = !behind && Math.abs(nx) < 0.88 && Math.abs(ny) < 0.82;
  if (onScreen) {
    edgeMarker.hidden = true;
    return;
  }

  // Clamp direction onto viewport edge margin with smooth rotation arrow
  const ang = Math.atan2(ny, nx);
  const w = viewport.clientWidth || window.innerWidth;
  const h = viewport.clientHeight || window.innerHeight;
  const padX = 68, padY = 64;
  const rx = w * 0.5 - padX, ry = h * 0.5 - padY;
  const cosA = Math.cos(ang), sinA = Math.sin(ang);
  const scale = Math.min(rx / Math.max(0.0001, Math.abs(cosA)), ry / Math.max(0.0001, Math.abs(sinA)));
  const sx = w * 0.5 + cosA * scale;
  const sy = h * 0.5 - sinA * scale;

  const distM = Math.round(Math.hypot(primaryTarget.x - state.px, primaryTarget.z - state.pz));
  edgeMarker.hidden = false;
  edgeMarker.classList.toggle('is-boss', primaryIsBoss);
  edgeMarker.style.left = `${sx.toFixed(1)}px`;
  edgeMarker.style.top = `${sy.toFixed(1)}px`;
  if (edgeArrow) edgeArrow.style.transform = `rotate(${(90 - (ang * 180 / Math.PI)).toFixed(1)}deg)`;
  if (edgeLabel) edgeLabel.textContent = `${primaryTarget.label} · ${distM}m`;
}

// =========================================================================
// SOLID WALL-SLIDING COLLISION (PLAYER) + OBSTACLE-AVOIDING STEERING (ENEMIES)
// =========================================================================
function resolveCircleWallSlide(x, z, curY = 0, radius = 0.65) {
  let rx = Math.max(-WORLD_HALF + radius, Math.min(WORLD_HALF - radius, x));
  let rz = Math.max(-WORLD_HALF + radius, Math.min(WORLD_HALF - radius, z));
  const cols = getNearbyColliders(rx, rz, radius + 1.8);
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (curY >= c.topY - 0.52) continue;
      const cx = Math.max(c.minX, Math.min(rx, c.maxX));
      const cz = Math.max(c.minZ, Math.min(rz, c.maxZ));
      const dx = rx - cx, dz = rz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < radius * radius) {
        if (d2 > 0.00001) {
          const d = Math.sqrt(d2);
          rx += (dx / d) * (radius - d + 0.004);
          rz += (dz / d) * (radius - d + 0.004);
        } else {
          // Center inside AABB: push cleanly out of nearest edge!
          const dl = Math.abs(rx - c.minX), dr = Math.abs(c.maxX - rx);
          const dt2 = Math.abs(rz - c.minZ), db = Math.abs(c.maxZ - rz);
          const m = Math.min(dl, dr, dt2, db);
          if (m === dl) rx = c.minX - radius - 0.05;
          else if (m === dr) rx = c.maxX + radius + 0.05;
          else if (m === dt2) rz = c.minZ - radius - 0.05;
          else rz = c.maxZ + radius + 0.05;
        }
      }
    }
  }
  return [rx, rz];
}

function steerMoveAroundWalls(e, desiredVx, desiredVz, dt, rad = 0.95) {
  // Always eject cleanly first if overlapping any collider edge
  const [ex, ez] = resolveCircleWallSlide(e.x, e.z, e.y + 0.6, rad);
  e.x = ex; e.z = ez;

  const spd = Math.hypot(desiredVx, desiredVz);
  if (spd < 0.12) {
    e.moveVx = damp(e.moveVx || 0, 0, 12, dt);
    e.moveVz = damp(e.moveVz || 0, 0, 12, dt);
    return false;
  }

  if (e.avoidLockT > 0) e.avoidLockT = Math.max(0, e.avoidLockT - dt);
  const baseAng = Math.atan2(desiredVz, desiredVx);
  const lookDist = Math.max(rad * 1.55 + 1.25, spd * dt * 6.0);
  const side = e.avoidSide || 1;

  // Test straight ahead first; if blocked, COMMIT to the locked avoidSide (prevents left-right wall-dance spinning!)
  const probeClear = (ang, distM) => {
    const tx = e.x + Math.cos(ang) * distM;
    const tz = e.z + Math.sin(ang) * distM;
    const mx = e.x + Math.cos(ang) * (distM * 0.5);
    const mz = e.z + Math.sin(ang) * (distM * 0.5);
    return !isBlocked(mx, mz, e.y + 0.6, rad) && !isBlocked(tx, tz, e.y + 0.6, rad);
  };

  let chosenAng = null;
  if (probeClear(baseAng, lookDist)) {
    chosenAng = baseAng;
  } else {
    // Check committed side first (0.45..1.75 rad) so entity smoothly arcs around corners without oscillating!
    const primaryAngles = [side * 0.45, side * 0.90, side * 1.35, side * 1.75];
    for (let i = 0; i < primaryAngles.length; i++) {
      if (probeClear(baseAng + primaryAngles[i], lookDist)) {
        chosenAng = baseAng + primaryAngles[i];
        if (e.avoidLockT <= 0) e.avoidLockT = 1.25;
        break;
      }
    }
    // Only consider opposite side if committed side is completely blocked AND lock has expired (or dead-end)
    if (chosenAng === null) {
      const oppAngles = [-side * 0.50, -side * 1.00, -side * 1.50];
      for (let i = 0; i < oppAngles.length; i++) {
        if (probeClear(baseAng + oppAngles[i], lookDist)) {
          chosenAng = baseAng + oppAngles[i];
          e.avoidSide = -side;
          e.avoidLockT = 1.55;
          break;
        }
      }
    }
  }

  let targetVx = 0, targetVz = 0;
  if (chosenAng !== null) {
    targetVx = Math.cos(chosenAng) * spd;
    targetVz = Math.sin(chosenAng) * spd;
  } else {
    // Deep corner pocket: probe 8 cardinal directions for widest open exit without flipping wildly
    let bestA = baseAng + Math.PI;
    let bestScore = -1;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      let score = 0;
      if (!isBlocked(e.x + Math.cos(a) * (rad + 1.2), e.z + Math.sin(a) * (rad + 1.2), e.y + 0.6, rad)) score += 1;
      if (!isBlocked(e.x + Math.cos(a) * (rad + 3.0), e.z + Math.sin(a) * (rad + 3.0), e.y + 0.6, rad)) score += 2;
      if (score > bestScore) { bestScore = score; bestA = a; }
    }
    targetVx = Math.cos(bestA) * spd * 0.75;
    targetVz = Math.sin(bestA) * spd * 0.75;
    e.avoidLockT = 1.6;
  }

  // Smooth velocity inertia prevents sudden 180-degree jitter snaps!
  e.moveVx = damp(e.moveVx || 0, targetVx, 8.5, dt);
  e.moveVz = damp(e.moveVz || 0, targetVz, 8.5, dt);

  const [nx, nz] = resolveCircleWallSlide(e.x + e.moveVx * dt, e.z + e.moveVz * dt, e.y + 0.6, rad);
  e.x = nx; e.z = nz;

  // Anti-stuck watchdog: if no real progress after 1.1s, cleanly redirect onto open space (or repick patrol)
  e.stuckT = (e.stuckT || 0) + dt;
  if (e.stuckT >= 1.1) {
    const moved = Math.hypot(e.x - (e.lastX ?? e.x), e.z - (e.lastZ ?? e.z));
    if (moved < 0.55) {
      e.avoidSide = -(e.avoidSide || 1);
      e.avoidLockT = 1.6;
      if (!e.alerted) {
        const [px, pz] = pickPatrolWaypoint(e.homeX || e.x, e.homeZ || e.z, rad, e.x, e.z);
        e.patrolX = px; e.patrolZ = pz; e.patrolWait = 1.2; e.patrolTimer = 6.0;
        e.moveVx = 0; e.moveVz = 0;
      } else {
        const [ux, uz] = findSafeSpawnPos(e.x + Math.cos(baseAng + e.avoidSide * 1.1) * 2.2, e.z + Math.sin(baseAng + e.avoidSide * 1.1) * 2.2, rad);
        e.x = ux; e.z = uz;
      }
    }
    e.lastX = e.x; e.lastZ = e.z; e.stuckT = 0;
  }
  return chosenAng !== null;
}

function isBlocked(wx, wz, curY = 0, radius = 0.62) {
  if (Math.abs(wx) > WORLD_HALF || Math.abs(wz) > WORLD_HALF) return true;
  const cols = getNearbyColliders(wx, wz, radius + 0.2);
  for (let i = 0; i < cols.length; i++) {
    const c = cols[i];
    if (wx + radius > c.minX && wx - radius < c.maxX && wz + radius > c.minZ && wz - radius < c.maxZ) {
      if (curY < c.topY - 0.52) return true;
    }
  }
  return false;
}

function tryAutoMantle(nx, nz) {
  // If jumping near the top ledge of a car, crate, roof or terrace (< 1.15m above feet), vault cleanly onto it!
  if (state.onGround || state.vy < -6) return false;
  const cols = getNearbyColliders(nx, nz, 0.85);
  for (let i = 0; i < cols.length; i++) {
    const c = cols[i];
    if (nx + 0.65 > c.minX && nx - 0.65 < c.maxX && nz + 0.65 > c.minZ && nz - 0.65 < c.maxZ) {
      const diff = c.topY - state.py;
      if (diff > 0.15 && diff <= 1.15) {
        state.py = c.topY + 0.05;
        state.vy = 2.5;
        state.px = nx; state.pz = nz;
        window.DoomAudio?.sfxSnowStep();
        return true;
      }
    }
  }
  return false;
}

function hasLOS(x1, z1, x2, z2) {
  const losList = state.losColliders.length ? state.losColliders : state.colliders;
  const dist = Math.hypot(x2 - x1, z2 - z1), steps = Math.ceil(dist / 2.2);
  for (let i = 1; i < steps; i++) {
    const t = i / steps, x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t;
    for (let j = 0; j < losList.length; j++) {
      const c = losList[j];
      if (x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ) return false;
    }
  }
  return true;
}

// =========================================================================
// POOLED VFX, CACHED MATERIALS, SHELLS, DECALS & HORIZON COMPASS (ZERO LEAKS!)
// =========================================================================
const inkShardGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
const inkMatCache = new Map();
const inkShardPool = [];
function getInkShardMat(hex) {
  let m = inkMatCache.get(hex);
  if (!m) { m = new THREE.MeshBasicMaterial({ color: hex }); inkMatCache.set(hex, m); }
  return m;
}
function spawnInkBurst(x, y, z, color, count = 16, speed = 8.5) {
  if (state.particles.length > 90) count = Math.min(count, 5);
  const mat = getInkShardMat(color);
  for (let i = 0; i < count; i++) {
    const m = inkShardPool.length ? inkShardPool.pop() : new THREE.Mesh(inkShardGeo, mat);
    m.material = mat;
    m.position.set(x, y, z);
    levelGroup.add(m);
    const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * speed;
    state.particles.push({ mesh: m, vx: Math.cos(a) * sp, vy: 2 + Math.random() * speed * 0.9, vz: Math.sin(a) * sp, life: 0.42 + Math.random() * 0.45 });
  }
}

const DECAL_GEO = new THREE.PlaneGeometry(1, 1);
const DECAL_INK_MAT = new THREE.MeshBasicMaterial({ map: TEX.inkDecal, transparent: true, opacity: 0.85, depthWrite: false });
const DECAL_RED_MAT = new THREE.MeshBasicMaterial({ map: TEX.redDecal, transparent: true, opacity: 0.85, depthWrite: false });
function addSnowDecal(x, y, z, isCrimson = false, size = 1.8) {
  if (state.decals.length > 44) { const old = state.decals.shift(); levelGroup.remove(old); }
  const d = new THREE.Mesh(DECAL_GEO, isCrimson ? DECAL_RED_MAT : DECAL_INK_MAT);
  d.scale.set(size, size, 1);
  d.rotation.x = -Math.PI / 2; d.rotation.z = Math.random() * Math.PI * 2;
  d.position.set(x, y + 0.03, z); levelGroup.add(d); state.decals.push(d);
}

const shellHullGeo = new THREE.CylinderGeometry(0.020, 0.020, 0.056, 8);
const shellBrassGeo = new THREE.CylinderGeometry(0.0215, 0.0215, 0.020, 8);
const shellHullMat = new THREE.MeshToonMaterial({ color: 0xe6e0d2, map: DISTRESSED_INK_MAP, gradientMap: TOON_GRADIENT });
const shellBrassMat = new THREE.MeshBasicMaterial({ color: 0xc8b272 });
const shellInkOlMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide });
function ejectPhysicalShell(sideOff = 0) {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(shellHullGeo, shellHullMat); hull.position.y = 0.01;
  const hullOl = new THREE.Mesh(shellHullGeo, shellInkOlMat); hullOl.scale.set(1.18, 1.05, 1.18); hull.add(hullOl);
  const brass = new THREE.Mesh(shellBrassGeo, shellBrassMat); brass.position.y = -0.024;
  g.add(hull, brass);
  const rx = Math.cos(state.yaw), rz = -Math.sin(state.yaw), fx = -Math.sin(state.yaw), fz = -Math.cos(state.yaw);
  g.position.set(state.px + rx * (0.28 + sideOff) + fx * 0.4, state.py + EYE_H - 0.2, state.pz + rz * (0.28 + sideOff) + fz * 0.4);
  levelGroup.add(g);
  state.shells.push({ mesh: g, vx: rx * (1.8 + Math.random() * 1.4) - fx * 1.4, vy: 2.6 + Math.random(), vz: rz * (1.8 + Math.random() * 1.4) - fz * 1.4, life: 6.0 });
}

// =========================================================================
// LOVECRAFTIAN HORROR-COMIC 3D PROJECTILE BOLTS & PLAYER BULLET TRACERS
// Shared geometries & materials (ZERO ping-pong spheres, ZERO GC churn!)
// =========================================================================
const projHeadGeo = new THREE.ConeGeometry(0.18, 0.82, 5); projHeadGeo.rotateX(Math.PI * 0.5);
const projTailGeo = new THREE.ConeGeometry(0.13, 1.35, 5); projTailGeo.rotateX(-Math.PI * 0.5);
const projFinGeo = new THREE.BoxGeometry(0.46, 0.04, 0.58);
const projCoreWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf4f0e4 });
const projCoreRedMat = new THREE.MeshBasicMaterial({ color: 0xff2820 });
const projTailWhiteMat = new THREE.MeshBasicMaterial({ color: 0xd8d2c4, transparent: true, opacity: 0.72 });
const projTailRedMat = new THREE.MeshBasicMaterial({ color: 0xd81e18, transparent: true, opacity: 0.78 });
const projInkMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
const projOlMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide });

function createComicProjectileMesh(isCrimson = false, isBoss = false) {
  const root = new THREE.Group();
  const spin = new THREE.Group();
  spin.name = 'Spin';
  const sc = isBoss ? 1.38 : 1.02;

  // Razor-sharp spearhead core + heavy hand-inked pitch-black outline
  const head = new THREE.Mesh(projHeadGeo, isCrimson ? projCoreRedMat : projCoreWhiteMat);
  head.position.z = 0.28;
  const headOl = new THREE.Mesh(projHeadGeo, projOlMat);
  headOl.scale.set(1.26, 1.12, 1.26);
  head.add(headOl);
  spin.add(head);

  // Crossed pitch-black comic ink fins flaring backward
  const fin1 = new THREE.Mesh(projFinGeo, projInkMat);
  fin1.position.z = -0.18;
  const fin2 = new THREE.Mesh(projFinGeo, projInkMat);
  fin2.position.z = -0.18; fin2.rotation.z = Math.PI * 0.5;
  spin.add(fin1, fin2);

  // Tapered ink-streak energy tail behind the spearhead
  const tail = new THREE.Mesh(projTailGeo, isCrimson ? projTailRedMat : projTailWhiteMat);
  tail.position.z = -0.78;
  spin.add(tail);

  spin.scale.setScalar(sc);
  root.add(spin);
  return root;
}

// Fast graphic-novel bullet tracer streak from muzzle -> target/distance (visual polish ONLY!)
const BULLET_HOLE_GEO = new THREE.PlaneGeometry(0.28, 0.28);
const BULLET_HOLE_MAT = new THREE.MeshBasicMaterial({
  map: TEX.inkDecal, color: 0x050505, transparent: true, opacity: 0.92,
  depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3
});
const MUZZLE_RING_GEO = new THREE.RingGeometry(0.08, 0.14, 16);
const CHARGE_ORB_GEO = new THREE.IcosahedronGeometry(0.32, 1);

function raycastWallImpact(ox, oy, oz, dx, dy, dz, maxD = 54) {
  const step = 0.75;
  for (let d = 1.4; d <= maxD; d += step) {
    const px = ox + dx * d, py = oy + dy * d, pz = oz + dz * d;
    if (Math.abs(px) > WORLD_HALF || Math.abs(pz) > WORLD_HALF) return null;
    const cols = getNearbyColliders(px, pz, 0.45);
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (px >= c.minX && px <= c.maxX && pz >= c.minZ && pz <= c.maxZ && py <= c.topY && py >= (c.minY ?? -20)) {
        // Compute nearest face normal cleanly
        const dl = Math.abs(px - c.minX), dr = Math.abs(c.maxX - px);
        const dn = Math.abs(pz - c.minZ), ds = Math.abs(c.maxZ - pz);
        const dt = Math.abs(c.topY - py);
        const m = Math.min(dl, dr, dn, ds, dt);
        let nx = 0, ny = 0, nz = 0, hx = px, hy = py, hz = pz;
        if (m === dl) { nx = -1; hx = c.minX - 0.03; }
        else if (m === dr) { nx = 1; hx = c.maxX + 0.03; }
        else if (m === dn) { nz = -1; hz = c.minZ - 0.03; }
        else if (m === ds) { nz = 1; hz = c.maxZ + 0.03; }
        else { ny = 1; hy = c.topY + 0.03; }
        return { x: hx, y: hy, z: hz, nx, ny, nz, dist: d };
      }
    }
    const gy = getTerrainHeight(px, pz);
    if (py <= gy + 0.04) return { x: px, y: gy + 0.04, z: pz, nx: 0, ny: 1, nz: 0, dist: d };
  }
  return null;
}

function addBulletHoleDecal(x, y, z, nx, ny, nz, isShotgun = false) {
  const m = new THREE.Mesh(BULLET_HOLE_GEO, BULLET_HOLE_MAT);
  m.position.set(x, y, z);
  m.lookAt(x + nx, y + ny, z + nz);
  m.rotation.z = Math.random() * Math.PI * 2;
  m.scale.setScalar(isShotgun ? (0.65 + Math.random() * 0.45) : (1.1 + Math.random() * 0.35));
  levelGroup.add(m);
  state.bulletHoles.push(m);
  if (state.bulletHoles.length > 48) levelGroup.remove(state.bulletHoles.shift());
}

function spawnMuzzleSmoke(x, y, z, dirX, dirZ, isShotgun = false) {
  // 1. Expanding ink-white comic muzzle shock-ring
  const rMat = new THREE.MeshBasicMaterial({ color: 0xf4f0e4, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false });
  const ring = new THREE.Mesh(MUZZLE_RING_GEO, rMat);
  ring.position.set(x, y, z);
  ring.lookAt(x + dirX, y, z + dirZ);
  levelGroup.add(ring);
  state.muzzleSmokes.push({ mesh: ring, mat: rMat, vx: dirX * 2.2, vy: 0.15, vz: dirZ * 2.2, grow: isShotgun ? 8.5 : 5.5, life: 0.14, maxLife: 0.14 });

  // 2. Soft rising gunpowder ink-smoke puff
  const sMat = new THREE.SpriteMaterial({ map: TEX.steamPuff, color: 0xded9cb, transparent: true, opacity: isShotgun ? 0.44 : 0.30, depthWrite: false });
  const sp = new THREE.Sprite(sMat);
  sp.position.set(x + dirX * 0.15, y + 0.04, z + dirZ * 0.15);
  sp.scale.setScalar(isShotgun ? 0.52 : 0.32);
  levelGroup.add(sp);
  state.muzzleSmokes.push({ mesh: sp, mat: sMat, vx: dirX * 1.1 + (Math.random() - 0.5) * 0.5, vy: 1.35, vz: dirZ * 1.1 + (Math.random() - 0.5) * 0.5, grow: 2.2, life: 0.42, maxLife: 0.42 });
}

const SLASH_SMEAR_GEO = new THREE.TorusGeometry(1.05, 0.14, 6, 18, Math.PI * 0.92);
function spawnSlashSmear(x, y, z, yaw, pitch = 0, roll = 0, col = 0xf4f0e4, scale = 1.0) {
  const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false });
  const m = new THREE.Mesh(SLASH_SMEAR_GEO, mat);
  m.position.set(x, y, z);
  m.rotation.order = 'YXZ';
  m.rotation.set(pitch + Math.PI * 0.5, yaw, roll);
  m.scale.set(scale * 0.7, scale * 1.15, scale * 0.35);
  levelGroup.add(m);
  state.slashSmears.push({ mesh: m, mat, life: 0.17, maxLife: 0.17, spinZ: (roll >= 0 ? 1 : -1) * 5.2, baseScale: scale });
}

function spawnDirectionalInkBurst(x, y, z, dirX, dirZ, col = 0x050505, count = 8) {
  for (let i = 0; i < count; i++) {
    const m = inkShardPool.length ? inkShardPool.pop() : new THREE.Mesh(inkShardGeo, getInkShardMat(col));
    m.material = getInkShardMat(col);
    m.position.set(x, y, z);
    m.scale.set(0.65 + Math.random() * 0.85, 0.65 + Math.random() * 0.85, 1.3 + Math.random() * 1.1);
    levelGroup.add(m);
    const spd = 6.5 + Math.random() * 9.5;
    state.particles.push({
      mesh: m,
      vx: dirX * spd + (Math.random() - 0.5) * 4.2,
      vy: 1.8 + Math.random() * 4.6,
      vz: dirZ * spd + (Math.random() - 0.5) * 4.2,
      life: 0.28 + Math.random() * 0.24
    });
  }
}

function spawnBulletTracer(startPos, endPos, isRevolver = false) {
  const geo = new THREE.BufferGeometry().setFromPoints([startPos, endPos]);
  const mat = new THREE.LineBasicMaterial({
    color: isRevolver ? 0xfff6dc : 0xeae5d6,
    transparent: true,
    opacity: isRevolver ? 0.92 : 0.68
  });
  const line = new THREE.Line(geo, mat);
  levelGroup.add(line);
  state.lightningArcs.push({ line, geo, mat, life: isRevolver ? 0.11 : 0.08, maxLife: isRevolver ? 0.11 : 0.08 });
}

function spawnBossShockwave(x, y, z) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 1.5, 32),
    new THREE.MeshBasicMaterial({ color: 0xebe6d8, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
  );
  ring.rotation.x = -Math.PI / 2; ring.position.set(x, y + 0.16, z);
  levelGroup.add(ring);
  state.shockwaves.push({ mesh: ring, x, y, z, rad: 1.2, maxRad: 32, speed: 16.5, hitPlayer: false });
  state.shake = Math.max(state.shake, 0.12);
  window.DoomAudio?.sfxBFG();
}

function launchInkFirework() {
  const x = (Math.random() - 0.5) * 140, y = 26 + Math.random() * 18, z = (Math.random() - 0.5) * 140;
  const mat = new THREE.MeshBasicMaterial({ color: 0xf0eee8 });
  for (let i = 0; i < 20; i++) {
    const m = new THREE.Mesh(inkShardGeo, mat); m.position.set(x, y, z); levelGroup.add(m);
    const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1), sp = 6 + Math.random() * 10;
    state.particles.push({ mesh: m, vx: Math.sin(ph) * Math.cos(th) * sp, vy: Math.cos(ph) * sp + 2, vz: Math.sin(ph) * Math.sin(th) * sp, life: 0.9 + Math.random() * 0.5 });
  }
  if (state.mode === 'playing') window.DoomAudio?.sfxFireworkDistant();
}

function renderCompass() {
  const w = compassCanvas.width, h = compassCanvas.height;
  cctx.clearRect(0, 0, w, h);
  const cx = w / 2;
  // Subtle horizontal divider separating POI Lane (top) and Cardinal Ticks (bottom)
  cctx.fillStyle = 'rgba(230,228,222,0.12)';
  cctx.fillRect(14, h * 0.50, w - 28, 1);

  const drawMark = (angRad, label, col = '#e6e4de', bold = false, yPos = h * 0.74, fontSize = 10) => {
    let diff = angRad - state.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > 1.35) return;
    const sx = cx - (diff / 1.35) * (w * 0.45);
    cctx.fillStyle = col;
    cctx.font = `${bold ? 900 : 700} ${fontSize}px "JetBrains Mono", monospace`;
    cctx.textAlign = 'center'; cctx.textBaseline = 'middle';
    cctx.fillText(label, sx, yPos);
  };

  // Bottom lane: Cardinal & Intercardinal directions (never collides with POIs!)
  [['N', 0], ['NW', Math.PI * 0.25], ['W', Math.PI * 0.5], ['SW', Math.PI * 0.75],
   ['S', Math.PI], ['SE', -Math.PI * 0.75], ['E', -Math.PI * 0.5], ['NE', -Math.PI * 0.25]].forEach(([lbl, a]) => {
    drawMark(a, lbl, lbl === 'N' ? '#ffffff' : 'rgba(230,228,222,0.52)', lbl.length === 1, h * 0.74, lbl.length === 1 ? 11 : 9);
  });

  // Top lane: Gregor [G], Active Quest Boss/Target [!], remaining Anchors [◆], & 2027 North Gate!
  if (state.gregorNpc) {
    const gAng = Math.atan2(-(state.gregorNpc.x - state.px), -(state.gregorNpc.z - state.pz));
    drawMark(gAng, 'G', '#9be3ad', true, h * 0.27, 11);
  }
  const qTarget = state.enemies.find((en) => en.alive && (
    (state.questStage === 1 && en.kind === 'sisyphus') ||
    (state.questStage === 2 && state.nagaShards < 10 && en.kind === 'ouroboros') ||
    (state.questStage === 3 && !state.hasEyeOfNaga && en.kind === 'sisyphus') ||
    (state.questStage === 4 && en.kind === 'bobo') ||
    (state.questStage === 9 && en.kind === 'dark_wojak')
  ));
  if (qTarget) {
    const qAng = Math.atan2(-(qTarget.x - state.px), -(qTarget.z - state.pz));
    drawMark(qAng, '!', '#ffffff', true, h * 0.27, 13);
  }
  state.anchors.forEach((an) => {
    if (!an.alive) return;
    const ang = Math.atan2(-(an.x - state.px), -(an.z - state.pz));
    drawMark(ang, '◆', '#b8b3a6', true, h * 0.27, 10);
  });
  const bossAng = Math.atan2(-state.px, -(-124 - state.pz));
  drawMark(bossAng, state.questStage === 4 ? 'BOBO' : '2027', '#ded9cb', true, h * 0.27, 10);

  // Center indicator notch
  cctx.fillStyle = '#ffffff';
  cctx.fillRect(cx - 1, 0, 2, 5);
  cctx.fillRect(cx - 1, h - 5, 2, 5);
}

// =========================================================================
// GREGOR THE BED BUG — 4-STAGE QUESTLINE, SISYPHUS TRUCE, BOBO AWAKENING,
// SECRET GREEN CANDLE [Q] & 101% MASTER PEPE CUTSCENE (100% ENGLISH!)
// =========================================================================
let cinematicTimer = null;
function showCinematicBanner(msg, durMs = 4600, gold = false) {
  if (!cinematicBanner) return;
  cinematicBanner.textContent = msg;
  cinematicBanner.classList.toggle('is-gold', !!gold);
  cinematicBanner.hidden = false;
  clearTimeout(cinematicTimer);
  if (durMs > 0) {
    cinematicTimer = setTimeout(() => { cinematicBanner.hidden = true; }, durMs);
  }
}

function updateQuestHUD() {
  if (!questTitle) return;
  const gcPct = Math.min(70, Math.round((state.greenCandleBonus / GREEN_CANDLE_BASE_DMG) * 100));
  if (state.questStage === 0) {
    questTitle.textContent = 'OBJECTIVE: SPEAK TO GREGOR [G]';
  } else if (state.questStage === 1) {
    questTitle.textContent = state.sisyphus1Defeated
      ? 'OBJECTIVE: RETURN TO GREGOR [G]'
      : 'OBJECTIVE: DEFEAT SISYPHUS IN THE VALLEY [!]';
  } else if (state.questStage === 2) {
    questTitle.textContent = state.nagaShards >= 10
      ? 'OBJECTIVE: RETURN 10 SHARDS TO GREGOR [G]'
      : `OBJECTIVE: NAGA EYE SHARDS (${Math.min(10, state.nagaShards)}/10)`;
  } else if (state.questStage === 3) {
    questTitle.textContent = state.hasEyeOfNaga
      ? 'OBJECTIVE: RETURN THE EYE OF NAGA TO GREGOR [G]'
      : 'OBJECTIVE: LOWER SISYPHUS HP BY 30% [!]';
  } else if (state.questStage === 4) {
    questTitle.textContent = 'OBJECTIVE: DEFEAT BOBO ON THE NORTH ACROPOLIS';
  } else if (state.questStage === 5) {
    questTitle.textContent = 'ENTER GATE 2027 · OR SPEAK TO GREGOR [G]';
  } else if (state.questStage === 6) {
    questTitle.textContent = 'SPEAK TO GREGOR ONE FINAL TIME [G]';
  } else if (state.questStage === 7) {
    questTitle.textContent = 'OBJECTIVE: SPEAK TO GREGOR [!] TO MASTER THE HEART';
  } else if (state.questStage === 8) {
    questTitle.textContent = state.greenCandleBonus >= GREEN_CANDLE_TARGET_BONUS
      ? 'OBJECTIVE: GREEN CANDLE +70% — RETURN TO GREGOR [?]'
      : `OBJECTIVE: DEFEAT VALLEY MOBS TO EMPOWER GREEN CANDLE (+${gcPct}% / +70%)`;
  } else if (state.questStage === 9) {
    questTitle.textContent = 'OBJECTIVE: DEFEAT DARK WOJAK — THE SHADOW SELF';
  } else {
    questTitle.textContent = 'SECRET ENDING: NEW YEAR, NEW ME · ENTER GATE 2027';
  }
}

function spawnSisyphusForQuest(truceMode = false) {
  // Remove any leftover Sisyphus body before spawning fresh scripted encounter
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    if (state.enemies[i].kind === 'sisyphus') {
      if (state.enemies[i].qMarker) levelGroup.remove(state.enemies[i].qMarker);
      levelGroup.remove(state.enemies[i].root);
      state.enemies.splice(i, 1);
    }
  }
  // Wide-open North Boulevard coordinates (100% clear of all corner buildings!)
  const rawX = truceMode ? -4 : 4;
  const rawZ = truceMode ? -68 : -38;
  const [sx, sz] = findSafeSpawnPos(rawX, rawZ, 2.2);
  const sis = spawnEnemy('sisyphus', sx, sz, false);
  sis.truceMode = truceMode;
  sis.alerted = true;
  state.totalEnemies = state.enemies.length;
  window.DoomAudio?.sfxBFG();
  return sis;
}

function summonBoboBoss(isRespawn = false) {
  // Ensure no duplicate live Bobo
  if (state.enemies.some((en) => en.alive && en.kind === 'bobo')) return;
  state.boboSpawned = true;
  if (!isRespawn) state.questStage = 4;
  const bobo = spawnEnemy('bobo', 0, -108, true);
  // Crimson aura point light wrapping Bobo!
  const aura = new THREE.PointLight(0xff2218, 9.0, 26, 1.3);
  aura.position.set(0, 3.2, 0);
  bobo.root.add(aura);
  state.totalEnemies = state.enemies.length;
  state.bossAwake = true;
  bossBarWrap.hidden = false;
  bossNameEl.textContent = bobo.name;
  bossFill.style.width = '100%';
  state.realmTarget = 0.72;
  window.DoomAudio?.setBossMode(true);
  window.DoomAudio?.sfxBFG();
  showAlert(isRespawn ? 'BOBO HAS RESPAWNED ON THE NORTH ACROPOLIS' : 'GREGOR CASTS THE RITUAL — BOBO HAS RISEN!');
  updateQuestHUD();
  updateHUD();
}

function clearMovementInputs() {
  for (const k in keys) keys[k] = false;
  touchMove.up = touchMove.down = touchMove.left = touchMove.right = false;
  touchMove.x = 0; touchMove.y = 0;
  if (touchStickKnob) touchStickKnob.style.transform = 'translate(0px, 0px)';
  state.vx = 0; state.vz = 0;
  state.sliding = false; state.dashTime = 0;
}

// =========================================================================
// STEP-BY-STEP DIALOGUE ENGINE & 5 DETAILED 3D CINEMA CUTSCENES (SPACE-ONLY SKIP!)
// =========================================================================
let activeDialogue = null; // { stageTag, title, preview, steps: [{ speaker, text, isThought }], idx, onComplete }

function renderDialogueStep() {
  if (!activeDialogue) return;
  const s = activeDialogue.steps[activeDialogue.idx];
  if (gregorSpeaker) gregorSpeaker.textContent = s.speaker;
  gregorStageTag.textContent = activeDialogue.stageTag;
  gregorTitle.textContent = activeDialogue.title;
  gregorBody.innerHTML = s.isThought
    ? `<p class="gregor-thought">${s.text}</p>`
    : `<p>${s.text}</p>`;
  const isLast = activeDialogue.idx >= activeDialogue.steps.length - 1;
  gregorQuestPreview.innerHTML = isLast ? activeDialogue.preview : '<i>Press <b>[SPACE]</b> to continue...</i>';
  if (gregorStepInd) gregorStepInd.textContent = `${activeDialogue.idx + 1} / ${activeDialogue.steps.length}`;
  if (gregorAcceptBtn) gregorAcceptBtn.textContent = isLast ? '[SPACE] ACCEPT' : '[SPACE] NEXT';
  comicDialogue.setSpeaker(s.speaker, !!s.isThought);
}

function startStepDialogue(cfg) {
  if (state.mode !== 'playing') return;
  clearMovementInputs();
  state.mode = 'dialogue';
  activeDialogue = { ...cfg, idx: 0 };
  if (document.pointerLockElement) document.exitPointerLock();
  if (edgeMarker) edgeMarker.hidden = true;
  window.DoomAudio?.setDialogueDuck?.(true);
  window.DoomAudio?.sfxMenuSelect?.();
  renderDialogueStep();
  gregorModal.hidden = false;
  const firstStep = activeDialogue.steps[0];
  comicDialogue.open(firstStep?.speaker || 'GREGOR', !!firstStep?.isThought);
}

function advanceDialogueStep() {
  if (state.mode !== 'dialogue' || !activeDialogue) return;
  window.DoomAudio?.sfxMenuMove?.();
  if (activeDialogue.idx < activeDialogue.steps.length - 1) {
    activeDialogue.idx += 1;
    renderDialogueStep();
    return;
  }
  const doneCb = activeDialogue.onComplete;
  activeDialogue = null;
  gregorModal.hidden = true;
  comicDialogue.close();
  window.DoomAudio?.setDialogueDuck?.(false);
  if (doneCb) doneCb();
}

function setCinemaSub(text, style = '') {
  if (!cinemaSubtitle) return;
  if (!text) { cinemaSubtitle.hidden = true; return; }
  cinemaSubtitle.textContent = text;
  cinemaSubtitle.className = 'cinema-subtitle' + (style ? ` is-${style}` : '');
  cinemaSubtitle.hidden = false;
}

function beginCutscene(kind, setupFn, updateFn, finishFn, duration) {
  clearMovementInputs();
  state.mode = 'cutscene';
  if (document.pointerLockElement) document.exitPointerLock();
  weaponRig.visible = false;
  gameHud.hidden = true;
  if (edgeMarker) edgeMarker.hidden = true;
  if (interactPrompt) interactPrompt.hidden = true;
  if (cinemaOverlay) cinemaOverlay.hidden = false;
  if (cinemaSkipBtn) cinemaSkipBtn.hidden = !IS_TOUCH;
  setCinemaSub('');
  const ctxObj = { kind, t: 0, duration, updateFn, finishFn, tempObjs: [], done: false };
  if (setupFn) setupFn(ctxObj);
  state.cutscene = ctxObj;
}

function finishActiveCutscene() {
  const cs = state.cutscene;
  if (!cs || cs.done) return;
  cs.done = true;
  cs.tempObjs.forEach((o) => levelGroup.remove(o));
  cs.tempObjs = [];
  state.cutscene = null;
  if (cinemaOverlay) cinemaOverlay.hidden = true;
  if (cinemaSkipBtn) cinemaSkipBtn.hidden = true;
  setCinemaSub('');
  if (cs.finishFn) cs.finishFn(cs);
  if (state.mode === 'cutscene') {
    state.mode = 'playing';
    gameHud.hidden = false;
    weaponRig.visible = true;
    updateQuestHUD();
    updateHUD();
    safePointerLock();
  }
}

// CUTSCENE 1: SISYPHUS ARRIVAL IN THE VALLEY (Quest 1 & Quest 3 — 4.4s!)
function playSisyphusArrivalCutscene(truceMode = false) {
  const sis = spawnSisyphusForQuest(truceMode);
  const sy = sis.y;
  beginCutscene(
    'sisyphus_arrival',
    (cs) => {
      cs.sis = sis;
      cs.startX = sis.x; cs.startZ = sis.z;
      cs.camStart = new THREE.Vector3(state.px, state.py + EYE_H, state.pz);
      cs.burstDone = false;
      window.DoomAudio?.sfxBFG();
      setCinemaSub(truceMode ? 'SISYPHUS RETURNS TO THE VALLEY' : 'THE HEAVY BURDEN — SISYPHUS AWAKENS', 'gold');
    },
    (cs, dt) => {
      const t = cs.t;
      const p = Math.min(1, t / 1.8);
      const ease = p * p * (3 - 2 * p);
      // Dramatic low-angle orbital tracking shot around Sisyphus & his rune boulder!
      const orbitAng = 0.65 + t * 0.42;
      const targetCam = new THREE.Vector3(
        cs.sis.x + Math.cos(orbitAng) * 10.5,
        sy + 3.4 - Math.sin(p * Math.PI) * 0.6,
        cs.sis.z + Math.sin(orbitAng) * 10.5
      );
      camera.position.lerpVectors(cs.camStart, targetCam, ease);
      camera.lookAt(cs.sis.x, sy + 2.1, cs.sis.z);
      if (t > 0.6 && !cs.burstDone) {
        cs.burstDone = true;
        spawnInkBurst(cs.sis.x, sy + 1.4, cs.sis.z, 0x000000, 32, 10);
        spawnInkBurst(cs.sis.x, sy + 1.8, cs.sis.z, 0xf6c945, 18, 8);
      }
      if (cs.sis.j.boulderPivot) cs.sis.j.boulderPivot.rotation.x -= dt * 2.6;
      cs.sis.animT += dt; poseEnemy3D(cs.sis, dt);
    },
    () => {
      showAlert(truceMode
        ? 'QUEST 3 — LOWER SISYPHUS HP BY 30% TO FORCE A TRUCE [!]'
        : 'QUEST 1 — DEFEAT SISYPHUS AND CLAIM SISYPHUS\'S SPHERE [!]');
    },
    4.2
  );
}

// CUTSCENE 2: FORGING THE EYE OF NAGA (Quest 3 after Sisyphus 70% Truce — 5.2s!)
function playForgeEyeCutscene(sisEnemy) {
  beginCutscene(
    'forge_eye',
    (cs) => {
      cs.sis = sisEnemy;
      cs.sx = sisEnemy.x; cs.sy = sisEnemy.y; cs.sz = sisEnemy.z;
      cs.slammed = false;
      // 10 Orbiting Golden Naga Eye Shards spiraling beneath Sisyphus's boulder!
      cs.shards = [];
      const shardGeo = new THREE.OctahedronGeometry(0.24, 0);
      const shardMat = new THREE.MeshBasicMaterial({ color: 0xf6c945 });
      for (let i = 0; i < 10; i++) {
        const m = new THREE.Mesh(shardGeo, shardMat);
        levelGroup.add(m); cs.tempObjs.push(m); cs.shards.push(m);
      }
      // Forged Luminous Eye of Naga Sphere (revealed on boulder slam!)
      const eyeMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0x22f068 })
      );
      eyeMesh.visible = false;
      levelGroup.add(eyeMesh); cs.tempObjs.push(eyeMesh); cs.eye = eyeMesh;
      const eyeLight = new THREE.PointLight(0x22f068, 0, 18, 1.4);
      levelGroup.add(eyeLight); cs.tempObjs.push(eyeLight); cs.eyeLight = eyeLight;
      setCinemaSub('SISYPHUS RAISES HIS BOULDER TO FORGE THE TEN SHARDS...', 'gold');
    },
    (cs, dt) => {
      const t = cs.t;
      const sx = cs.sx, sy = cs.sy, sz = cs.sz;
      const ang = 0.8 + t * 0.38;
      camera.position.set(sx + Math.cos(ang) * 9.5, sy + 3.2, sz + Math.sin(ang) * 9.5);
      camera.lookAt(sx, sy + 2.0, sz);

      if (t < 2.2) {
        // Shards spiral tighter toward center while boulder lifts high!
        const shrink = Math.max(0.2, 1 - t / 2.2);
        cs.shards.forEach((m, i) => {
          const a = t * 5.2 + (i * Math.PI * 2) / 10;
          m.position.set(sx + Math.cos(a) * 2.6 * shrink, sy + 1.1 + Math.sin(t * 4 + i) * 0.35, sz + Math.sin(a) * 2.6 * shrink);
          m.rotation.y += dt * 6;
        });
        if (cs.sis.j.boulderPivot) cs.sis.j.boulderPivot.position.y = 1.16 + Math.min(1.6, t * 0.85);
      } else {
        if (!cs.slammed) {
          cs.slammed = true;
          cs.shards.forEach((m) => { m.visible = false; });
          if (cs.sis.j.boulderPivot) cs.sis.j.boulderPivot.position.y = 1.16;
          cs.eye.visible = true;
          window.DoomAudio?.sfxBFG();
          window.DoomAudio?.sfxJackpot();
          spawnInkBurst(sx, sy + 1.5, sz, 0xf6c945, 36, 11);
          spawnInkBurst(sx, sy + 1.8, sz, 0x22f068, 28, 9);
          setCinemaSub('THE EYE OF NAGA IS FORGED!', 'emerald');
        }
        const fly = Math.min(1, (t - 2.2) / 2.4);
        const ex = sx + (state.px - sx) * fly;
        const ez = sz + (state.pz - sz) * fly;
        const ey = sy + 2.2 + Math.sin(fly * Math.PI) * 2.8;
        cs.eye.position.set(ex, ey, ez);
        cs.eye.scale.setScalar(1 + Math.sin(t * 10) * 0.14);
        cs.eyeLight.position.set(ex, ey, ez);
        cs.eyeLight.intensity = 10 * (1 - fly * 0.4);
        // Sisyphus gently fades out into mist after honoring the truce
        const fade = Math.max(0, 1 - (t - 2.8) / 2.0);
        cs.sis.root.traverse((o) => { if (o.isMesh && o.material) { o.material.transparent = true; o.material.opacity = fade; } });
      }
    },
    (cs) => {
      state.sisyphusTruceDone = true;
      state.hasEyeOfNaga = true;
      if (cs.sis) {
        if (cs.sis.qMarker) levelGroup.remove(cs.sis.qMarker);
        levelGroup.remove(cs.sis.root);
        const idx = state.enemies.indexOf(cs.sis);
        if (idx >= 0) state.enemies.splice(idx, 1);
      }
      showAlert('EYE OF NAGA FORGED — RETURN IT TO GREGOR [G]');
    },
    5.0
  );
}

// CUTSCENE 3: GREGOR'S SUMMONING RITUAL & BOBO'S RISE ON NORTH ACROPOLIS (Stage 4 — 6.4s!)
function playBoboSummonCutscene() {
  beginCutscene(
    'bobo_summon',
    (cs) => {
      cs.summoned = false;
      cs.candlesDropped = false;
      const gx = state.gregorNpc ? state.gregorNpc.x : -7.5;
      const gy = state.gregorNpc ? state.gregorNpc.y : 0;
      const gz = state.gregorNpc ? state.gregorNpc.z : 6.2;
      cs.gx = gx; cs.gy = gy; cs.gz = gz;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0xff2620 })
      );
      orb.position.set(gx, gy + 2.8, gz);
      levelGroup.add(orb); cs.tempObjs.push(orb); cs.orb = orb;
      window.DoomAudio?.sfxBFG();
      setCinemaSub('GREGOR CASTS THE RITUAL OF THE EYE OF NAGA...', 'crimson');
    },
    (cs, dt) => {
      const t = cs.t;
      const ay = getTerrainHeight(0, -108);
      if (t < 2.2) {
        // Part 1: Camera pulls back over Gregor's iron bed as the Eye ignites crimson!
        const p = t / 2.2;
        camera.position.set(cs.gx + 5.5 + p * 2.5, cs.gy + 3.2 + p * 2.4, cs.gz + 6.5);
        camera.lookAt(cs.gx, cs.gy + 2.2 + p * 1.2, cs.gz);
        cs.orb.position.y = cs.gy + 2.8 + p * 5.2;
        cs.orb.scale.setScalar(1 + p * 1.4);
        if (state.gregorNpc) {
          state.gregorNpc.legs.forEach((lg, idx) => { lg.rotation.z = Math.sin(t * 14 + idx) * 0.55; });
        }
        state.realmTarget = p * 0.55;
      } else {
        if (!cs.summoned) {
          cs.summoned = true;
          cs.orb.visible = false;
          summonBoboBoss(false);
          setCinemaSub('BOBO — KING OF THE BEAR MARKET — HAS RISEN!', 'crimson');
        }
        if (t > 3.0 && !cs.candlesDropped) {
          cs.candlesDropped = true;
          [[-12, -106], [12, -106], [-8, -116], [8, -116], [0, -100]].forEach(([cx, cz]) => spawnFallingCandle(cx, cz, 0));
          window.DoomAudio?.sfxBFG();
        }
        // Part 2: Dramatic sweeping showcase of colossal BOBO towering atop the +10.5m Acropolis!
        const p2 = Math.min(1, (t - 2.2) / 4.0);
        const orbit = -0.55 + p2 * 1.1;
        camera.position.set(Math.sin(orbit) * 16.5, ay + 4.8 + p2 * 2.2, -108 + Math.cos(orbit) * 16.5);
        camera.lookAt(0, ay + 3.8, -108);
        state.realmTarget = 0.82;
      }
      state.realmMode += (state.realmTarget - state.realmMode) * Math.min(1, dt * 2.2);
      inkPass.uniforms.uRealmMode.value = state.realmMode;
    },
    (cs) => {
      if (!cs.summoned) summonBoboBoss(false);
    },
    6.4
  );
}

// CUTSCENE 4: WOJAK 30% HP AWAKENING — 0.25x SLOW-MO CHEST ZOOM, RADIAL SHOCKWAVE & BASS DROP (5.4s!)
function triggerWojakAwakening() {
  if (state.awakened) return;
  state.awakened = true;
  state.hp = state.maxHp;
  state.armor = Math.min(100, state.armor + 50);
  state.pepeLevel = 2;

  beginCutscene(
    'awakening',
    (cs) => {
      cs.exploded = false;
      cs.wojakRig = createWojakHumanoidRig(false);
      cs.wojakRig.position.set(state.px, state.py, state.pz);
      cs.wojakRig.rotation.y = state.yaw;
      levelGroup.add(cs.wojakRig); cs.tempObjs.push(cs.wojakRig);
      cs.heartLight = new THREE.PointLight(0x28f572, 2.5, 18, 1.2);
      cs.heartLight.position.set(state.px, state.py + 1.65, state.pz);
      levelGroup.add(cs.heartLight); cs.tempObjs.push(cs.heartLight);

      cs.rings = [];
      const rGeo = new THREE.TorusGeometry(1.4, 0.16, 10, 32);
      const rMat = new THREE.MeshBasicMaterial({ color: 0x22f068 });
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(rGeo, rMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(state.px, state.py + 1.0 + i * 0.4, state.pz);
        levelGroup.add(ring); cs.tempObjs.push(ring); cs.rings.push(ring);
      }
      window.DoomAudio?.sfxAwakening?.();
      setCinemaSub('The 4chan Heart of the legendary Pepe beats once more in rhythm with his zeal to fight!', 'emerald');
    },
    (cs, dt) => {
      const t = cs.t;
      const fx = -Math.sin(state.yaw), fz = -Math.cos(state.yaw);
      const beat = 0.5 + 0.5 * Math.sin(t * 10.5);
      cs.heartLight.intensity = 4.0 + beat * 12.0;

      // Phase 1 (0 -> 2.4s): 0.25x dramatic slow-mo zoom directly onto Wojak's glowing emerald 4chan Heart!
      const zoomP = Math.min(1, t / 2.2);
      const easeZ = zoomP * zoomP * (3 - 2 * zoomP);
      const camDist = (t < 2.4) ? (3.8 - easeZ * 2.15) : (1.65 + Math.min(1, (t - 2.4) / 2.2) * 3.8);
      const shakeAmt = (t > 2.2 && t < 3.4) ? 0.18 : 0.025;
      camera.fov = (t < 2.4) ? (75 - easeZ * 24) : (51 + Math.min(1, (t - 2.4) / 1.4) * 28);
      camera.updateProjectionMatrix();
      camera.position.set(
        state.px + fx * camDist + (Math.random() - 0.5) * shakeAmt,
        state.py + 1.68 + (t > 2.4 ? (t - 2.4) * 0.22 : 0) + (Math.random() - 0.5) * shakeAmt,
        state.pz + fz * camDist
      );
      camera.lookAt(state.px, state.py + 1.66, state.pz);

      fxOverlay.style.boxShadow = `inset 0 0 ${Math.round(115 + beat * 125)}px rgba(34, 240, 104, ${(0.36 + beat * 0.44).toFixed(2)})`;
      if (Math.random() < dt * 10) spawnPixelHearts(state.px, state.py + 1.3, state.pz, 2, 0x36ff80);

      // Phase 2 (t = 2.4s): Radial shockwave bass-drop burst!
      if (t >= 2.4 && !cs.exploded) {
        cs.exploded = true;
        state.shockWave = 1.0;
        state.chromaFlash = 0.72;
        addTrauma(0.75);
        window.DoomAudio?.setAwakenedMusic?.(true);
        window.DoomAudio?.sfxBFG?.();
        spawnInkBurst(state.px, state.py + 1.5, state.pz, 0x22f068, 60, 14);
        spawnPixelHearts(state.px, state.py + 1.5, state.pz, 14, 0x36ff80);
        addGroundCrackDecal(state.px, state.py, state.pz, 6.2);
        for (let i = state.meteors.length - 1; i >= 0; i--) {
          levelGroup.remove(state.meteors[i].mesh);
          levelGroup.remove(state.meteors[i].mark);
        }
        state.meteors = [];
        state.realmTarget = -0.34;
      }

      cs.rings.forEach((ring, i) => {
        const sc = 0.4 + Math.max(0, t - 2.25 - i * 0.14) * 16;
        ring.scale.setScalar(sc);
        ring.position.y = state.py + 0.6 + (Math.max(0, t - 2.2) * 1.8 + i * 0.55);
      });
      state.realmMode += (state.realmTarget - state.realmMode) * Math.min(1, dt * 2.4);
      inkPass.uniforms.uRealmMode.value = state.realmMode;
    },
    () => {
      camera.fov = 75;
      camera.updateProjectionMatrix();
      fxOverlay.style.boxShadow = 'none';
      state.slowMoT = 1.6; // 0.25x post-awakening slow-motion snap!
      window.DoomAudio?.setAwakenedMusic?.(true);
      showAlert('AWAKENED — 2.8x DAMAGE · FULL HP · BOBO IS NOW VULNERABLE!');
    },
    5.4
  );
}

// CUTSCENE 5: SECRET 101% MASTER PEPE RETURN (Shadow Pan, Rim Light, Shoulder Pat -> Mist Dissolve — 12.2s!)
function startPepeSecretCutscene() {
  const gx = state.gregorNpc ? state.gregorNpc.x : -7.5;
  const gz = state.gregorNpc ? state.gregorNpc.z : 6.2;
  const wy = getTerrainHeight(gx + 3.4, gz + 3.2);
  state.px = gx + 3.4; state.pz = gz + 3.2; state.py = wy; state.smoothPy = wy;

  beginCutscene(
    'pepe_secret',
    (cs) => {
      window.DoomAudio?.setBossMode(false);
      window.DoomAudio?.setAwakenedMusic?.(false);
      window.DoomAudio?.sfxVictory?.();

      const pepeRoot = cloneStylized3D('npc_pepe', 0.022, false, true);
      cs.startX = gx - 2.6; cs.startZ = gz - 4.0;
      cs.endX = state.px - 1.25; cs.endZ = state.pz - 1.15;
      const startY = getTerrainHeight(cs.startX, cs.startZ);
      pepeRoot.position.set(cs.startX, startY, cs.startZ);
      pepeRoot.traverse((o) => {
        if (o.isMesh && o.material) { o.material.transparent = true; o.material.opacity = 0.0; }
      });
      levelGroup.add(pepeRoot); cs.tempObjs.push(pepeRoot);
      cs.pepe = pepeRoot;
      cs.armR = pepeRoot.getObjectByName('ArmR');
      cs.head = pepeRoot.getObjectByName('Head');
      cs.legL = pepeRoot.getObjectByName('LegL');
      cs.legR = pepeRoot.getObjectByName('LegR');

      const pepeLight = new THREE.PointLight(0x2cf274, 0.0, 18, 1.2);
      pepeLight.position.set(cs.startX, startY + 2.4, cs.startZ);
      levelGroup.add(pepeLight); cs.tempObjs.push(pepeLight);
      cs.light = pepeLight;

      const rim = new THREE.PointLight(0xa8ffc4, 0.0, 14, 1.4);
      rim.position.set(cs.startX - 1.4, startY + 3.1, cs.startZ - 1.4);
      levelGroup.add(rim); cs.tempObjs.push(rim);
      cs.rim = rim;

      cs.spoke = false; cs.patted = false; cs.notified101 = false;
      setCinemaSub('A familiar emerald shadow stirs behind the iron bed...', 'emerald');
    },
    (cs, dt) => {
      const t = cs.t;
      const p = cs.pepe;

      let alpha = 1.0;
      if (t < 2.2) alpha = Math.min(1, t / 2.1);
      else if (t > 8.8) alpha = Math.max(0, 1 - (t - 8.8) / 2.2);
      p.traverse((o) => { if (o.isMesh && o.material) o.material.opacity = alpha; });
      cs.light.intensity = alpha * 9.5;
      cs.rim.intensity = alpha * 6.5;

      const walkT = Math.max(0, Math.min(1, (t - 1.8) / 3.6));
      const easeW = walkT * walkT * (3 - 2 * walkT);
      const px = cs.startX + (cs.endX - cs.startX) * easeW;
      const pz = cs.startZ + (cs.endZ - cs.startZ) * easeW;
      const py = getTerrainHeight(px, pz);
      const stepBob = (walkT > 0 && walkT < 1) ? Math.abs(Math.sin(t * 6.5)) * 0.08 : 0;
      p.position.set(px, py + stepBob, pz);
      p.rotation.y = Math.atan2(state.px - px, state.pz - pz) + Math.PI;
      cs.light.position.set(px, py + 2.2, pz);
      cs.rim.position.set(px - 1.2, py + 3.0, pz - 1.2);
      if (Math.random() < dt * 7 && alpha > 0.25) spawnPixelHearts(px, py + 1.4, pz, 1, 0x36ff80);

      if (walkT > 0 && walkT < 1) {
        if (cs.legL) cs.legL.rotation.x = damp(cs.legL.rotation.x, Math.sin(t * 6.5) * 0.44, 14, dt);
        if (cs.legR) cs.legR.rotation.x = damp(cs.legR.rotation.x, -Math.sin(t * 6.5) * 0.44, 14, dt);
      } else {
        if (cs.legL) cs.legL.rotation.x = damp(cs.legL.rotation.x, 0, 10, dt);
        if (cs.legR) cs.legR.rotation.x = damp(cs.legR.rotation.x, 0, 10, dt);
      }

      if (cs.armR) {
        const targetArm = (t >= 5.5 && t <= 8.6) ? (-1.28 + Math.sin((t - 5.5) * 4.8) * 0.16) : 0;
        cs.armR.rotation.x = damp(cs.armR.rotation.x, targetArm, 12, dt);
      }
      if (cs.head) {
        const targetHead = (t >= 6.4 && t <= 8.2) ? Math.sin((t - 6.4) * 2.2) * 0.16 : 0;
        cs.head.rotation.x = damp(cs.head.rotation.x, targetHead, 10, dt);
      }

      if (t >= 5.6 && !cs.spoke) {
        cs.spoke = true;
        window.DoomAudio?.sfxPickup?.();
        spawnInkBurst(px, py + 1.8, pz, 0x22f068, 22, 6);
        spawnPixelHearts(px, py + 2.0, pz, 8, 0x36ff80);
        setCinemaSub('PEPE: "I knew you would make it, Wojak."', 'emerald');
      }
      if (t >= 9.0 && !cs.patted) {
        cs.patted = true;
        spawnInkBurst(px, py + 1.6, pz, 0x22f068, 32, 7);
      }
      if (t >= 10.2 && !cs.notified101) {
        cs.notified101 = true;
        window.DoomAudio?.sfxJackpot();
        setCinemaSub('You have beaten this market 101%!', 'gold');
      }

      // Smooth shadow pan -> intimate eye-to-eye close-up with Master Pepe!
      const camZoom = Math.min(1, t / 5.4);
      const easeC = camZoom * camZoom * (3 - 2 * camZoom);
      camera.fov = 72 - easeC * 15;
      camera.updateProjectionMatrix();
      camera.position.set(
        state.px + (1 - easeC) * 1.4,
        state.py + EYE_H + (1 - easeC) * 0.35,
        state.pz + (1 - easeC) * 0.8
      );
      camera.lookAt(px, py + 2.05, pz);
    },
    () => {
      camera.fov = 75;
      camera.updateProjectionMatrix();
      state.completed101 = true;
      state.questStage = 7; // Opens Post-Game Expansion: Taming the Green Candle -> Dark Wojak!
      showCinematicBanner('You have beaten this market 101%! · Speak to Gregor [!] to Master the Heart.', 5600, true);
    },
    12.2
  );
}

// Spawn Dark Wojak Secret Boss (3.0x Bobo Max HP = 6450 HP, +15% power/agility, Red Candle Eruption every 5s!)
function spawnDarkWojakBoss(x, z) {
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    if (state.enemies[i].kind === 'dark_wojak') {
      if (state.enemies[i].qMarker) levelGroup.remove(state.enemies[i].qMarker);
      levelGroup.remove(state.enemies[i].root);
      state.enemies.splice(i, 1);
    }
  }
  state.darkWojakSpawned = true;
  state.questStage = 9;
  const dw = spawnEnemy('dark_wojak', x, z, true);
  dw.alerted = true;
  dw.redCandleCD = 4.2;
  const aura = new THREE.PointLight(0xff1e18, 10.0, 22, 1.3);
  aura.position.set(0, 2.2, 0);
  dw.root.add(aura);
  state.totalEnemies = state.enemies.length;
  state.bossAwake = true;
  bossBarWrap.hidden = false;
  bossNameEl.textContent = dw.name;
  bossFill.style.width = '100%';
  state.realmTarget = 0.78;
  window.DoomAudio?.setBossMode(true);
  window.DoomAudio?.setAwakenedMusic?.(true);
  return dw;
}

// CUTSCENE 6: THE HEART-SPLIT — WOJAK KNEELS, RED/GREEN LIGHTNING, DARK WOJAK TEARS OUT (8.4s!)
function playHeartSplitCutscene() {
  const gx = state.gregorNpc ? state.gregorNpc.x : -7.5;
  const gz = state.gregorNpc ? state.gregorNpc.z : 6.2;
  const [wx, wz] = findSafeSpawnPos(gx + 5.0, gz + 2.5, 1.5);
  const wy = getTerrainHeight(wx, wz);
  state.px = wx; state.pz = wz; state.py = wy; state.smoothPy = wy;

  beginCutscene(
    'heart_split',
    (cs) => {
      cs.wx = wx; cs.wy = wy; cs.wz = wz;
      cs.wojak = createWojakHumanoidRig(false);
      cs.wojak.position.set(wx, wy, wz);
      levelGroup.add(cs.wojak); cs.tempObjs.push(cs.wojak);
      cs.wTorso = cs.wojak.getObjectByName('Torso');
      cs.wArmL = cs.wojak.getObjectByName('ArmL');
      cs.wArmR = cs.wojak.getObjectByName('ArmR');
      cs.wLegL = cs.wojak.getObjectByName('LegL');

      cs.shadowClone = createWojakHumanoidRig(true);
      cs.shadowClone.position.set(wx, wy, wz);
      cs.shadowClone.scale.setScalar(0.05);
      cs.shadowClone.visible = false;
      levelGroup.add(cs.shadowClone); cs.tempObjs.push(cs.shadowClone);

      cs.redHalf = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshBasicMaterial({ color: 0xff221d }));
      cs.grnHalf = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshBasicMaterial({ color: 0x22f068 }));
      cs.redHalf.position.set(wx, wy + 1.65, wz); cs.grnHalf.position.set(wx, wy + 1.65, wz);
      levelGroup.add(cs.redHalf, cs.grnHalf); cs.tempObjs.push(cs.redHalf, cs.grnHalf);

      cs.splitLight = new THREE.PointLight(0xff241e, 0, 26, 1.2);
      cs.splitLight.position.set(wx, wy + 2.2, wz);
      levelGroup.add(cs.splitLight); cs.tempObjs.push(cs.splitLight);

      cs.splitFired = false; cs.spawnedBoss = false;
      window.DoomAudio?.sfxBFG?.();
      setCinemaSub('The 4chan Heart convulses inside Wojak\'s chest...', 'crimson');
    },
    (cs, dt) => {
      const t = cs.t;
      const chestP = new THREE.Vector3(cs.wx, cs.wy + 1.35, cs.wz);

      // Part 1 (0 -> 3.0s): Time slows; Wojak drops to one knee clutching his chest as red & green lightning crackles!
      const kneel = Math.min(1, t / 1.5);
      cs.wojak.position.y = cs.wy - kneel * 0.42;
      if (cs.wTorso) cs.wTorso.rotation.x = kneel * 0.48;
      if (cs.wArmL) { cs.wArmL.rotation.x = -kneel * 1.15; cs.wArmL.rotation.z = kneel * 0.65; }
      if (cs.wArmR) { cs.wArmR.rotation.x = -kneel * 1.15; cs.wArmR.rotation.z = -kneel * 0.65; }
      if (cs.wLegL) cs.wLegL.rotation.x = -kneel * 1.05;

      // Rapid red & green lightning arcs + chromatic aberration pulses!
      if (Math.random() < dt * (t > 2.5 ? 24 : 12)) {
        const randP = new THREE.Vector3(
          cs.wx + (Math.random() - 0.5) * 6.5,
          cs.wy + 0.5 + Math.random() * 3.8,
          cs.wz + (Math.random() - 0.5) * 6.5
        );
        spawnLightningArc(chestP, randP, Math.random() < 0.52 ? 0xff2620 : 0x22f068, 0.24);
      }
      state.chromaFlash = Math.max(state.chromaFlash, t > 2.0 ? (0.45 + Math.abs(Math.sin(t * 22)) * 0.55) : 0.22);
      cs.splitLight.intensity = 4 + Math.sin(t * 18) * 4 + (t > 3.0 ? 8 : 0);

      // Part 2 (3.0s): Violent Heart Split! Red & green halves tear apart, DARK WOJAK rips outward!
      if (t >= 3.0 && !cs.splitFired) {
        cs.splitFired = true;
        cs.shadowClone.visible = true;
        state.shockWave = 1.0;
        addTrauma(1.0);
        window.DoomAudio?.sfxBFG?.();
        spawnInkBurst(cs.wx, cs.wy + 1.5, cs.wz, 0xff221d, 48, 13);
        spawnInkBurst(cs.wx, cs.wy + 1.5, cs.wz, 0x22f068, 36, 11);
        addGroundCrackDecal(cs.wx, cs.wy, cs.wz, 7.5);
        setCinemaSub('DARK WOJAK — THE SHADOW SELF — TEARS FREE!', 'crimson');
      }

      if (t >= 3.0) {
        const p2 = Math.min(1, (t - 3.0) / 2.6);
        const ease2 = 1 - Math.pow(1 - p2, 3);
        const targetZ = cs.wz - 11.5;
        const curZ = cs.wz + (targetZ - cs.wz) * ease2;
        const arcY = Math.sin(p2 * Math.PI) * 2.8;
        cs.shadowClone.position.set(cs.wx, getTerrainHeight(cs.wx, curZ) + arcY, curZ);
        cs.shadowClone.scale.setScalar(0.15 + ease2 * 1.13);
        cs.shadowClone.rotation.y = Math.PI;
        cs.redHalf.position.set(cs.wx, cs.wy + 1.8 + arcY, curZ);
        cs.grnHalf.position.set(cs.wx, cs.wy + 1.45, cs.wz);
        if (Math.random() < dt * 16) {
          spawnLightningArc(new THREE.Vector3(cs.wx, cs.wy + 1.5, cs.wz), new THREE.Vector3(cs.wx, cs.wy + 1.9, curZ), 0xff241e, 0.2);
          spawnMotionTrail(cs.wx, cs.wy + 1.5 + arcY, curZ, 1.3, 2.2, 1.0, 0x8a0808, 0.32);
        }
        state.realmTarget = 0.78;
      }

      // Dynamic camera: tight tremble on kneeling Wojak -> dramatic zoom-out framing BOTH Wojak & Dark Wojak!
      const shake = (t > 2.6 && t < 4.8) ? 0.24 : 0.06;
      const outP = Math.max(0, Math.min(1, (t - 2.8) / 2.6));
      const easeOut = outP * outP * (3 - 2 * outP);
      camera.fov = 62 + easeOut * 18;
      camera.updateProjectionMatrix();
      camera.position.set(
        cs.wx + 4.8 + easeOut * 7.8 + (Math.random() - 0.5) * shake,
        cs.wy + 2.2 + easeOut * 2.6 + (Math.random() - 0.5) * shake,
        cs.wz + 4.2 - easeOut * 6.5
      );
      camera.lookAt(cs.wx, cs.wy + 1.7, cs.wz - easeOut * 6.2);
      state.realmMode += (state.realmTarget - state.realmMode) * Math.min(1, dt * 2.5);
      inkPass.uniforms.uRealmMode.value = state.realmMode;
    },
    (cs) => {
      camera.fov = 75;
      camera.updateProjectionMatrix();
      state.chromaFlash = 0; state.shockWave = 0;
      const [bx, bz] = findSafeSpawnPos(cs.wx, cs.wz - 11.5, 1.6);
      spawnDarkWojakBoss(bx, bz);
      showAlert('SECRET FINAL BOSS: DARK WOJAK — SURPASS YOURSELF!');
    },
    8.4
  );
}

// CUTSCENE 7: SECRET TRUE ENDING ("NEW YEAR, NEW ME" — PULL RED-HEART GREATSWORD, RAISE TO SKY, DAYLIGHT DAWN! 12.6s)
function playTrueEndingCutscene(sx, sz) {
  const gy = getTerrainHeight(sx, sz);
  beginCutscene(
    'true_ending',
    (cs) => {
      cs.sx = sx; cs.sy = gy; cs.sz = sz;
      window.DoomAudio?.setBossMode(false);
      window.DoomAudio?.setAwakenedMusic?.(false);
      window.DoomAudio?.sfxVictory?.();

      // Plant the Red-Heart Greatsword upright in the dissipating crimson/emerald sparks!
      cs.sword = createRedHeartGreatswordMesh();
      cs.sword.scale.setScalar(1.18);
      cs.sword.position.set(sx, gy + 1.55, sz);
      cs.sword.rotation.set(Math.PI, 0, 0.06); // Blade plunged downward into ground!
      levelGroup.add(cs.sword); cs.tempObjs.push(cs.sword);

      // 3D Hero Wojak walks up from 5m back, pulls sword, and raises it high above his head!
      cs.wojak = createWojakHumanoidRig(false);
      cs.startZ = sz + 5.2;
      cs.wojak.position.set(sx, getTerrainHeight(sx, cs.startZ), cs.startZ);
      levelGroup.add(cs.wojak); cs.tempObjs.push(cs.wojak);
      cs.wArmL = cs.wojak.getObjectByName('ArmL');
      cs.wArmR = cs.wojak.getObjectByName('ArmR');
      cs.wLegL = cs.wojak.getObjectByName('LegL');
      cs.wLegR = cs.wojak.getObjectByName('LegR');
      cs.wHead = cs.wojak.getObjectByName('Head');

      // Golden-green dawn sunbeams breaking down from the clearing sky!
      cs.beams = [];
      const bGeo = new THREE.CylinderGeometry(1.1, 4.4, 95, 14, 1, true);
      const bMat = new THREE.MeshBasicMaterial({ color: 0xf6e69a, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false, fog: false });
      const bMatG = new THREE.MeshBasicMaterial({ color: 0x62f598, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false, fog: false });
      [[-3.5, -2.5, 0.08], [3.8, -1.8, -0.07], [0, 0, 0], [-1.5, 2.8, 0.05], [2.4, 2.2, -0.06]].forEach(([ox, oz, tilt], idx) => {
        const bm = new THREE.Mesh(bGeo, idx % 2 === 0 ? bMat : bMatG);
        bm.position.set(sx + ox, gy + 45, sz + oz);
        bm.rotation.z = tilt;
        levelGroup.add(bm); cs.tempObjs.push(bm); cs.beams.push(bm);
      });
      cs.beamMat = bMat; cs.beamMatG = bMatG;

      cs.dawnLight = new THREE.PointLight(0xfff0b2, 0.5, 40, 1.1);
      cs.dawnLight.position.set(sx, gy + 6.5, sz);
      levelGroup.add(cs.dawnLight); cs.tempObjs.push(cs.dawnLight);

      cs.pulled = false; cs.raised = false; cs.unlockedBadge = false;
      spawnInkBurst(sx, gy + 1.8, sz, 0xff2620, 40, 9);
      spawnInkBurst(sx, gy + 1.8, sz, 0x22f068, 40, 9);
      setCinemaSub('Dark Wojak dissolves into red and green sparks...', 'gold');
    },
    (cs, dt) => {
      const t = cs.t;

      // Phase 1 (0 -> 3.4s): Wojak walks solemnly toward the planted Red-Heart Greatsword
      const walkP = Math.min(1, t / 3.4);
      const easeW = walkP * walkP * (3 - 2 * walkP);
      const wz = cs.startZ + ((cs.sz + 0.95) - cs.startZ) * easeW;
      const wy = getTerrainHeight(cs.sx, wz);
      cs.wojak.position.set(cs.sx, wy, wz);
      if (walkP < 1) {
        if (cs.wLegL) cs.wLegL.rotation.x = Math.sin(t * 6.0) * 0.42;
        if (cs.wLegR) cs.wLegR.rotation.x = -Math.sin(t * 6.0) * 0.42;
      } else {
        if (cs.wLegL) cs.wLegL.rotation.x = damp(cs.wLegL.rotation.x, 0, 10, dt);
        if (cs.wLegR) cs.wLegR.rotation.x = damp(cs.wLegR.rotation.x, 0, 10, dt);
      }

      // Phase 2 (3.4 -> 5.4s): Wojak pulls the Red-Heart Greatsword free & raises it skyward!
      if (t >= 3.4 && !cs.pulled) {
        cs.pulled = true;
        window.DoomAudio?.sfxGreenCandle?.();
        spawnInkBurst(cs.sx, cs.sy + 1.4, cs.sz, 0xf6c945, 32, 9);
        spawnPixelHearts(cs.sx, cs.sy + 1.6, cs.sz, 12, 0x36ff80);
      }
      if (t >= 3.4) {
        const liftP = Math.min(1, (t - 3.4) / 2.2);
        const easeL = 1 - Math.pow(1 - liftP, 3);
        if (cs.wArmL) cs.wArmL.rotation.x = damp(cs.wArmL.rotation.x, -Math.PI * 0.96, 8, dt);
        if (cs.wArmR) cs.wArmR.rotation.x = damp(cs.wArmR.rotation.x, -Math.PI * 0.96, 8, dt);
        if (cs.wHead) cs.wHead.rotation.x = damp(cs.wHead.rotation.x, 0.35, 6, dt);
        cs.sword.position.set(cs.sx, wy + 1.65 + easeL * 1.95, wz - 0.35 * (1 - easeL));
        cs.sword.rotation.set(Math.PI * (1 - easeL), t * 0.45, 0);
      }

      // Phase 3 (5.4 -> 12.6s): Golden-green sunbeams pierce the dark clouds + dawn lens flare + iconic line!
      if (t >= 5.2 && !cs.raised) {
        cs.raised = true;
        state.realmTarget = -2.0; // Radiant bright daylight dawn!
        if (dawnFlareOverlay) { dawnFlareOverlay.hidden = false; dawnFlareOverlay.classList.add('is-on'); }
        window.DoomAudio?.sfxVictory?.();
        spawnInkBurst(cs.sx, cs.sy + 4.2, cs.sz, 0xf6c945, 55, 14);
        spawnPixelHearts(cs.sx, cs.sy + 3.2, cs.sz, 16, 0x36ff80);
        setCinemaSub('WOJAK: "New year, new me... I finally did it. I surpassed myself."', 'gold');
      }
      if (t >= 9.6 && !cs.unlockedBadge) {
        cs.unlockedBadge = true;
        setCinemaSub('You finally got this narrative.', 'gold');
        showAchievement('[SECRET ENDING: NEW YEAR, NEW ME]', 'You finally got this narrative.');
      }

      if (t >= 4.8) {
        const dawnP = Math.min(1, (t - 4.8) / 3.8);
        cs.beamMat.opacity = dawnP * 0.34;
        cs.beamMatG.opacity = dawnP * 0.22;
        cs.dawnLight.intensity = 1.5 + dawnP * 18.0;
        if (Math.random() < dt * 8) spawnPixelHearts(cs.sx, cs.sy + 2.0, cs.sz, 2, 0xf6c945);
      }

      // Heroic slow low-angle orbital camera tilting skyward around Wojak & the raised greatsword!
      const orbitP = Math.min(1, t / 11.8);
      const ang = -0.35 + orbitP * 2.4;
      const rad = 6.2 - Math.min(1, t / 5.5) * 1.1;
      const camY = cs.sy + 1.85 - Math.min(1, Math.max(0, (t - 3.6) / 3.0)) * 0.72;
      camera.fov = 68 - Math.min(1, t / 6.0) * 10;
      camera.updateProjectionMatrix();
      camera.position.set(cs.sx + Math.sin(ang) * rad, camY, cs.sz + Math.cos(ang) * rad);
      camera.lookAt(cs.sx, cs.sy + 1.85 + Math.max(0, (t - 3.6) / 4.0) * 2.1, cs.sz);

      state.realmMode += (state.realmTarget - state.realmMode) * Math.min(1, dt * 1.4);
      inkPass.uniforms.uRealmMode.value = state.realmMode;
    },
    () => {
      camera.fov = 75;
      camera.updateProjectionMatrix();
      if (dawnFlareOverlay) { dawnFlareOverlay.classList.remove('is-on'); dawnFlareOverlay.hidden = true; }
      state.trueEndingUnlocked = true;
      state.questStage = 10;
      state.realmTarget = -1.65;
      showAchievement('[SECRET ENDING: NEW YEAR, NEW ME]', 'You finally got this narrative.');
      showCinematicBanner('You finally got this narrative.', 7000, true);
    },
    12.6
  );
}

function openSisyphusTruceDialogue(sisEnemy) {
  if (state.mode !== 'playing') return;
  if (sisEnemy?.boulderTeleRing) { levelGroup.remove(sisEnemy.boulderTeleRing); sisEnemy.boulderTeleRing = null; }
  bossBarWrap.hidden = true;
  state.bossAwake = false;
  window.DoomAudio?.setBossMode(false);
  window.DoomAudio?.sfxJackpot();

  startStepDialogue({
    stageTag: 'QUEST 3 // TRUCE',
    title: 'FORGING THE EYE OF NAGA',
    preview: '<b>ITEM RECEIVED:</b> Eye of Naga · <b>Objective:</b> Return the Eye of Naga to Gregor.',
    steps: [
      { speaker: 'SISYPHUS', text: '"Stop! Hold your weapon, wanderer! You have proven your might. What do you ask of me?"' },
      { speaker: 'WOJAK', text: '"Use the weight of your boulder to fuse these 10 shards into a single Eye of Naga so I can summon and stop Bobo!"' },
      { speaker: 'SISYPHUS', text: '"So be it. Take the forged Eye of Naga, and end this bear\'s reign."' }
    ],
    onComplete: () => playForgeEyeCutscene(sisEnemy)
  });
}

function openGregorDialogue() {
  if (state.mode !== 'playing') return;

  if (state.questStage === 0) {
    startStepDialogue({
      stageTag: 'STAGE 1 // QUEST 1',
      title: 'THE HEAVY BURDEN',
      preview: '<b>Objective:</b> Defeat Sisyphus in the valley and claim <b>Sisyphus\'s Sphere [G]</b>.',
      steps: [
        { speaker: 'GREGOR // THE BED BUG', text: '"Greetings, wanderer."' },
        { speaker: 'WOJAK', text: '"Hello. What is happening here?"' },
        { speaker: 'GREGOR // THE BED BUG', text: '"This valley was abandoned a very, very long time ago. The terrifying bear Bobo destroyed the entire market—his power of Red Candles ruined this world, and the legendary Pepe has gone missing..."' },
        { speaker: 'WOJAK (INNER THOUGHT)', isThought: true, text: '"He doesn\'t know that Pepe was my master, and that his 4chan Heart beats inside me. I have to save this market."' },
        { speaker: 'WOJAK', text: '"Alright, big bug, I will help you rid these lands of this bear."' },
        { speaker: 'GREGOR // THE BED BUG', text: '"Thank you, traveler. You remind me of the legendary warrior Pepe. Listen carefully to what you must do first: I have awakened Sisyphus in the valley. Go hunt him down, defeat him, and claim the legendary Sisyphus\'s Sphere. Return to me once he is defeated!"' }
      ],
      onComplete: () => {
        state.questStage = 1;
        state.sisyphusSpawned1 = true;
        playSisyphusArrivalCutscene(false);
      }
    });
  } else if (state.questStage === 1 && !state.sisyphus1Defeated) {
    startStepDialogue({
      stageTag: 'QUEST 1 IN PROGRESS',
      title: 'THE HEAVY BURDEN',
      preview: '<b>Objective:</b> Defeat Sisyphus in the valley and claim Sisyphus\'s Sphere.',
      steps: [{ speaker: 'GREGOR // THE BED BUG', text: '"Sisyphus roams the valley now—follow the red <b>[!]</b> marker. Flank past his boulder, defeat him, and bring back Sisyphus\'s Sphere!"' }],
      onComplete: () => { state.mode = 'playing'; safePointerLock(); }
    });
  } else if (state.questStage === 1 && state.sisyphus1Defeated) {
    startStepDialogue({
      stageTag: 'STAGE 2 // QUEST 2',
      title: 'SHARDS OF THE NAGA\'S EYE',
      preview: '<b>Objective:</b> Defeat Ouroboros snakes to collect <b>10 Naga Eye Shards (0/10)</b>.',
      steps: [{ speaker: 'GREGOR // THE BED BUG', text: '"Well done, warrior! You carry the strength of Sisyphus now. Next, we need a way to summon Bobo out of his lair. Go hunt the Ouroboros wheel-serpents roaming the valley and collect <b>10 Naga Eye Shards</b> from them. Bring all 10 shards back to me!"' }],
      onComplete: () => {
        state.questStage = 2;
        showAlert('QUEST 2 — COLLECT 10 NAGA EYE SHARDS FROM OUROBOROS (0/10)');
        updateQuestHUD(); updateHUD();
        state.mode = 'playing'; safePointerLock();
      }
    });
  } else if (state.questStage === 2 && state.nagaShards < 10) {
    startStepDialogue({
      stageTag: 'QUEST 2 IN PROGRESS',
      title: `SHARDS OF THE NAGA'S EYE (${state.nagaShards}/10)`,
      preview: `<b>Objective:</b> Defeat Ouroboros snakes to collect 10 Naga Eye Shards (<b>${state.nagaShards}/10</b>).`,
      steps: [{ speaker: 'GREGOR // THE BED BUG', text: '"Keep hunting the Ouroboros wheel-serpents marked with <b>[!]</b> across the valley. Bring all 10 Naga Eye Shards back to me!"' }],
      onComplete: () => { state.mode = 'playing'; safePointerLock(); }
    });
  } else if (state.questStage === 2 && state.nagaShards >= 10) {
    startStepDialogue({
      stageTag: 'STAGE 3 // QUEST 3',
      title: 'FORGING THE EYE OF NAGA',
      preview: '<b>Objective:</b> Engage Sisyphus and lower his HP by <b>30%</b> to force a truce.',
      steps: [{ speaker: 'GREGOR // THE BED BUG', text: '"You have all 10 shards! Only the immense weight and ancient force of Sisyphus\'s boulder can fuse them together. I have summoned Sisyphus back into the valley. Go fight him again—weaken him until he yields, and make him forge the shards into the <b>Eye of Naga</b>!"' }],
      onComplete: () => {
        state.questStage = 3;
        state.sisyphusSpawned2 = true;
        playSisyphusArrivalCutscene(true);
      }
    });
  } else if (state.questStage === 3 && !state.hasEyeOfNaga) {
    startStepDialogue({
      stageTag: 'QUEST 3 IN PROGRESS',
      title: 'FORGING THE EYE OF NAGA',
      preview: '<b>Objective:</b> Engage Sisyphus and lower his HP by 30% to force a truce.',
      steps: [{ speaker: 'GREGOR // THE BED BUG', text: '"Sisyphus awaits in the valley <b>[!]</b>—lower his HP by 30% so he yields and forges the Eye of Naga for you!"' }],
      onComplete: () => { state.mode = 'playing'; safePointerLock(); }
    });
  } else if (state.questStage === 3 && state.hasEyeOfNaga) {
    startStepDialogue({
      stageTag: 'STAGE 4 // THE SUMMONING',
      title: 'BOBO, KING OF THE BEAR MARKET',
      preview: '<b>Objective:</b> Ascend to the North Acropolis and defeat <b>BOBO</b>.',
      steps: [{ speaker: 'GREGOR // THE BED BUG', text: '"The Eye of Naga is complete! Stand ready, Wojak—I am casting the summoning ritual now. Defeat Bobo and free the market!"' }],
      onComplete: () => playBoboSummonCutscene()
    });
  } else if (state.questStage === 4) {
    startStepDialogue({
      stageTag: 'FINAL BATTLE',
      title: 'BOBO AWAITS ON THE NORTH ACROPOLIS',
      preview: '<b>Objective:</b> Defeat <b>BOBO</b> on the North Acropolis.',
      steps: [{ speaker: 'GREGOR // THE BED BUG', text: '"Bobo looms over the northern stairs, wreathed in Red Candles. End his reign—even if his power seems overwhelming, do not lose your will to fight!"' }],
      onComplete: () => { state.mode = 'playing'; safePointerLock(); }
    });
  } else if (state.questStage === 5) {
    startStepDialogue({
      stageTag: 'SECRET POST-GAME // STEP 1',
      title: 'THE SECRET OF THE 4CHAN HEART',
      preview: '<b>SKILL UNLOCKED:</b> Press <b>[Q]</b> for massive AoE <b>Green Candles</b>! · Speak to Gregor one final time.',
      steps: [
        { speaker: 'GREGOR // THE BED BUG', text: '"Incredible... you actually defeated the Bear Market! Before you step through the Gate of 2027, let me teach you the secret of the 4chan Heart beating inside your chest. Focus your will—you can now unleash the <b>Green Candle</b> ability!"' },
        { speaker: 'GREGOR // THE BED BUG', text: '"Speak to me once more before you depart, Wojak. There is one final truth I must tell you..."' }
      ],
      onComplete: () => {
        state.hasGreenCandle = true;
        state.questStage = 6;
        window.DoomAudio?.sfxGreenCandle?.();
        showAlert('SECRET ABILITY UNLOCKED: PRESS [Q] FOR GREEN CANDLE!');
        updateQuestHUD(); updateHUD();
        state.mode = 'playing'; safePointerLock();
      }
    });
  } else if (state.questStage === 6) {
    startStepDialogue({
      stageTag: 'SECRET POST-GAME // 101% ENDING',
      title: 'THE FINAL TRUTH',
      preview: '<b>Step back from the bed... someone emerges from the shadows.</b>',
      steps: [
        { speaker: 'GREGOR // THE BED BUG', text: '"All this time, I knew you were Pepe\'s disciple. And I knew where Pepe had gone... I kept silent only because I believed in you, and knew you had to awaken that strength on your own."' }
      ],
      onComplete: () => startPepeSecretCutscene()
    });
  } else if (state.questStage === 7) {
    startStepDialogue({
      stageTag: 'POST-GAME EXPANSION // STEP 1',
      title: 'TAMING THE GREEN CANDLE',
      preview: '<b>Objective:</b> Defeat valley mobs to increase <b>Green Candle</b> damage (+0% / +70%). Each kill grants <b>+6 flat damage</b> permanently.',
      steps: [
        { speaker: 'GREGOR // THE BED BUG', text: '"You carry Pepe\'s true legacy now, Wojak, and you have unlocked the <b>Green Candle</b> ability. However, raw power without mastery is dangerous. Go out into the valley and defeat random mobs to channel the 4chan Heart—empower your Green Candle damage by <b>+70%</b> before you depart!"' }
      ],
      onComplete: () => {
        state.questStage = 8;
        showAlert('QUEST: DEFEAT VALLEY MOBS TO EMPOWER GREEN CANDLE (+0% / +70%)');
        updateQuestHUD(); updateHUD();
        state.mode = 'playing'; safePointerLock();
      }
    });
  } else if (state.questStage === 8 && state.greenCandleBonus < GREEN_CANDLE_TARGET_BONUS) {
    const gcPct = Math.min(70, Math.round((state.greenCandleBonus / GREEN_CANDLE_BASE_DMG) * 100));
    startStepDialogue({
      stageTag: 'TRAINING IN PROGRESS',
      title: `TAMING THE GREEN CANDLE (+${gcPct}% / +70%)`,
      preview: `<b>Objective:</b> Defeat valley mobs to empower Green Candle (<b>+${gcPct}% / +70%</b>).`,
      steps: [
        { speaker: 'GREGOR // THE BED BUG', text: `"Your Green Candle stands at <b>+${gcPct}%</b>. Keep hunting random mobs across the valley until it reaches <b>+70%</b>, then return to me."` }
      ],
      onComplete: () => { state.mode = 'playing'; safePointerLock(); }
    });
  } else if (state.questStage === 8 && state.greenCandleBonus >= GREEN_CANDLE_TARGET_BONUS) {
    startStepDialogue({
      stageTag: 'POST-GAME EXPANSION // STEP 2',
      title: 'THE QUARREL & THE HEART-SPLIT',
      preview: '<b>WARNING:</b> The 4chan Heart is destabilizing...',
      steps: [
        { speaker: 'GREGOR // THE BED BUG', text: '"Stop, Wojak... I have a terrible feeling about your heart. The 4chan Heart was never meant to absorb this much raw energy—you have grown far too strong, and the market\'s polarity is destabilizing!"' },
        { speaker: 'WOJAK', text: '"That\'s not true, Gregor! I am in complete control of this power. I did this to protect the valley!"' },
        { speaker: 'GREGOR // THE BED BUG', text: '"No! Look at your chest—the bear\'s residual FUD is reacting with Pepe\'s heart!"' }
      ],
      onComplete: () => playHeartSplitCutscene()
    });
  } else if (state.questStage === 9) {
    startStepDialogue({
      stageTag: 'SECRET FINAL BOSS',
      title: 'DARK WOJAK — THE SHADOW SELF',
      preview: '<b>Objective:</b> Defeat <b>DARK WOJAK</b> and watch out for his 5-second <b>Red Candle Eruption</b>!',
      steps: [
        { speaker: 'GREGOR // THE BED BUG', text: '"Your shadow twin carries 3x Bobo\'s vitality and unleashes Red Candle Eruptions every 5 seconds! Use your empowered <b>Green Candle [Q]</b> and surpass yourself!"' }
      ],
      onComplete: () => { state.mode = 'playing'; safePointerLock(); }
    });
  } else {
    startStepDialogue({
      stageTag: 'SECRET ENDING // NEW YEAR, NEW ME',
      title: 'YOU FINALLY GOT THIS NARRATIVE',
      preview: '<b>[SECRET ENDING: NEW YEAR, NEW ME]</b> unlocked! Step through Gate 2027 whenever you wish.',
      steps: [{ speaker: 'GREGOR // THE BED BUG', text: '"You surpassed even your own shadow, Wojak. The clouds have broken—step into 2027 whenever you are ready."' }],
      onComplete: () => { state.mode = 'playing'; safePointerLock(); }
    });
  }
}

gregorAcceptBtn?.addEventListener('click', advanceDialogueStep);

// Active Lore Artifact: SISYPHUS'S SPHERE ([G] — Accelerating Rolling Rune Boulder!)
function triggerSisyphusBoulder() {
  if (state.mode !== 'playing' || !state.hasBoulder || state.boulderCD > 0) return;
  state.boulderCD = 5.5;
  window.DoomAudio?.sfxBFG();
  const fx = -Math.sin(state.yaw), fz = -Math.cos(state.yaw);
  const bm = cloneStylized3D('prop_sisyphus_boulder', 0.026);
  const sx = state.px + fx * 2.4, sz = state.pz + fz * 2.4;
  bm.position.set(sx, state.py + 1.15, sz);
  bm.rotation.y = state.yaw;
  levelGroup.add(bm);
  state.boulders.push({ mesh: bm, x: sx, y: state.py + 1.15, z: sz, dx: fx, dz: fz, speed: 10.5, life: 4.2, hitIds: new Set() });
  state.shake = 0.08;
  popKillText('SISYPHUS\'S SPHERE RELEASED');
  updateHUD();
}

// Secret Post-Game Ability: GREEN CANDLE ([Q] — Empowered via Valley Training +3 flat dmg per kill up to +70%!)
const greenCandleBodyGeo = new THREE.BoxGeometry(1.5, 9.0, 1.5);
const greenCandleWickGeo = new THREE.BoxGeometry(0.28, 12.6, 0.28);
const greenCandleMat = new THREE.MeshBasicMaterial({ color: 0x1ee862 });
const greenCandleWickMat = new THREE.MeshBasicMaterial({ color: 0xa6ffbe });
const redCandleMat = new THREE.MeshBasicMaterial({ color: 0xf0221c });
const redCandleWickMat = new THREE.MeshBasicMaterial({ color: 0xffa6a0 });

function triggerGreenCandle() {
  if (state.mode !== 'playing' || !state.hasGreenCandle || state.candleCD > 0) return;
  state.candleCD = 5.2;
  window.DoomAudio?.sfxGreenCandle?.();
  addTrauma(0.48);
  state.shockWave = 0.55;
  const fx = -Math.sin(state.yaw), fz = -Math.cos(state.yaw);
  const rx = Math.cos(state.yaw), rz = -Math.sin(state.yaw);
  const dmg = GREEN_CANDLE_BASE_DMG + state.greenCandleBonus;

  const offsets = [
    [0, 5.2, 0.9], [-2.4, 8.2, 1.05], [2.4, 8.2, 1.05], [-4.2, 12.2, 1.25], [4.2, 12.2, 1.25], [0, 13.5, 1.45]
  ];
  const hitSet = new Set();
  offsets.forEach(([side, fwd, hScale], idx) => {
    const cx = state.px + fx * fwd + rx * side;
    const cz = state.pz + fz * fwd + rz * side;
    const gy = getTerrainHeight(cx, cz);
    const grp = new THREE.Group();
    const body = new THREE.Mesh(greenCandleBodyGeo, greenCandleMat);
    body.position.y = 4.5; grp.add(body);
    const wick = new THREE.Mesh(greenCandleWickGeo, greenCandleWickMat);
    wick.position.y = 6.3; grp.add(wick);
    grp.position.set(cx, gy - 9.5, cz);
    grp.scale.set(1, hScale, 1);
    levelGroup.add(grp);
    state.greenCandles.push({ grp, baseY: gy, targetY: gy, hScale, age: -idx * 0.045, life: 2.2 });
    spawnInkBurst(cx, gy + 1.5, cz, 0x22f068, 12, 10);
    spawnPixelHearts(cx, gy + 1.4, cz, 2, 0x36ff80);
    if (idx % 2 === 0) addGroundCrackDecal(cx, gy, cz, 3.6);

    state.enemies.forEach((en) => {
      if (!en.alive || hitSet.has(en)) return;
      if (Math.hypot(en.x - cx, en.z - cz) < en.radius + 4.6) {
        hitSet.add(en);
        en.vx += fx * 14; en.vz += fz * 14;
        en.squash = 0.72; en.squashVel = 4.2;
        if (!en.isBoss) { en.aiState = 'STAGGER'; en.stateT = 0.65; }
        state.hitstop = Math.max(state.hitstop, 0.055);
        damageEnemy(en, dmg, true);
      }
    });
  });
  fxOverlay.style.boxShadow = 'inset 0 0 120px rgba(34, 240, 104, 0.48)';
  setTimeout(() => { fxOverlay.style.boxShadow = 'none'; }, 380);
  popKillText(state.greenCandleBonus > 0 ? `GREEN CANDLE (+${Math.round((state.greenCandleBonus / GREEN_CANDLE_BASE_DMG) * 100)}%)!` : 'GREEN CANDLE ERUPTION!');
  updateHUD();
}

// Dark Wojak Signature Skill (Every 5.0s): RED CANDLE ERUPTION (Inverted Crimson Sell-Candlesticks!)
function triggerRedCandleEruption(caster) {
  window.DoomAudio?.sfxBFG?.();
  addTrauma(0.82);
  state.chromaFlash = Math.max(state.chromaFlash, 0.58);
  state.shockWave = Math.max(state.shockWave, 0.52);
  const dx = state.px - caster.x, dz = state.pz - caster.z;
  const dist = Math.hypot(dx, dz) || 1;
  const fx = dx / dist, fz = dz / dist;
  const rx = -fz, rz = fx;
  const offsets = [
    [0, 4.5, 0.95], [-2.5, 8.0, 1.15], [2.5, 8.0, 1.15],
    [0, 11.5, 1.35], [-3.6, 14.5, 1.4], [3.6, 14.5, 1.4]
  ];
  offsets.forEach(([side, fwd, hScale], idx) => {
    const cx = caster.x + fx * fwd + rx * side;
    const cz = caster.z + fz * fwd + rz * side;
    const gy = getTerrainHeight(cx, cz);
    const grp = new THREE.Group();
    const body = new THREE.Mesh(greenCandleBodyGeo, redCandleMat);
    body.position.y = 4.5; grp.add(body);
    const wick = new THREE.Mesh(greenCandleWickGeo, redCandleWickMat);
    wick.position.y = 6.3; grp.add(wick);
    grp.position.set(cx, gy - 9.5, cz);
    grp.scale.set(1, hScale, 1);
    levelGroup.add(grp);
    state.redCandles.push({ grp, x: cx, baseY: gy, z: cz, hScale, age: -idx * 0.06, life: 2.3, hitPlayer: false, dmg: 34 });
    spawnInkBurst(cx, gy + 1.5, cz, 0xff221c, 12, 10);
    if (idx % 2 === 0) addGroundCrackDecal(cx, gy, cz, 3.8);
    spawnLightningArc(new THREE.Vector3(caster.x, caster.y + 2.0, caster.z), new THREE.Vector3(cx, gy + 2.8, cz), 0xff241e, 0.28);
  });
  popKillText('DARK WOJAK — RED CANDLE ERUPTION!');
}

// Sisyphus Super Attack: BOULDER THROW (High-speed 3D boulder hurled directly at Wojak!)
function throwSisyphusBoulder(sis) {
  window.DoomAudio?.sfxBFG?.();
  addTrauma(0.36);
  const bm = cloneStylized3D('prop_sisyphus_boulder', 0.028);
  const leadT = Math.min(0.65, Math.hypot(state.px - sis.x, state.pz - sis.z) / 27);
  const tx = state.px + state.vx * leadT * 0.45;
  const tz = state.pz + state.vz * leadT * 0.45;
  const dx = tx - sis.x, dz = tz - sis.z;
  const dl = Math.hypot(dx, dz) || 1;
  const dirX = dx / dl, dirZ = dz / dl;
  const sx = sis.x + dirX * 2.2, sz = sis.z + dirZ * 2.2;
  const sy = sis.y + 2.6;
  bm.position.set(sx, sy, sz);
  bm.scale.setScalar(1.25);
  levelGroup.add(bm);
  if (sis.j.boulderPivot) {
    sis.j.boulderPivot.visible = false;
    sis.boulderReformT = 1.9;
  }
  sis.squash = 1.24; sis.squashVel = -3.8;
  state.enemyBoulders.push({
    mesh: bm, x: sx, y: sy, z: sz,
    vx: dirX * 27.5, vy: 2.8, vz: dirZ * 27.5,
    life: 3.0, dmg: 36, trailT: 0
  });
  spawnInkBurst(sx, sy, sz, 0xf6c945, 16, 9);
  popKillText('SISYPHUS — BOULDER THROW!');
}

// Falling Crimson Red Candlestick Meteor (Bobo & FUD-Golem!)
const candleMeteorGeo = new THREE.BoxGeometry(0.95, 5.2, 0.95);
const candleMeteorMat = new THREE.MeshBasicMaterial({ color: 0xe62420 });
const candleShadowGeo = new THREE.RingGeometry(0.4, 2.2, 20);
const candleShadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
function spawnFallingCandle(tx, tz, dmg = 18) {
  const gy = getWorldGroundHeight(tx, tz, getTerrainHeight(tx, tz) + 2);
  const m = new THREE.Mesh(candleMeteorGeo, candleMeteorMat);
  m.position.set(tx, gy + 34, tz);
  levelGroup.add(m);
  const mark = new THREE.Mesh(candleShadowGeo, candleShadowMat);
  mark.rotation.x = -Math.PI / 2; mark.position.set(tx, gy + 0.10, tz);
  levelGroup.add(mark);
  state.meteors.push({ mesh: m, mark, x: tx, y: gy + 34, gy, z: tz, vy: 32, dmg });
}

// =========================================================================
// COMBAT, BREAK-ACTION RELOAD, REVOLVER, NAGA FANG & ANCHOR SHATTERING
// =========================================================================
function selectWeapon(idx) {
  if (state.reloading > 0) return;
  if (idx === 2 && !state.hasNagaFang) {
    showAlert('LOCKED — COMPLETE TRIAL I');
    return;
  }
  const changed = state.wpn !== idx;
  state.wpn = idx;
  if (wpnMeshes.shotgun) wpnMeshes.shotgun.visible = (idx === 0);
  if (wpnMeshes.revolver) wpnMeshes.revolver.visible = (idx === 1);
  if (wpnMeshes.naga) wpnMeshes.naga.visible = (idx === 2);
  if (changed) {
    state.wpnEquipT = 0.26;
    state.wpnAirSpring.d -= 1.65;
    state.wpnTiltSpring.d += 2.4;
  }
  wpnTabs.forEach((t, i) => t.classList.toggle('is-on', i === idx));
  updateHUD();
}

function startReload() {
  const w = state.wpn;
  if (w === 2) return;
  if (state.reloading > 0 || state.clips[w] >= state.maxClips[w]) return;
  if (state.reserves[w] <= 0) state.reserves[w] = w === 0 ? 10 : 12;
  state.reloadDur = w === 0 ? 0.88 : 0.82;
  state.reloading = state.reloadDur;
  state.shellsEjected = false;
  state.revCasingsDumped = false;
  state.revBaseCyl = state.revCylRot;
  reloadNote.textContent = w === 0 ? 'BREAKING BARRELS · RELOADING...' : 'SPINNING CYLINDER...';
  window.DoomAudio?.sfxReloadBreak();
}

function triggerMeleeShove() {
  if (state.mode !== 'playing' || state.meleeT > 0 || state.reloading > 0) return;
  state.meleeT = 0.32;
  window.DoomAudio?.sfxDash();
  const fx = -Math.sin(state.yaw), fz = -Math.cos(state.yaw);
  let hit = false;
  state.enemies.forEach((en) => {
    if (!en.alive) return;
    const dx = en.x - state.px, dz = en.z - state.pz, d = Math.hypot(dx, dz);
    if (d < 3.8 && (dx * fx + dz * fz) / Math.max(0.01, d) > 0.35) {
      hit = true;
      en.vx += (dx / d) * 15; en.vz += (dz / d) * 15;
      en.aiState = 'STAGGER'; en.stateT = 0.6;
      damageEnemy(en, 28, true);
    }
  });
  if (hit) { state.shake = 0.06; popKillText('SHOVE · GUARD BROKEN!'); }
}

function fireCurrentWeapon() {
  if (state.mode !== 'playing' || state.fireCD > 0 || state.reloading > 0 || state.meleeT > 0) return;
  const w = state.wpn;
  const panicMult = state.panicAura ? 1.45 : 1.0;

  if (w === 2) {
    // 3-Hit Frame-by-Frame Naga Fang Combo (Right Cleave -> Left Backhand -> Venom Lunge!)
    const cIdx = state.nagaComboIdx % 3;
    state.nagaComboIdx = (cIdx + 1) % 3;
    state.nagaComboResetT = 0.85;
    state.fireCD = (cIdx === 2 ? 0.34 : 0.26) * panicMult;
    state.meleeT = 0.24;
    state.nagaSlashT = 0.28;
    state.nagaSwingDir = cIdx === 1 ? -1 : 1;
    state.recoil = 0.40;
    state.chBloom = Math.min(18, (state.chBloom || 0) + 7);
    state.wpnTiltSpring.d += state.nagaSwingDir * 5.2;
    state.camRollKickSpring.d += state.nagaSwingDir * 0.28;
    window.DoomAudio?.sfxDash();
    const fx = -Math.sin(state.yaw), fz = -Math.cos(state.yaw);
    const slashEyeY = state.smoothPy + (state.eyeSpring ? state.eyeSpring.v : EYE_H);
    const smearRoll = cIdx === 0 ? 0.42 : (cIdx === 1 ? -0.42 : 0.05);
    spawnSlashSmear(state.px + fx * 1.65, slashEyeY - 0.12, state.pz + fz * 1.65, state.yaw, state.pitch, smearRoll, 0x22f068, cIdx === 2 ? 1.15 : 0.92);
    spawnSlashSmear(state.px + fx * 1.72, slashEyeY - 0.12, state.pz + fz * 1.72, state.yaw, state.pitch, smearRoll, 0xf4f0e4, cIdx === 2 ? 0.98 : 0.78);
    state.enemies.forEach((en) => {
      if (!en.alive) return;
      const dx = en.x - state.px, dz = en.z - state.pz, d = Math.hypot(dx, dz);
      if (d < (cIdx === 2 ? 4.9 : 4.4) && (dx * fx + dz * fz) / Math.max(0.01, d) > 0.24) {
        spawnMotionTrail(en.x, en.y + 1.3, en.z, 1.35, 0.28, 1.35, 0x22f068, 0.20);
        spawnDirectionalInkBurst(en.x, en.y + en.h * 0.55, en.z, fx, fz, 0x22f068, 6);
        damageEnemy(en, cIdx === 2 ? 72 : 56, true, true);
      }
    });
    return;
  }

  if (state.clips[w] <= 0) { startReload(); return; }

  state.clips[w] -= 1;
  state.fireCD = (w === 0 ? 0.36 : 0.24) * panicMult;
  state.flashTime = 0.075;
  state.recoil = w === 0 ? 1.0 : 0.72;
  state.shake = w === 0 ? 0.05 : 0.025;
  // Physical camera pitch/roll recoil kickback spring + snappy FOV thump (shotgun stats/reload untouched!)
  state.camKickSpring.d += w === 0 ? 0.78 : 0.62;
  state.camRollKickSpring.d += (Math.random() < 0.5 ? -1 : 1) * (w === 0 ? 0.36 : 0.26);
  state.fovPunch = Math.min(3.5, (state.fovPunch || 0) + (w === 0 ? 2.6 : 1.8));
  state.chBloom = Math.min(22, (state.chBloom || 0) + (w === 0 ? 15 : 10));
  if (w === 1) {
    state.revBaseCyl = state.revCylRot;
    state.revCylRot += Math.PI / 3;
    state.revFireT = 0.34;
  }

  muzzleGroup.visible = true;
  muzzleGroup.rotation.z = Math.random() * Math.PI * 2;
  muzzleGroup.position.set(0, w === 0 ? 0.06 : 0.13, w === 0 ? -1.18 : -0.82);
  muzzleLight.intensity = w === 0 ? 18 : 12;
  w === 0 ? window.DoomAudio?.sfxShotgun() : window.DoomAudio?.sfxChaingun();

  const curEyeY = state.smoothPy + (state.eyeSpring ? state.eyeSpring.v : EYE_H);
  const fwdX0 = -Math.sin(state.yaw), fwdZ0 = -Math.cos(state.yaw);
  const rx0 = Math.cos(state.yaw), rz0 = -Math.sin(state.yaw);
  spawnMuzzleSmoke(state.px + rx0 * 0.20 + fwdX0 * 1.05, curEyeY - 0.16, state.pz + rz0 * 0.20 + fwdZ0 * 1.05, fwdX0, fwdZ0, w === 0);

  const pellets = w === 0 ? 8 : 1;
  const spread = w === 0 ? 0.085 : 0.01;
  const cosP = Math.cos(state.pitch), sinP = Math.sin(state.pitch);
  for (let p = 0; p < pellets; p++) {
    const yawOff = (Math.random() - 0.5) * spread;
    const pitchOff = (Math.random() - 0.5) * spread * 0.75;
    const dirX = -Math.sin(state.yaw + yawOff), dirZ = -Math.cos(state.yaw + yawOff);
    const rayX = dirX * cosP, rayY = Math.sin(state.pitch + pitchOff), rayZ = dirZ * cosP;

    let bestTarget = null, bestKind = null, bestDist = 64;

    // Check 3 Destructible 2026 Anchors!
    for (const an of state.anchors) {
      if (!an.alive) continue;
      const dx = an.x - state.px, dz = an.z - state.pz, d = Math.hypot(dx, dz);
      if (d > bestDist) continue;
      const dot = (dx * dirX + dz * dirZ) / Math.max(0.001, d);
      if (dot > Math.cos(Math.atan2(1.8, d)) && hasLOS(state.px, state.pz, an.x, an.z)) {
        bestDist = d; bestTarget = an; bestKind = 'anchor';
      }
    }

    for (const en of state.enemies) {
      if (!en.alive) continue;
      const dx = en.x - state.px, dz = en.z - state.pz, d = Math.hypot(dx, dz);
      if (d > bestDist) continue;
      const dot = (dx * dirX + dz * dirZ) / Math.max(0.001, d);
      if (dot > Math.cos(Math.atan2(en.radius * 0.98, d)) && hasLOS(state.px, state.pz, en.x, en.z)) {
        bestDist = d; bestTarget = en; bestKind = 'enemy';
      }
    }

    let wallHit = null;
    if (bestKind === 'anchor') {
      damageAnchor(bestTarget, w === 0 ? 18 : 54);
    } else if (bestKind === 'enemy') {
      damageEnemy(bestTarget, w === 0 ? (bestDist < 12 ? 19 : 13) : 54, false);
      // Directional kinetic knockback & exit-wound ink splatter along bullet trajectory!
      if (!bestTarget.isBoss && !bestTarget.miniBoss) {
        const kb = w === 0 ? (bestDist < 12 ? 1.5 : 0.7) : 5.2;
        bestTarget.vx += dirX * kb; bestTarget.vz += dirZ * kb;
      }
      if (w === 1 || p === 0 || p === 4) {
        spawnDirectionalInkBurst(bestTarget.x + dirX * 0.4, bestTarget.y + bestTarget.h * 0.56, bestTarget.z + dirZ * 0.4, dirX, dirZ, 0x050505, w === 1 ? 8 : 5);
      }
    } else if (w === 1 || p % 2 === 0) {
      wallHit = raycastWallImpact(state.px, curEyeY, state.pz, rayX, rayY, rayZ, 54);
      if (wallHit) {
        addBulletHoleDecal(wallHit.x, wallHit.y, wallHit.z, wallHit.nx, wallHit.ny, wallHit.nz, w === 0);
        if (w === 1 || p === 0 || p === 4) {
          spawnInkBurst(wallHit.x + wallHit.nx * 0.12, wallHit.y + wallHit.ny * 0.12, wallHit.z + wallHit.nz * 0.12, 0xebe6d8, w === 1 ? 6 : 4, 5.5);
        }
      }
    }

    // Crisp comic-ink bullet tracer streak stopping cleanly at enemies OR wall impact!
    if (w === 1 || p % 3 === 0) {
      const mDist = bestTarget ? bestDist : (wallHit ? wallHit.dist : 38);
      const pStart = new THREE.Vector3(state.px + rx0 * 0.22 + dirX * 0.95, curEyeY - 0.18, state.pz + rz0 * 0.22 + dirZ * 0.95);
      const pEnd = wallHit
        ? new THREE.Vector3(wallHit.x, wallHit.y, wallHit.z)
        : new THREE.Vector3(
            state.px + dirX * mDist,
            bestTarget ? (bestTarget.y + (bestTarget.h ? bestTarget.h * 0.55 : 2.0)) : (curEyeY + sinP * mDist),
            state.pz + dirZ * mDist
          );
      spawnBulletTracer(pStart, pEnd, w === 1);
    }
  }

  if (state.clips[w] === 0) setTimeout(() => { if (state.mode === 'playing' && state.wpn === w) startReload(); }, 200);
  updateHUD();
}

function damageAnchor(an, dmg) {
  if (!an.alive) return;
  an.hp -= dmg;
  hitmarker.classList.add('is-on'); setTimeout(() => hitmarker.classList.remove('is-on'), 85);
  window.DoomAudio?.sfxHit();
  spawnInkBurst(an.x, an.y + 2.4, an.z, 0x000000, 8, 7);
  if (an.hp <= 0) {
    an.alive = false;
    levelGroup.remove(an.grp);
    state.anchorsBroken += 1;
    state.score += 500;
    state.dashCharges = 2;
    window.DoomAudio?.sfxBFG();
    spawnInkBurst(an.x, an.y + 2.2, an.z, 0x000000, 36, 12);
    spawnInkBurst(an.x, an.y + 2.6, an.z, 0xebe6d8, 22, 10);
    popKillText(`${an.label} SHATTERED (${state.anchorsBroken}/3)`);
    updateHUD();
  }
}

function damageEnemy(enemy, dmg, bypassShield = false, isNagaFang = false) {
  if (!enemy.alive) return;
  // Passive: 4chan Heart of Pepe bonus damage + MASSIVE Awakening Boost!
  if (state.awakened) {
    dmg = Math.round(dmg * 2.8);
  } else if (enemy.chaos) {
    dmg = Math.round(dmg * (state.pepeLevel >= 2 ? 1.25 : 1.12));
  }
  // Phase 1 Unkillable Bobo (before Wojak Awakens at 30% HP!)
  if (enemy.kind === 'bobo' && !state.awakened && !state.boboDefeatedOnce) {
    dmg = Math.max(1, Math.round(dmg * 0.12));
    const minUnawakenedHp = Math.ceil(enemy.maxHp * 0.75);
    if (enemy.hp - dmg < minUnawakenedHp) {
      dmg = Math.max(0, enemy.hp - minUnawakenedHp);
      if (Math.random() < 0.25) popKillText('BOBO\'S DEFENSE IS OVERWHELMING!');
    }
  }
  // Tactical Boss Mechanic: Sisyphus's frontal stone boulder blocks 70% of frontal gunfire!
  if (enemy.kind === 'sisyphus' && !bypassShield && enemy.spinStunT <= 0) {
    const toPx = state.px - enemy.x, toPz = state.pz - enemy.z;
    const toLen = Math.hypot(toPx, toPz) || 1;
    const fwdX = -Math.sin(enemy.root.rotation.y), fwdZ = -Math.cos(enemy.root.rotation.y);
    const frontDot = (toPx * fwdX + toPz * fwdZ) / toLen;
    if (frontDot > 0.42) {
      dmg = Math.max(2, Math.round(dmg * 0.30));
      spawnInkBurst(enemy.x + fwdX * 1.4, enemy.y + 1.3, enemy.z + fwdZ * 1.4, 0xebe6d8, 5, 7);
      if (Math.random() < 0.35) popKillText('BOULDER BLOCKED — FLANK HIM');
    }
  }
  enemy.hp -= dmg;
  enemy.alerted = true;
  // Elastic procedural squash & stretch + anatomical directional hit-flinch recoil!
  enemy.squash = 0.78;
  enemy.squashVel = 3.6;
  enemy.hitRecoil = Math.min(1.25, (enemy.hitRecoil || 0) + (dmg >= 60 ? 1.0 : 0.65));
  enemy.hitSide = (Math.random() < 0.5 ? -1 : 1);
  addTrauma(dmg >= 90 ? 0.24 : 0.10);
  // Alert nearby allies within 16m when taking gunfire!
  for (const ally of state.enemies) {
    if (ally.alive && !ally.alerted && Math.hypot(ally.x - enemy.x, ally.z - enemy.z) < 16) ally.alerted = true;
  }
  enemy.hitFlash = 0.11;
  if (enemy.tintMeshes) {
    for (let i = 0; i < enemy.tintMeshes.length; i++) enemy.tintMeshes[i].material.color.setHex(0xffffff);
  }
  if (!enemy.isBoss && !enemy.miniBoss && Math.random() < 0.22) { enemy.aiState = 'STAGGER'; enemy.stateT = 0.22; }

  // Special Skill: NAGA FANG — 20% chance strictly on Naga Fang ([3]) hits to inflict Venom Stun & Slow!
  if (isNagaFang && enemy.spinStunT <= 0 && Math.random() < 0.20) {
    enemy.spinStunT = enemy.isBoss ? 1.4 : 2.1;
    enemy.aiState = 'STAGGER'; enemy.stateT = enemy.spinStunT;
    state.hitstop = Math.max(state.hitstop, 0.045);
    addTrauma(0.18);
    spawnInkBurst(enemy.x, enemy.y + enemy.h * 0.6, enemy.z, 0x22f068, 12, 6);
    popKillText('NAGA FANG · VENOM STUN');
  }

  hitmarker.classList.add('is-on'); setTimeout(() => hitmarker.classList.remove('is-on'), 85);
  window.DoomAudio?.sfxHit();
  spawnInkBurst(enemy.x, enemy.y + enemy.h * 0.55, enemy.z, 0x000000, 7, 6.5);

  // QUEST 3 SCRIPTED TRUCE INTERRUPTION: Sisyphus (Spawn #2) halts combat at 70% HP!
  if (enemy.kind === 'sisyphus' && enemy.truceMode && !state.sisyphusTruceDone && enemy.hp <= enemy.maxHp * 0.70) {
    enemy.hp = Math.ceil(enemy.maxHp * 0.70);
    openSisyphusTruceDialogue(enemy);
    return;
  }

  if (enemy.isBoss || enemy.miniBoss) {
    if (!state.bossAwake || enemy.isBoss) {
      state.bossAwake = true; bossBarWrap.hidden = false; bossNameEl.textContent = enemy.name;
      bossFill.style.width = `${Math.max(0, (enemy.hp / enemy.maxHp) * 100)}%`;
      window.DoomAudio?.setBossMode(true);
    }
    if (enemy.kind === 'bobo' && !enemy.phase2 && enemy.hp < enemy.maxHp * 0.5) {
      enemy.phase2 = true;
      enemy.speed *= 1.45;
      state.realmTarget = 1.0;
      showAlert('BOBO PHASE II — BLOOD DUMP');
      spawnBossShockwave(enemy.x, enemy.y, enemy.z);
      spawnEnemy('ouroboros', -14, -104);
      spawnEnemy('ouroboros',  14, -104);
      state.totalEnemies = state.enemies.length;
    }
  }

  if (enemy.hp <= 0) {
    enemy.alive = false; enemy.aiState = 'DEAD'; enemy.deathFall = 0.01;
    // Bold crimson comic kill-confirm crosshair snap!
    if (hitmarker) {
      hitmarker.classList.add('is-kill');
      setTimeout(() => hitmarker.classList.remove('is-kill'), 160);
    }
    state.kills += 1; state.score += enemy.pts;
    if (enemy.isBoss || enemy.miniBoss || enemy.kind === 'bear') {
      state.dashCharges = Math.min(2, state.dashCharges + 1);
    }
    state.hitstop = (enemy.isBoss || enemy.miniBoss) ? 0.095 : 0.028;

    window.DoomAudio?.sfxKill();
    spawnInkBurst(enemy.x, enemy.y + enemy.h * 0.5, enemy.z, 0x14161b, enemy.isBoss ? 56 : 20, 10);
    addSnowDecal(enemy.x, enemy.y, enemy.z, false, enemy.isBoss ? 4.2 : 2.0);
    if (enemy.isBoss || enemy.miniBoss) popKillText(`${enemy.name} SLAIN`);
    if (!enemy.isBoss && Math.random() < 0.34) spawnPickup('ammo', enemy.x, enemy.y, enemy.z);

    // Post-Game Training Quest ("Taming the Green Candle"): +6 flat damage per mob kill (fast smooth +70% progression with lower mob density!)
    if (state.questStage === 8 && !enemy.isBoss && !enemy.miniBoss && state.greenCandleBonus < GREEN_CANDLE_TARGET_BONUS) {
      state.greenCandleBonus = Math.min(GREEN_CANDLE_TARGET_BONUS, state.greenCandleBonus + 6);
      const pct = Math.min(70, Math.round((state.greenCandleBonus / GREEN_CANDLE_BASE_DMG) * 100));
      spawnPixelHearts(enemy.x, enemy.y + 1.4, enemy.z, 3, 0x36ff80);
      popKillText(`GREEN CANDLE +6 DMG (+${pct}% / +70%)`);
      if (state.greenCandleBonus >= GREEN_CANDLE_TARGET_BONUS) {
        window.DoomAudio?.sfxJackpot();
        showAlert('GREEN CANDLE EMPOWERED (+70%) — RETURN TO GREGOR [?]');
      }
      updateQuestHUD();
    }

    if (enemy.kind === 'ouroboros') {
      state.ouroKilled += 1;
      // Drop Naga Fang weapon/artifact from Ouroboros (50% drop or guaranteed by 2nd kill!)
      if (!state.hasNagaFang && (state.ouroKilled >= 2 || Math.random() < 0.50)) {
        state.hasNagaFang = true;
        window.DoomAudio?.sfxJackpot();
        showAlert('DROPPED: NAGA FANG [3] — 20% VENOM STUN ON HIT!');
      }
      // Quest 2 Drop: +2 Naga Eye Shards per Ouroboros kill so player never waits around with lower density!
      if (state.questStage === 2 && state.nagaShards < 10) {
        state.nagaShards = Math.min(10, state.nagaShards + 2);
        window.DoomAudio?.sfxPickup();
        popKillText(`+2 NAGA EYE SHARDS (${state.nagaShards}/10)`);
        if (state.nagaShards >= 10) {
          window.DoomAudio?.sfxJackpot();
          showAlert('ALL 10 NAGA EYE SHARDS COLLECTED — RETURN TO GREGOR [G]');
        }
      }
      updateQuestHUD();
    } else if (enemy.kind === 'sisyphus') {
      // Quest 1 Sisyphus Defeat -> +Extra Armor, Sisyphus's Sphere [G], despawns cleanly!
      if (enemy.boulderTeleRing) { levelGroup.remove(enemy.boulderTeleRing); enemy.boulderTeleRing = null; }
      state.sisyphus1Defeated = true;
      state.armor = Math.min(100, state.armor + 60);
      state.hasBoulder = true;
      bossBarWrap.hidden = true; state.bossAwake = false; window.DoomAudio?.setBossMode(false);
      window.DoomAudio?.sfxJackpot();
      showAlert('SISYPHUS DEFEATED · +60 ARMOR · SISYPHUS\'S SPHERE [G] CLAIMED · RETURN TO GREGOR');
      setTimeout(() => {
        if (enemy.qMarker) levelGroup.remove(enemy.qMarker);
        levelGroup.remove(enemy.root);
        const idx = state.enemies.indexOf(enemy);
        if (idx >= 0) state.enemies.splice(idx, 1);
      }, 1600);
      updateQuestHUD();
    } else if (enemy.kind === 'fud_golem' || enemy.kind === 'liquidator') {
      bossBarWrap.hidden = true; state.bossAwake = false; window.DoomAudio?.setBossMode(false);
      window.DoomAudio?.sfxJackpot();
      state.armor = Math.min(100, state.armor + 30);
      showAlert(`${enemy.name} DEFEATED · +30 ARMOR`);
    } else if (enemy.kind === 'dark_wojak') {
      bossBarWrap.hidden = true;
      state.bossAwake = false;
      window.DoomAudio?.setBossMode(false);
      window.DoomAudio?.setAwakenedMusic?.(false);
      if (enemy.qMarker) levelGroup.remove(enemy.qMarker);
      levelGroup.remove(enemy.root);
      const idx = state.enemies.indexOf(enemy);
      if (idx >= 0) state.enemies.splice(idx, 1);
      playTrueEndingCutscene(enemy.x, enemy.z);
    } else if (enemy.kind === 'bobo' || enemy.isBoss) {
      bossBarWrap.hidden = true;
      state.bossAwake = false;
      window.DoomAudio?.setBossMode(false);
      window.DoomAudio?.setAwakenedMusic?.(false);
      state.boboDefeatedOnce = true;
      state.portalUnlocked = true;
      state.boboRespawnT = 32.0; // Bobo respawns periodically in endgame!
      if (state.questStage === 4) state.questStage = 5;
      state.realmTarget = -0.85;
      window.DoomAudio?.sfxVictory();
      showAlert(state.questStage === 5
        ? 'BOBO DEFEATED · GATE 2027 OPEN · SPEAK TO GREGOR [G] FOR A SECRET'
        : 'BOBO DEFEATED AGAIN! (RESPAWNS IN 32s)');
      updateQuestHUD();
    }
    updateHUD();
  }
}

function hurtPlayer(dmg, isPoison = false) {
  if (!isPoison && (state.dashTime > 0 || state.mode !== 'playing')) return;
  if (state.mode !== 'playing') return;
  if (!isPoison) state.lastHurtT = state.time;

  // Awakening grants 50% damage resistance!
  if (state.awakened) dmg = Math.max(1, Math.round(dmg * 0.5));

  if (!isPoison && state.armor > 0) {
    const abs = Math.min(state.armor, Math.ceil(dmg * 0.60));
    state.armor = Math.max(0, state.armor - abs);
    dmg = Math.max(1, dmg - abs);
  }

  // SCRIPTED AWAKENING AT 30% MAX HP DURING BOBO BOSS FIGHT!
  const boboLive = state.enemies.some((en) => en.alive && en.kind === 'bobo');
  const awakenThresh = Math.round(state.maxHp * 0.30);
  if (boboLive && !state.awakened && !state.boboDefeatedOnce && (state.hp - dmg) <= awakenThresh) {
    state.hp = awakenThresh;
    triggerWojakAwakening();
    return;
  }

  state.hp = Math.max(0, state.hp - dmg);
  if (!isPoison) {
    addTrauma(Math.min(0.55, 0.24 + dmg * 0.006));
    window.DoomAudio?.sfxHurt();
    fxOverlay.style.boxShadow = 'inset 0 0 130px rgba(0, 0, 0, 0.94)';
    setTimeout(() => { fxOverlay.style.boxShadow = 'none'; }, 145);
  }
  updateHUD();
  if (state.hp <= 0) finishRun(false);
}

// =========================================================================
// ULTRA-ALIVE PROCEDURAL 3D ANIMATION SYSTEM (ARCHETYPE PERSONALITIES,
// COUNTER-ROTATION, HEAD FOLLOW-THROUGH, HIT-FLINCH & GROUND-LOCKED STRIDE!)
// =========================================================================
function poseEnemy3D(e, dt) {
  const j = e.j;
  const t = e.animT;
  const safeDt = Math.min(dt, 0.05);

  // Cache resting base offsets once so lateral weight-shift never drifts
  if (j.torso && e._torsoBaseX === undefined) {
    e._torsoBaseX = j.torso.position.x;
    e._torsoBaseY = j.torso.position.y;
  }

  // Elastic spring-damped squash & stretch deformation + smooth breathing volume
  const breathPulse = (e.alive && e.aiState !== 'DEAD') ? Math.sin(t * (e.isBoss ? 2.1 : 2.9)) * 0.018 : 0;
  const kSpring = 115, kDamp = 12.5;
  const force = (1.0 - (e.squash ?? 1.0)) * kSpring - (e.squashVel ?? 0) * kDamp;
  e.squashVel = (e.squashVel ?? 0) + force * safeDt;
  e.squash = Math.max(0.62, Math.min(1.42, (e.squash ?? 1.0) + e.squashVel * safeDt));
  const sqY = e.squash + breathPulse;
  const invSq = 1.0 / Math.sqrt(Math.max(0.4, sqY));
  e.mesh.scale.set(e.scale * invSq, e.scale * sqY, e.scale * invSq);

  // Decay anatomical hit-flinch recoil
  e.hitRecoil = damp(e.hitRecoil || 0, 0, 11, safeDt);
  const flinch = e.hitRecoil;
  const fSide = e.hitSide || 1;

  // Expressive Multi-Axis Death Collapse (stagger back, side roll, limb flail, ground thud settle)
  if (e.aiState === 'DEAD') {
    e.deathFall = Math.min(1, e.deathFall + safeDt * 2.8);
    const p = e.deathFall;
    const ease = p < 0.78
      ? Math.pow(p / 0.78, 2.2)
      : 1.0 - Math.sin(((p - 0.78) / 0.22) * Math.PI) * 0.06; // subtle ground bounce!
    e.root.rotation.x = -ease * (Math.PI * 0.49);
    e.root.rotation.z = ease * (e.deathRoll || 0.32);
    e.root.position.y = e.y + Math.max(0.14, (1 - ease) * 0.42);
    if (j.torso) {
      j.torso.rotation.x = damp(j.torso.rotation.x, -0.35, 10, safeDt);
      j.torso.rotation.y = damp(j.torso.rotation.y, (e.deathRoll || 0.3) * 0.7, 10, safeDt);
    }
    if (j.head) j.head.rotation.x = damp(j.head.rotation.x, -0.55, 10, safeDt);
    if (j.armL) { j.armL.rotation.x = damp(j.armL.rotation.x, -1.35, 9, safeDt); j.armL.rotation.z = damp(j.armL.rotation.z, 0.75, 9, safeDt); }
    if (j.armR) { j.armR.rotation.x = damp(j.armR.rotation.x, -1.15, 9, safeDt); j.armR.rotation.z = damp(j.armR.rotation.z, -0.82, 9, safeDt); }
    if (j.legL) j.legL.rotation.x = damp(j.legL.rotation.x, 0.28, 9, safeDt);
    if (j.legR) j.legR.rotation.x = damp(j.legR.rotation.x, -0.16, 9, safeDt);
    if (j.shinL) j.shinL.rotation.x = damp(j.shinL.rotation.x, -0.62, 9, safeDt);
    if (j.shinR) j.shinR.rotation.x = damp(j.shinR.rotation.x, -0.34, 9, safeDt);
    if (j.foreL) j.foreL.rotation.x = damp(j.foreL.rotation.x, 0.42, 9, safeDt);
    if (j.foreR) j.foreR.rotation.x = damp(j.foreR.rotation.x, 0.65, 9, safeDt);
    return;
  }

  if (j.gearL) j.gearL.rotation.x += safeDt * 4.5;
  if (j.gearR) j.gearR.rotation.x -= safeDt * 4.5;
  if (j.hammer) j.hammer.rotation.y = damp(j.hammer.rotation.y, Math.sin(t * 24) * (e.aiState === 'TELEGRAPH' ? 0.95 : 0.42), 18, safeDt);
  if (j.wires) j.wires.rotation.z = Math.sin(t * 5.2) * 0.08;

  // Special boss/cultist sub-node animations (StaffCandle, PanicCore, ScytheBlade, BoulderGlow)
  if (j.panicCore) {
    const corePulse = 1.0 + Math.sin(t * (e.aiState === 'TELEGRAPH' ? 18 : 5.5)) * (e.aiState === 'TELEGRAPH' ? 0.22 : 0.09);
    j.panicCore.scale.setScalar(corePulse);
  }
  if (j.boulderGlow) {
    const gPulse = 1.0 + Math.sin(t * (e.aiState === 'BOULDER_WINDUP' ? 22 : 4.2)) * (e.aiState === 'BOULDER_WINDUP' ? 0.18 : 0.05);
    j.boulderGlow.scale.setScalar(gPulse);
  }
  if (j.staff) {
    j.staff.rotation.z = Math.sin(t * 3.8) * 0.08;
  }

  const realSpd = e.actualSpeed || 0;
  const spdNorm = Math.min(1.25, realSpd / Math.max(2.0, e.speed || 6.0));

  // OUROBOROS WHEEL SERPENT: Ground-locked wheel roll + coiled breathing + spring hop + turn banking!
  if (j.ringPivot) {
    if (realSpd > 0.25 && e.aiState !== 'STAGGER') {
      j.ringPivot.rotation.x -= safeDt * Math.min(9.5, realSpd * 1.15);
    }
    const targetBank = realSpd > 1.2 ? Math.sin(t * 5.5) * 0.10 * spdNorm : Math.sin(t * 2.4) * 0.04;
    e.root.rotation.z = damp(e.root.rotation.z, targetBank + flinch * fSide * 0.26, 10, safeDt);
    const hop = realSpd > 1.0 ? Math.abs(Math.sin(t * (5.5 + spdNorm * 4.5))) * 0.11 * spdNorm : Math.sin(t * 2.6) * 0.025;
    e.root.position.y = damp(e.root.position.y, e.y + hop, 18, safeDt);
    return;
  }

  // SISYPHUS BOULDER PIVOT
  if (j.boulderPivot) {
    if (e.boulderReformT > 0) {
      e.boulderReformT -= safeDt;
      if (e.boulderReformT <= 0) {
        j.boulderPivot.visible = true;
        e.squash = 1.22; e.squashVel = -3.0;
      }
    }
    const windup = e.aiState === 'BOULDER_WINDUP';
    const targetBPosY = windup ? 1.62 : 0.0;
    j.boulderPivot.position.y = damp(j.boulderPivot.position.y, targetBPosY, 12, safeDt);
    if (windup) j.boulderPivot.rotation.x -= safeDt * 3.6;
    else if (realSpd > 0.25) j.boulderPivot.rotation.x -= safeDt * Math.min(4.8, realSpd * 0.72);
  }

  // =========================================================================
  // FRAME-BY-FRAME KEYFRAME POSE ENGINE (Richard Williams 8-Pose Walk Cycles +
  // Spider-Verse 16-Step Comic Cadence + Multi-Frame Combat Sequences!)
  // =========================================================================
  const moving = (e.aiState === 'CHASE' || e.aiState === 'PATROL') && realSpd > 0.45;
  // Normalize walk cycle speed cleanly to 1 full left+right step cycle per ~3.4m traveled
  const cycleMult = e.kind === 'dark_wojak' ? 0.25 : (e.kind === 'bear' || e.kind === 'fud_golem' || e.kind === 'bobo' ? 0.17 : (e.kind === 'sisyphus' ? 0.18 : 0.22));
  if (moving) e.stridePhase = (e.stridePhase || 0) + safeDt * Math.max(0.55, realSpd * cycleMult);

  const walkTrack =
    e.kind === 'doomer' ? WALK_DOOMER :
    (e.kind === 'dark_wojak' ? WALK_AGILE :
    (e.kind === 'sisyphus' ? WALK_SISYPHUS :
    (e.kind === 'acolyte' || e.kind === 'liquidator' ? WALK_PHANTOM : WALK_HEAVY)));

  // Evaluate authored 8-pose keyframe cycle with crisp Spider-Verse 16-frame comic cadence!
  const walkAmp = moving ? Math.min(1.0, 0.38 + spdNorm * 0.72) : 0;
  const pose = evalPoseTrack(walkTrack, e.stridePhase || 0, true, 16);
  const idleBreathe = Math.sin(t * 3.0);

  let torsoX = moving ? pose.torsoX * walkAmp : (0.06 + idleBreathe * 0.03);
  let torsoY = moving ? pose.torsoY * walkAmp : Math.sin(t * 1.4) * 0.05;
  let torsoZ = moving ? pose.torsoZ * walkAmp : Math.cos(t * 1.2) * 0.03;
  let hipShiftX = moving ? pose.hipX * walkAmp : 0;
  let headX = moving ? pose.headX * walkAmp : (-0.04 + idleBreathe * 0.035);
  let headY = moving ? pose.headY * walkAmp : Math.sin(t * 1.15) * 0.24;
  let headZ = moving ? pose.headZ * walkAmp : Math.cos(t * 0.95) * 0.07;
  let legLX = moving ? pose.legL * walkAmp : 0.05;
  let legRX = moving ? pose.legR * walkAmp : -0.05;
  let shinLX = moving ? (-0.14 + (pose.shinL + 0.14) * walkAmp) : -0.14;
  let shinRX = moving ? (-0.14 + (pose.shinR + 0.14) * walkAmp) : -0.14;
  let armLX = moving ? pose.armL * walkAmp : (0.08 + idleBreathe * 0.04);
  let armRX = moving ? pose.armR * walkAmp : (0.08 - idleBreathe * 0.04);
  let armLZ = moving ? pose.armLZ : (0.14 + idleBreathe * 0.03);
  let armRZ = moving ? pose.armRZ : (-0.14 - idleBreathe * 0.03);
  let foreLX = moving ? pose.foreL : 0.44;
  let foreRX = moving ? pose.foreR : 0.44;
  let bobH = moving ? pose.pelvisY * walkAmp * (e.isBoss ? 1.35 : 1.0) : Math.sin(t * 2.6) * 0.018;

  // Archetype idle & rage flourishes layered cleanly on top of authored keyframes
  if (e.kind === 'doomer') {
    headY += Math.sin(t * 4.1) * 0.11 + Math.sin(t * 9.7) * 0.04;
    if (!moving) { torsoX = 0.22 + idleBreathe * 0.04; armLX = 0.48; armRX = 0.42; foreLX = 0.92; foreRX = 0.88; }
  } else if (e.kind === 'acolyte' || e.kind === 'liquidator') {
    bobH = 0.12 + (moving ? pose.pelvisY * 0.85 : Math.sin(t * 3.4) * 0.07);
    if (!moving && e.kind === 'acolyte') { armRX = 0.34; foreRX = 0.46; }
  } else if (e.kind === 'bobo' && e.phase2) {
    torsoX += 0.14; armLZ += 0.12; armRZ -= 0.12; headX -= 0.12;
  } else if (e.kind === 'dark_wojak' && (e.chargeT || 0) > 0) {
    torsoX = 0.52; torsoZ = (e.flank || 1) * 0.24; armLX = -0.62; armRX = -0.52; foreLX = 0.92; foreRX = 0.92;
  }

  // Multi-Frame Combat Keyframe Sequences (Anticipation -> Explosive Overshoot -> Follow-Through!)
  if (e.aiState === 'STAGGER') {
    torsoX = -0.38; torsoY = fSide * 0.32; torsoZ = fSide * 0.18;
    headX = -0.46; headZ = fSide * 0.24;
    armLX = -0.48; armLZ = 0.62; armRX = -0.48; armRZ = -0.62;
    foreLX = 1.02; foreRX = 1.02;
    legLX = 0.14; legRX = -0.14; shinLX = -0.38; shinRX = -0.26;
  } else if (e.aiState === 'BOULDER_WINDUP') {
    torsoX = -0.32; torsoY = 0; torsoZ = Math.sin(t * 28) * 0.045;
    headX = -0.26;
    armLX = 1.22; armLZ = 0.26; armRX = 1.22; armRZ = -0.26;
    legLX = 0.26; legRX = -0.22; shinLX = -0.46; shinRX = -0.34;
  } else if (e.aiState === 'CANDLE_WINDUP') {
    torsoX = -0.38; torsoY = 0; torsoZ = Math.sin(t * 34) * 0.055;
    headX = -0.30;
    armLX = 2.25; armLZ = 0.62; armRX = 2.25; armRZ = -0.62;
    foreLX = 0.92; foreRX = 0.92;
    legLX = 0.24; legRX = -0.24; shinLX = -0.38; shinRX = -0.38;
  } else if (e.aiState === 'TELEGRAPH' || e.aiState === 'ATTACK') {
    // Map TELEGRAPH (0.0 -> 0.45) and ATTACK (0.45 -> 1.0) onto the authored multi-frame attack sequence!
    const uAtk = e.aiState === 'TELEGRAPH'
      ? (1 - Math.max(0, e.stateT / Math.max(0.05, e.teleDur || 0.26))) * 0.45
      : 0.45 + (1 - Math.max(0, e.stateT / 0.24)) * 0.55;
    const atkTrack = e.kind === 'liquidator' ? ATK_SCYTHE : (e.ranged ? ATK_CAST : ATK_SMASH);
    const ap = evalPoseTrack(atkTrack, uAtk, false, 14);
    torsoX = ap.torsoX; torsoY = ap.torsoY; torsoZ = ap.torsoZ; hipShiftX = ap.hipX;
    headX = ap.headX; headY = ap.headY; headZ = ap.headZ;
    legLX = ap.legL; legRX = ap.legR; shinLX = ap.shinL; shinRX = ap.shinR;
    armLX = ap.armL; armRX = ap.armR; armLZ = ap.armLZ; armRZ = ap.armRZ;
    foreLX = ap.foreL; foreRX = ap.foreR;
    bobH = ap.pelvisY;
  }

  // Layer anatomical hit-flinch recoil on top of any pose (bullets visibly snap torso & head back!)
  torsoX -= flinch * 0.36;
  torsoY += flinch * fSide * 0.28;
  torsoZ += flinch * fSide * 0.16;
  headX  -= flinch * 0.52;
  headZ  += flinch * fSide * 0.24;

  // Crisp snappy pose tracking (high blend rate preserves Spider-Verse stepped silhouette pops!)
  const blend = (e.aiState === 'ATTACK') ? 32 : (e.aiState === 'TELEGRAPH' ? 22 : 18);
  if (j.torso) {
    j.torso.rotation.x = damp(j.torso.rotation.x, torsoX, blend, safeDt);
    j.torso.rotation.y = damp(j.torso.rotation.y, torsoY, 12, safeDt);
    j.torso.rotation.z = damp(j.torso.rotation.z, torsoZ, 12, safeDt);
    j.torso.position.x = damp(j.torso.position.x, (e._torsoBaseX || 0) + hipShiftX, 12, safeDt);
  }
  if (j.head) {
    j.head.rotation.x = damp(j.head.rotation.x, headX, 14, safeDt);
    j.head.rotation.y = damp(j.head.rotation.y, headY, 10, safeDt);
    j.head.rotation.z = damp(j.head.rotation.z, headZ, 11, safeDt);
  }
  if (j.legL) j.legL.rotation.x = damp(j.legL.rotation.x, legLX, 15, safeDt);
  if (j.legR) j.legR.rotation.x = damp(j.legR.rotation.x, legRX, 15, safeDt);
  if (j.shinL) j.shinL.rotation.x = damp(j.shinL.rotation.x, shinLX, 16, safeDt);
  if (j.shinR) j.shinR.rotation.x = damp(j.shinR.rotation.x, shinRX, 16, safeDt);
  if (j.armL) {
    j.armL.rotation.x = damp(j.armL.rotation.x, armLX, blend, safeDt);
    j.armL.rotation.z = damp(j.armL.rotation.z, armLZ, 12, safeDt);
  }
  if (j.armR) {
    j.armR.rotation.x = damp(j.armR.rotation.x, armRX, blend, safeDt);
    j.armR.rotation.z = damp(j.armR.rotation.z, armRZ, 12, safeDt);
  }
  if (j.foreL) j.foreL.rotation.x = damp(j.foreL.rotation.x, foreLX, blend, safeDt);
  if (j.foreR) j.foreR.rotation.x = damp(j.foreR.rotation.x, foreRX, blend, safeDt);
  if (j.armL2) j.armL2.rotation.x = damp(j.armL2.rotation.x, legLX * 0.6 - 0.2, 14, safeDt);
  if (j.armR2) j.armR2.rotation.x = damp(j.armR2.rotation.x, legRX * 0.6 - 0.2, 14, safeDt);
  e.root.rotation.z = damp(e.root.rotation.z, 0, 10, safeDt);
  e.root.position.y = damp(e.root.position.y, e.y + bobH, 20, safeDt);
}

// =========================================================================
// CINEMATIC BLACK LIQUID INK ESC TRANSITION + 1993 HORROR COMIC MENU
// =========================================================================
const comicEsc = new ComicEscMenu(pauseScreen, [
  { id: 'resumeBtn',       label: 'RESUME',    sub: 'RETURN TO THE SNOW',    action: () => inkMenu.close() },
  { id: 'restartPauseBtn', label: 'RESTART',   sub: 'BEGIN THE NIGHT AGAIN', action: () => launchOpenWorld(state.spawnKey) },
  { id: 'toMenuBtn',       label: 'DISTRICTS', sub: 'CHOOSE SPAWN SECTOR',   action: () => showMenu() },
  { id: 'exitSiteBtn',     label: 'EXIT',      sub: 'LEAVE TO $NYNM SITE',   action: () => { window.location.href = '../index.html'; } }
]);
window.__comicEsc = comicEsc;

const inkMenu = new InkMenuTransition(pauseScreen, (phase) => {
  if (phase === 'opening') {
    state.mode = 'paused';
    if (document.pointerLockElement) document.exitPointerLock();
  } else if (phase === 'open') {
    comicEsc.reveal({
      district: state.district,
      anchors: `${state.anchorsBroken}/3`,
      kills: `${state.kills}/${state.totalEnemies}`,
      timer: formatTime(state.time)
    });
  } else if (phase === 'closing') {
    comicEsc.conceal();
  } else if (phase === 'closed') {
    comicEsc.forceHide();
    if (state.mode === 'paused') { state.mode = 'playing'; safePointerLock(); }
  }
});
window.__inkMenu = inkMenu;

function popKillText(msg) {
  const el = document.createElement('div'); el.className = 'kill-pop'; el.textContent = msg;
  killFeed.appendChild(el); setTimeout(() => el.remove(), 900);
}
let alertTimer = null;
function showAlert(msg) {
  alertBanner.textContent = msg; clearTimeout(alertTimer);
  alertTimer = setTimeout(() => { alertBanner.textContent = ''; }, 3400);
}
function formatTime(t) { const m = Math.floor(t / 60); return `${String(m).padStart(2, '0')}:${(t % 60).toFixed(1).padStart(4, '0')}`; }

function updateHUD() {
  if (hudMapName) hudMapName.textContent = state.district;
  if (hudAnchors) hudAnchors.textContent = `ANCHORS ${state.anchorsBroken} / 3`;
  if (hudKills) hudKills.textContent = `${state.kills} / ${state.totalEnemies} PURGED`;
  if (hudTimer) hudTimer.textContent = formatTime(state.time);
  hudHp.textContent = String(Math.ceil(state.hp));
  hpBarFill.style.width = `${Math.max(0, Math.min(100, (state.hp / state.maxHp) * 100))}%`;
  if (armorRow) armorRow.hidden = state.armor <= 0;
  if (hudArmor) hudArmor.textContent = String(Math.ceil(state.armor));
  if (armorBarFill) armorBarFill.style.width = `${Math.max(0, Math.min(100, state.armor))}%`;
  if (pepeBadge) {
    pepeBadge.textContent = '♥';
    pepeBadge.classList.toggle('is-lv2', state.pepeLevel >= 2);
  }
  if (statusWarn) {
    if (state.poisonT > 0) { statusWarn.hidden = false; statusWarn.textContent = `VENOM ${state.poisonT.toFixed(1)}s`; }
    else if (state.panicAura) { statusWarn.hidden = false; statusWarn.textContent = 'FUD PANIC'; }
    else statusWarn.hidden = true;
  }
  if (nagaTab) nagaTab.classList.toggle('is-locked', !state.hasNagaFang);
  if (boulderBadge) {
    boulderBadge.classList.toggle('is-locked', !state.hasBoulder);
    boulderBadge.classList.toggle('is-ready', state.hasBoulder && state.boulderCD <= 0);
    boulderBadge.textContent = state.boulderCD > 0 ? `G (${Math.ceil(state.boulderCD)}s)` : 'G SPHERE';
  }
  if (candleBadge) {
    candleBadge.classList.toggle('is-locked', !state.hasGreenCandle);
    candleBadge.classList.toggle('is-ready', state.hasGreenCandle && state.candleCD <= 0);
    candleBadge.textContent = state.candleCD > 0 ? `Q (${Math.ceil(state.candleCD)}s)` : 'Q CANDLE';
  }

  const w = state.wpn;
  hudClip.textContent = w === 2 ? '∞' : String(state.clips[w]);
  hudReserve.textContent = w === 2 ? 'FANG' : String(state.reserves[w]);
  const maxC = state.maxClips[w];
  if (shellIconsEl.children.length !== maxC) {
    shellIconsEl.innerHTML = Array.from({ length: maxC }, () => '<span class="shell-pip"></span>').join('');
  }
  Array.from(shellIconsEl.children).forEach((p, i) => p.classList.toggle('is-full', i < state.clips[w]));
  if (state.reloading <= 0) reloadNote.textContent = '';
  const boss = state.enemies.find((e) => e.alive && (e.isBoss || (e.miniBoss && state.bossAwake && bossNameEl.textContent === e.name)));
  if (boss && state.bossAwake) bossFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
}

const keys = {};
function safePointerLock() {
  if (IS_COARSE_ONLY) return;
  try { const r = renderer.domElement.requestPointerLock?.(); if (r && typeof r.catch === 'function') r.catch(() => {}); } catch {}
}

function showMenu() {
  comicEsc.forceHide();
  inkMenu.forceCloseImmediate();
  comicDialogue.close();
  gregorModal.hidden = true;
  if (cinemaOverlay) cinemaOverlay.hidden = true;
  activeDialogue = null;
  state.cutscene = null;
  if (lowHpVignette) { lowHpVignette.style.setProperty('--low-hp', '0'); lowHpVignette.classList.remove('is-pulsing'); }
  if (hudHpWrap) hudHpWrap.classList.remove('is-low');
  state.mode = 'menu';
  if (document.pointerLockElement) document.exitPointerLock();
  if (edgeMarker) edgeMarker.hidden = true;
  window.DoomAudio?.setBossMode(false);
  window.DoomAudio?.setAwakenedMusic?.(false);
  window.DoomAudio?.setDialogueDuck?.(false);
  window.DoomAudio?.setCombatHeat(0);
  gameHud.hidden = true; pauseScreen.hidden = true; endScreen.hidden = true;
  if (edgeMarker) edgeMarker.hidden = true;
  weaponRig.visible = false; menuOverlay.hidden = false;
}

function launchOpenWorld(spawnKey = 'avenue') {
  comicEsc.forceHide();
  inkMenu.forceCloseImmediate();
  state.spawnKey = spawnKey;
  const sp = SPAWN_PRESETS[spawnKey] || SPAWN_PRESETS.avenue;
  state.maxHp = MAX_HP; state.hp = MAX_HP; state.armor = 0; state.score = 0; state.time = 0; state.kills = 0;
  window.DoomAudio?.setDialogueDuck?.(false);
  state.pepeLevel = 1; state.lastHurtT = -99; state.poisonT = 0; state.panicAura = false;
  state.questStage = 0; state.ouroKilled = 0; state.nagaShards = 0; state.ouroRespawnT = 0;
  state.ambientRespawnT = 0; state.recentSpawnSpots = [];
  comicDialogue.close();
  state.sisyphus1Defeated = false; state.sisyphusSpawned1 = false; state.sisyphusSpawned2 = false;
  state.sisyphusTruceDone = false; state.hasEyeOfNaga = false;
  state.hasNagaFang = false; state.hasBoulder = false; state.boulderCD = 0;
  state.hasGreenCandle = false; state.candleCD = 0;
  state.awakened = false; state.slowMoT = 0;
  state.boboSpawned = false; state.boboDefeatedOnce = false; state.boboRespawnT = 0;
  state.completed101 = false; state.greenCandleBonus = 0; state.darkWojakSpawned = false; state.trueEndingUnlocked = false;
  state.activeDialogueType = 'gregor'; state.cutscene = null;
  state.realmMode = 0; state.realmTarget = 0; state.candleRainT = 0;
  state.chromaFlash = 0; state.shockWave = 0; state.trauma = 0;
  inkPass.uniforms.uRealmMode.value = 0;
  inkPass.uniforms.uChroma.value = 0;
  inkPass.uniforms.uShock.value = 0;
  gregorModal.hidden = true;
  if (cinemaOverlay) cinemaOverlay.hidden = true;
  if (dawnFlareOverlay) { dawnFlareOverlay.classList.remove('is-on'); dawnFlareOverlay.hidden = true; }
  if (achievementToast) achievementToast.hidden = true;
  if (cinematicBanner) cinematicBanner.hidden = true;
  activeDialogue = null;
  window.DoomAudio?.setAwakenedMusic?.(false);
  state.clips = [2, 6, 1]; state.reserves = [26, 36, 999]; state.reloading = 0;
  state.fireCD = 0; state.flashTime = 0; state.recoil = 0; state.meleeT = 0;
  state.eyeSpring.v = EYE_H; state.eyeSpring.d = 0;
  state.landSpring.v = 0; state.landSpring.d = 0;
  state.tiltSpring.v = 0; state.tiltSpring.d = 0;
  state.wpnSwayX.v = 0; state.wpnSwayX.d = 0;
  state.wpnSwayY.v = 0; state.wpnSwayY.d = 0;
  state.wpnAirSpring.v = 0; state.wpnAirSpring.d = 0;
  state.wpnTiltSpring.v = 0; state.wpnTiltSpring.d = 0;
  state.wpnPushSpring.v = 0; state.wpnPushSpring.d = 0;
  state.camKickSpring.v = 0; state.camKickSpring.d = 0;
  state.camRollKickSpring.v = 0; state.camRollKickSpring.d = 0;
  state.fovPunch = 0; state.chBloom = 0; state.revFireT = 0; state.nagaComboIdx = 0; state.nagaComboResetT = 0;
  state.lookDeltaX = 0; state.lookDeltaY = 0; state.moveBlend = 0; state.wpnEquipT = 0.24; state.nagaSlashT = 0;
  state.dashCharges = 2; state.dashRechargeT = 0; state.dashTime = 0;
  state.sliding = false; state.slideT = 0;
  state.vx = 0; state.vy = 0; state.vz = 0; state.onGround = true; state.jumpsLeft = 1;
  bossBarWrap.hidden = true;

  buildOpenWorldCity();
  state.px = sp.pos[0]; state.pz = sp.pos[2];
  state.py = getTerrainHeight(sp.pos[0], sp.pos[2]);
  state.smoothPy = state.py;
  state.yaw = sp.yaw; state.pitch = 0;
  state.district = sp.name;

  menuOverlay.hidden = true; pauseScreen.hidden = true; endScreen.hidden = true;
  gameHud.hidden = false; weaponRig.visible = true;
  selectWeapon(0);
  state.mode = 'playing';

  window.DoomAudio?.setBossMode(false);
  window.DoomAudio?.startMusic();
  safePointerLock();
  showAlert('FIND GREGOR [G]');
}

function finishRun(won) {
  state.mode = won ? 'won' : 'dead';
  if (document.pointerLockElement) document.exitPointerLock();
  if (edgeMarker) edgeMarker.hidden = true;
  window.DoomAudio?.setBossMode(false);
  window.DoomAudio?.setAwakenedMusic?.(false);
  if (won) window.DoomAudio?.sfxVictory();
  if (won) {
    const prev = JSON.parse(localStorage.getItem(BEST_KEY) || 'null');
    if (!prev || state.score > prev.score) localStorage.setItem(BEST_KEY, JSON.stringify({ score: state.score, time: state.time }));
  }
  document.getElementById('endKicker').textContent = won
    ? (state.trueEndingUnlocked
        ? '[SECRET ENDING: NEW YEAR, NEW ME]'
        : (state.completed101 ? '101% TRUE COMPLETION · PEPE\'S LEGACY' : 'BEAR MARKET DEFEATED · GATE 2027'))
    : 'CONSUMED BY THE RED ABYSS';
  document.getElementById('endTitle').innerHTML = won
    ? (state.trueEndingUnlocked
        ? 'NEW YEAR, <em>NEW ME.</em>'
        : (state.completed101 ? 'MARKET BEATEN <em>101%.</em>' : 'WELCOME TO <em>2027.</em>'))
    : 'RUN IT <em>BACK.</em>';
  document.getElementById('endSub').textContent = won
    ? (state.trueEndingUnlocked
        ? 'You finally got this narrative. You mastered the Green Candle, defeated Dark Wojak, and raised the Red-Heart Greatsword into the dawn.'
        : (state.completed101
            ? 'You awakened the 4chan Heart of Pepe, defeated Bobo, mastered the Green Candle, and reunited with Master Pepe in the shadows.'
            : 'You awakened the 4chan Heart of Pepe, defeated Bobo, and stepped through the Gate of 2027. (Tip: Speak to Gregor after defeating Bobo for the 101% secret!)'))
    : 'The bear market overwhelmed you. Rise again, Wojak.';
  document.getElementById('endScore').textContent = String(state.score);
  document.getElementById('endTime').textContent = formatTime(state.time);
  document.getElementById('endKills').textContent = `${state.kills}/${state.totalEnemies}`;
  const otherBtn = document.getElementById('playOtherMapBtn');
  otherBtn.textContent = state.spawnKey === 'alley' ? 'SPAWN AT PLAZA →' : 'SPAWN AT INK ALLEYS →';
  otherBtn.onclick = () => launchOpenWorld(state.spawnKey === 'alley' ? 'avenue' : 'alley');
  document.getElementById('shareXBtn').href = `https://x.com/intent/tweet?text=${encodeURIComponent(`just unlocked ${state.trueEndingUnlocked ? '[SECRET ENDING: NEW YEAR, NEW ME] — You finally got this narrative.' : (state.completed101 ? '101% completion' : 'Gate 2027')} in NYNM (${state.score} pts · ${formatTime(state.time)}).\n\nnew year, new me. $NYNM @newyearnewmeX_`)}`;
  endScreen.hidden = false;
}

playBtns.forEach((btn) => btn.addEventListener('click', () => launchOpenWorld(btn.dataset.launch)));
wpnTabs.forEach((tab) => tab.addEventListener('click', () => selectWeapon(Number(tab.dataset.w))));
switchMapBtn?.addEventListener('click', showMenu);
document.getElementById('endMenuBtn')?.addEventListener('click', showMenu);
document.getElementById('playAgainBtn')?.addEventListener('click', () => launchOpenWorld(state.spawnKey));
musicBtn?.addEventListener('click', () => { const on = window.DoomAudio?.toggleMusic(); musicBtn.textContent = on ? 'AUDIO: ON' : 'AUDIO: OFF'; });

window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (state.mode === 'dialogue') {
    // STRICTLY SPACE-ONLY to advance dialogue (zero accidental skip from Esc/Enter/E!)
    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault(); advanceDialogueStep();
    }
    return;
  }
  if (state.mode === 'cutscene') {
    // STRICTLY SPACE-ONLY to skip detailed 3D cutscenes!
    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault(); finishActiveCutscene();
    }
    return;
  }
  if (e.code === 'Escape' && (state.mode === 'playing' || state.mode === 'paused')) {
    e.preventDefault(); inkMenu.toggle(); return;
  }
  if (state.mode !== 'playing') return;
  if (e.code === 'Digit1') selectWeapon(0);
  if (e.code === 'Digit2') selectWeapon(1);
  if (e.code === 'Digit3') selectWeapon(2);
  if (e.code === 'KeyG') triggerSisyphusBoulder();
  if (e.code === 'KeyQ') triggerGreenCandle();
  if (e.code === 'KeyE' && state.gregorNpc && Math.hypot(state.px - state.gregorNpc.x, state.pz - state.gregorNpc.z) < 6.2) {
    e.preventDefault(); openGregorDialogue(); return;
  }
  if (e.code === 'KeyR') startReload();
  if (e.code === 'KeyF' || e.code === 'KeyV') triggerMeleeShove();
  if (e.code === 'KeyM') { const on = window.DoomAudio?.toggleMusic(); musicBtn.textContent = on ? 'AUDIO: ON' : 'AUDIO: OFF'; }
  if (e.code === 'KeyL') {
    state.flashlightOn = !state.flashlightOn;
    flashlight.visible = state.flashlightOn;
    worldDust.material.uniforms.uFlashOn.value = state.flashlightOn ? 1.0 : 0.0;
    window.DoomAudio?.sfxFlashlightToggle?.(state.flashlightOn);
    updateHUD();
  }
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { e.preventDefault(); triggerDash(); }
  if (e.code === 'KeyC' || e.code === 'ControlLeft') { e.preventDefault(); triggerSlide(); }
  if (e.code === 'Space') { e.preventDefault(); state.jumpBufT = 0.14; }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('wheel', () => { if (state.mode === 'playing') selectWeapon(state.wpn === 0 ? 1 : 0); }, { passive: true });

let pcDragLook = false, pcLastX = 0, pcLastY = 0;
viewport.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' || state.mode !== 'playing') return;
  if (document.pointerLockElement !== renderer.domElement) {
    safePointerLock();
    pcDragLook = true; pcLastX = e.clientX; pcLastY = e.clientY;
  }
  if (e.button === 0) fireCurrentWeapon();
  if (e.button === 2) triggerMeleeShove();
});
window.addEventListener('pointerup', () => { pcDragLook = false; });
viewport.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('mousemove', (e) => {
  if (state.mode !== 'playing') return;
  if (document.pointerLockElement === renderer.domElement) {
    const mx = Math.max(-120, Math.min(120, e.movementX || 0));
    const my = Math.max(-120, Math.min(120, e.movementY || 0));
    state.yaw -= mx * 0.0022;
    state.pitch = Math.max(-1.38, Math.min(1.38, state.pitch - my * 0.0020));
    state.lookDeltaX = Math.max(-45, Math.min(45, state.lookDeltaX + mx * 0.55));
    state.lookDeltaY = Math.max(-45, Math.min(45, state.lookDeltaY + my * 0.55));
  } else if (pcDragLook) {
    const dx = e.clientX - pcLastX, dy = e.clientY - pcLastY;
    pcLastX = e.clientX; pcLastY = e.clientY;
    state.yaw -= dx * 0.0036;
    state.pitch = Math.max(-1.38, Math.min(1.38, state.pitch - dy * 0.0032));
    state.lookDeltaX = Math.max(-45, Math.min(45, state.lookDeltaX + dx * 0.65));
    state.lookDeltaY = Math.max(-45, Math.min(45, state.lookDeltaY + dy * 0.65));
  }
});

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === renderer.domElement) pcDragLook = false;
  if (state.mode === 'playing' && document.pointerLockElement !== renderer.domElement && !IS_COARSE_ONLY) {
    inkMenu.open();
  }
});

// =========================================================================
// MOBILE DUAL-STICK + MULTI-TOUCH FPS CONTROLS (Analog Move + Touch Aim + Action Buttons)
// =========================================================================
const touchMove = { up: false, down: false, left: false, right: false, x: 0, y: 0 };
const touchStickBase = document.getElementById('touchStickBase');
const touchStickKnob = document.getElementById('touchStickKnob');
const touchLookZone = document.getElementById('touchLookZone');

if (IS_TOUCH && interactPrompt) interactPrompt.textContent = 'TAP TO TALK TO GREGOR';

let stickPointerId = null;
const updateAnalogStick = (clientX, clientY) => {
  if (!touchStickBase) return;
  const r = touchStickBase.getBoundingClientRect();
  const cx = r.left + r.width * 0.5, cy = r.top + r.height * 0.5;
  const maxR = r.width * 0.38;
  let dx = clientX - cx, dy = clientY - cy;
  const d = Math.hypot(dx, dy);
  if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
  touchMove.x = dx / maxR;
  touchMove.y = -dy / maxR; // Forward = +1
  if (touchStickKnob) touchStickKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
};
touchStickBase?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  stickPointerId = e.pointerId;
  try { touchStickBase.setPointerCapture(e.pointerId); } catch (_) {}
  updateAnalogStick(e.clientX, e.clientY);
});
touchStickBase?.addEventListener('pointermove', (e) => {
  if (e.pointerId !== stickPointerId) return;
  e.preventDefault();
  updateAnalogStick(e.clientX, e.clientY);
});
const resetAnalogStick = (e) => {
  if (e.pointerId !== stickPointerId) return;
  stickPointerId = null;
  touchMove.x = 0; touchMove.y = 0;
  if (touchStickKnob) touchStickKnob.style.transform = 'translate(0px, 0px)';
};
touchStickBase?.addEventListener('pointerup', resetAnalogStick);
touchStickBase?.addEventListener('pointercancel', resetAnalogStick);

// Independent Right-Thumb Multi-Touch Camera Aiming!
let lookPointerId = null, lookLastX = 0, lookLastY = 0;
touchLookZone?.addEventListener('pointerdown', (e) => {
  if (state.mode !== 'playing') return;
  e.preventDefault();
  lookPointerId = e.pointerId;
  lookLastX = e.clientX; lookLastY = e.clientY;
  try { touchLookZone.setPointerCapture(e.pointerId); } catch (_) {}
});
touchLookZone?.addEventListener('pointermove', (e) => {
  if (e.pointerId !== lookPointerId || state.mode !== 'playing') return;
  e.preventDefault();
  const dx = e.clientX - lookLastX, dy = e.clientY - lookLastY;
  lookLastX = e.clientX; lookLastY = e.clientY;
  state.yaw -= dx * 0.0046;
  state.pitch = Math.max(-1.38, Math.min(1.38, state.pitch - dy * 0.0038));
  state.lookDeltaX = Math.max(-45, Math.min(45, state.lookDeltaX + dx * 0.65));
  state.lookDeltaY = Math.max(-45, Math.min(45, state.lookDeltaY + dy * 0.65));
});
const resetTouchLook = (e) => { if (e.pointerId === lookPointerId) lookPointerId = null; };
touchLookZone?.addEventListener('pointerup', resetTouchLook);
touchLookZone?.addEventListener('pointercancel', resetTouchLook);

document.getElementById('tFire')?.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fireCurrentWeapon(); });
document.getElementById('tDash')?.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); triggerDash(); });
document.getElementById('tJump')?.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); state.jumpBufT = 0.14; });
document.getElementById('tReload')?.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); startReload(); });
document.getElementById('tPause')?.addEventListener('pointerdown', (e) => {
  e.preventDefault(); e.stopPropagation();
  if (state.mode === 'playing' || state.mode === 'paused') inkMenu.toggle();
});
document.getElementById('tLight')?.addEventListener('pointerdown', (e) => {
  e.preventDefault(); e.stopPropagation();
  if (state.mode !== 'playing') return;
  state.flashlightOn = !state.flashlightOn;
  flashlight.visible = state.flashlightOn;
  worldDust.material.uniforms.uFlashOn.value = state.flashlightOn ? 1.0 : 0.0;
  window.DoomAudio?.sfxFlashlightToggle?.(state.flashlightOn);
  updateHUD();
});
interactPrompt?.addEventListener('click', (e) => {
  e.preventDefault(); e.stopPropagation();
  if (state.mode === 'playing' && state.gregorNpc && Math.hypot(state.px - state.gregorNpc.x, state.pz - state.gregorNpc.z) < 6.4) {
    openGregorDialogue();
  }
});
boulderBadge?.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); triggerSisyphusBoulder(); });
candleBadge?.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); triggerGreenCandle(); });
cinemaSkipBtn?.addEventListener('click', (e) => {
  e.preventDefault(); e.stopPropagation();
  if (IS_TOUCH && state.mode === 'cutscene') finishActiveCutscene();
});

// Unlock iOS Safari WebAudio cleanly on first touch gesture!
if (IS_TOUCH) {
  const unlockTouchAudio = () => {
    window.DoomAudio?.startMusic?.();
    window.removeEventListener('touchstart', unlockTouchAudio);
  };
  window.addEventListener('touchstart', unlockTouchAudio, { passive: true });
}

function triggerSlide() {
  if (!state.onGround || state.sliding) return;
  const spd = Math.hypot(state.vx, state.vz);
  const fx = -Math.sin(state.yaw), fz = -Math.cos(state.yaw);
  state.sliding = true; state.slideT = 0.44;
  if (spd > 2.5) { state.slideDirX = state.vx / spd; state.slideDirZ = state.vz / spd; }
  else { state.slideDirX = fx; state.slideDirZ = fz; }
  window.DoomAudio?.sfxSlide();
}

function triggerDash() {
  if (state.dashCharges <= 0 || state.dashTime > 0) return;
  state.dashCharges -= 1; state.dashTime = 0.18;
  const fx = -Math.sin(state.yaw), fz = -Math.cos(state.yaw);
  const rx = Math.cos(state.yaw), rz = -Math.sin(state.yaw);
  let mx = 0, mz = 0;
  if (keys.KeyW || keys.ArrowUp || touchMove.up) { mx += fx; mz += fz; }
  if (keys.KeyS || keys.ArrowDown || touchMove.down) { mx -= fx; mz -= fz; }
  if (keys.KeyD) { mx += rx; mz += rz; }
  if (keys.KeyA) { mx -= rx; mz -= rz; }
  if (Math.hypot(touchMove.x, touchMove.y) > 0.15) {
    mx += fx * touchMove.y + rx * touchMove.x;
    mz += fz * touchMove.y + rz * touchMove.x;
  }
  if (mx === 0 && mz === 0) { mx = fx; mz = fz; }
  const len = Math.hypot(mx, mz) || 1;
  state.dashDirX = mx / len; state.dashDirZ = mz / len;
  speedLines.classList.add('is-on');
  setTimeout(() => speedLines.classList.remove('is-on'), 190);
  window.DoomAudio?.sfxDash();
  updateHUD();
}

const savedBest = JSON.parse(localStorage.getItem(BEST_KEY) || 'null');
if (savedBest && startBestLine) startBestLine.textContent = `BEST OPEN-WORLD CLEAR: ${savedBest.score} PTS · ${formatTime(savedBest.time)}`;

// =========================================================================
// MAIN 60–120 FPS LOOP
// =========================================================================
let lastT = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (state.mode === 'dialogue') {
    // STRICT DIALOGUE FREEZE: World, physics, snow, enemies & timers completely frozen (Time.timeScale = 0)!
    renderComicFrame();
    return;
  }

  inkPass.uniforms.uTime.value = now * 0.001;

  if (state.snow) {
    const arr = state.snow.geometry.attributes.position.array;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 1] -= dt * 2.1; arr[i] -= dt * 0.4;
      if (arr[i + 1] < 0.1) { arr[i + 1] = 25; arr[i] = (Math.random() - 0.5) * 175; }
    }
    state.snow.geometry.attributes.position.needsUpdate = true;
  }

  // Animate Living-City Manhole Steam Plumes & Vigil Burn-Barrel Embers (Distance-culled > 68m!)
  const pxCur = state.px, pzCur = state.pz;
  for (let i = 0; i < state.steamPuffs.length; i++) {
    const sp = state.steamPuffs[i];
    const d2 = (sp.ox - pxCur) * (sp.ox - pxCur) + (sp.oz - pzCur) * (sp.oz - pzCur);
    if (d2 > 4624) { sp.mesh.visible = false; continue; }
    sp.mesh.visible = true;
    sp.phase = (sp.phase + dt * sp.speed) % 1;
    const p = sp.phase;
    sp.mesh.position.set(
      sp.ox + Math.sin(p * 5 + i) * 0.35 + p * 0.65,
      sp.oy + p * sp.maxH,
      sp.oz + Math.cos(p * 4 + i) * 0.25
    );
    const sc = (0.55 + p * 2.0) * Math.sin(p * Math.PI);
    sp.mesh.scale.set(sc, sc, 1);
    sp.mesh.quaternion.copy(camera.quaternion);
  }
  for (let i = 0; i < state.embers.length; i++) {
    const em = state.embers[i];
    const d2 = (em.ox - pxCur) * (em.ox - pxCur) + (em.oz - pzCur) * (em.oz - pzCur);
    if (d2 > 3600) { em.mesh.visible = false; continue; }
    em.mesh.visible = true;
    em.phase = (em.phase + dt * em.speed) % 1;
    const p = em.phase;
    em.mesh.position.set(
      em.ox + Math.sin(p * 8 + i) * em.swirl,
      em.oy + p * 2.6,
      em.oz + Math.cos(p * 7 + i) * em.swirl
    );
    em.mesh.scale.setScalar(1.1 - p * 0.85);
  }

  state.anchors.forEach((an) => {
    if (!an.alive) return;
    an.core.rotation.y += dt * 1.4; an.ring.rotation.x += dt * 0.9; an.ring.rotation.y -= dt * 1.1;
  });

  // Fixed Stable Handheld Flashlight + GPU World-Space Dust Uniform Sync (ZERO CPU particle upload!)
  const tSec = now * 0.001;
  if (state.flashlightOn) {
    // Ultra-subtle organic incandescent warmth drift (NO jarring erratic flickering or displacement!)
    const subtleDrift = 0.97 + Math.sin(tSec * 2.1) * 0.025 + Math.sin(tSec * 6.7) * 0.012;
    flashlight.intensity = 7.2 * subtleDrift;
  }
  camera.updateMatrixWorld();
  flashlight.getWorldPosition(_flashWorldPos);
  camera.getWorldDirection(_flashWorldDir);
  worldDust.material.uniforms.uTime.value = tSec;
  worldDust.material.uniforms.uPlayerPos.value.set(state.px, state.py, state.pz);
  worldDust.material.uniforms.uFlashPos.value.copy(_flashWorldPos);
  worldDust.material.uniforms.uFlashDir.value.copy(_flashWorldDir);
  worldDust.material.uniforms.uFlashOn.value = state.flashlightOn ? 1.0 : 0.0;

  // Subtle Distant Watcher Unease: if spotted directly and later looked away from, one quietly vanishes!
  if (state.mode === 'playing' && state.watchers.length) {
    const lookX = -Math.sin(state.yaw), lookZ = -Math.cos(state.yaw);
    state.watchers.forEach((w) => {
      if (w.vanished) return;
      const dx = w.x - state.px, dz = w.z - state.pz;
      const d = Math.hypot(dx, dz) || 1;
      const dot = (dx * lookX + dz * lookZ) / d;
      if (dot > 0.92 && d > 14 && d < 75) w.seenCount += dt;
      else if (w.seenCount > 1.2 && dot < 0.15) {
        w.vanished = true;
        w.grp.visible = false;
      }
    });
  }

  if (state.mode === 'menu') {
    const a = now * 0.00018;
    camera.position.set(Math.sin(a) * 28, 8.5, Math.cos(a) * 28);
    camera.lookAt(0, 4.5, -18);
    state.enemies.forEach((e) => { e.animT += dt; poseEnemy3D(e, dt); });
    updateParticlesAndShells(dt);
    renderComicFrame();
    return;
  }

  // Update Chromatic Aberration & Radial Shockwave shader uniforms every frame (active in cutscenes & gameplay!)
  state.chromaFlash = Math.max(0, state.chromaFlash - dt * 2.4);
  state.shockWave = Math.max(0, state.shockWave - dt * 1.9);
  inkPass.uniforms.uChroma.value = state.chromaFlash;
  inkPass.uniforms.uShock.value = state.shockWave;

  // UNIFIED 3D CINEMA CUTSCENE DIRECTOR (Sisyphus Arrival, Forge Eye, Bobo Summon, Awakening, Master Pepe 101%, Heart-Split, True Ending!)
  if (state.mode === 'cutscene' && state.cutscene) {
    const cs = state.cutscene;
    cs.t += dt;
    if (cs.updateFn) cs.updateFn(cs, dt);
    updateParticlesAndShells(dt);
    // Keep falling candles animating during Bobo Summon cutscene
    for (let i = state.meteors.length - 1; i >= 0; i--) {
      const mt = state.meteors[i];
      mt.y -= mt.vy * dt;
      mt.mesh.position.y = mt.y;
      if (mt.y <= mt.gy + 2.4) {
        spawnInkBurst(mt.x, mt.gy + 1.2, mt.z, 0x000000, 14, 8);
        levelGroup.remove(mt.mesh); levelGroup.remove(mt.mark);
        state.meteors.splice(i, 1);
      }
    }
    renderComicFrame();
    if (cs.t >= cs.duration) finishActiveCutscene();
    return;
  }

  if (state.mode !== 'playing') {
    if (!(state.mode === 'paused' && inkMenu.state === 'open')) renderComicFrame();
    return;
  }
  if (state.hitstop > 0) { state.hitstop = Math.max(0, state.hitstop - dt); renderComicFrame(); return; }

  // Brief 0.25x Slow-Motion Time Scale during Wojak's 30% HP Awakening!
  let simDt = dt;
  if (state.slowMoT > 0) {
    state.slowMoT = Math.max(0, state.slowMoT - dt);
    simDt = dt * 0.25;
  }

  state.time += simDt;
  state.fireCD = Math.max(0, state.fireCD - simDt);
  state.meleeT = Math.max(0, state.meleeT - simDt);
  state.jumpBufT = Math.max(0, state.jumpBufT - simDt);
  state.boulderCD = Math.max(0, state.boulderCD - simDt);
  state.candleCD = Math.max(0, state.candleCD - simDt);

  // Balanced Far-Distance Distributed Respawner (>= 48m from player, >= 18m between mobs — NEVER spawns close!)
  const DISTRICT_SPAWN_NODES = [
    [-54, -14], [-70, 16], [-92, -14], [-110, 12], [-78, -12], [-86, 18], [-114, -10],
    [54, 14], [70, -16], [92, 14], [110, -14], [78, 10], [86, -18], [114, 10],
    [-18, -54], [18, -54], [-18, -76], [18, -76], [0, -104], [-22, -104], [22, -104], [0, -68],
    [-18, 52], [18, 54], [-18, 76], [18, 76], [0, 100], [-20, 96], [20, 96], [0, 68]
  ];
  const pickDistributedNode = (minDistP = 48, maxDistP = 124, minDistMob = 18) => {
    const scored = [];
    for (let i = 0; i < DISTRICT_SPAWN_NODES.length; i++) {
      if (state.recentSpawnSpots.includes(i)) continue;
      const [nx, nz] = DISTRICT_SPAWN_NODES[i];
      const dp = Math.hypot(nx - state.px, nz - state.pz);
      if (dp < minDistP || dp > maxDistP) continue;
      let tooCloseMob = false;
      for (const oe of state.enemies) {
        if (oe.alive && Math.hypot(nx - oe.x, nz - oe.z) < minDistMob) { tooCloseMob = true; break; }
      }
      if (tooCloseMob) continue;
      if (!isBlocked(nx, nz, getTerrainHeight(nx, nz) + 0.55, 2.2)) scored.push({ idx: i, x: nx, z: nz });
    }
    if (!scored.length) return null;
    const chosen = scored[Math.floor(Math.random() * scored.length)];
    state.recentSpawnSpots.push(chosen.idx);
    if (state.recentSpawnSpots.length > 10) state.recentSpawnSpots.shift();
    return [chosen.x + (Math.random() - 0.5) * 6, chosen.z + (Math.random() - 0.5) * 6];
  };

  // Quest 2 Ouroboros Respawner (reliable 6 desktop / 5 mobile spawns at >= 44m, drops +2 shards each!)
  if (state.questStage === 2 && state.nagaShards < 10) {
    const liveOuro = state.enemies.filter((en) => en.alive && en.kind === 'ouroboros').length;
    if (liveOuro < (IS_MOBILE ? 5 : 6)) {
      state.ouroRespawnT += simDt;
      if (state.ouroRespawnT >= 5.5) {
        state.ouroRespawnT = 0;
        const spot = pickDistributedNode(44, 120, 20);
        if (spot) {
          spawnEnemy('ouroboros', spot[0], spot[1]);
          state.totalEnemies = state.enemies.length;
        }
      }
    }
  }

  // Reduced Ambient District Respawner (55% lower cap: 13 desktop / 9 mobile, 10.5s cooldown, >= 56m away!)
  // During Stage 8 Green Candle training, ticks faster (6.0s) so the player never waits for targets!
  const liveAmbient = state.enemies.filter((en) => en.alive && !en.isBoss && !en.miniBoss).length;
  const ambCap = state.questStage === 8 ? (IS_MOBILE ? 12 : 16) : (IS_MOBILE ? 9 : 13);
  const ambCD = state.questStage === 8 ? 6.0 : (IS_MOBILE ? 12.0 : 10.5);
  if (liveAmbient < ambCap) {
    state.ambientRespawnT += simDt;
    if (state.ambientRespawnT >= ambCD) {
      state.ambientRespawnT = 0;
      const spot = pickDistributedNode(56, 126, 22);
      if (spot) {
        const pool = ['doomer', 'ouroboros', 'acolyte', 'bear', 'doomer', 'ouroboros'];
        const kind = pool[Math.floor(Math.random() * pool.length)];
        spawnEnemy(kind, spot[0], spot[1]);
        state.totalEnemies = state.enemies.length;
      }
    }
  }

  // Endgame Periodic Bobo Respawner (test Green Candle [Q] or farm Bobo after defeating him!)
  if (state.boboDefeatedOnce && !state.enemies.some((en) => en.alive && en.kind === 'bobo')) {
    state.boboRespawnT -= simDt;
    if (state.boboRespawnT <= 0) {
      summonBoboBoss(true);
    }
  }

  // Animate Erupting Secret Green Candles ([Q] Ability) & Dark Wojak's Red Candle Eruptions!
  for (let i = state.greenCandles.length - 1; i >= 0; i--) {
    const gc = state.greenCandles[i];
    gc.age += simDt;
    if (gc.age < 0) continue;
    if (gc.age < 0.24) {
      const e = 1 - Math.pow(1 - gc.age / 0.24, 3);
      gc.grp.position.y = (gc.baseY - 9.5) + e * 9.5;
    } else if (gc.age > gc.life - 0.45) {
      const f = Math.min(1, (gc.age - (gc.life - 0.45)) / 0.45);
      gc.grp.position.y = gc.baseY - f * 10.0;
    } else {
      gc.grp.position.y = gc.baseY;
    }
    if (gc.age >= gc.life) {
      levelGroup.remove(gc.grp);
      state.greenCandles.splice(i, 1);
    }
  }
  for (let i = state.redCandles.length - 1; i >= 0; i--) {
    const rc = state.redCandles[i];
    rc.age += simDt;
    if (rc.age < 0) continue;
    if (rc.age < 0.26) {
      const e = 1 - Math.pow(1 - rc.age / 0.26, 3);
      rc.grp.position.y = (rc.baseY - 9.5) + e * 9.5;
      if (!rc.hitPlayer && rc.age > 0.08 && Math.hypot(state.px - rc.x, state.pz - rc.z) < 2.6 && Math.abs(state.py - rc.baseY) < 4.5) {
        rc.hitPlayer = true;
        hurtPlayer(rc.dmg);
        state.vy = 5.5;
        addTrauma(0.58);
      }
    } else if (rc.age > rc.life - 0.45) {
      const f = Math.min(1, (rc.age - (rc.life - 0.45)) / 0.45);
      rc.grp.position.y = rc.baseY - f * 10.0;
    } else {
      rc.grp.position.y = rc.baseY;
    }
    if (rc.age >= rc.life) {
      levelGroup.remove(rc.grp);
      state.redCandles.splice(i, 1);
    }
  }

  // Smooth Apocalyptic Realm Shift (0 = Horror Ink, +1 = Bobo Phase 2 Blood Red, -1 = Pepe Victory Green!)
  state.realmMode += (state.realmTarget - state.realmMode) * Math.min(1, dt * 1.6);
  inkPass.uniforms.uRealmMode.value = state.realmMode;

  // Low-HP Atmospheric Edge Vignette & Soft Heartbeat (< 50 HP — center stays 100% readable!)
  if (state.hp > 0 && state.hp < 50) {
    const lowAmt = Math.min(1, (50 - state.hp) / 38);
    if (lowHpVignette) {
      lowHpVignette.style.setProperty('--low-hp', (0.28 + lowAmt * 0.72).toFixed(2));
      lowHpVignette.classList.add('is-pulsing');
    }
    if (hudHpWrap) hudHpWrap.classList.add('is-low');
    state.lowHpBeatT = (state.lowHpBeatT || 0) - dt;
    if (state.lowHpBeatT <= 0) {
      state.lowHpBeatT = 1.18 - lowAmt * 0.36;
      window.DoomAudio?.sfxHeartbeat?.(lowAmt);
    }
  } else {
    if (lowHpVignette) {
      lowHpVignette.style.setProperty('--low-hp', '0');
      lowHpVignette.classList.remove('is-pulsing');
    }
    if (hudHpWrap) hudHpWrap.classList.remove('is-low');
  }

  // Passive Ability: 4chan Heart of Pepe (Balanced out-of-combat HP regeneration!)
  if (state.hp > 0 && state.hp < state.maxHp && (state.time - state.lastHurtT) > 5.5 && state.poisonT <= 0) {
    state.hp = Math.min(state.maxHp, state.hp + (state.pepeLevel >= 2 ? 3.8 : 2.2) * simDt);
  }
  // Ouroboros Venom Poison DoT (-42% softer so venom is threatening without shredding HP!)
  if (state.poisonT > 0) {
    state.poisonT = Math.max(0, state.poisonT - dt);
    hurtPlayer(2.8 * dt, true);
  }
  // Animate Gregor the Bed Bug with lively staggered 6-leg insect waves + gentle breathing rock!
  if (state.gregorNpc) {
    const gt = now * 0.0036;
    state.gregorNpc.legs.forEach((lg, idx) => {
      const ph = gt + idx * 0.85;
      lg.rotation.z = Math.sin(ph) * 0.26 + Math.sin(ph * 2.1) * 0.08;
      lg.rotation.x = Math.cos(ph * 0.7) * 0.12;
    });
    if (state.gregorNpc.body) {
      state.gregorNpc.body.rotation.z = Math.sin(gt * 0.55) * 0.045;
      state.gregorNpc.body.scale.y = 1.0 + Math.sin(gt * 1.1) * 0.028;
    }
    if (state.gregorNpc.armL) state.gregorNpc.armL.rotation.x = Math.sin(gt * 1.3) * 0.22;
    if (state.gregorNpc.armR) state.gregorNpc.armR.rotation.x = Math.cos(gt * 1.3) * 0.22;
    const nearG = Math.hypot(state.px - state.gregorNpc.x, state.pz - state.gregorNpc.z) < 5.8;
    if (interactPrompt) interactPrompt.hidden = !nearG;
  }

  // 2-Charge Tactical Dash Recharge (4.6s cadence — slowed during Bobo Bear Drain so dashes must be timed!)
  const boboAlive = state.enemies.some((en) => en.alive && en.kind === 'bobo');
  if (state.dashCharges < 2) {
    state.dashRechargeT += dt * (boboAlive ? 0.72 : 1.0);
    if (state.dashRechargeT >= 4.6) { state.dashRechargeT = 0; state.dashCharges += 1; updateHUD(); }
  }

  if (state.flashTime > 0) {
    state.flashTime -= dt;
    if (state.flashTime <= 0) { muzzleGroup.visible = false; muzzleLight.intensity = 0; }
  } else muzzleLight.intensity *= 0.78;

  // ---- NEW OPEN-WORLD MOVEMENT (SPRINT + SNOW SLIDE-JUMP + DOUBLE JUMP + AUTO-MANTLE + 2x DASH!) ----
  if (keys.ArrowLeft || touchMove.left) state.yaw += 2.2 * dt;
  if (keys.ArrowRight || touchMove.right) state.yaw -= 2.2 * dt;
  const fx = -Math.sin(state.yaw), fz = -Math.cos(state.yaw);
  const rx = Math.cos(state.yaw), rz = -Math.sin(state.yaw);

  let inX = 0, inZ = 0, strafeInput = 0;
  if (keys.KeyW || keys.ArrowUp || touchMove.up) { inX += fx; inZ += fz; }
  if (keys.KeyS || keys.ArrowDown || touchMove.down) { inX -= fx; inZ -= fz; }
  if (keys.KeyD) { inX += rx; inZ += rz; strafeInput += 1; }
  if (keys.KeyA) { inX -= rx; inZ -= rz; strafeInput -= 1; }
  if (Math.hypot(touchMove.x, touchMove.y) > 0.08) {
    inX += fx * touchMove.y + rx * touchMove.x;
    inZ += fz * touchMove.y + rz * touchMove.x;
    strafeInput += touchMove.x;
  }
  const inLen = Math.hypot(inX, inZ);
  if (inLen > 1.0) { inX /= inLen; inZ /= inLen; }

  const prevFov = camera.fov;
  const baseFov = IS_MOBILE ? 80 : 75;
  state.fovPunch = damp(state.fovPunch || 0, 0, 14, dt);
  if (state.dashTime > 0) {
    state.dashTime -= dt;
    state.vx = state.dashDirX * 21.0; state.vz = state.dashDirZ * 21.0;
    camera.fov = damp(camera.fov, baseFov + 11.5 + state.fovPunch, 16, dt);
  } else if (state.sliding) {
    state.slideT -= dt;
    const sSpd = 12.8 * Math.max(0.45, state.slideT / 0.44);
    state.vx = state.slideDirX * sSpd; state.vz = state.slideDirZ * sSpd;
    camera.fov = damp(camera.fov, baseFov + 7.5 + state.fovPunch, 13, dt);
    if (state.slideT <= 0 || !state.onGround) state.sliding = false;
  } else {
    const spdFovBoost = Math.min(2.4, Math.hypot(state.vx, state.vz) * 0.22);
    camera.fov = damp(camera.fov, baseFov + spdFovBoost + state.fovPunch, 12, dt);
    const maxSpd = state.panicAura ? 7.2 : 9.6; // Snappy balanced FPS pace (fast enough to kite, slow enough for tension!)
    if (state.onGround) {
      state.vx += (inX * maxSpd - state.vx) * Math.min(1, dt * 13);
      state.vz += (inZ * maxSpd - state.vz) * Math.min(1, dt * 13);
    } else {
      state.vx += inX * 14 * dt; state.vz += inZ * 14 * dt;
      const airSpd = Math.hypot(state.vx, state.vz);
      if (airSpd > 13.0) { state.vx = (state.vx / airSpd) * 13.0; state.vz = (state.vz / airSpd) * 13.0; }
    }
  }
  if (Math.abs(camera.fov - prevFov) > 0.04) camera.updateProjectionMatrix();

  // Smooth Circle-vs-AABB Wall-Sliding + Uphill Step-Up Lookahead (Zero stair/slope snagging!)
  const nx = state.px + state.vx * dt, nz = state.pz + state.vz * dt;
  const lookAheadSupY = getWorldGroundHeight(nx, nz, state.py + 0.58);
  const probeY = state.onGround ? Math.max(state.py, lookAheadSupY) : state.py;
  const hitWall = isBlocked(nx, nz, probeY, 0.65);
  if (hitWall && tryAutoMantle(nx, nz)) {
    // Vaulted smoothly onto ledge/car
  } else {
    const [sx, sz] = resolveCircleWallSlide(nx, nz, probeY, 0.65);
    if (Math.abs(sx - nx) > 0.02) state.vx *= 0.35;
    if (Math.abs(sz - nz) > 0.02) state.vz *= 0.35;
    state.px = sx; state.pz = sz;
  }

  // Vertical Physics + Downhill Slope-Sticking + Grounded Single Jump (NO Double Jump!)
  const supY = getWorldGroundHeight(state.px, state.pz, state.py + 0.58);
  const wasOnGround = state.onGround;
  if (state.onGround) { state.coyoteT = 0.10; state.jumpsLeft = 1; }
  else state.coyoteT = Math.max(0, state.coyoteT - dt);

  let jumpedThisFrame = false;
  if (state.jumpBufT > 0 && state.coyoteT > 0) {
    if (state.sliding) {
      state.vx = state.slideDirX * 13.2; state.vz = state.slideDirZ * 13.2;
      state.sliding = false;
      speedLines.classList.add('is-on'); setTimeout(() => speedLines.classList.remove('is-on'), 140);
    }
    state.vy = 8.4; state.onGround = false; state.coyoteT = 0; state.jumpsLeft = 0; state.jumpBufT = 0;
    jumpedThisFrame = true;
    // Physical jump launch spring kick (camera upward lift + weapon inertia drop!)
    state.landSpring.d += 1.05;
    state.wpnAirSpring.d -= 1.45;
    window.DoomAudio?.sfxSnowStep();
  }

  const wasInAir = !state.onGround;
  const prevVy = state.vy;
  if (wasOnGround && !jumpedThisFrame && state.vy <= 0 && Math.abs(supY - state.py) <= 0.58) {
    // Seamless uphill & downhill slope/stair sticking (zero micro-hopping or camera slam on slopes!)
    state.py = supY;
    state.vy = 0;
    state.onGround = true;
  } else {
    state.vy -= 21 * dt;
    state.py += state.vy * dt;
    if (state.py <= supY) {
      state.py = supY; state.vy = 0; state.onGround = true;
      if (wasInAir && prevVy < -3.6) {
        const imp = Math.min(1.0, Math.abs(prevVy) / 14.5);
        state.landDip = Math.min(0.18, imp * 0.16);
        state.landSpring.d -= 1.8 + imp * 2.4;
        state.wpnAirSpring.d -= 1.6 + imp * 2.2;
        if (imp > 0.55) addTrauma(imp * 0.14);
        window.DoomAudio?.sfxSnowStep();
      }
    } else state.onGround = false;
  }

  // Smooth small stair/curb eye transitions while keeping jumps crisp
  if (state.onGround) {
    state.smoothPy += (state.py - state.smoothPy) * Math.min(1, dt * 22);
    if (Math.abs(state.py - state.smoothPy) > 0.65) state.smoothPy = state.py;
  } else {
    state.smoothPy = state.py;
  }

  // Dynamic Open-World District Detection
  const newDist = getDistrictAt(state.px, state.pz);
  if (newDist !== state.district) {
    state.district = newDist;
    showAlert(`ENTERING // ${newDist}`);
  }

  // Victory Gate Check: Step through the Golden 2027 Arch atop Northern Acropolis after defeating BOBO!
  if (state.portalUnlocked && Math.hypot(state.px, state.pz + 124) < 5.5) {
    finishRun(true); return;
  }

  // Second-Order Spring-Damper Camera: Smooth Slide Eye, Landing Rebound, Figure-8 Head-Bob, Idle Breath & Strafe/Dash Lean!
  const targetEye = state.sliding ? 1.12 : EYE_H;
  const curEye = updateSpring(state.eyeSpring, targetEye, 195, 19, dt);
  const landBounce = Math.max(-0.24, Math.min(0.14, updateSpring(state.landSpring, 0, 210, 16, dt)));

  const hSpd = Math.hypot(state.vx, state.vz);
  const latVel = state.vx * rx + state.vz * rz;
  const fwdVel = state.vx * fx + state.vz * fz;
  const moving = hSpd > 1.0 && state.onGround && !state.sliding;
  state.moveBlend = damp(state.moveBlend || 0, moving ? Math.min(1, hSpd / 9.4) : 0, 11, dt);

  if (moving) {
    const strideFreq = 8.2 + Math.min(4.6, (hSpd / 9.6) * 4.2);
    state.bobPhase += dt * strideFreq;
    state.stepDist += hSpd * dt;
    if (state.stepDist >= 3.05) { state.stepDist = 0; window.DoomAudio?.sfxSnowStep(); }
  }

  // Smooth Figure-8 Lissajous Head-Bob + subtle alive idle breathing
  const breathY = Math.sin(tSec * 2.0) * 0.011 * (1 - state.moveBlend * 0.6);
  const bobX = Math.cos(state.bobPhase * 0.5) * 0.024 * state.moveBlend;
  const bobY = (Math.sin(state.bobPhase) * 0.052 + Math.cos(state.bobPhase * 0.5) * 0.012) * state.moveBlend;
  const stepRoll = Math.cos(state.bobPhase * 0.5) * 0.0085 * state.moveBlend;

  // Dynamic Strafe/Dash/Slide Camera Roll through Hooke's Law Spring
  const dashLean = state.dashTime > 0 ? (-Math.sign(latVel || strafeInput || 1) * 0.058) : 0;
  const targetTilt = state.sliding ? 0.092 : (-(latVel / 10.0) * 0.036 + dashLean);
  state.strafeTilt = updateSpring(state.tiltSpring, targetTilt, 165, 16, dt);

  state.landDip *= Math.pow(0.06, dt); state.shake *= Math.pow(0.05, dt);
  state.trauma = Math.max(0, state.trauma - dt * 1.65);
  const tr2 = state.trauma * state.trauma;
  const shX = Math.sin(tSec * 57.3) * tr2 * 0.26 + (Math.random() - 0.5) * state.shake;
  const shY = Math.cos(tSec * 63.7) * tr2 * 0.22 + (Math.random() - 0.5) * state.shake;
  const shRoll = Math.sin(tSec * 49.1) * tr2 * 0.055;

  const camPitchKick = Math.max(-0.04, Math.min(0.11, updateSpring(state.camKickSpring, 0, 290, 21, dt)));
  const camRollKick = Math.max(-0.06, Math.min(0.06, updateSpring(state.camRollKickSpring, 0, 260, 20, dt)));

  camera.position.set(
    state.px + rx * bobX + shX,
    state.smoothPy + curEye + bobY + breathY + landBounce + shY,
    state.pz + rz * bobX
  );
  camera.rotation.set(
    Math.max(-1.42, Math.min(1.42, state.pitch + camPitchKick)),
    state.yaw,
    state.strafeTilt + stepRoll + camRollKick + shRoll
  );

  animate3DWeapons(dt, moving, tSec, latVel, fwdVel);

  // Pickups
  state.pickups.forEach((p) => {
    if (p.taken) return;
    p.phase += dt * 3; p.spr.position.y = 0.85 + Math.sin(p.phase) * 0.12;
    if (Math.hypot(state.px - p.x, state.pz - p.z) < 2.0 && Math.abs(state.py - p.y) < 2.0) {
      p.taken = true; levelGroup.remove(p.grp);
      window.DoomAudio?.sfxPickup();
      if (p.kind === 'hp') {
        const healAmt = Math.round(state.maxHp * 0.35);
        state.hp = Math.min(state.maxHp, state.hp + healAmt);
        showAlert(`+${healAmt} HEALTH`);
      }
      else { state.reserves[0] += 10; state.reserves[1] += 12; showAlert('+10 SHELLS · +12 .44 ROUNDS'); }
      updateHUD();
    }
  });

  // ---- 6-STATE AI + LORE BOSS MECHANICS (Distance-Adaptive LOD for distant patrolling mobs!) ----
  let activeEnemies = 0;
  let inPanic = false;
  const frameTick = ((now * 0.06) | 0) % 3;
  state.enemies.forEach((e) => {
    if (e.hitFlash > 0) {
      e.hitFlash -= dt;
      if (e.hitFlash <= 0 && e.tintMeshes) {
        for (let i = 0; i < e.tintMeshes.length; i++) {
          const o = e.tintMeshes[i];
          if (o.userData.origCol !== undefined) o.material.color.setHex(o.userData.origCol);
        }
      }
    }
    if (!e.alive) {
      if (e.chargeOrb) { levelGroup.remove(e.chargeOrb); e.chargeOrb = null; }
      e.animT += dt; poseEnemy3D(e, dt); return;
    }

    const dx = state.px - e.x, dz = state.pz - e.z, dist = Math.hypot(dx, dz);
    // Distance LOD: unalerted far patrolling mobs (>95m) update every 3rd frame with 3x step
    if (!e.alerted && !e.isBoss && !e.miniBoss && dist > 95 && (e.lodPhase !== frameTick)) return;
    const eDt = (!e.alerted && !e.isBoss && !e.miniBoss && dist > 95) ? Math.min(0.12, dt * 3) : dt;
    const eSimDt = (!e.alerted && !e.isBoss && !e.miniBoss && dist > 95) ? Math.min(0.12, simDt * 3) : simDt;
    e.animT += eDt;

    const startX = e.x, startZ = e.z;
    const eRad = Math.max(0.95, e.radius * 0.88);
    if (Math.hypot(e.vx, e.vz) > 0.2) {
      const [kx, kz] = resolveCircleWallSlide(e.x + e.vx * eDt, e.z + e.vz * eDt, e.y + 0.6, eRad);
      e.x = kx; e.z = kz;
      e.vx *= 0.85; e.vz *= 0.85;
    }

    // NAGA FANG Venom Stun: Enemy staggered/paralyzed in place with emerald venom sparks (NO spinning!)
    if (e.spinStunT > 0) {
      e.spinStunT -= dt;
      e.aiState = 'STAGGER';
      e.moveVx = 0; e.moveVz = 0; e.actualSpeed = 0;
      e.root.position.set(e.x + Math.sin(e.animT * 38) * 0.05, e.y, e.z);
      if (Math.random() < dt * 7) spawnInkBurst(e.x, e.y + e.h * 0.55, e.z, 0x22f068, 2, 3.5);
      poseEnemy3D(e, dt);
      return;
    }

    // Territory Aggro & Leash: clean detection radius (20m Ouroboros / 22m standard) + clean de-aggro
    const losR = e.kind === 'ouroboros' ? 20 : (e.isBoss || e.miniBoss ? 34 : 22);
    const proxR = e.kind === 'ouroboros' ? 9 : 10;
    const sees = dist < losR && hasLOS(e.x, e.z, state.px, state.pz);
    const wasAlerted = e.alerted;
    if (sees || dist < proxR || e.isBoss || e.kind === 'sisyphus') e.alerted = true;
    else if (!e.isBoss && !e.miniBoss && dist > 46) e.alerted = false;
    if (wasAlerted && !e.alerted) {
      const [npX, npZ] = pickPatrolWaypoint(e.homeX ?? e.x, e.homeZ ?? e.z, eRad, e.x, e.z);
      e.patrolX = npX; e.patrolZ = npZ; e.patrolWait = 1.4; e.patrolTimer = 6.5;
      e.moveVx = 0; e.moveVz = 0;
    }
    if (e.alerted && dist < 44) activeEnemies += 1;

    // Smooth motion trails behind moving Ouroboros & agile Dark Wojak!
    if (e.kind === 'ouroboros' && e.aiState === 'CHASE' && (e.actualSpeed || 0) > 1.5) {
      e.trailT = (e.trailT || 0) - dt;
      if (e.trailT <= 0) { e.trailT = 0.085; spawnMotionTrail(e.x, e.y + 1.0, e.z, 0.95, 0.95, 0.95, 0x161614, 0.22); }
    }
    if (e.kind === 'dark_wojak' && Math.random() < dt * 12) {
      spawnMotionTrail(e.x, e.y + 1.4, e.z, 0.85, 1.8, 0.85, 0x6a0606, 0.24);
      if (Math.random() < 0.25) {
        spawnLightningArc(
          new THREE.Vector3(e.x, e.y + 1.6, e.z),
          new THREE.Vector3(e.x + (Math.random() - 0.5) * 3.4, e.y + 0.5 + Math.random() * 2.5, e.z + (Math.random() - 0.5) * 3.4),
          0xff241e, 0.16
        );
      }
    }

    if (e.kind === 'fud_golem' && dist < 18.0) inPanic = true;

    // Liquidator Relentless Backstab Teleport every 3.8s (strictly outside walls & only when alerted!)
    if (e.kind === 'liquidator' && e.alerted && dist < 34 && dist > 4.5) {
      e.teleCD -= dt;
      if (e.teleCD <= 0) {
        e.teleCD = 3.8;
        const bx = state.px + Math.sin(state.yaw) * 4.2;
        const bz = state.pz + Math.cos(state.yaw) * 4.2;
        const by = getTerrainHeight(bx, bz);
        if (!isBlocked(bx, bz, by + 0.55, eRad + 0.55)) {
          spawnInkBurst(e.x, e.y + 1.6, e.z, 0x000000, 14, 7);
          e.x = bx; e.z = bz; e.y = getWorldGroundHeight(bx, bz, by + 1.0);
          e.atkCD = Math.min(e.atkCD, 0.35);
          spawnInkBurst(e.x, e.y + 1.6, e.z, 0xebe6d8, 12, 6);
          popKillText('LIQUIDATOR BEHIND YOU');
        }
      }
    }

    // Bobo Crimson Red Candle Barrage (Phase 1 overwhelms Wojak toward 30% Awakening; Phase 2 intensifies!)
    if (e.kind === 'bobo' && dist < 72) {
      state.candleRainT -= simDt;
      if (state.candleRainT <= 0) {
        state.candleRainT = e.phase2 ? 0.95 : 1.75;
        spawnFallingCandle(state.px + state.vx * 0.45 + (Math.random() - 0.5) * 4, state.pz + state.vz * 0.45 + (Math.random() - 0.5) * 4, 22);
        spawnFallingCandle(state.px + (Math.random() - 0.5) * 14, state.pz + (Math.random() - 0.5) * 14, 18);
        if (e.phase2) spawnFallingCandle(state.px + (Math.random() - 0.5) * 20, state.pz + (Math.random() - 0.5) * 20, 18);
      }
    }

    if ((e.isBoss || e.miniBoss) && dist < 42 && !state.bossAwake) {
      state.bossAwake = true; bossBarWrap.hidden = false; bossNameEl.textContent = e.name;
      bossFill.style.width = `${Math.max(0, (e.hp / e.maxHp) * 100)}%`;
      window.DoomAudio?.setBossMode(true);
    }

    let wantFacePlayer = false;
    let didMoveIntent = false;

    e.atkCD = Math.max(0, e.atkCD - dt);
    if (e.aiState === 'STAGGER') {
      if (e.chargeOrb) { levelGroup.remove(e.chargeOrb); e.chargeOrb = null; }
      e.stateT -= dt;
      e.moveVx = damp(e.moveVx || 0, 0, 12, dt);
      e.moveVz = damp(e.moveVz || 0, 0, 12, dt);
      if (e.stateT <= 0) e.aiState = e.alerted ? 'CHASE' : 'IDLE';
    } else if (e.aiState === 'TELEGRAPH') {
      wantFacePlayer = true;
      e.moveVx = damp(e.moveVx || 0, 0, 14, dt);
      e.moveVz = damp(e.moveVz || 0, 0, 14, dt);
      e.stateT -= dt;
      // Glowing 3D cast-charge orb telegraph in front of ranged enemies!
      if (e.ranged) {
        const isCrimOrb = e.kind === 'bobo' || e.kind === 'dark_wojak' || e.boltCol === 0xff2820;
        if (!e.chargeOrb) {
          const orb = new THREE.Mesh(
            CHARGE_ORB_GEO,
            new THREE.MeshBasicMaterial({ color: isCrimOrb ? 0xff2a22 : 0xf4f0e4, wireframe: false, transparent: true, opacity: 0.92 })
          );
          levelGroup.add(orb);
          e.chargeOrb = orb;
        }
        const fdx = -Math.sin(e.root.rotation.y), fdz = -Math.cos(e.root.rotation.y);
        const prog = 1 - Math.max(0, e.stateT / Math.max(0.05, e.teleDur));
        e.chargeOrb.position.set(e.x + fdx * (e.radius + 0.55), e.y + e.h * 0.62, e.z + fdz * (e.radius + 0.55));
        e.chargeOrb.scale.setScalar((0.35 + prog * 1.15) * (e.isBoss ? 1.45 : 0.95));
        e.chargeOrb.rotation.y += dt * 14; e.chargeOrb.rotation.x += dt * 9;
      }
      if (e.stateT <= 0) {
        if (e.chargeOrb) { levelGroup.remove(e.chargeOrb); e.chargeOrb = null; }
        e.aiState = 'ATTACK'; e.stateT = 0.22;
        if (e.kind === 'fud_golem') {
          spawnBossShockwave(e.x, e.y, e.z);
          for (let mc = 0; mc < 4; mc++) {
            const lead = mc === 0 ? 0.55 : 0.25;
            spawnFallingCandle(state.px + state.vx * lead + (Math.random() - 0.5) * (mc * 4 + 2), state.pz + state.vz * lead + (Math.random() - 0.5) * (mc * 4 + 2), 20);
          }
        } else if (e.kind === 'bobo' && e.slamCycle % 2 === 1) {
          spawnBossShockwave(e.x, e.y, e.z);
          e.chargeT = 0.85;
          e.slamCycle += 1;
        } else if (!e.ranged && dist < 4.0) {
          // 3D Comic Slash Smear Arc on enemy melee strike!
          const mFwdX = -Math.sin(e.root.rotation.y), mFwdZ = -Math.cos(e.root.rotation.y);
          spawnSlashSmear(e.x + mFwdX * 1.4, e.y + e.h * 0.56, e.z + mFwdZ * 1.4, e.root.rotation.y, 0, e.kind === 'liquidator' ? 0.15 : 0.65, e.kind === 'liquidator' ? 0xff2a22 : 0xf4f0e4, e.isBoss ? 1.85 : 1.15);
          let hitDmg = e.dmg;
          if (e.kind === 'liquidator' && state.hp < state.maxHp * 0.45) { hitDmg = Math.round(e.dmg * 2.0); popKillText('LIQUIDATED x2'); }
          hurtPlayer(hitDmg);
          if (e.kind === 'ouroboros') { state.poisonT = 4.5; popKillText('VENOM BITE'); }
        } else if (e.ranged && sees) {
          const bSpd = e.isBoss ? 18.5 : 14.5;
          const baseAng = Math.atan2(dz, dx);
          const isCrim = e.kind === 'bobo' || e.kind === 'dark_wojak' || e.boltCol === 0xff2820;
          const fdx = Math.cos(baseAng), fdz = Math.sin(baseAng);
          const sx = e.x + fdx * (e.radius + 0.4), sy = e.y + e.h * 0.58, sz = e.z + fdz * (e.radius + 0.4);
          // Enemy firing muzzle blast + physical cast recoil kickback!
          spawnInkBurst(sx, sy, sz, isCrim ? 0xff2a22 : 0xf4f0e4, e.isBoss ? 14 : 7, 7.5);
          e.hitRecoil = Math.max(e.hitRecoil || 0, 0.48);
          e.squash = 1.14; e.squashVel = -2.2;
          const shots = e.isBoss
            ? (e.phase2 ? [-0.42, -0.28, -0.14, 0, 0.14, 0.28, 0.42] : [-0.32, -0.16, 0, 0.16, 0.32])
            : (e.kind === 'acolyte' ? [-0.11, 0.11] : [0]);
          shots.forEach((off) => {
            const a = baseAng + off;
            const bm = createComicProjectileMesh(isCrim, e.isBoss);
            const vx = Math.cos(a) * bSpd;
            const vy = ((state.py + 1.1) - sy) / Math.max(3, dist) * bSpd;
            const vz = Math.sin(a) * bSpd;
            bm.position.set(sx, sy, sz);
            bm.lookAt(sx + vx, sy + vy, sz + vz);
            levelGroup.add(bm);
            state.projectiles.push({ mesh: bm, spin: bm.getObjectByName('Spin'), vx, vy, vz, dmg: e.dmg, life: 4.5, isCrim, trailT: 0 });
          });
          if (e.isBoss) e.slamCycle += 1;
        }
        e.atkCD = e.isBoss ? (e.phase2 ? 0.85 : 1.15) : (e.kind === 'liquidator' ? 0.72 : (e.ranged ? 1.45 : 0.78));
      }
    } else if (e.aiState === 'BOULDER_WINDUP') {
      // Sisyphus Boulder Throw Telegraph Wind-Up!
      wantFacePlayer = true;
      e.moveVx = damp(e.moveVx || 0, 0, 14, dt);
      e.moveVz = damp(e.moveVz || 0, 0, 14, dt);
      e.boulderWindupT -= simDt;
      if (e.boulderTeleRing) {
        e.boulderTeleRing.position.set(e.x, e.y + 0.18, e.z);
        const pulse = 1.0 + Math.sin(e.animT * 24) * 0.14;
        e.boulderTeleRing.scale.setScalar(pulse);
      }
      if (e.boulderWindupT <= 0) {
        if (e.boulderTeleRing) { levelGroup.remove(e.boulderTeleRing); e.boulderTeleRing = null; }
        throwSisyphusBoulder(e);
        e.aiState = 'ATTACK'; e.stateT = 0.35;
        e.boulderThrowCD = 5.4 + Math.random() * 1.6;
      }
    } else if (e.aiState === 'CANDLE_WINDUP') {
      // Dark Wojak 5-Second Red Candle Eruption Telegraph Wind-Up!
      wantFacePlayer = true;
      e.moveVx = damp(e.moveVx || 0, 0, 14, dt);
      e.moveVz = damp(e.moveVz || 0, 0, 14, dt);
      e.redCandleWindupT -= simDt;
      if (e.redCandleWindupT <= 0) {
        triggerRedCandleEruption(e);
        e.squash = 0.72; e.squashVel = 4.6;
        e.aiState = 'ATTACK'; e.stateT = 0.30;
        e.redCandleCD = 5.0; // Strictly every 5.0 seconds!
      }
    } else if (e.aiState === 'ATTACK') {
      wantFacePlayer = true;
      e.moveVx = damp(e.moveVx || 0, 0, 14, dt);
      e.moveVz = damp(e.moveVz || 0, 0, 14, dt);
      e.stateT -= dt; if (e.stateT <= 0) e.aiState = 'CHASE';
    } else if (e.kind === 'sisyphus') {
      // Reworked Sisyphus AI: clean hysteresis chase / clear-path patrol (ZERO wall-spin bug!)
      e.boulderThrowCD = Math.max(0, (e.boulderThrowCD ?? 4.5) - simDt);
      if (e.boulderThrowCD <= 0 && dist > 7.0 && dist < 48 && (!e.j.boulderPivot || e.j.boulderPivot.visible)) {
        e.aiState = 'BOULDER_WINDUP';
        e.boulderWindupT = 0.85;
        e.squash = 0.82; e.squashVel = 2.6;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(1.9, 2.55, 24),
          new THREE.MeshBasicMaterial({ color: 0xf6c945, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(e.x, e.y + 0.18, e.z);
        levelGroup.add(ring);
        e.boulderTeleRing = ring;
        popKillText('SISYPHUS WINDING UP BOULDER!');
      } else if (dist < 52) {
        e.aiState = 'CHASE';
        if (dist > 2.8) {
          didMoveIntent = true;
          const invD = 1 / Math.max(0.01, dist);
          steerMoveAroundWalls(e, dx * invD * e.speed, dz * invD * e.speed, simDt, eRad);
        } else {
          e.moveVx = damp(e.moveVx || 0, 0, 12, simDt);
          e.moveVz = damp(e.moveVz || 0, 0, 12, simDt);
          wantFacePlayer = true;
        }
        e.y = damp(e.y, getWorldGroundHeight(e.x, e.z, e.y + 1.2), 16, simDt);
        if (dist < 3.4 && e.atkCD <= 0) { hurtPlayer(e.dmg); addTrauma(0.35); e.atkCD = 0.88; }
      } else {
        // Calm open-ground patrol when player is far away
        const pdx = (e.patrolX ?? e.homeX) - e.x;
        const pdz = (e.patrolZ ?? e.homeZ) - e.z;
        const pdist = Math.hypot(pdx, pdz);
        e.patrolTimer = (e.patrolTimer ?? 6.5) - simDt;
        if (pdist < 3.0 || e.patrolTimer <= 0) {
          const [npX, npZ] = pickPatrolWaypoint(e.homeX ?? e.x, e.homeZ ?? e.z, eRad, e.x, e.z);
          e.patrolX = npX; e.patrolZ = npZ; e.patrolTimer = 7.0;
          e.aiState = 'IDLE';
        } else {
          e.aiState = 'PATROL';
          didMoveIntent = true;
          const pSpd = e.speed * 0.65;
          steerMoveAroundWalls(e, (pdx / pdist) * pSpd, (pdz / pdist) * pSpd, simDt, eRad);
          e.y = damp(e.y, getWorldGroundHeight(e.x, e.z, e.y + 1.2), 14, simDt);
        }
      }
    } else if (e.kind === 'dark_wojak') {
      // SECRET FINAL BOSS: DARK WOJAK — Agile Shadow Dashes + 5.0s Red Candle Eruption!
      e.aiState = 'CHASE';
      e.redCandleCD = Math.max(0, (e.redCandleCD ?? 5.0) - simDt);
      e.shadowDashCD = Math.max(0, (e.shadowDashCD ?? 2.4) - simDt);
      if (e.redCandleCD <= 0 && dist < 56) {
        e.aiState = 'CANDLE_WINDUP';
        e.redCandleWindupT = 0.55;
        e.squash = 0.78; e.squashVel = 3.2;
        spawnInkBurst(e.x, e.y + 1.8, e.z, 0xff241e, 18, 9);
      } else {
        if (e.shadowDashCD <= 0 && dist > 6.5 && dist < 38) {
          e.shadowDashCD = 2.6 + Math.random() * 1.1;
          e.chargeT = 0.58;
          e.flank = -e.flank;
          e.squash = 1.28; e.squashVel = -4.2;
          spawnInkBurst(e.x, e.y + 1.4, e.z, 0x050505, 16, 8);
        }
        if (e.chargeT > 0) e.chargeT -= simDt;
        const fan = dist > 7.0 ? Math.max(-0.24, Math.min(0.24, e.flank * 0.38)) : 0;
        const ang = Math.atan2(dz, dx) + fan;
        const spd = e.chargeT > 0 ? 19.5 : e.speed;
        if (dist > 2.6 || e.chargeT > 0) {
          didMoveIntent = true;
          steerMoveAroundWalls(e, Math.cos(ang) * spd, Math.sin(ang) * spd, simDt, eRad);
        } else {
          e.moveVx = damp(e.moveVx || 0, 0, 12, simDt);
          e.moveVz = damp(e.moveVz || 0, 0, 12, simDt);
          wantFacePlayer = true;
        }
        e.y = damp(e.y, getWorldGroundHeight(e.x, e.z, e.y + 1.2), 18, simDt);
        if (e.atkCD <= 0) {
          if (dist < 4.2) {
            e.aiState = 'ATTACK'; e.stateT = 0.24; e.atkCD = 0.72;
            hurtPlayer(e.dmg); addTrauma(0.42);
          } else if (sees && dist < 34) {
            e.aiState = 'TELEGRAPH'; e.stateT = e.teleDur;
          }
        }
      }
    } else if (e.alerted) {
      e.aiState = 'CHASE';
      const stopD = (e.kind === 'bobo' && e.phase2) ? 2.6 : (e.ranged ? 12.5 : 2.5);
      if (e.chargeT > 0) e.chargeT -= simDt;
      const shouldAdvance = (e.ranged ? (dist > stopD || !sees) : (dist > stopD)) || e.chargeT > 0;
      if (shouldAdvance) {
        didMoveIntent = true;
        // Subtle lateral fan-out (max ~10 deg) so mobs spread cleanly without EVER orbiting in circles!
        const fanArc = dist > 7.5 ? Math.max(-0.18, Math.min(0.18, (e.slotAng || 0) * 0.5)) : 0;
        const ang = Math.atan2(dz, dx) + fanArc;
        const spd = e.chargeT > 0 ? 11.2 : ((e.kind === 'bobo' && e.phase2) ? e.speed * 1.2 : e.speed);
        let moveX = Math.cos(ang) * spd, moveZ = Math.sin(ang) * spd;

        // Gentle neighbor separation strictly capped below 42% of mob speed (prevents ping-pong & wall flinging!)
        let sepX = 0, sepZ = 0;
        for (let oi = 0; oi < state.enemies.length; oi++) {
          const o = state.enemies[oi];
          if (o === e || !o.alive) continue;
          const sx = e.x - o.x, sz = e.z - o.z;
          const sepR = e.radius + o.radius + 1.5;
          const d2 = sx * sx + sz * sz;
          if (d2 > 0.001 && d2 < sepR * sepR) {
            const sd = Math.sqrt(d2);
            const w = (1 - sd / sepR) * 3.5;
            sepX += (sx / sd) * w; sepZ += (sz / sd) * w;
          }
        }
        const sepMag = Math.hypot(sepX, sepZ);
        const maxSep = spd * 0.42;
        if (sepMag > maxSep) { sepX = (sepX / sepMag) * maxSep; sepZ = (sepZ / sepMag) * maxSep; }
        moveX += sepX; moveZ += sepZ;

        steerMoveAroundWalls(e, moveX, moveZ, simDt, eRad);
      } else {
        // Planted combat stance at ideal attack distance — calm aim, zero fidgeting!
        e.moveVx = damp(e.moveVx || 0, 0, 12, simDt);
        e.moveVz = damp(e.moveVz || 0, 0, 12, simDt);
        wantFacePlayer = true;
      }
      e.y = damp(e.y, getWorldGroundHeight(e.x, e.z, e.y + 1.2), 16, simDt);

      if (e.atkCD <= 0 && ((e.ranged && sees) || (!e.ranged && dist < 3.8))) {
        e.aiState = 'TELEGRAPH'; e.stateT = e.teleDur;
      }
    } else {
      // Reworked Clear-Path Patrol: walks calmly to unobstructed waypoints, pauses naturally, NEVER orbits or spins!
      if (e.patrolWait > 0) {
        e.patrolWait -= eSimDt;
        e.aiState = 'IDLE';
        e.moveVx = damp(e.moveVx || 0, 0, 10, eSimDt);
        e.moveVz = damp(e.moveVz || 0, 0, 10, eSimDt);
      } else {
        const pdx = (e.patrolX ?? e.homeX) - e.x;
        const pdz = (e.patrolZ ?? e.homeZ) - e.z;
        const pdist = Math.hypot(pdx, pdz);
        e.patrolTimer = (e.patrolTimer ?? 6.5) - eSimDt;
        if (pdist < 2.6 || e.patrolTimer <= 0) {
          const [npX, npZ] = pickPatrolWaypoint(e.homeX ?? e.x, e.homeZ ?? e.z, eRad, e.x, e.z);
          e.patrolX = npX; e.patrolZ = npZ;
          e.patrolWait = 1.6 + Math.random() * 2.4;
          e.patrolTimer = 6.5;
          e.aiState = 'IDLE';
          e.moveVx = 0; e.moveVz = 0;
        } else {
          e.aiState = 'PATROL';
          didMoveIntent = true;
          const pSpd = e.speed * 0.42;
          let mx = (pdx / pdist) * pSpd, mz = (pdz / pdist) * pSpd;
          let sepX = 0, sepZ = 0;
          for (let oi = 0; oi < state.enemies.length; oi++) {
            const o = state.enemies[oi];
            if (o === e || !o.alive) continue;
            const sx = e.x - o.x, sz = e.z - o.z;
            const sepR = e.radius + o.radius + 1.8;
            const d2 = sx * sx + sz * sz;
            if (d2 > 0.001 && d2 < sepR * sepR) {
              const sd = Math.sqrt(d2);
              const w = (1 - sd / sepR) * 2.2;
              sepX += (sx / sd) * w; sepZ += (sz / sd) * w;
            }
          }
          const sepMag = Math.hypot(sepX, sepZ);
          const maxSep = pSpd * 0.35;
          if (sepMag > maxSep) { sepX = (sepX / sepMag) * maxSep; sepZ = (sepZ / sepMag) * maxSep; }
          mx += sepX; mz += sepZ;

          const clearStep = steerMoveAroundWalls(e, mx, mz, eSimDt, eRad);
          if (!clearStep) {
            // Immediately drop blocked patrol leg into calm IDLE + new clear waypoint instead of fighting walls!
            const [npX, npZ] = pickPatrolWaypoint(e.homeX ?? e.x, e.homeZ ?? e.z, eRad, e.x, e.z);
            e.patrolX = npX; e.patrolZ = npZ;
            e.patrolWait = 1.4 + Math.random() * 1.6;
            e.patrolTimer = 6.5;
            e.moveVx = 0; e.moveVz = 0;
          }
          e.y = damp(e.y, getWorldGroundHeight(e.x, e.z, e.y + 1.2), 14, eSimDt);
        }
      }
    }

    // Gentle Physical Overlap Guard (only if two hitboxes physically touch; deterministic, zero jitter!)
    for (let oi = 0; oi < state.enemies.length; oi++) {
      const o = state.enemies[oi];
      if (o === e || !o.alive) continue;
      const sx = e.x - o.x, sz = e.z - o.z;
      const minSep = e.radius + o.radius + 0.35;
      const d2 = sx * sx + sz * sz;
      if (d2 < minSep * minSep) {
        const sd = Math.sqrt(d2);
        const overlap = (minSep - sd) * 0.28;
        const nx = (sd > 0.02 ? sx / sd : (e.avoidSide || 1)) * overlap;
        const nz = (sd > 0.02 ? sz / sd : 0) * overlap;
        const [rx, rz] = resolveCircleWallSlide(e.x + nx, e.z + nz, e.y + 0.6, eRad);
        e.x = rx; e.z = rz;
      }
    }

    // Measure actual ground speed & apply SINGLE-SOURCE capped heading (mathematically IMPOSSIBLE to spin!)
    const stepDist = Math.hypot(e.x - startX, e.z - startZ);
    const rawSpd = stepDist / Math.max(0.001, eDt);
    e.actualSpeed = damp(e.actualSpeed || 0, rawSpd, 10, eDt);

    let targetYaw = null;
    const maxTurn = (e.isBoss || e.kind === 'dark_wojak') ? 7.5 : 5.5;
    if (wantFacePlayer && dist > 0.75) {
      targetYaw = Math.atan2(dx, dz) + Math.PI;
    } else if (e.alerted && sees && dist > 0.75 && dist < 16 && e.kind !== 'sisyphus') {
      targetYaw = Math.atan2(dx, dz) + Math.PI;
    } else if (didMoveIntent && Math.hypot(e.moveVx || 0, e.moveVz || 0) > 0.75 && e.actualSpeed > 0.45) {
      targetYaw = Math.atan2(e.moveVx, e.moveVz) + Math.PI;
    }
    if (targetYaw !== null) {
      e.root.rotation.y = dampAngle(e.root.rotation.y, targetYaw, 8.5, eDt, maxTurn);
    }

    e.root.position.x = e.x; e.root.position.z = e.z;
    poseEnemy3D(e, eDt);
  });
  state.panicAura = inPanic;

  // Update Player's Rolling Boulders of Sisyphus ([G] — Accelerates, Motion Trails & Crushes Enemies!)
  for (let i = state.boulders.length - 1; i >= 0; i--) {
    const b = state.boulders[i];
    b.life -= dt;
    b.speed = Math.min(26, b.speed + dt * 11.5);
    const nx = b.x + b.dx * b.speed * dt, nz = b.z + b.dz * b.speed * dt;
    let dead = b.life <= 0 || isBlocked(nx, nz, b.y - 0.5, 1.0);
    if (!dead) {
      b.x = nx; b.z = nz;
      b.y = getWorldGroundHeight(b.x, b.z, b.y) + 1.15;
      b.mesh.position.set(b.x, b.y, b.z);
      b.mesh.rotation.x -= dt * b.speed * 0.9;
      if (Math.random() < dt * 16) spawnMotionTrail(b.x, b.y, b.z, 1.4, 1.4, 1.4, 0xd8d2c2, 0.22);
      if (b.speed > 20) addTrauma(dt * 0.35);
      state.enemies.forEach((en) => {
        if (!en.alive || b.hitIds.has(en)) return;
        if (Math.hypot(en.x - b.x, en.z - b.z) < en.radius + 1.45) {
          b.hitIds.add(en);
          en.vx += b.dx * 18; en.vz += b.dz * 18;
          en.aiState = 'STAGGER'; en.stateT = 0.75;
          state.hitstop = Math.max(state.hitstop, 0.055);
          addTrauma(0.45);
          addGroundCrackDecal(en.x, en.y, en.z, 3.2);
          damageEnemy(en, 130, true);
          popKillText('CRUSHED');
        }
      });
    }
    if (dead) {
      spawnInkBurst(b.x, b.y, b.z, 0xebe6d8, 22, 9);
      addGroundCrackDecal(b.x, getTerrainHeight(b.x, b.z), b.z, 3.6);
      addTrauma(0.38);
      levelGroup.remove(b.mesh); state.boulders.splice(i, 1);
    }
  }

  // Update Sisyphus's Thrown Boulders (Super Attack — High-Speed Projectile + Heavy Knockback + Dust/Crack Impact!)
  for (let i = state.enemyBoulders.length - 1; i >= 0; i--) {
    const eb = state.enemyBoulders[i];
    eb.life -= simDt;
    eb.vy -= 13.5 * simDt;
    eb.x += eb.vx * simDt; eb.y += eb.vy * simDt; eb.z += eb.vz * simDt;
    eb.mesh.position.set(eb.x, eb.y, eb.z);
    eb.mesh.rotation.x -= simDt * 12; eb.mesh.rotation.z += simDt * 6;
    eb.trailT -= simDt;
    if (eb.trailT <= 0) {
      eb.trailT = 0.05;
      spawnMotionTrail(eb.x, eb.y, eb.z, 1.5, 1.5, 1.5, 0xf6c945, 0.24);
    }
    const gy = getTerrainHeight(eb.x, eb.z);
    const hitPlayer = Math.hypot(state.px - eb.x, state.pz - eb.z) < 2.15 && Math.abs((state.py + 1.1) - eb.y) < 2.2;
    const hitGround = eb.y <= gy + 1.15;
    const hitWall = isBlocked(eb.x, eb.z, eb.y, 1.0);
    if (hitPlayer) {
      const kLen = Math.hypot(eb.vx, eb.vz) || 1;
      state.vx += (eb.vx / kLen) * 16; state.vz += (eb.vz / kLen) * 16; state.vy = 5.2;
      hurtPlayer(eb.dmg);
      addTrauma(0.58);
      popKillText('SISYPHUS BOULDER IMPACT!');
    }
    if (hitPlayer || hitGround || hitWall || eb.life <= 0) {
      spawnInkBurst(eb.x, Math.max(gy + 0.8, eb.y), eb.z, 0xebe6d8, 28, 11);
      spawnInkBurst(eb.x, Math.max(gy + 0.8, eb.y), eb.z, 0x000000, 18, 9);
      addGroundCrackDecal(eb.x, gy, eb.z, 4.4);
      addTrauma(0.45);
      window.DoomAudio?.sfxBFG?.();
      levelGroup.remove(eb.mesh);
      state.enemyBoulders.splice(i, 1);
    }
  }

  // Update Falling Red Candlestick Meteors (slows cleanly during Awakening slow-mo + Heavy Earthquake Shake!)
  for (let i = state.meteors.length - 1; i >= 0; i--) {
    const mt = state.meteors[i];
    mt.y -= mt.vy * simDt;
    mt.mesh.position.y = mt.y;
    if (mt.y <= mt.gy + 2.4) {
      spawnInkBurst(mt.x, mt.gy + 1.2, mt.z, 0x000000, 18, 9);
      spawnInkBurst(mt.x, mt.gy + 1.2, mt.z, 0xff221c, 12, 8);
      addGroundCrackDecal(mt.x, mt.gy, mt.z, 3.8);
      const dP = Math.hypot(state.px - mt.x, state.pz - mt.z);
      if (dP < 26) addTrauma(Math.max(0.28, 0.78 * (1 - dP / 26)));
      if (dP < 3.1 && Math.abs(state.py - mt.gy) < 2.2) {
        hurtPlayer(mt.dmg);
      }
      levelGroup.remove(mt.mesh); levelGroup.remove(mt.mark);
      state.meteors.splice(i, 1);
    }
  }

  window.DoomAudio?.setCombatHeat(Math.min(1, activeEnemies * 0.45));

  for (let i = state.shockwaves.length - 1; i >= 0; i--) {
    const sw = state.shockwaves[i];
    sw.rad += sw.speed * dt; sw.mesh.scale.setScalar(sw.rad);
    sw.mesh.material.opacity = Math.max(0, 1 - sw.rad / sw.maxRad);
    if (!sw.hitPlayer && Math.abs(Math.hypot(state.px - sw.x, state.pz - sw.z) - sw.rad) < 1.2 && Math.abs(state.py - sw.y) < 0.85) {
      sw.hitPlayer = true; hurtPlayer(24); popKillText('JUMP OVER SHOCKWAVES!');
    }
    if (sw.rad >= sw.maxRad) { levelGroup.remove(sw.mesh); state.shockwaves.splice(i, 1); }
  }

  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i];
    pr.life -= simDt;
    pr.mesh.position.x += pr.vx * simDt; pr.mesh.position.y += pr.vy * simDt; pr.mesh.position.z += pr.vz * simDt;
    if (pr.spin) pr.spin.rotation.z += simDt * 18;
    pr.trailT = (pr.trailT || 0) - simDt;
    if (pr.trailT <= 0) {
      pr.trailT = 0.055;
      spawnMotionTrail(pr.mesh.position.x, pr.mesh.position.y, pr.mesh.position.z, 0.22, 0.22, 0.22, pr.isCrim ? 0xc41814 : 0x161614, 0.16);
    }
    let hitWall = isBlocked(pr.mesh.position.x, pr.mesh.position.z, pr.mesh.position.y, 0.28);
    let dead = pr.life <= 0 || hitWall;
    if (hitWall) spawnInkBurst(pr.mesh.position.x, pr.mesh.position.y, pr.mesh.position.z, pr.isCrim ? 0xff2820 : 0xebe6d8, 5, 5.2);
    if (!dead && Math.hypot(state.px - pr.mesh.position.x, state.pz - pr.mesh.position.z) < 0.95 && Math.abs((state.py + 1.1) - pr.mesh.position.y) < 1.4) {
      hurtPlayer(pr.dmg); dead = true;
    }
    if (dead) { levelGroup.remove(pr.mesh); state.projectiles.splice(i, 1); }
  }

  updateParticlesAndShells(dt);
  updateQuestMarkers(tSec);
  renderCompass();
  // Throttle routine HUD DOM mutations to 10Hz (eliminates 60fps DOM layout thrashing!)
  if ((now | 0) % 100 < 20) updateHUD();
  renderComicFrame();
}

function animate3DWeapons(dt, moving, tSec = 0, latVel = 0, fwdVel = 0) {
  // Frame-rate-independent recoil decay
  state.recoil *= Math.pow(0.008, dt);

  // 1. Mouse / Touch Rotational Inertia Sway (Second-Order Spring!)
  const targetSwayX = Math.max(-0.048, Math.min(0.048, -state.lookDeltaX * 0.00145));
  const targetSwayY = Math.max(-0.042, Math.min(0.042, state.lookDeltaY * 0.00125));
  state.lookDeltaX = damp(state.lookDeltaX, 0, 16, dt);
  state.lookDeltaY = damp(state.lookDeltaY, 0, 16, dt);
  const swLagX = updateSpring(state.wpnSwayX, targetSwayX, 175, 16, dt);
  const swLagY = updateSpring(state.wpnSwayY, targetSwayY, 175, 16, dt);

  // 2. Airborne Vertical Gravity Lag & Landing Weight Spring
  const targetAirY = state.onGround ? 0 : Math.max(-0.065, Math.min(0.055, -state.vy * 0.0062));
  const airY = Math.max(-0.14, Math.min(0.08, updateSpring(state.wpnAirSpring, targetAirY, 160, 14, dt)));

  // 3. Strafe Roll, Forward/Back Inertia & Slide Tilt
  const targetWpnTilt = (state.sliding ? -0.22 : 0) - (latVel / 10.0) * 0.055;
  const wpnTilt = updateSpring(state.wpnTiltSpring, targetWpnTilt, 150, 14, dt);
  const targetPushZ = Math.max(-0.025, Math.min(0.032, (fwdVel / 10.0) * 0.018));
  const wpnPushZ = updateSpring(state.wpnPushSpring, targetPushZ, 130, 14, dt);

  // 4. Organic Figure-8 Lissajous Walk Stride + Idle Alive Breathing
  const mb = state.moveBlend || 0;
  const idleBreathX = Math.cos(tSec * 1.15) * 0.0045 * (1 - mb * 0.5);
  const idleBreathY = Math.sin(tSec * 2.15) * 0.0068 * (1 - mb * 0.5);
  const fig8X = Math.cos(state.bobPhase * 0.5) * 0.026 * mb;
  const fig8Y = (Math.sin(state.bobPhase) * 0.020 + Math.cos(state.bobPhase * 0.5) * 0.006) * mb;
  const fig8Roll = Math.sin(state.bobPhase * 0.5) * 0.034 * mb;

  // 5. Tactile Weapon Draw / Equip Raise
  let equipY = 0, equipPitch = 0, equipRoll = 0;
  if (state.wpnEquipT > 0) {
    state.wpnEquipT = Math.max(0, state.wpnEquipT - dt);
    const e = state.wpnEquipT / 0.26;
    const ease = e * e;
    equipY = -ease * 0.24;
    equipPitch = -ease * 0.52;
    equipRoll = ease * 0.26;
  }

  // 6. Frame-by-Frame Weapon Choreography (Naga 3-Hit Combo, Revolver 5-Stage Fire & Tilt-Dump-Slam Reload!)
  if (state.nagaComboResetT > 0) {
    state.nagaComboResetT -= dt;
    if (state.nagaComboResetT <= 0) state.nagaComboIdx = 0;
  }
  // Dynamic Crosshair Bloom decay + movement spread
  const targetBloom = (!state.onGround ? 6.5 : 0) + (state.sliding ? 5.0 : 0) + mb * 2.8;
  state.chBloom = damp(state.chBloom || 0, targetBloom, 13, dt);
  if (crosshairEl) crosshairEl.style.setProperty('--ch-bloom', `${state.chBloom.toFixed(1)}px`);

  let actX = 0, actY = 0, actZ = 0, actPitch = 0, actYaw = 0, actRoll = 0;
  let revHammerX = -state.recoil * 0.55;

  if (state.wpn === 2 && state.nagaSlashT > 0) {
    state.nagaSlashT = Math.max(0, state.nagaSlashT - dt);
    const p = 1 - state.nagaSlashT / 0.28;
    const comboTrack = WPN_NAGA_COMBO[((state.nagaComboIdx + 2) % 3)];
    const kf = evalWeaponTrack(comboTrack, p);
    actX = kf.px; actY = kf.py; actZ = kf.pz;
    actPitch = kf.rx; actYaw = kf.ry; actRoll = kf.rz;
  } else if (state.wpn === 1 && state.reloading > 0) {
    state.reloading -= dt;
    const p = 1 - Math.max(0, state.reloading / state.reloadDur);
    const kf = evalWeaponTrack(WPN_REV_RELOAD, p);
    actX = kf.px; actY = kf.py; actZ = kf.pz;
    actPitch = kf.rx; actYaw = kf.ry; actRoll = kf.rz;
    revHammerX = kf.hammerX;
    if (wpnParts.revCyl) wpnParts.revCyl.rotation.z = state.revBaseCyl + kf.cylSpin;
    if (p > 0.34 && !state.revCasingsDumped) {
      state.revCasingsDumped = true;
      for (let c = 0; c < 4; c++) ejectPhysicalShell(-0.08 + c * 0.03);
      window.DoomAudio?.sfxReloadInsert();
    }
    if (state.reloading <= 0) {
      const need = state.maxClips[1] - state.clips[1], take = Math.min(need, state.reserves[1]);
      state.clips[1] += take; state.reserves[1] -= take;
      state.revCylRot = state.revBaseCyl + 7.5;
      updateHUD();
    }
  } else if (state.wpn === 1 && state.revFireT > 0) {
    state.revFireT = Math.max(0, state.revFireT - dt);
    const p = 1 - state.revFireT / 0.34;
    const kf = evalWeaponTrack(WPN_REV_FIRE, p);
    actX = kf.px; actY = kf.py; actZ = kf.pz;
    actPitch = kf.rx; actYaw = kf.ry; actRoll = kf.rz;
    revHammerX = kf.hammerX;
    if (wpnParts.revCyl) wpnParts.revCyl.rotation.z = state.revBaseCyl + (Math.PI / 3) * kf.cylSpin;
  } else if (state.meleeT > 0) {
    const s = Math.sin((state.meleeT / 0.32) * Math.PI);
    actZ = -0.28 * s; actYaw = 0.36 * s; actRoll = -0.18 * s;
  }

  // Shotgun [0] retains its exact original recoil kick; Revolver [1] uses keyframed WPN_REV_FIRE!
  const recZ = (state.wpn === 0) ? state.recoil * 0.16 : 0;
  const recPitch = (state.wpn === 0) ? state.recoil * 0.32 : 0;
  weaponRig.position.set(
    0.20 + fig8X + idleBreathX + swLagX + actX,
    -0.31 + fig8Y + idleBreathY + swLagY + airY + equipY + actY,
    -0.48 + recZ + wpnPushZ + actZ
  );
  weaponRig.rotation.set(
    recPitch + swLagY * 1.4 + equipPitch + actPitch + Math.sin(tSec * 2.15) * 0.008,
    swLagX * 1.85 + actYaw,
    wpnTilt + fig8Roll + swLagX * 1.1 + equipRoll + actRoll
  );

  // SHOTGUN ([0]) BREAK-ACTION RELOAD — 100% PRESERVED UNTOUCHED!
  if (state.wpn === 0 && wpnParts.barrelPivot) {
    if (state.reloading > 0) {
      state.reloading -= dt;
      const p = 1 - Math.max(0, state.reloading / state.reloadDur);
      let breakAng = 0, lhY = -0.04, shellVis = true;
      if (p < 0.22) breakAng = (p / 0.22) * -0.92;
      else if (p < 0.42) {
        breakAng = -0.92;
        if (!state.shellsEjected) { state.shellsEjected = true; ejectPhysicalShell(-0.06); ejectPhysicalShell(0.06); window.DoomAudio?.sfxReloadInsert(); }
        shellVis = false;
      } else if (p < 0.78) {
        breakAng = -0.92; const t = (p - 0.42) / 0.36; lhY = -0.04 - Math.sin(t * Math.PI) * 0.22; shellVis = t > 0.55;
      } else breakAng = -0.92 * (1 - (p - 0.78) / 0.22);
      wpnParts.barrelPivot.rotation.x = breakAng;
      if (wpnParts.leftHand) wpnParts.leftHand.position.y = lhY;
      if (wpnParts.shellL) wpnParts.shellL.visible = shellVis;
      if (wpnParts.shellR) wpnParts.shellR.visible = shellVis;
      if (state.reloading <= 0) {
        wpnParts.barrelPivot.rotation.x = 0;
        if (wpnParts.leftHand) wpnParts.leftHand.position.y = -0.04;
        if (wpnParts.shellL) wpnParts.shellL.visible = true;
        if (wpnParts.shellR) wpnParts.shellR.visible = true;
        const need = state.maxClips[0] - state.clips[0], take = Math.min(need, state.reserves[0]);
        state.clips[0] += take; state.reserves[0] -= take;
        updateHUD();
      }
    } else wpnParts.barrelPivot.rotation.x *= Math.pow(0.02, dt);
  }

  if (state.wpn === 1 && wpnParts.revCyl && state.reloading <= 0 && state.revFireT <= 0) {
    wpnParts.revCyl.rotation.z = damp(wpnParts.revCyl.rotation.z, state.revCylRot, 18, dt);
  }
  if (state.wpn === 1 && wpnParts.revHammer) {
    wpnParts.revHammer.rotation.x = damp(wpnParts.revHammer.rotation.x, revHammerX, 28, dt);
  }
}

function updateParticlesAndShells(dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.life -= dt; pt.vy -= 16 * dt;
    pt.mesh.position.x += pt.vx * dt;
    pt.mesh.position.z += pt.vz * dt;
    const gH = getTerrainHeight(pt.mesh.position.x, pt.mesh.position.z) + 0.06;
    pt.mesh.position.y = Math.max(gH, pt.mesh.position.y + pt.vy * dt);
    pt.mesh.rotation.x += dt * 8; pt.mesh.rotation.y += dt * 6;
    if (pt.life <= 0) {
      levelGroup.remove(pt.mesh);
      if (inkShardPool.length < 120) inkShardPool.push(pt.mesh);
      state.particles.splice(i, 1);
    }
  }
  for (let i = state.shells.length - 1; i >= 0; i--) {
    const sh = state.shells[i];
    sh.life -= dt;
    const gH = getTerrainHeight(sh.mesh.position.x, sh.mesh.position.z) + 0.04;
    if (sh.mesh.position.y > gH) {
      sh.vy -= 16 * dt;
      sh.mesh.position.x += sh.vx * dt; sh.mesh.position.z += sh.vz * dt;
      sh.mesh.position.y = Math.max(gH, sh.mesh.position.y + sh.vy * dt);
      sh.mesh.rotation.x += dt * 14; sh.mesh.rotation.z += dt * 11;
    }
    if (sh.life <= 0) { levelGroup.remove(sh.mesh); state.shells.splice(i, 1); }
  }
  // Smoothly fade pooled motion trails, 3D lightning arcs & shared-material floating pixel-hearts!
  for (let i = state.trails.length - 1; i >= 0; i--) {
    const tr = state.trails[i];
    tr.life -= dt;
    tr.mesh.scale.multiplyScalar(Math.max(0.05, 1 - dt * 3.2));
    if (tr.life <= 0) {
      levelGroup.remove(tr.mesh);
      if (trailMeshPool.length < 72) trailMeshPool.push(tr.mesh);
      state.trails.splice(i, 1);
    }
  }
  // Animate rising muzzle smoke puffs & expanding comic ink shock-rings!
  for (let i = state.muzzleSmokes.length - 1; i >= 0; i--) {
    const ms = state.muzzleSmokes[i];
    ms.life -= dt;
    ms.mesh.position.x += ms.vx * dt;
    ms.mesh.position.y += ms.vy * dt;
    ms.mesh.position.z += ms.vz * dt;
    ms.mesh.scale.addScalar(ms.grow * dt);
    ms.mat.opacity = Math.max(0, (ms.life / ms.maxLife) * 0.65);
    if (ms.life <= 0) {
      levelGroup.remove(ms.mesh);
      ms.mat.dispose();
      state.muzzleSmokes.splice(i, 1);
    }
  }
  // Animate 3D graphic comic slash smear crescents!
  for (let i = state.slashSmears.length - 1; i >= 0; i--) {
    const sm = state.slashSmears[i];
    sm.life -= dt;
    const p = 1 - Math.max(0, sm.life / sm.maxLife);
    sm.mesh.rotation.z += sm.spinZ * dt;
    const sc = sm.baseScale * (0.75 + p * 0.75);
    sm.mesh.scale.set(sc * 0.85, sc * 1.15, sc * 0.32);
    sm.mat.opacity = Math.max(0, (1 - p * p) * 0.92);
    if (sm.life <= 0) {
      levelGroup.remove(sm.mesh);
      sm.mat.dispose();
      state.slashSmears.splice(i, 1);
    }
  }
  for (let i = state.lightningArcs.length - 1; i >= 0; i--) {
    const la = state.lightningArcs[i];
    la.life -= dt;
    la.mat.opacity = Math.max(0, la.life / la.maxLife);
    if (la.life <= 0) { levelGroup.remove(la.line); la.geo.dispose(); la.mat.dispose(); state.lightningArcs.splice(i, 1); }
  }
  for (let i = state.pixelHearts.length - 1; i >= 0; i--) {
    const ph = state.pixelHearts[i];
    ph.life -= dt;
    ph.spr.position.x += ph.vx * dt;
    ph.spr.position.y += ph.vy * dt;
    ph.spr.position.z += ph.vz * dt;
    const sc = (ph.baseSc || 0.6) * Math.max(0.05, Math.min(1, ph.life / 0.65));
    ph.spr.scale.set(sc, sc, 1);
    if (ph.life <= 0) { levelGroup.remove(ph.spr); state.pixelHearts.splice(i, 1); }
  }
}

// =========================================================================
// BOOTSTRAP: LOAD ALL 21 OPEN-WORLD 3D MODELS -> LAUNCH!
// =========================================================================
Promise.all(
  ASSET_LIST.map(([key, url]) =>
    new Promise((resolve, reject) => {
      gltfLoader.load(url, (gltf) => { articulateHumanoidRig(gltf.scene, key); MODELS[key] = gltf.scene; resolve(); }, undefined, reject);
    })
  )
).then(() => {
  wpnMeshes.shotgun = cloneStylized3D('wpn_shotgun', 0.011);
  wpnMeshes.shotgun.scale.setScalar(0.95);
  wpnMeshes.shotgun.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  wpnParts.barrelPivot = wpnMeshes.shotgun.getObjectByName('BarrelPivot');
  wpnParts.leftHand = wpnMeshes.shotgun.getObjectByName('LeftHandGrp');
  wpnParts.shellL = wpnMeshes.shotgun.getObjectByName('ShellL');
  wpnParts.shellR = wpnMeshes.shotgun.getObjectByName('ShellR');
  weaponRig.add(wpnMeshes.shotgun);

  wpnMeshes.revolver = cloneStylized3D('wpn_revolver', 0.010, false, true);
  wpnMeshes.revolver.scale.setScalar(1.05);
  wpnMeshes.revolver.position.set(0.04, 0.02, -0.06);
  wpnMeshes.revolver.visible = false;
  wpnMeshes.revolver.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  wpnParts.revCyl = wpnMeshes.revolver.getObjectByName('CylinderPivot');
  wpnParts.revHammer = wpnMeshes.revolver.getObjectByName('HammerPivot');
  weaponRig.add(wpnMeshes.revolver);

  wpnMeshes.naga = cloneStylized3D('wpn_naga_fang', 0.010, false, true);
  wpnMeshes.naga.scale.setScalar(1.15);
  wpnMeshes.naga.position.set(0.06, 0.04, -0.10);
  wpnMeshes.naga.visible = false;
  wpnMeshes.naga.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  weaponRig.add(wpnMeshes.naga);
  weaponRig.visible = false;

  loadStatus.textContent = 'WOJAK · HEART OF PEPE · 280×280M SCULPTED CITY READY';
  playBtns.forEach((btn) => {
    btn.disabled = false;
    btn.textContent = btn.dataset.launch === 'alley' ? 'DROP INTO WEST INK ALLEYS →' : 'DROP INTO MIDNIGHT PLAZA →';
  });

  const autoMap = new URLSearchParams(window.location.search).get('map');
  if (autoMap === 'alley' || autoMap === 'avenue') launchOpenWorld(autoMap);
  else { buildOpenWorldCity(); state.mode = 'menu'; }
  requestAnimationFrame(loop);
}).catch((err) => {
  console.error('Open-World Engine Load Failed:', err);
  loadStatus.textContent = 'LOAD ERROR — CHECK CONSOLE';
});

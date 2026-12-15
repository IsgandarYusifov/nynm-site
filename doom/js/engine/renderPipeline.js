/* ==========================================================================
   NYNM ENGINE // DARK ATMOSPHERIC PBR RENDER PIPELINE
   PMREM Moonlit Night HDRI · pmndrs/postprocessing · N8AOPostPass (halfRes)
   Mipmap HDR Bloom · Selective Noir Grade + Subtle Distance Crevice Ink
   AgX ToneMapping · SMAA · Pooled Streetlamp PointLights · Volumetric Flashlight
   ========================================================================== */
import * as THREE from 'three';
import {
  EffectComposer,
  RenderPass,
  EffectPass,
  Effect,
  BlendFunction,
  BloomEffect,
  ToneMappingEffect,
  ToneMappingMode,
  SMAAEffect,
  SMAAPreset,
  EffectAttribute
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';

// =========================================================================
// 1. PROCEDURAL MOONLIT GOTHIC NIGHT HDRI (PMREMGenerator)
// Supplies cold directional sky gradients + subtle warm streetlamp bounce
// so wet asphalt, puddles, gunmetal, iron & stone gleam in 3D darkness!
// =========================================================================
export function buildNoirNightPMREM(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x090d16);

  // Cold moonlit sky dome gradient
  const skyGeo = new THREE.SphereGeometry(40, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 vDir;
      void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      varying vec3 vDir;
      void main() {
        float y = vDir.y;
        vec3 zenith  = vec3(0.06, 0.10, 0.19);
        vec3 horizon = vec3(0.18, 0.23, 0.31);
        vec3 nadir   = vec3(0.03, 0.035, 0.045);
        vec3 col = y >= 0.0
          ? mix(horizon, zenith, pow(y, 0.55))
          : mix(horizon * 0.55, nadir, pow(-y, 0.45));
        // Moon key specular hotspot
        vec3 moonDir = normalize(vec3(0.45, 0.68, 0.42));
        float moon = pow(max(0.0, dot(vDir, moonDir)), 36.0) * 3.8 + pow(max(0.0, dot(vDir, moonDir)), 6.0) * 0.45;
        col += vec3(0.84, 0.90, 1.0) * moon;
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  // Soft warm streetlamp specular bounce cards around the lower horizon
  const cardGeo = new THREE.PlaneGeometry(8, 3);
  const warmMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.45, 0.68), side: THREE.DoubleSide });
  const coolMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 1.15, 1.65), side: THREE.DoubleSide });
  [
    [16, 2.5, 14, warmMat], [-16, 2.5, -14, warmMat],
    [-18, 6.0, 12, coolMat], [18, 7.0, -12, coolMat]
  ].forEach(([x, y, z, m]) => {
    const p = new THREE.Mesh(cardGeo, m);
    p.position.set(x, y, z);
    p.lookAt(0, 0, 0);
    envScene.add(p);
  });

  const rt = pmrem.fromScene(envScene, 0.04);
  skyGeo.dispose(); skyMat.dispose(); cardGeo.dispose(); warmMat.dispose(); coolMat.dispose();
  pmrem.dispose();
  return rt.texture;
}

// =========================================================================
// 2. CUSTOM POSTPROCESSING EFFECT: SELECTIVE NOIR GRADE + SUBTLE CREVICE INK
// + BLUE-NOISE FILM GRAIN + REALM SHIFT + CHROMA / SHOCKWAVE
// (Zero flat parchment! Zero screen-space swimming crosshatch!)
// =========================================================================
function makeBlueNoiseTex(size = 128) {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = i % size, y = (i / size) | 0;
    // High-frequency interleaved gradient noise (clean film grain, zero banding)
    const v = Math.floor(((((52.9829189 * (((0.06711056 * x + 0.00583715 * y) % 1))) % 1) + 1) % 1) * 255);
    const o = i * 4;
    data[o] = data[o + 1] = data[o + 2] = v;
    data[o + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

const NOIR_FINISH_FRAGMENT = /* glsl */ `
  uniform sampler2D uBlueNoise;
  uniform float uTime;
  uniform float uRealmMode;
  uniform float uChroma;
  uniform float uShock;
  uniform float uCamNear;
  uniform float uCamFar;

  float linD(float zBuf) {
    float zNdc = zBuf * 2.0 - 1.0;
    return (2.0 * uCamNear * uCamFar) / max(0.0001, (uCamFar + uCamNear - zNdc * (uCamFar - uCamNear)));
  }

  void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
    vec2 sampleUv = uv;
    if (uShock > 0.002) {
      vec2 sc = uv - 0.5;
      float sd = length(sc);
      float wave = sin(sd * 26.0 - uTime * 16.0) * exp(-sd * 3.0) * uShock * 0.028;
      sampleUv = clamp(uv + normalize(sc + vec2(0.0001)) * wave, 0.0, 1.0);
    }

    vec3 col = (uShock > 0.002) ? texture2D(inputBuffer, sampleUv).rgb : inputColor.rgb;

    // Optional trauma chromatic aberration
    if (uChroma > 0.002) {
      vec2 caOff = (sampleUv - 0.5) * uChroma * 0.028 + vec2(uChroma * 0.006, 0.0);
      float rC = texture2D(inputBuffer, clamp(sampleUv + caOff, 0.0, 1.0)).r;
      float bC = texture2D(inputBuffer, clamp(sampleUv - caOff, 0.0, 1.0)).b;
      col = vec3(rC, col.g, bC);
    }

    // 1. Subtle Distance-Attenuated Depth Silhouette Accent (4m..30m, soft multiply — NEVER cartoon!)
    float dC = linD(depth);
    float isSky = step(0.9992, depth);
    vec2 tx = texelSize * mix(1.25, 0.75, smoothstep(4.0, 32.0, dC));
    float dR = linD(readDepth(clamp(uv + vec2(tx.x, 0.0), 0.0, 1.0)));
    float dU = linD(readDepth(clamp(uv + vec2(0.0, tx.y), 0.0, 1.0)));
    float dGrad = (abs(dR - dC) + abs(dU - dC)) / max(0.75, dC * 0.16);
    float distFade = 1.0 - smoothstep(5.0, 32.0, dC);
    float edgeInk = smoothstep(0.32, 0.85, dGrad) * distFade * (1.0 - isSky);
    col = mix(col, col * vec3(0.32, 0.36, 0.44), edgeInk * 0.55);

    // 2. Selective Noir Color Grade (Cold obsidian-slate atmosphere + vivid Crimson / Emerald / Warm Amber!)
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    // Split-tone noir base: deep cold slate shadows, silver-bone highlights
    vec3 noirTint = mix(vec3(0.84, 0.90, 1.06), vec3(1.02, 0.99, 0.95), smoothstep(0.06, 0.65, lum));
    vec3 noirBase = vec3(lum) * noirTint;

    // Selective hue preservation (Bobo crimson, Pepe emerald, streetlamp warm amber, Gate gold)
    float maxC = max(col.r, max(col.g, col.b));
    float minC = min(col.r, min(col.g, col.b));
    float chroma = maxC - minC;
    float isRed     = smoothstep(0.08, 0.28, col.r - max(col.g, col.b));
    float isEmerald = smoothstep(0.08, 0.26, col.g - max(col.r, col.b));
    float isAmber   = smoothstep(0.08, 0.28, min(col.r, col.g * 1.18) - col.b * 1.25) * smoothstep(0.04, 0.18, chroma);
    float keepColor = clamp(max(isRed * 1.0, max(isEmerald * 1.0, isAmber * 0.78)), 0.0, 1.0);

    // Preserve ~26% natural PBR color everywhere so world feels moody & physical (NOT dead gray!), 100% on accents
    vec3 graded = mix(noirBase, col, mix(0.26, 1.0, keepColor));

    // 3. Realm Mode Cinematic Shift (Bobo Phase 2 Crimson / Pepe Emerald / New Year Dawn)
    if (uRealmMode > 0.01) {
      vec3 bloodTint = graded * vec3(1.42, 0.44, 0.40) + vec3(0.04, 0.0, 0.0);
      graded = mix(graded, bloodTint, clamp(uRealmMode, 0.0, 1.0) * 0.72);
    } else if (uRealmMode < -1.01) {
      float dn = clamp(-uRealmMode - 1.0, 0.0, 1.0);
      vec3 dawnTint = graded * vec3(1.18, 1.12, 0.92) + vec3(0.06, 0.07, 0.04);
      graded = mix(graded, dawnTint, dn);
    } else if (uRealmMode < -0.01) {
      vec3 emTint = graded * vec3(0.55, 1.32, 0.78) + vec3(0.0, 0.02, 0.01);
      graded = mix(graded, emTint, clamp(-uRealmMode, 0.0, 1.0) * 0.62);
    }

    // 4. Shadow-weighted Blue-Noise Film Grain + Restrained Optical Vignette
    vec2 noiseUv = gl_FragCoord.xy / 128.0 + fract(vec2(uTime * 1.37, uTime * 2.13));
    float grain = (texture2D(uBlueNoise, noiseUv).r - 0.5) * mix(0.032, 0.012, smoothstep(0.05, 0.55, lum));
    graded += grain;

    vec2 vc = uv - 0.5;
    float vig = smoothstep(0.46, 0.92, length(vc));
    graded *= (1.0 - vig * 0.42);

    outputColor = vec4(max(graded, 0.0), inputColor.a);
  }
`;

class NoirPbrFinishEffect extends Effect {
  constructor(camera) {
    super('NoirPbrFinishEffect', NOIR_FINISH_FRAGMENT, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map([
        ['uBlueNoise', new THREE.Uniform(makeBlueNoiseTex(128))],
        ['uTime',      new THREE.Uniform(0)],
        ['uRealmMode', new THREE.Uniform(0)],
        ['uChroma',    new THREE.Uniform(0)],
        ['uShock',     new THREE.Uniform(0)],
        ['uCamNear',   new THREE.Uniform(camera.near)],
        ['uCamFar',    new THREE.Uniform(camera.far)]
      ])
    });
  }
}

// =========================================================================
// 3. CREATE FULL POSTPROCESSING COMPOSER (N8AO + BLOOM + NOIR + AGX + SMAA)
// =========================================================================
export function createNoirPostPipeline(renderer, scene, camera, viewport, IS_MOBILE = false) {
  const w = viewport.clientWidth || window.innerWidth;
  const h = Math.max(1, viewport.clientHeight || window.innerHeight);

  const composer = new EffectComposer(renderer, {
    frameBufferType: THREE.HalfFloatType
  });
  composer.setSize(w, h);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  // N8AO: Deep dark-indigo crevice & contact shadows (destroys cardboard look!)
  let n8aoPass = null;
  if (!IS_MOBILE) {
    n8aoPass = new N8AOPostPass(scene, camera, w, h);
    n8aoPass.configuration.halfRes = true;
    n8aoPass.configuration.depthAwareUpsampling = true;
    n8aoPass.configuration.aoRadius = 1.9;
    n8aoPass.configuration.distanceFalloff = 0.72;
    n8aoPass.configuration.intensity = 3.0;
    n8aoPass.configuration.aoSamples = 10;
    n8aoPass.configuration.denoiseSamples = 6;
    n8aoPass.configuration.color = new THREE.Color(0x050810);
    n8aoPass.configuration.gammaCorrection = false;
    composer.addPass(n8aoPass);
  }

  const bloomEffect = new BloomEffect({
    mipmapBlur: true,
    luminanceThreshold: 0.92,
    luminanceSmoothing: 0.35,
    intensity: 0.58,
    radius: 0.65
  });

  const noirFinish = new NoirPbrFinishEffect(camera);

  const toneMappingEffect = new ToneMappingEffect({
    mode: ToneMappingMode.AGX
  });

  const smaaEffect = new SMAAEffect({
    preset: IS_MOBILE ? SMAAPreset.LOW : SMAAPreset.MEDIUM
  });

  const effectPass = new EffectPass(camera, bloomEffect, noirFinish, toneMappingEffect);
  composer.addPass(effectPass);

  const smaaPass = new EffectPass(camera, smaaEffect);
  composer.addPass(smaaPass);

  // Expose legacy-compatible uniform handles (so all cutscenes/realmMode calls work cleanly!)
  const uMap = noirFinish.uniforms;
  const uniformsProxy = {
    uRes:       { value: new THREE.Vector2(w, h) },
    uCamNear:   uMap.get('uCamNear'),
    uCamFar:    uMap.get('uCamFar'),
    uTime:      uMap.get('uTime'),
    uRealmMode: uMap.get('uRealmMode'),
    uChroma:    uMap.get('uChroma'),
    uShock:     uMap.get('uShock')
  };

  return {
    composer,
    n8aoPass,
    noirFinish,
    uniforms: uniformsProxy,
    setSize(nw, nh) {
      composer.setSize(nw, nh);
      if (n8aoPass) n8aoPass.setSize(nw, nh);
      uniformsProxy.uRes.value.set(nw, nh);
    }
  };
}

// =========================================================================
// 4. VOLUMETRIC FLASHLIGHT BEAM CONE (Fresnel-Softened + Drifting Dust Wisps!)
// =========================================================================
export function createVolumetricFlashlightBeam() {
  // Cone pointing along -Z from flashlight lens
  const len = 18.0;
  const geo = new THREE.ConeGeometry(4.4, len, 20, 1, true);
  geo.translate(0, -len * 0.5, 0);
  geo.rotateX(Math.PI * 0.5);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime:      { value: 0 },
      uIntensity: { value: 1.0 },
      uColor:     { value: new THREE.Color(0xcfdcf0) }
    },
    vertexShader: `
      varying vec3 vNormalV;
      varying vec3 vPosV;
      varying float vAlong;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vAlong = clamp(-position.z / 18.0, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vPosV = mv.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uColor;
      varying vec3 vNormalV;
      varying vec3 vPosV;
      varying float vAlong;
      varying vec3 vLocalPos;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }

      void main() {
        vec3 vDir = normalize(-vPosV);
        float edge = pow(abs(dot(normalize(vNormalV), vDir)), 2.1);
        float nearFade = smoothstep(0.02, 0.16, vAlong);
        float farFade = pow(1.0 - vAlong, 1.75);
        float wisp = 0.72 + 0.28 * noise(vec2(vLocalPos.x * 0.7 + uTime * 0.22, vLocalPos.z * 0.25 - uTime * 0.35));
        float alpha = edge * nearFade * farFade * wisp * 0.085 * uIntensity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0.14, -0.10, -0.32);
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  return mesh;
}

// =========================================================================
// 5. DYNAMIC POOLED STREETLAMP & BURN-BARREL POINT LIGHTS (5 Real Lights!)
// Dynamically attaches real warm-sodium & firelight PointLights to the
// nearest fixtures around the player so streets gleam with zero GPU bloat!
// =========================================================================
export class StreetlampLightPool {
  constructor(scene, poolCount = 5) {
    this.fixtures = [];
    this.lights = [];
    for (let i = 0; i < poolCount; i++) {
      const pl = new THREE.PointLight(0xffb970, 0, 26, 1.55);
      pl.castShadow = false;
      pl.position.set(0, -100, 0);
      scene.add(pl);
      this.lights.push(pl);
    }
  }

  clear() {
    this.fixtures.length = 0;
    for (const pl of this.lights) { pl.intensity = 0; pl.position.y = -100; }
  }

  addFixture(x, y, z, type = 'lamp') {
    this.fixtures.push({
      x, y, z, type,
      seed: (x * 13.7 + z * 7.3) * 0.1,
      baseIntensity: type === 'fire' ? 14.0 : 20.0,
      distance: type === 'fire' ? 18.0 : 28.0,
      colorHex: type === 'fire' ? 0xff6e2b : 0xffc684
    });
  }

  update(px, pz, tSec) {
    if (!this.fixtures.length) return;
    // Pick N nearest fixtures (simple fast partial selection)
    const n = this.lights.length;
    const picked = [];
    for (let i = 0; i < this.fixtures.length; i++) {
      const f = this.fixtures[i];
      const d2 = (f.x - px) * (f.x - px) + (f.z - pz) * (f.z - pz);
      if (d2 > 58 * 58) continue;
      if (picked.length < n) {
        picked.push({ f, d2 });
        picked.sort((a, b) => a.d2 - b.d2);
      } else if (d2 < picked[n - 1].d2) {
        picked[n - 1] = { f, d2 };
        picked.sort((a, b) => a.d2 - b.d2);
      }
    }
    for (let i = 0; i < n; i++) {
      const pl = this.lights[i];
      if (i < picked.length) {
        const { f, d2 } = picked[i];
        const dist = Math.sqrt(d2);
        const fade = 1.0 - Math.max(0, Math.min(1, (dist - 36) / 20));
        const flicker = f.type === 'fire'
          ? (0.82 + 0.18 * Math.sin(tSec * 13.5 + f.seed) + 0.10 * Math.cos(tSec * 23.1 + f.seed * 2.1))
          : (0.95 + 0.05 * Math.sin(tSec * 3.1 + f.seed));
        pl.position.set(f.x, f.y, f.z);
        pl.color.setHex(f.colorHex);
        pl.distance = f.distance;
        pl.intensity = f.baseIntensity * fade * flicker;
      } else {
        pl.intensity = 0;
      }
    }
  }
}

// =========================================================================
// 7. SEAMLESS ATMOSPHERIC MOONLIT NIGHT SKY DOME SHADER (ZERO UV PINCHING!)
// Slow drifting gothic storm clouds, luminous moon halo & cold horizon mist
// =========================================================================
export function createNoirSkyDome() {
  const geo = new THREE.SphereGeometry(235, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 }
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.04 + vec2(17.1, 31.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float y = clamp(d.y, 0.0, 1.0);
        // Deep abyssal midnight slate gradient matching scene.fog (0x090c14)
        vec3 horizon = vec3(0.052, 0.068, 0.098);
        vec3 zenith  = vec3(0.012, 0.018, 0.032);
        vec3 col = mix(horizon, zenith, pow(y, 0.52));

        // Seamless planar cloud projection above horizon (ZERO polar pinching!)
        if (d.y > 0.02) {
          vec2 cloudUv = d.xz / (d.y + 0.24);
          float c1 = fbm(cloudUv * 1.35 + vec2(uTime * 0.008, -uTime * 0.005));
          float c2 = fbm(cloudUv * 2.85 - vec2(uTime * 0.012, uTime * 0.006));
          float clouds = smoothstep(0.38, 0.78, c1 * 0.65 + c2 * 0.35);
          float horizonFade = smoothstep(0.02, 0.22, d.y);

          // Eerie pale moon behind drifting storm clouds
          vec3 moonDir = normalize(vec3(0.32, 0.52, -0.78));
          float mDot = max(0.0, dot(d, moonDir));
          float moonDisc = smoothstep(0.9982, 0.9994, mDot);
          float moonHalo = pow(mDot, 12.0) * 0.34 + pow(mDot, 48.0) * 0.55;
          vec3 cloudLit = mix(vec3(0.025, 0.034, 0.052), vec3(0.18, 0.23, 0.32), pow(mDot, 3.0) * 0.8 + 0.15);

          col = mix(col, cloudLit, clouds * 0.72 * horizonFade);
          col += vec3(0.72, 0.80, 0.94) * moonHalo * (1.0 - clouds * 0.45);
          col += vec3(0.95, 0.96, 1.00) * moonDisc * (1.0 - clouds * 0.65) * 1.4;

          // Subtle sparse cold stars peeking through clear zenith gaps
          vec2 sCell = floor(cloudUv * 42.0);
          float star = step(0.994, hash(sCell)) * (1.0 - clouds) * smoothstep(0.18, 0.55, d.y);
          col += vec3(0.75, 0.84, 1.0) * star * 0.55;
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

// =========================================================================
// 8. FRESNEL-SOFTENED VOLUMETRIC LIGHT CONE & HEAVENLY BEACON SHADERS
// (Eliminates sharp geometric cone edges & opaque solid pillar look!)
// =========================================================================
export function createSoftVolumetricConeMat(colorHex = 0xffc67c, opacity = 0.22) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor:   { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity }
    },
    vertexShader: `
      varying vec3 vNormalV;
      varying vec3 vPosV;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vPosV = mv.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec3 vNormalV;
      varying vec3 vPosV;
      varying vec2 vUv;
      void main() {
        vec3 vDir = normalize(-vPosV);
        // Silky Fresnel falloff dissolves hard geometric edges completely!
        float edge = pow(abs(dot(normalize(vNormalV), vDir)), 2.2);
        // Smooth vertical fade: bright near lamp bulb (vUv.y=1), melting to zero at ground (vUv.y=0)
        float vert = smoothstep(0.0, 0.45, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
        float alpha = edge * vert * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `
  });
}

export function createSoftBeaconPillarMat(colorHex = 0xe8d9b5, opacity = 0.24) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor:   { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity }
    },
    vertexShader: `
      varying vec3 vNormalV;
      varying vec3 vPosV;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vPosV = mv.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec3 vNormalV;
      varying vec3 vPosV;
      varying vec2 vUv;
      void main() {
        vec3 vDir = normalize(-vPosV);
        float edge = pow(abs(dot(normalize(vNormalV), vDir)), 2.4);
        float vert = smoothstep(0.0, 0.14, vUv.y) * pow(1.0 - vUv.y, 0.85);
        gl_FragColor = vec4(uColor, edge * vert * uOpacity);
      }
    `
  });
}

// =========================================================================
// 6. TIGHT PLAYER-FOLLOWING TEXEL-SNAPPED DIRECTIONAL SHADOW CAMERA
// 10x sharper shadows (±48m frustum instead of blurry 284m!) with zero swim!
// =========================================================================
export function updateFollowShadowCamera(dirLight, px, py, pz, halfExtent = 48) {
  const mapSize = dirLight.shadow.mapSize.x || 1024;
  const worldPerTexel = (halfExtent * 2) / mapSize;
  const snapX = Math.round(px / worldPerTexel) * worldPerTexel;
  const snapZ = Math.round(pz / worldPerTexel) * worldPerTexel;
  dirLight.target.position.set(snapX, py, snapZ);
  dirLight.position.set(snapX + 42, py + 76, snapZ + 38);
  dirLight.target.updateMatrixWorld();
}

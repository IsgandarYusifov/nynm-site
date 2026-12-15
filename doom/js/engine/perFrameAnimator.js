/* ==========================================================================
   NYNM ENGINE // STUDIO PER-FRAME ANIMATION RUNTIME
   1. Skeletal THREE.AnimationMixer State Machine (Stepped-on-2s 12-15 FPS
      InterpolateDiscrete + Additive HitFlinch + Frame-Locked AnimationEvents)
   2. 2.5D Normal-Mapped 8-Direction Y-Cylindrical Sprite Sheet Controller
   3. Explicit Per-Frame Discrete Pose-Table Evaluator (for authored non-linear
      asymmetric timing, windup holds & 1-frame smears!)
   ========================================================================== */
import * as THREE from 'three';

// =========================================================================
// 1. SKELETAL PER-FRAME ANIMATION CONTROLLER (For Rigged Blender/UniRig GLBs)
// =========================================================================
export class PerFrameSkeletalAnimator {
  constructor(root, clips = [], opts = {}) {
    this.root = root;
    this.mixer = new THREE.AnimationMixer(root);
    this.actions = new Map();
    this.events = opts.events || {}; // { ClipName: [{ frame, type, ... }] }
    this.authoredFps = opts.authoredFps || 24;
    this.stepped = opts.stepped ?? true;
    this.currentName = null;
    this.currentAction = null;
    this.prevTime = 0;

    for (const clip of clips) {
      if (this.stepped) {
        for (const tr of clip.tracks) {
          tr.setInterpolation(THREE.InterpolateDiscrete);
        }
      }
      const act = this.mixer.clipAction(clip);
      this.actions.set(clip.name, act);
    }

    // Optional additive hit-flinch clip (plays seamlessly over any active state!)
    this.flinchAction = null;
    if (opts.flinchClipName) {
      const fc = clips.find((c) => c.name === opts.flinchClipName);
      if (fc) {
        const additive = THREE.AnimationUtils.makeClipAdditive(fc.clone(), 0);
        this.flinchAction = this.mixer.clipAction(additive);
        this.flinchAction.blendMode = THREE.AdditiveAnimationBlendMode;
        this.flinchAction.setLoop(THREE.LoopOnce, 1);
        this.flinchAction.clampWhenFinished = false;
      }
    }
  }

  play(name, { fade = 0.08, loop = THREE.LoopRepeat, timeScale = 1.0, force = false } = {}) {
    if (!force && this.currentName === name) {
      if (this.currentAction) this.currentAction.timeScale = timeScale;
      return;
    }
    const next = this.actions.get(name);
    if (!next) return;
    next.reset();
    next.setLoop(loop, loop === THREE.LoopOnce ? 1 : Infinity);
    next.clampWhenFinished = (loop === THREE.LoopOnce);
    next.timeScale = timeScale;

    if (this.currentAction && fade > 0.001) {
      this.currentAction.crossFadeTo(next, fade, loop === THREE.LoopRepeat);
    } else if (this.currentAction) {
      this.currentAction.stop();
    }
    next.play();
    this.currentName = name;
    this.currentAction = next;
    this.prevTime = 0;
  }

  triggerFlinch(weight = 1.0) {
    if (!this.flinchAction) return;
    this.flinchAction.reset().setEffectiveWeight(weight).play();
  }

  update(dt, onEvent = null) {
    this.mixer.update(dt);
    if (!this.currentAction || !onEvent) return;
    const clipEvents = this.events[this.currentName];
    if (!clipEvents || !clipEvents.length) return;

    const currTime = this.currentAction.time;
    const wrapped = currTime < this.prevTime;
    for (let i = 0; i < clipEvents.length; i++) {
      const ev = clipEvents[i];
      const t = ev.frame / this.authoredFps;
      const crossed = wrapped
        ? (t >= this.prevTime || t < currTime)
        : (t >= this.prevTime && t < currTime);
      if (crossed) onEvent(ev);
    }
    this.prevTime = currTime;
  }
}

// =========================================================================
// 2. 2.5D NORMAL-MAPPED 8-DIRECTION PER-FRAME SPRITE SHEET BILLBOARD
// (Catches real 3D flashlight, moonlight & muzzle flashes via Camera-Space Normal!)
// =========================================================================
export function createNormalMappedSpriteBillboard({
  width = 2.2,
  height = 2.6,
  cols = 8,
  rows = 8,
  albedoMap,
  normalMap = null,
  roughnessMap = null,
  emissiveMap = null,
  symmetric5Dir = false
}) {
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  if (normalMap) normalMap.colorSpace = THREE.NoColorSpace;
  if (roughnessMap) roughnessMap.colorSpace = THREE.NoColorSpace;
  if (emissiveMap) emissiveMap.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.MeshStandardMaterial({
    map: albedoMap,
    normalMap,
    roughnessMap,
    emissiveMap,
    emissive: emissiveMap ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
    roughness: 0.78,
    metalness: 0.08,
    alphaTest: 0.5,
    side: THREE.FrontSide
  });

  const uniforms = {
    uGrid:  { value: new THREE.Vector2(cols, rows) },
    uTile:  { value: new THREE.Vector2(0, 0) },
    uFlipX: { value: 0.0 }
  };

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGrid  = uniforms.uGrid;
    shader.uniforms.uTile  = uniforms.uTile;
    shader.uniforms.uFlipX = uniforms.uFlipX;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `
        #include <common>
        uniform vec2 uGrid;
        uniform vec2 uTile;
        uniform float uFlipX;
      `)
      .replace('#include <uv_vertex>', `
        #include <uv_vertex>
        vec2 sprUv = vec2(mix(uv.x, 1.0 - uv.x, uFlipX), uv.y);
        vec2 atlasUv = (sprUv + uTile) / uGrid;
        #ifdef USE_MAP
          vMapUv = atlasUv;
        #endif
        #ifdef USE_NORMALMAP
          vNormalMapUv = atlasUv;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv = atlasUv;
        #endif
        #ifdef USE_EMISSIVEMAP
          vEmissiveMapUv = atlasUv;
        #endif
      `);
  };
  mat.customProgramCacheKey = () => `nynm_25d_normsprite_${cols}x${rows}`;

  const geo = new THREE.PlaneGeometry(width, height);
  geo.translate(0, height * 0.5, 0); // Pivot cleanly at feet
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  let lastDir = 0;
  return {
    mesh,
    uniforms,
    setFrame(col, dirIndex = lastDir) {
      let row = dirIndex;
      let flip = 0.0;
      if (symmetric5Dir && dirIndex > 4) {
        row = 8 - dirIndex;
        flip = 1.0;
      }
      uniforms.uTile.value.set(col, (rows - 1) - row);
      uniforms.uFlipX.value = flip;
    },
    orientToCamera(camPos, forwardYaw) {
      const dx = camPos.x - mesh.position.x;
      const dz = camPos.z - mesh.position.z;
      mesh.rotation.y = Math.atan2(dx, dz);
      // Compute 8-direction relative viewing angle with ±5° hysteresis
      const fx = Math.sin(forwardYaw), fz = Math.cos(forwardYaw);
      const len = Math.hypot(dx, dz) || 1;
      const tx = dx / len, tz = dz / len;
      const rel = Math.atan2(fx * tz - fz * tx, fx * tx + fz * tz);
      const norm = ((rel + Math.PI * 2 + Math.PI / 8) % (Math.PI * 2)) / (Math.PI / 4);
      const rawDir = Math.floor(norm) & 7;
      const frac = norm - Math.floor(norm);
      if (rawDir !== lastDir && frac > 0.11 && frac < 0.89) lastDir = rawDir;
      return lastDir;
    }
  };
}

// =========================================================================
// 3. EXPLICIT PER-FRAME DISCRETE SEQUENCE PLAYER (Asymmetric Timing!)
// Plays an authored list of individual frames with per-frame durations (ms)
// and optional frame-locked events (sfx / smear / hitbox / recoil)
// =========================================================================
export class DiscreteFrameSequence {
  constructor(frames, loop = true) {
    // frames: Array<{ dur: seconds, pose: object, event?: string }>
    this.frames = frames;
    this.loop = loop;
    this.index = 0;
    this.elapsed = 0;
    this.done = false;
  }

  reset() {
    this.index = 0;
    this.elapsed = 0;
    this.done = false;
  }

  step(dt, onEvent = null) {
    if (this.done || !this.frames.length) return this.frames[this.frames.length - 1]?.pose || null;
    this.elapsed += dt;
    while (this.elapsed >= this.frames[this.index].dur) {
      this.elapsed -= this.frames[this.index].dur;
      this.index++;
      if (this.index >= this.frames.length) {
        if (this.loop) {
          this.index = 0;
        } else {
          this.index = this.frames.length - 1;
          this.done = true;
          break;
        }
      }
      const ev = this.frames[this.index].event;
      if (ev && onEvent) onEvent(ev, this.index);
    }
    return this.frames[this.index].pose;
  }
}

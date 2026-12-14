/* ==========================================================================
   NYNM // CINEMATIC BLACK LIQUID INK ESC TRANSITION (Pure WebGL GLSL)
   Organic viscous spreading, branching tendrils, surface-tension metaball
   droplets, pure #000000 ink, zero glow/smoke/magic, seamlessly reversible.
   ========================================================================== */

const VERT_SRC = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const FRAG_SRC = `
  precision highp float;
  varying vec2 vUv;

  uniform vec2 uRes;
  uniform float uProgress;   // 0.0 (cleared) -> 1.0 (fully covered in #000000)
  uniform float uTime;
  uniform float uSeed;
  uniform vec2 uOrigin;      // Ink source near center
  uniform float uDir;        // +1.0 opening splash, -1.0 closing retraction

  // Hash & 2D Gradient/Value Noise for organic viscous fluid warping
  vec2 hash2(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return -1.0 + 2.0 * fract(sin(p + uSeed * 19.37) * 43758.5453123);
  }

  float hash1(float n) {
    return fract(sin(n + uSeed * 71.13) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = dot(hash2(i + vec2(0.0, 0.0)), f - vec2(0.0, 0.0));
    float b = dot(hash2(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
    float c = dot(hash2(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
    float d = dot(hash2(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 0.5 + 0.5;
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 5; i++) {
      v += amp * noise(p);
      p = rot * p * 2.07 + vec2(13.1, 7.7);
      amp *= 0.5;
    }
    return v;
  }

  // Smooth minimum (metaball liquid surface tension merging!)
  float smin(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
  }

  // Distance to a tapered curved liquid segment (tendril / stream)
  float sdCapsuleTaper(vec2 p, vec2 a, vec2 b, float rA, float rB) {
    vec2 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba) / max(0.0001, dot(ba, ba)), 0.0, 1.0);
    return length(pa - ba * h) - mix(rA, rB, h);
  }

  void main() {
    if (uProgress <= 0.0005) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
      return;
    }
    if (uProgress >= 0.999) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
      return;
    }

    // Aspect-corrected coordinates centered at ink source
    float aspect = uRes.x / max(1.0, uRes.y);
    vec2 p = (vUv - uOrigin) * vec2(aspect, 1.0);
    float maxCorner = length(vec2(aspect * 0.62, 0.62)) + 0.35;

    // Aggressive, slightly snappy liquid expansion curve
    float prog = uProgress;
    float spread = pow(prog, 0.86);

    // 2-stage Domain Warping creates authentic viscous ink fingering & ragged edges
    vec2 flowDir = normalize(p + vec2(0.0001));
    vec2 warp1 = vec2(
      fbm(p * 3.1 + vec2(2.4, 1.1) - flowDir * spread * 0.85),
      fbm(p * 3.1 + vec2(8.3, 5.7) - flowDir * spread * 0.85)
    ) - 0.5;
    vec2 warp2 = vec2(
      fbm(p * 6.4 + warp1 * 2.2),
      fbm(p * 6.4 + warp1 * 2.2 + vec2(4.2, 9.1))
    ) - 0.5;

    // Slightly tighter, stringier pull during retraction (uDir < 0)
    float warpStrength = mix(0.24, 0.12, smoothstep(0.65, 1.0, prog));
    vec2 q = p + warp1 * warpStrength + warp2 * (warpStrength * 0.52);

    float dist = length(q);
    float ang = atan(q.y, q.x);

    // Irregular organic lobe perturbation (breaks any circular look!)
    float lobe = (fbm(vec2(cos(ang) * 2.6 + 3.1, sin(ang) * 2.6 + 1.9)) - 0.5) * 0.42;
    float fineEdge = (fbm(q * 11.5) - 0.5) * 0.11;

    // Base expanding viscous pool (starts as sudden small blot, swells to flood corners)
    float baseR = mix(0.035, maxCorner * 1.16, pow(prog, 1.08));
    float d = dist - (baseR + lobe * (0.28 + spread * 0.55) * (1.0 - smoothstep(0.75, 1.0, prog)) + fineEdge * (1.0 - smoothstep(0.82, 1.0, prog)));

    // 13 Irregular Branching Ink Tendrils shooting outward & retracting back into source!
    float tendrilMask = sin(clamp(prog * 1.18, 0.0, 1.0) * 3.14159);
    for (int i = 0; i < 13; i++) {
      float fi = float(i);
      float a0 = (fi / 13.0) * 6.2831853 + (hash1(fi * 3.1) - 0.5) * 0.42;
      float spd = 0.72 + hash1(fi * 7.3) * 0.68;
      float delay = hash1(fi * 11.7) * 0.14;
      float tp = clamp((prog - delay) / (1.0 - delay), 0.0, 1.0);
      float len = pow(tp, 0.72) * maxCorner * 0.92 * spd;

      // Slight organic bend mid-tendril
      float bend = (hash1(fi * 17.9) - 0.5) * 0.55;
      vec2 dir1 = vec2(cos(a0), sin(a0));
      vec2 dir2 = vec2(cos(a0 + bend), sin(a0 + bend));

      vec2 midPt = dir1 * (len * 0.52);
      vec2 tipPt = midPt + dir2 * (len * 0.48);

      float thickRoot = (0.042 + hash1(fi * 5.2) * 0.048) * (0.45 + spread * 0.9);
      float thickTip  = (0.008 + hash1(fi * 9.4) * 0.016) * (0.35 + spread * 0.75);

      float seg1 = sdCapsuleTaper(q, vec2(0.0), midPt, thickRoot, thickRoot * 0.55);
      float seg2 = sdCapsuleTaper(q, midPt, tipPt, thickRoot * 0.55, thickTip);
      float tend = min(seg1, seg2);

      // Sub-branch off alternating tendrils for authentic spilled-ink branching!
      if (mod(fi, 2.0) < 0.5 && len > 0.14) {
        float bAng = a0 + (hash1(fi * 23.1) > 0.5 ? 0.52 : -0.52);
        vec2 bTip = midPt + vec2(cos(bAng), sin(bAng)) * (len * 0.34);
        tend = smin(tend, sdCapsuleTaper(q, midPt, bTip, thickRoot * 0.36, thickTip * 0.75), 0.032);
      }

      d = smin(d, tend, 0.055 + tendrilMask * 0.035);
    }

    // 20 Detached Viscous Ink Droplets (Splash out ahead, then merge back via surface tension!)
    for (int j = 0; j < 20; j++) {
      float fj = float(j);
      float da = hash1(fj * 13.7 + 4.0) * 6.2831853;
      float reach = 0.32 + hash1(fj * 19.1) * (maxCorner * 0.88);
      float dDelay = hash1(fj * 29.3) * 0.16;
      float dp = clamp((prog - dDelay) / (1.0 - dDelay), 0.0, 1.0);

      // Ballistic outward burst on opening, smooth suction back into center on closing
      float travel = (uDir > 0.0) ? (1.0 - pow(1.0 - dp, 2.3)) : pow(dp, 1.35);
      vec2 dPos = vec2(cos(da), sin(da)) * (reach * travel);
      float dRad = (0.012 + hash1(fj * 31.7) * 0.034) * smoothstep(0.0, 0.14, dp);

      // Slightly elongated along radial splash vector
      vec2 rel = q - dPos;
      vec2 rDir = vec2(cos(da), sin(da));
      float along = dot(rel, rDir);
      vec2 perp = rel - rDir * along;
      float stretch = 1.0 + 0.55 * sin(dp * 3.14159);
      float dropD = length(perp + rDir * (along / stretch)) - dRad;

      // Metaball surface tension merges droplets cleanly into streams & pool!
      d = smin(d, dropD, 0.034);
    }

    // Force crisp 100% screen flood at top of progress
    d -= smoothstep(0.84, 0.995, prog) * 0.42;

    // Razor-crisp, anti-aliased pure #000000 liquid edge (ZERO glow, ZERO grey haze!)
    float px = 1.6 / min(uRes.x, uRes.y);
    float alpha = 1.0 - smoothstep(-px, px, d);

    gl_FragColor = vec4(0.0, 0.0, 0.0, alpha);
  }
`;

export class InkMenuTransition {
  constructor(menuEl, onStateChange = () => {}) {
    this.menuEl = menuEl;
    this.onStateChange = onStateChange;
    this.state = 'closed'; // 'closed' | 'opening' | 'open' | 'closing'
    this.progress = 0;     // 0 -> 1
    this.dir = 1;
    this.seed = Math.random() * 100;
    this.origin = [0.5, 0.5];
    this.openDur = 0.48;   // Aggressive rapid liquid spill (~480ms)
    this.closeDur = 0.50;  // Smooth viscous retraction back into source (~500ms)
    this.lastT = performance.now();
    this.rafId = null;

    this.canvas = document.createElement('canvas');
    this.canvas.id = 'inkTransitionCanvas';
    this.canvas.className = 'ink-transition-canvas';
    document.body.appendChild(this.canvas);

    this.gl = this.canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
    this._initGL();
    this._resize();
    window.addEventListener('resize', () => this._resize());
  }

  _compile(type, src) {
    const gl = this.gl;
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('Ink Shader Error:', gl.getShaderInfoLog(sh));
    }
    return sh;
  }

  _initGL() {
    const gl = this.gl;
    if (!gl) return;
    const prog = gl.createProgram();
    gl.attachShader(prog, this._compile(gl.VERTEX_SHADER, VERT_SRC));
    gl.attachShader(prog, this._compile(gl.FRAGMENT_SHADER, FRAG_SRC));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    this.prog = prog;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    this.uRes = gl.getUniformLocation(prog, 'uRes');
    this.uProgress = gl.getUniformLocation(prog, 'uProgress');
    this.uTime = gl.getUniformLocation(prog, 'uTime');
    this.uSeed = gl.getUniformLocation(prog, 'uSeed');
    this.uOrigin = gl.getUniformLocation(prog, 'uOrigin');
    this.uDir = gl.getUniformLocation(prog, 'uDir');

    gl.clearColor(0, 0, 0, 0);
  }

  _resize() {
    // 1x native CSS pixel resolution keeps shader razor-crisp & locked at 120 FPS!
    const w = Math.max(1, Math.floor(window.innerWidth));
    const h = Math.max(1, Math.floor(window.innerHeight));
    this.canvas.width = w;
    this.canvas.height = h;
    if (this.gl) this.gl.viewport(0, 0, w, h);
    if (this.progress > 0) this._draw();
  }

  open() {
    if (this.state === 'open' || this.state === 'opening') return;
    if (this.progress <= 0.01) {
      // Unpredictable organic splash pattern & slightly off-center origin each time!
      this.seed = Math.random() * 250;
      this.origin = [0.5 + (Math.random() - 0.5) * 0.08, 0.5 + (Math.random() - 0.5) * 0.08];
    }
    this.dir = 1;
    this.state = 'opening';
    this.canvas.classList.add('is-active');
    this.onStateChange('opening');
    this._startLoop();
  }

  close() {
    if (this.state === 'closed' || this.state === 'closing') return;
    this.dir = -1;
    this.state = 'closing';
    // Immediately tuck menu underneath the solid ink before ink retracts!
    this.menuEl.classList.remove('is-emerged');
    this.onStateChange('closing');
    this._startLoop();
  }

  toggle() {
    if (this.state === 'closed' || this.state === 'closing') this.open();
    else this.close();
  }

  forceCloseImmediate() {
    this.state = 'closed';
    this.progress = 0;
    this.menuEl.classList.remove('is-emerged');
    this.menuEl.hidden = true;
    this.canvas.classList.remove('is-active');
    if (this.gl) this.gl.clear(this.gl.COLOR_BUFFER_BIT);
    if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = null; }
  }

  _startLoop() {
    if (this.rafId) return;
    this.lastT = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.12, (now - this.lastT) / 1000);
      this.lastT = now;

      if (this.state === 'opening') {
        this.progress = Math.min(1, this.progress + dt / this.openDur);
        this._draw(now * 0.001);
        if (this.progress >= 1) {
          this.state = 'open';
          this.menuEl.hidden = false;
          // Force layout reflow so the menu emerges crisply from underneath the ink
          void this.menuEl.offsetWidth;
          this.menuEl.classList.add('is-emerged');
          this.onStateChange('open');
          this.rafId = null;
          return;
        }
      } else if (this.state === 'closing') {
        // Brief pause (~170ms) so the horror comic menu dissolves organically back into solid #000000 ink before liquid retracts!
        if (!this.menuEl.hidden && this.progress > 0.90) {
          this.progress = Math.max(0.89, this.progress - dt * 0.58);
          if (this.progress <= 0.90) this.menuEl.hidden = true;
        } else {
          this.menuEl.hidden = true;
          this.progress = Math.max(0, this.progress - dt / this.closeDur);
        }
        this._draw(now * 0.001);
        if (this.progress <= 0) {
          this.state = 'closed';
          this.canvas.classList.remove('is-active');
          this.gl?.clear(this.gl.COLOR_BUFFER_BIT);
          this.onStateChange('closed');
          this.rafId = null;
          return;
        }
      } else {
        this.rafId = null;
        return;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _draw(t = 0) {
    const gl = this.gl;
    if (!gl || !this.prog) return;
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.prog);
    gl.uniform2f(this.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.uProgress, this.progress);
    gl.uniform1f(this.uTime, t);
    gl.uniform1f(this.uSeed, this.seed);
    gl.uniform2f(this.uOrigin, this.origin[0], this.origin[1]);
    gl.uniform1f(this.uDir, this.dir);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

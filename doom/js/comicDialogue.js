/* ==========================================================================
   NYNM // 1993 DOS LOVECRAFTIAN HORROR COMIC DIALOGUE INK ENGINE
   Matches ComicEscMenu 1:1 (DOOM 1993 x Forgive Me Father Monochrome Ink):
   - Low-res 320x188 nearest-neighbor pixel ink comic panel
   - Hand-torn ragged comic gutter, 4x4 Bayer dithering, dense cross-hatching
   - Organic pitch-black ink splatters, animated slow-falling ink tendrils
   - Per-speaker hand-inked 48x48 pixel engraving portrait (Gregor / Wojak / Sisyphus / Pepe)
   - Organic black ink pulse & pixel skull pointer beneath [SPACE] action
   - Runs strictly on unscaled time while 3D world is frozen (zero idle RAF!)
   ========================================================================== */

const W = 320;
const H = 188;
const PW = 48;
const PH = 48;

const PAL = {
  black:   [0, 0, 0],
  soot:    [14, 13, 12],
  dark:    [30, 29, 26],
  midDark: [58, 56, 51],
  mid:     [96, 92, 84],
  ash:     [140, 135, 125],
  paper:   [186, 181, 168],
  dirty:   [222, 217, 203],
  bright:  [239, 235, 222],
  emerald: [52, 224, 114],
  crimson: [236, 42, 36]
};

const BAYER4 = [
  [ 0,  8,  2, 10],
  [12,  4, 14,  6],
  [ 3, 11,  1,  9],
  [15,  7, 13,  5]
];

const SKULL_BMP = [
  '....11111....',
  '..111111111..',
  '.11111111111.',
  '.11100100111.',
  '1110001000111',
  '1110001000111',
  '1111010101111',
  '.11111011111.',
  '..111111111..',
  '..101010101..',
  '...1010101...',
  '....11111....',
  '.............'
];

function hash2(x, y, s = 0) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function vnoise(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s);
  const b = hash2(xi + 1, yi, s);
  const c = hash2(xi, yi + 1, s);
  const d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x, y, s = 0) {
  return (
    vnoise(x, y, s) * 0.56 +
    vnoise(x * 2.07 + 11.3, y * 2.07 + 6.7, s + 13) * 0.29 +
    vnoise(x * 4.19 + 23.1, y * 4.19 + 17.9, s + 29) * 0.15
  );
}

function putPx(buf, w, h, x, y, rgb, a = 255) {
  x |= 0; y |= 0;
  if (x < 0 || x >= w || y < 0 || y >= h) return;
  const i = (y * w + x) << 2;
  buf[i] = rgb[0];
  buf[i + 1] = rgb[1];
  buf[i + 2] = rgb[2];
  buf[i + 3] = a;
}

function drawInkLine(buf, w, h, x0, y0, x1, y1, rgb, seed = 1, jitter = 0.35, skipProb = 0.08, thick = 1) {
  const dx = x1 - x0, dy = y1 - y0;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (hash2(i * 7 + (x0 | 0), seed * 13 + (y0 | 0), 3) < skipProb) continue;
    const jx = (hash2(i, seed, 5) - 0.5) * jitter * 2;
    const jy = (hash2(i, seed, 9) - 0.5) * jitter * 2;
    const px = Math.round(x0 + dx * t + jx);
    const py = Math.round(y0 + dy * t + jy);
    putPx(buf, w, h, px, py, rgb);
    if (thick > 1) {
      putPx(buf, w, h, px + 1, py, rgb);
      if (thick > 2) putPx(buf, w, h, px, py + 1, rgb);
    }
  }
}

function drawInkBlot(buf, w, h, cx, cy, rx, ry, rgb, seed = 1, roughness = 0.48) {
  const x0 = Math.max(0, Math.floor(cx - rx * 1.65));
  const x1 = Math.min(w - 1, Math.ceil(cx + rx * 1.65));
  const y0 = Math.max(0, Math.floor(cy - ry * 1.65));
  const y1 = Math.min(h - 1, Math.ceil(cy + ry * 1.65));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const nx = (x - cx) / Math.max(1, rx);
      const ny = (y - cy) / Math.max(1, ry);
      const n = fbm(x * 0.16 + seed * 2.7, y * 0.16 + seed * 1.3, seed) - 0.5;
      if (Math.hypot(nx, ny) + n * roughness * 2.1 < 1.0) {
        putPx(buf, w, h, x, y, rgb);
      }
    }
  }
}

export class ComicDialogueRenderer {
  constructor(bgCanvas, portraitCanvas) {
    this.bgCanvas = bgCanvas;
    this.portraitCanvas = portraitCanvas;
    if (!this.bgCanvas) return;

    this.bgCanvas.width = W;
    this.bgCanvas.height = H;
    this.ctx = this.bgCanvas.getContext('2d', { alpha: true });
    this.ctx.imageSmoothingEnabled = false;
    this.frameImg = this.ctx.createImageData(W, H);
    this.baseBuf = new Uint8ClampedArray(W * H * 4);

    if (this.portraitCanvas) {
      this.portraitCanvas.width = PW;
      this.portraitCanvas.height = PH;
      this.pCtx = this.portraitCanvas.getContext('2d', { alpha: false });
      this.pCtx.imageSmoothingEnabled = false;
      this.pImg = this.pCtx.createImageData(PW, PH);
    }

    this.active = false;
    this.rafId = null;
    this.time = 0;
    this.lastT = performance.now();
    this.pulse = 0;
    this.speakerKey = 'gregor';
    this.isThought = false;

    this.drips = Array.from({ length: 18 }, (_, i) => ({
      x: 16 + Math.floor(hash2(i, 41, 7) * (W - 32)),
      y0: H - 20 + Math.floor(hash2(i, 17, 3) * 7),
      maxLen: 6 + Math.floor(hash2(i, 67, 2) * 14),
      speed: 2.0 + hash2(i, 89, 5) * 3.8,
      phase: hash2(i, 29, 9) * 16
    }));

    this.topDrips = Array.from({ length: 10 }, (_, i) => ({
      x: 24 + Math.floor(hash2(i, 103, 2) * (W - 48)),
      y0: 11 + Math.floor(hash2(i, 59, 6) * 4),
      maxLen: 4 + Math.floor(hash2(i, 73, 4) * 11),
      speed: 1.4 + hash2(i, 31, 8) * 2.5,
      phase: hash2(i, 47, 1) * 14
    }));

    this._bakeComicPanel();
  }

  _bakeComicPanel() {
    const buf = this.baseBuf;
    buf.fill(0); // Transparent outside torn ink edge!

    // 1. Irregular organic black ink silhouette outer frame (ragged hand-inked comic box!)
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const edgeN = (fbm(x * 0.085, y * 0.085, 19) - 0.5) * 9.5;
        const innerN = (fbm(x * 0.13 + 7.2, y * 0.13 + 3.1, 43) - 0.5) * 5.2;
        const dL = x - 11 + edgeN;
        const dR = (W - 12) - x + edgeN;
        const dT = y - 10 + edgeN;
        const dB = (H - 18) - y + edgeN;
        const minD = Math.min(dL, dR, dT, dB);

        if (minD < 0) continue; // Outside torn ink silhouette -> transparent

        // Thick irregular pitch-black ink bleeding gutter
        if (minD < 4.8) {
          putPx(buf, W, H, x, y, PAL.black, 255);
          continue;
        }
        // Scratchy dirty-white inner comic panel outline (breaks organically like dipped pen!)
        if (minD < 6.4) {
          const skip = hash2(x, y, 71) < 0.16;
          putPx(buf, W, H, x, y, skip ? PAL.mid : PAL.dirty, 255);
          continue;
        }

        // Deep soot interior with subtle vintage comic grain, vignette & cross-hatching
        const gx = (x / W) * 2 - 1;
        const gy = (y / H) * 2 - 1;
        const vig = Math.min(1, Math.hypot(gx * 0.92, gy * 1.05));
        const bayer = BAYER4[y & 3][x & 3] / 16.0;
        const grain = fbm(x * 0.11, y * 0.11, 5) * 0.65 + hash2(x, y, 11) * 0.35;
        const shade = (1.0 - vig * 0.72) * 0.24 + grain * 0.14 + innerN * 0.015;

        let col = PAL.soot;
        if (shade < 0.13 + bayer * 0.07) col = PAL.black;
        else if (shade > 0.27 + bayer * 0.09) col = PAL.dark;

        // Dense hand-drawn diagonal cross-hatching creeping in from all 4 corners!
        if (vig > 0.66) {
          const h1 = ((x + y) % 4) === 0;
          const h2 = ((x - y + 512) % 5) === 0 && vig > 0.80;
          if ((h1 || h2) && hash2(x, y, 37) > 0.22) {
            col = (vig > 0.84) ? PAL.black : PAL.midDark;
          }
        }
        putPx(buf, W, H, x, y, col, 252);
      }
    }

    // 2. Irregular organic black ink splatters hugging corners & gutter edges
    const cornerBlots = [
      [18, 16, 13, 8, 11], [W - 22, 16, 14, 9, 23],
      [22, H - 22, 15, 9, 31], [W - 24, H - 22, 18, 10, 47],
      [96, 12, 16, 5, 53], [218, 13, 18, 5, 61],
      [112, H - 19, 20, 6, 73], [244, H - 19, 22, 7, 83]
    ];
    cornerBlots.forEach(([cx, cy, rx, ry, s]) => drawInkBlot(buf, W, H, cx, cy, rx, ry, PAL.black, s, 0.55));

    // 3. Hand-scratched inner comic header rule & distressed paper ticks
    drawInkLine(buf, W, H, 22, 48, W - 22, 48, PAL.mid, 14, 0.45, 0.12, 1);
    drawInkLine(buf, W, H, 24, 49, W - 28, 49, PAL.black, 22, 0.35, 0.05, 1);
    drawInkLine(buf, W, H, 22, H - 46, W - 22, H - 46, PAL.midDark, 38, 0.5, 0.18, 1);

    // 4. Scattered tiny ink flecks & scratch marks outside the gutter
    for (let i = 0; i < 42; i++) {
      const fx = Math.floor(hash2(i, 12, 8) * W);
      const fy = Math.floor(hash2(i, 34, 6) * H);
      const onEdge = fx < 18 || fx > W - 18 || fy < 16 || fy > H - 22;
      if (onEdge) {
        const r = 1 + (i % 3);
        drawInkBlot(buf, W, H, fx, fy, r, r, PAL.black, 100 + i, 0.35);
      }
    }
  }

  _drawPortrait(speakerKey, isThought, t) {
    if (!this.pCtx) return;
    const buf = this.pImg.data;
    // Background: cross-hatched dark comic panel box
    for (let y = 0; y < PH; y++) {
      for (let x = 0; x < PW; x++) {
        const border = x <= 1 || x >= PW - 2 || y <= 1 || y >= PH - 2;
        if (border) {
          putPx(buf, PW, PH, x, y, hash2(x, y, 9) < 0.12 ? PAL.mid : PAL.dirty);
          continue;
        }
        const inner = x === 2 || x === PW - 3 || y === 2 || y === PH - 3;
        if (inner) { putPx(buf, PW, PH, x, y, PAL.black); continue; }
        const bayer = BAYER4[y & 3][x & 3] / 16.0;
        const hatch = ((x + y) % 5 === 0) && hash2(x, y, 17) > 0.35;
        const col = hatch ? PAL.dark : (bayer > 0.55 ? PAL.soot : PAL.black);
        putPx(buf, PW, PH, x, y, col);
      }
    }

    const pulse = Math.sin(t * 4.5) * 0.5 + 0.5;
    if (speakerKey === 'gregor') {
      // Etched Giant Bed Bug on iron bedframe bars!
      drawInkLine(buf, PW, PH, 7, 36, 40, 36, PAL.paper, 3, 0.3, 0.05, 2);
      drawInkLine(buf, PW, PH, 9, 26, 9, 42, PAL.ash, 5, 0.2, 0.05, 2);
      drawInkLine(buf, PW, PH, 38, 28, 38, 42, PAL.ash, 7, 0.2, 0.05, 2);
      // Armored beetle oval body
      drawInkBlot(buf, PW, PH, 24, 29, 10, 6, PAL.dirty, 11, 0.22);
      drawInkBlot(buf, PW, PH, 24, 29, 8, 4.5, PAL.dark, 15, 0.18);
      drawInkLine(buf, PW, PH, 16, 29, 32, 29, PAL.dirty, 21, 0.2, 0.08, 1);
      drawInkLine(buf, PW, PH, 21, 25, 21, 33, PAL.dirty, 22, 0.2, 0.08, 1);
      drawInkLine(buf, PW, PH, 27, 25, 27, 33, PAL.dirty, 23, 0.2, 0.08, 1);
      // 6 twitching insect legs reaching upward!
      const tw = Math.round(Math.sin(t * 6.5) * 1.5);
      [[17, 24, 12, 13 + tw], [21, 23, 18, 11 - tw], [25, 23, 24, 12 + tw],
       [29, 23, 30, 11 - tw], [32, 25, 36, 14 + tw], [15, 26, 11, 18 - tw]].forEach(([x0, y0, x1, y1], idx) => {
        drawInkLine(buf, PW, PH, x0, y0, x1, y1, PAL.bright, 30 + idx, 0.25, 0.04, 1);
      });
      // Tiny glowing pale antennae
      drawInkLine(buf, PW, PH, 13, 30, 8, 24, PAL.paper, 41, 0.3, 0.05, 1);
    } else if (speakerKey === 'sisyphus') {
      // Heavy cracked rune boulder + hunched figure
      drawInkBlot(buf, PW, PH, 30, 21, 12, 12, PAL.paper, 51, 0.26);
      drawInkBlot(buf, PW, PH, 28, 23, 9, 9, PAL.midDark, 55, 0.22);
      drawInkLine(buf, PW, PH, 24, 16, 33, 25, PAL.black, 59, 0.4, 0.05, 1);
      drawInkLine(buf, PW, PH, 33, 15, 27, 22, PAL.bright, 61, 0.3, 0.05, 1);
      // Hunched athlete pushing boulder
      drawInkBlot(buf, PW, PH, 13, 25, 3.5, 3.5, PAL.dirty, 63, 0.15);
      drawInkLine(buf, PW, PH, 12, 29, 17, 39, PAL.dirty, 65, 0.3, 0.04, 2);
      drawInkLine(buf, PW, PH, 14, 29, 22, 24, PAL.bright, 67, 0.25, 0.04, 2);
      drawInkLine(buf, PW, PH, 12, 34, 8, 42, PAL.ash, 69, 0.25, 0.04, 2);
      drawInkLine(buf, PW, PH, 6, 42, 42, 38, PAL.mid, 71, 0.3, 0.05, 1);
    } else if (speakerKey === 'pepe') {
      // Master Pepe silhouette + emerald aura crest
      drawInkBlot(buf, PW, PH, 24, 22, 11, 8, PAL.emerald, 77, 0.2);
      drawInkBlot(buf, PW, PH, 24, 23, 9.5, 6.5, PAL.dark, 79, 0.16);
      // Heavy lidded eyes
      drawInkBlot(buf, PW, PH, 19, 17, 3.6, 2.6, PAL.bright, 81, 0.1);
      drawInkBlot(buf, PW, PH, 29, 17, 3.6, 2.6, PAL.bright, 83, 0.1);
      putPx(buf, PW, PH, 19, 17, PAL.black); putPx(buf, PW, PH, 20, 17, PAL.black);
      putPx(buf, PW, PH, 29, 17, PAL.black); putPx(buf, PW, PH, 30, 17, PAL.black);
      drawInkLine(buf, PW, PH, 16, 25, 32, 25, PAL.bright, 85, 0.25, 0.02, 2);
      // Hooded robe shoulders
      drawInkBlot(buf, PW, PH, 24, 38, 14, 7, PAL.midDark, 87, 0.22);
    } else if (speakerKey === 'dark_wojak') {
      // DARK WOJAK: Pitch-black shadow hood + glowing crimson eyes + red-heart greatsword in chest!
      drawInkBlot(buf, PW, PH, 24, 38, 14, 8, PAL.black, 111, 0.24);
      drawInkLine(buf, PW, PH, 10, 42, 15, 30, PAL.crimson, 112, 0.3, 0.05, 2);
      drawInkLine(buf, PW, PH, 38, 42, 33, 30, PAL.crimson, 113, 0.3, 0.05, 2);
      drawInkBlot(buf, PW, PH, 24, 20, 8.5, 10, PAL.dark, 114, 0.15);
      drawInkLine(buf, PW, PH, 18, 19, 22, 19, PAL.crimson, 115, 0.1, 0, 2);
      drawInkLine(buf, PW, PH, 26, 19, 30, 19, PAL.crimson, 116, 0.1, 0, 2);
      // Red-Heart Greatsword hilt jutting from chest!
      drawInkLine(buf, PW, PH, 24, 29, 24, 44, PAL.crimson, 117, 0.1, 0, 2);
      drawInkLine(buf, PW, PH, 18, 35, 30, 35, PAL.bright, 118, 0.1, 0, 1);
    } else {
      // WOJAK: Hooded monochrome comic head + emerald 4chan Heart inside chest!
      drawInkBlot(buf, PW, PH, 24, 38, 14, 8, PAL.dark, 91, 0.2);
      drawInkLine(buf, PW, PH, 10, 42, 15, 31, PAL.paper, 92, 0.3, 0.04, 2);
      drawInkLine(buf, PW, PH, 38, 42, 33, 31, PAL.paper, 93, 0.3, 0.04, 2);
      // Pale Wojak head
      drawInkBlot(buf, PW, PH, 24, 20, 8.5, 10, PAL.dirty, 95, 0.12);
      drawInkLine(buf, PW, PH, 19, 14, 29, 14, PAL.mid, 96, 0.2, 0.05, 1);
      // Determined dark eyes & grim mouth
      drawInkLine(buf, PW, PH, 19, 19, 22, 19, PAL.black, 97, 0.1, 0, 2);
      drawInkLine(buf, PW, PH, 26, 19, 29, 19, PAL.black, 98, 0.1, 0, 2);
      drawInkLine(buf, PW, PH, 21, 25, 27, 25, PAL.black, 99, 0.15, 0, 1);
      // Glowing emerald 4chan Heart in Wojak's chest (brighter during inner thought!)
      const hr = isThought ? (3.2 + pulse * 1.4) : 2.2;
      drawInkBlot(buf, PW, PH, 24, 37, hr, hr, PAL.emerald, 101, 0.18);
      if (isThought) {
        drawInkLine(buf, PW, PH, 24, 31, 24, 43, PAL.emerald, 102, 0.2, 0.1, 1);
        drawInkLine(buf, PW, PH, 18, 37, 30, 37, PAL.emerald, 103, 0.2, 0.1, 1);
      }
    }

    this.pCtx.putImageData(this.pImg, 0, 0);
  }

  open(speakerText = '', isThought = false) {
    if (!this.bgCanvas) return;
    this.setSpeaker(speakerText, isThought);
    this.active = true;
    this.pulse = 1.0;
    this.lastT = performance.now();
    if (!this.rafId) this._loop();
  }

  setSpeaker(speakerText = '', isThought = false) {
    const up = String(speakerText).toUpperCase();
    if (up.includes('DARK WOJAK')) this.speakerKey = 'dark_wojak';
    else if (up.includes('SISYPHUS')) this.speakerKey = 'sisyphus';
    else if (up.includes('PEPE')) this.speakerKey = 'pepe';
    else if (up.includes('WOJAK')) this.speakerKey = 'wojak';
    else this.speakerKey = 'gregor';
    this.isThought = !!isThought;
    this.pulse = 1.0;
    this._drawPortrait(this.speakerKey, this.isThought, this.time);
  }

  close() {
    this.active = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  _loop() {
    if (!this.active) { this.rafId = null; return; }
    this.rafId = requestAnimationFrame(() => this._loop());
    const now = performance.now();
    const dt = Math.min(0.06, Math.max(0.001, (now - this.lastT) / 1000));
    this.lastT = now;
    this.time += dt;
    this.pulse = Math.max(0, this.pulse - dt * 2.8);
    this._renderFrame();
  }

  _renderFrame() {
    const out = this.frameImg.data;
    out.set(this.baseBuf);

    // 1. Animated liquid black ink drips hanging down from bottom & top comic gutters!
    for (const d of this.drips) {
      const cyc = (this.time * d.speed + d.phase) % 24;
      const len = Math.min(d.maxLen, cyc < 14 ? (cyc / 14) * d.maxLen : d.maxLen * (1 - (cyc - 14) / 10));
      for (let i = 0; i < len; i++) {
        const y = d.y0 + i;
        if (y >= H) break;
        putPx(out, W, H, d.x, y, PAL.black, 255);
        if (i < len * 0.45 || i > len - 2) putPx(out, W, H, d.x + 1, y, PAL.black, 255);
      }
      if (len > 3) putPx(out, W, H, d.x, d.y0 + Math.floor(len), PAL.midDark, 240);
    }

    for (const d of this.topDrips) {
      const cyc = (this.time * d.speed + d.phase) % 20;
      const len = Math.min(d.maxLen, cyc < 12 ? (cyc / 12) * d.maxLen : d.maxLen * (1 - (cyc - 12) / 8));
      for (let i = 0; i < len; i++) {
        putPx(out, W, H, d.x, d.y0 + i, PAL.black, 255);
      }
    }

    // 2. Organic black ink stain pulsing beneath the bottom-right [SPACE] prompt!
    const stainCX = W - 70;
    const stainCY = H - 31;
    const swell = 1.0 + Math.sin(this.time * 3.4) * 0.06 + this.pulse * 0.24;
    const rx = 46 * swell, ry = 11.5 * swell;
    const x0 = Math.max(8, Math.floor(stainCX - rx * 1.35));
    const x1 = Math.min(W - 8, Math.ceil(stainCX + rx * 1.35));
    const y0 = Math.max(8, Math.floor(stainCY - ry * 1.55));
    const y1 = Math.min(H - 6, Math.ceil(stainCY + ry * 1.55));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const nx = (x - stainCX) / rx;
        const ny = (y - stainCY) / ry;
        const n = fbm(x * 0.14 + this.time * 0.35, y * 0.14, 91) - 0.5;
        const d = Math.hypot(nx, ny) + n * 0.58;
        if (d < 0.92) putPx(out, W, H, x, y, PAL.black, 255);
        else if (d < 1.04) putPx(out, W, H, x, y, PAL.dirty, 245);
      }
    }

    // 3. Iconic 1993 DOOM pixel skull pointer next to the [SPACE] prompt!
    const skX = W - 124 + Math.round(Math.sin(this.time * 5.0) * 1.4);
    const skY = H - 37;
    for (let sy = 0; sy < SKULL_BMP.length; sy++) {
      const row = SKULL_BMP[sy];
      for (let sx = 0; sx < row.length; sx++) {
        if (row[sx] === '1') {
          putPx(out, W, H, skX + sx, skY + sy, PAL.bright, 255);
        }
      }
    }

    // 4. Subtle emerald ink edge shimmer when Wojak is in Inner Thought mode!
    if (this.isThought) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 4.5);
      if (pulse > 0.3) {
        drawInkLine(out, W, H, 16, 48, W - 16, 48, PAL.emerald, 14, 0.35, 0.45, 1);
      }
    }

    this.ctx.putImageData(this.frameImg, 0, 0);

    // Refresh portrait animation at ~10Hz
    if (((this.time * 10) | 0) !== (((this.time - 0.02) * 10) | 0)) {
      this._drawPortrait(this.speakerKey, this.isThought, this.time);
    }
  }
}

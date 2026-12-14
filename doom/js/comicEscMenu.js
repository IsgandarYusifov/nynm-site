/* ==========================================================================
   NYNM // 1993 DOS LOVECRAFTIAN HORROR COMIC ESC MENU (384x216 Pixel Ink Engine)
   DOOM (1993) x Forgive Me Father x Dark Monochromatic Hand-Drawn Ink Comic
   - Extremely low-resolution 384x216 pixel buffer (nearest-neighbor pixelated)
   - Strict monochrome palette: absolute black, dirty white, faded grayscale
   - Hand-drawn cross-hatched horror comic panel illustration + abyssal observer
   - Real-time organic black ink stain spreading beneath active selection
   - Irregular branching tendrils, splashes, continuous ink drips
   - Slow organic noise-dissolve of previous selection back into the comic panel
   - Seamless ink-bleed reveal/hide with existing WebGL InkMenuTransition
   ========================================================================== */

const W = 384;
const H = 216;

// Strict monochrome horror comic palette (ZERO saturated color!)
const PAL = {
  black:   [0, 0, 0],
  soot:    [16, 15, 14],
  dark:    [34, 33, 30],
  midDark: [62, 60, 55],
  mid:     [98, 95, 87],
  ash:     [142, 138, 128],
  paper:   [184, 179, 166],
  dirty:   [222, 217, 203],
  bright:  [239, 235, 222]
};

// 4x4 Bayer ordered dithering matrix (classic 1990s DOS halftone shading)
const BAYER4 = [
  [ 0,  8,  2, 10],
  [12,  4, 14,  6],
  [ 3, 11,  1,  9],
  [15,  7, 13,  5]
];

// Compact 5x7 rough gothic-DOS pixel font (hand-distressed during draw)
const FONT_5X7 = {
  'A': ['01110','10001','10001','11111','10001','10001','10001'],
  'B': ['11110','10001','10001','11110','10001','10001','11110'],
  'C': ['01111','10000','10000','10000','10000','10000','01111'],
  'D': ['11110','10001','10001','10001','10001','10001','11110'],
  'E': ['11111','10000','10000','11110','10000','10000','11111'],
  'F': ['11111','10000','10000','11110','10000','10000','10000'],
  'G': ['01111','10000','10000','10111','10001','10001','01110'],
  'H': ['10001','10001','10001','11111','10001','10001','10001'],
  'I': ['11111','00100','00100','00100','00100','00100','11111'],
  'J': ['00111','00010','00010','00010','10010','10010','01100'],
  'K': ['10001','10010','10100','11000','10100','10010','10001'],
  'L': ['10000','10000','10000','10000','10000','10000','11111'],
  'M': ['10001','11011','10101','10101','10001','10001','10001'],
  'N': ['10001','11001','10101','10011','10001','10001','10001'],
  'O': ['01110','10001','10001','10001','10001','10001','01110'],
  'P': ['11110','10001','10001','11110','10000','10000','10000'],
  'Q': ['01110','10001','10001','10001','10101','10010','01101'],
  'R': ['11110','10001','10001','11110','10100','10010','10001'],
  'S': ['01111','10000','10000','01110','00001','00001','11110'],
  'T': ['11111','00100','00100','00100','00100','00100','00100'],
  'U': ['10001','10001','10001','10001','10001','10001','01110'],
  'V': ['10001','10001','10001','10001','01010','01010','00100'],
  'W': ['10001','10001','10001','10101','10101','11011','10001'],
  'X': ['10001','01010','00100','00100','00100','01010','10001'],
  'Y': ['10001','01010','00100','00100','00100','00100','00100'],
  'Z': ['11111','00001','00010','00100','01000','10000','11111'],
  '0': ['01110','10011','10101','10101','11001','10001','01110'],
  '1': ['00100','01100','00100','00100','00100','00100','01110'],
  '2': ['01110','10001','00001','00110','01000','10000','11111'],
  '3': ['11110','00001','00001','01110','00001','00001','11110'],
  '4': ['00010','00110','01010','10010','11111','00010','00010'],
  '5': ['11111','10000','11110','00001','00001','10001','01110'],
  '6': ['01110','10000','11110','10001','10001','10001','01110'],
  '7': ['11111','00001','00010','00100','01000','01000','01000'],
  '8': ['01110','10001','10001','01110','10001','10001','01110'],
  '9': ['01110','10001','10001','01111','00001','00001','01110'],
  '$': ['00100','01111','10100','01110','00101','11110','00100'],
  '/': ['00001','00010','00010','00100','01000','01000','10000'],
  '.': ['00000','00000','00000','00000','00000','01100','01100'],
  ':': ['00000','00100','00100','00000','00100','00100','00000'],
  '-': ['00000','00000','00000','11111','00000','00000','00000'],
  '[': ['01110','01000','01000','01000','01000','01000','01110'],
  ']': ['01110','00010','00010','00010','00010','00010','01110'],
  ' ': ['00000','00000','00000','00000','00000','00000','00000']
};

// Iconic DOOM (1993) x Lovecraftian ink-cracked pixel skull pointer (13x13)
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

// Deterministic fast hash & 2D value noise for organic ink physics & paper grain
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
    vnoise(x, y, s) * 0.54 +
    vnoise(x * 2.08 + 13.7, y * 2.08 + 5.3, s + 11) * 0.30 +
    vnoise(x * 4.21 + 29.1, y * 4.21 + 19.4, s + 27) * 0.16
  );
}

// Helper: clamp + write pixel directly into RGBA ImageData buffer
function putPx(buf, x, y, rgb) {
  x |= 0; y |= 0;
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const i = (y * W + x) << 2;
  buf[i] = rgb[0];
  buf[i + 1] = rgb[1];
  buf[i + 2] = rgb[2];
  buf[i + 3] = 255;
}

// Hand-drawn scratchy ink line (Bresenham with organic ink-skip & jitter)
function drawInkLine(buf, x0, y0, x1, y1, rgb, seed = 1, jitter = 0.35, skipProb = 0.08, thick = 1) {
  const dx = x1 - x0, dy = y1 - y0;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (hash2(i * 7 + (x0 | 0), seed * 13 + (y0 | 0), 3) < skipProb) continue;
    const jx = (hash2(i, seed, 5) - 0.5) * jitter * 2;
    const jy = (hash2(i, seed, 9) - 0.5) * jitter * 2;
    const px = Math.round(x0 + dx * t + jx);
    const py = Math.round(y0 + dy * t + jy);
    putPx(buf, px, py, rgb);
    if (thick > 1) {
      putPx(buf, px + 1, py, rgb);
      if (thick > 2) putPx(buf, px, py + 1, rgb);
    }
  }
}

// Irregular organic ink blot (filled noise-warped circle)
function drawInkBlot(buf, cx, cy, rx, ry, rgb, seed = 1, roughness = 0.45) {
  const x0 = Math.max(0, Math.floor(cx - rx * 1.65));
  const x1 = Math.min(W - 1, Math.ceil(cx + rx * 1.65));
  const y0 = Math.max(0, Math.floor(cy - ry * 1.65));
  const y1 = Math.min(H - 1, Math.ceil(cy + ry * 1.65));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const nx = (x - cx) / Math.max(1, rx);
      const ny = (y - cy) / Math.max(1, ry);
      const n = fbm(x * 0.14 + seed * 3.1, y * 0.14 + seed * 1.7, seed) - 0.5;
      const d = Math.hypot(nx, ny) + n * roughness * 2.1;
      if (d < 1.0) putPx(buf, x, y, rgb);
    }
  }
}

export class ComicEscMenu {
  constructor(containerEl, options = []) {
    this.containerEl = containerEl;
    this.options = options; // [{ id, label, sub, action }]
    this.activeIdx = 0;
    this.isOpen = false;
    this.revealP = 0;       // 0 = pure black ink, 1 = comic panel revealed
    this.revealTarget = 0;
    this.time = 0;
    this.lastT = performance.now();
    this.rafId = null;
    this.contextMeta = { district: 'MIDNIGHT PLAZA', anchors: '0/3', kills: '0/17', timer: '00:00' };

    // Per-option live liquid ink stain + dissolve state
    this.items = options.map((opt, idx) => ({
      ...opt,
      idx,
      // Layout position in 384x216 low-res comic space (left-center column inside panel)
      x: 56,
      y: 76 + idx * 30,
      ink: idx === 0 ? 1.0 : 0.0,     // 0..1 organic black stain expansion
      dissolve: idx === 0 ? 1.0 : 0.0, // slower trailing erosion for previous selection!
      seed: 17 + idx * 43,
      drips: this._makeDrips(idx)
    }));

    // Ambient background drips sliding off upper ink pools
    this.ambientDrips = Array.from({ length: 16 }, (_, i) => ({
      x: 24 + Math.floor(hash2(i, 91, 4) * (W - 48)),
      y0: 12 + Math.floor(hash2(i, 19, 7) * 14),
      len: 4 + hash2(i, 37, 2) * 20,
      speed: 2.2 + hash2(i, 53, 8) * 4.5,
      phase: hash2(i, 71, 6) * 28
    }));

    // Build DOM: fullscreen pixelated canvas + transparent semantic hitboxes
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'comicEscCanvas';
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.ctx.imageSmoothingEnabled = false;

    this.frameImg = this.ctx.createImageData(W, H);
    this.bgBuf = new Uint8ClampedArray(W * H * 4);
    this.revealNoise = new Float32Array(W * H);

    // Pre-bake static noise mask for organic reveal/dissolve
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const bayer = BAYER4[y & 3][x & 3] / 16.0;
        const n = fbm(x * 0.045, y * 0.045, 77);
        this.revealNoise[y * W + x] = n * 0.72 + bayer * 0.28;
      }
    }

    // Bake the hand-drawn Lovecraftian horror comic panel background once!
    this._bakeHorrorComicPanel();

    this._buildDom();
    this._bindEvents();
  }

  _makeDrips(idx) {
    return Array.from({ length: 7 }, (_, j) => ({
      ox: 8 + Math.floor(hash2(idx * 17 + j, 23, 5) * 144),
      maxLen: 6 + Math.floor(hash2(idx * 31 + j, 41, 2) * 16),
      speed: 3.5 + hash2(idx * 13 + j, 61, 9) * 5.0,
      phase: hash2(idx * 7 + j, 83, 1) * 12
    }));
  }

  // =========================================================================
  // BAKE THE ABANDONED 1990s LOVECRAFTIAN HORROR COMIC PANEL (384x216)
  // =========================================================================
  _bakeHorrorComicPanel() {
    const buf = this.bgBuf;
    // 1. Absolute black (#000000) outer abyss
    buf.fill(0);
    for (let i = 3; i < buf.length; i += 4) buf[i] = 255;

    // 2. Irregular hand-torn distressed paper comic panel + DOS Bayer dithering + grain
    for (let y = 10; y < H - 10; y++) {
      for (let x = 14; x < W - 14; x++) {
        // Ragged organic comic panel gutter edge
        const edgeN = (fbm(x * 0.08, y * 0.08, 12) - 0.5) * 9.0;
        const distL = x - (16 + edgeN);
        const distR = (W - 16 + edgeN) - x;
        const distT = y - (12 + edgeN * 0.8);
        const distB = (H - 12 + edgeN * 0.8) - y;
        const minE = Math.min(distL, distR, distT, distB);
        if (minE < 0) continue;

        // Aged distressed monochrome fog gradient: brighter moody parchment around menu left-center,
        // darkening into oppressive Lovecraftian ink shadows toward corners & edges!
        const cx = (x - 142) / 170;
        const cy = (y - 106) / 108;
        const vig = Math.max(0, 1.0 - (cx * cx * 0.72 + cy * cy * 0.85));
        const fog = fbm(x * 0.032, y * 0.032, 31);
        const grain = (hash2(x, y, 55) - 0.5) * 0.16;
        // Subtle vertical ink-plate scratches
        const scratch = hash2(x, 1, 88) > 0.968 ? (hash2(x, y >> 2, 89) > 0.45 ? -0.22 : 0.14) : 0;

        let lum = 0.16 + vig * 0.44 + (fog - 0.5) * 0.30 + grain + scratch;
        // Heavy dark ink vignette near torn panel borders
        if (minE < 12) lum *= minE / 12;

        // Quantize via 1993 DOS 4x4 Bayer dithering into strict monochrome comic steps!
        const dither = (BAYER4[y & 3][x & 3] / 16.0 - 0.5) * 0.14;
        const q = lum + dither;
        let col = PAL.black;
        if (q > 0.54) col = PAL.paper;
        else if (q > 0.41) col = PAL.ash;
        else if (q > 0.29) col = PAL.mid;
        else if (q > 0.18) col = PAL.midDark;
        else if (q > 0.10) col = PAL.dark;
        else if (q > 0.05) col = PAL.soot;
        putPx(buf, x, y, col);
      }
    }

    // 3. Fractured pale monochrome moon & Lovecraftian ink sky swirl (upper right)
    const mx = 296, my = 50;
    for (let y = my - 26; y <= my + 26; y++) {
      for (let x = mx - 26; x <= mx + 26; x++) {
        const d = Math.hypot(x - mx, y - my);
        if (d < 20) {
          const n = fbm(x * 0.15, y * 0.15, 93);
          const hatch = ((x + y) % 4 === 0 && d > 12) ? -0.25 : 0;
          const v = 0.85 - (d / 24) * 0.45 + (n - 0.5) * 0.28 + hatch;
          if (v > 0.62) putPx(buf, x, y, PAL.dirty);
          else if (v > 0.42) putPx(buf, x, y, PAL.ash);
          else if (v > 0.24) putPx(buf, x, y, PAL.midDark);
        } else if (d < 26 && ((x - y) & 3) === 0 && hash2(x, y, 42) > 0.45) {
          putPx(buf, x, y, PAL.mid);
        }
      }
    }
    // Jagged ink crack splitting the moon
    drawInkLine(buf, mx - 8, my - 19, mx + 2, my - 2, PAL.black, 14, 0.9, 0.04, 1);
    drawInkLine(buf, mx + 2, my - 2, mx - 5, my + 17, PAL.black, 15, 0.9, 0.04, 1);

    // 4. Crooked Non-Euclidean Horror Tenements & Spires (background skyline)
    const buildings = [
      { x: 16,  w: 28, h: 128, tilt: -0.06 },
      { x: 38,  w: 22, h: 92,  tilt:  0.04 },
      { x: 228, w: 26, h: 108, tilt: -0.05 },
      { x: 252, w: 34, h: 138, tilt:  0.03 },
      { x: 326, w: 42, h: 152, tilt: -0.07 }
    ];
    buildings.forEach((b, bi) => {
      const topY = H - 14 - b.h;
      for (let y = topY; y < H - 12; y++) {
        const lean = Math.round((y - topY) * b.tilt);
        const x0 = b.x + lean;
        const x1 = x0 + b.w;
        for (let x = x0; x <= x1; x++) {
          const edge = (x <= x0 + 1 || x >= x1 - 1 || y <= topY + 1);
          // Scratchy cross-hatched stone walls with crooked dark windows
          const wx = (x - x0) % 7, wy = (y - topY) % 11;
          const isWin = !edge && wx >= 2 && wx <= 4 && wy >= 3 && wy <= 7 && hash2(Math.floor((x - x0) / 7), Math.floor((y - topY) / 11), bi + 10) > 0.35;
          if (edge) {
            putPx(buf, x, y, PAL.black);
          } else if (isWin) {
            const lit = hash2(Math.floor((x - x0) / 7), Math.floor((y - topY) / 11), bi + 77) > 0.78;
            putPx(buf, x, y, lit ? PAL.ash : PAL.black);
          } else {
            const h1 = ((x + y) % 5 === 0) || ((x - y + 400) % 7 === 0);
            putPx(buf, x, y, h1 ? PAL.black : PAL.soot);
          }
        }
      }
      // Crooked gothic antenna / dead spire on top
      drawInkLine(buf, b.x + b.w * 0.5, topY, b.x + b.w * 0.5 + (bi % 2 ? 4 : -4), topY - 18, PAL.black, 20 + bi, 0.5, 0.05, 1);
    });

    // 5. Dense Hand-Drawn Cross-Hatching across upper sky, corners & lower abyss!
    for (let i = 0; i < 420; i++) {
      const side = i % 4;
      let sx, sy, len, ang;
      if (side === 0) { // Top heavy ink overhang hatching
        sx = 16 + hash2(i, 1, 61) * (W - 32);
        sy = 12 + hash2(i, 2, 61) * 32;
        len = 10 + hash2(i, 3, 61) * 24;
        ang = (i % 2 === 0 ? 0.78 : 2.35) + (hash2(i, 4, 61) - 0.5) * 0.25;
      } else if (side === 1) { // Left gutter dense scratchboard
        sx = 14 + hash2(i, 5, 62) * 44;
        sy = 16 + hash2(i, 6, 62) * (H - 32);
        len = 10 + hash2(i, 7, 62) * 20;
        ang = (i % 3 === 0 ? 1.57 : 0.72) + (hash2(i, 8, 62) - 0.5) * 0.2;
      } else if (side === 2) { // Right Lovecraftian shadow depth
        sx = W - 110 + hash2(i, 9, 63) * 96;
        sy = 16 + hash2(i, 10, 63) * (H - 32);
        len = 12 + hash2(i, 11, 63) * 26;
        ang = (i % 2 === 0 ? -0.78 : 0.78) + (hash2(i, 12, 63) - 0.5) * 0.25;
      } else { // Bottom ink-pooled ground hatching
        sx = 16 + hash2(i, 13, 64) * (W - 32);
        sy = H - 36 + hash2(i, 14, 64) * 26;
        len = 12 + hash2(i, 15, 64) * 26;
        ang = (i % 2 === 0 ? 0.65 : 2.45) + (hash2(i, 16, 64) - 0.5) * 0.2;
      }
      const col = hash2(i, 17, 65) > 0.35 ? PAL.black : PAL.dark;
      drawInkLine(buf, sx, sy, sx + Math.cos(ang) * len, sy + Math.sin(ang) * len, col, 100 + i, 0.45, 0.14, 1);
    }

    // 6. LOVECRAFTIAN ABYSSAL FIGURE ("OLD YOU" PSYCHOLOGICAL SHADOW) ON RIGHT OF COMIC PANEL!
    const fx = 304, fy = 132;
    // Heavy black ink pooling cloak & tattered shoulders
    drawInkBlot(buf, fx, fy + 48, 48, 52, PAL.black, 301, 0.45);
    drawInkBlot(buf, fx + 8, fy + 26, 36, 28, PAL.black, 302, 0.42);
    // Creeping Lovecraftian ink tendrils radiating from behind the figure
    for (let t = 0; t < 11; t++) {
      const ta = -2.4 + (t / 10) * 2.7;
      let tx = fx, ty = fy + 4;
      for (let s = 0; s < 5; s++) {
        const seg = 11 + hash2(t, s, 310) * 10;
        const bend = ta + (hash2(t, s, 311) - 0.5) * 0.7;
        const nx = tx + Math.cos(bend) * seg;
        const ny = ty + Math.sin(bend) * seg;
        drawInkLine(buf, tx, ty, nx, ny, PAL.black, 320 + t * 7 + s, 0.6, 0.04, s < 2 ? 2 : 1);
        tx = nx; ty = ny;
      }
    }
    // Gaunt hooded head silhouette + crooked tattered party-cone shadow
    drawInkBlot(buf, fx, fy - 14, 21, 24, PAL.black, 305, 0.28);
    // Crooked tattered NYNM cone crown in stark ink silhouette
    for (let y = fy - 56; y <= fy - 30; y++) {
      const prog = (y - (fy - 56)) / 26;
      const halfW = Math.round(1 + prog * 14);
      const lean = Math.round((1 - prog) * 5);
      for (let x = fx - halfW + lean; x <= fx + halfW + lean; x++) {
        const edge = Math.abs(x - (fx + lean)) >= halfW - 1;
        putPx(buf, x, y, edge ? PAL.ash : PAL.black);
      }
    }
    // Pale distressed cross-hatched face emerging from the hood shadow
    for (let y = fy - 28; y <= fy + 2; y++) {
      for (let x = fx - 14; x <= fx + 12; x++) {
        const nx = (x - (fx - 1)) / 12.5;
        const ny = (y - (fy - 13)) / 15.5;
        if (nx * nx + ny * ny < 1.0) {
          // Half-submerged in right-side dramatic ink shadow (Mignola style!)
          const sideShade = (x - (fx - 1)) / 13.0;
          const n = fbm(x * 0.25, y * 0.25, 333);
          const hatch = ((x + y) % 3 === 0) && sideShade > -0.15;
          if (sideShade > 0.36 + (n - 0.5) * 0.25) putPx(buf, x, y, PAL.black);
          else if (hatch || sideShade > 0.12) putPx(buf, x, y, PAL.midDark);
          else putPx(buf, x, y, n > 0.45 ? PAL.paper : PAL.ash);
        }
      }
    }
    // Deep pitch-black eye hollows + stark pinprick dirty-white staring pupils!
    drawInkBlot(buf, fx - 6, fy - 15, 4.2, 3.0, PAL.black, 340, 0.25);
    drawInkBlot(buf, fx + 4, fy - 15, 4.2, 3.0, PAL.black, 341, 0.25);
    putPx(buf, fx - 6, fy - 15, PAL.bright);
    putPx(buf, fx - 5, fy - 15, PAL.dirty);
    putPx(buf, fx + 3, fy - 15, PAL.bright);
    putPx(buf, fx + 4, fy - 15, PAL.dirty);
    // Scratched hollow grimace lines + ragged collar folds
    drawInkLine(buf, fx - 7, fy - 5, fx + 4, fy - 6, PAL.black, 345, 0.5, 0.05, 1);
    drawInkLine(buf, fx - 16, fy + 8, fx - 6, fy + 28, PAL.ash, 346, 0.4, 0.2, 1);
    drawInkLine(buf, fx - 22, fy + 16, fx - 14, fy + 44, PAL.mid, 347, 0.5, 0.25, 1);
    drawInkLine(buf, fx + 14, fy + 12, fx + 22, fy + 42, PAL.midDark, 348, 0.5, 0.25, 1);

    // 7. Heavy Black Ink Pooling around Panel Corners & Gnarled Dead Branches on Left
    const cornerBlots = [
      [14, 14, 34, 24], [W - 16, 14, 38, 22],
      [14, H - 14, 42, 26], [W - 18, H - 14, 44, 28],
      [88, 12, 26, 11], [190, 10, 32, 9], [140, H - 11, 48, 12]
    ];
    cornerBlots.forEach(([bx, by, rx, ry], i) => drawInkBlot(buf, bx, by, rx, ry, PAL.black, 400 + i, 0.55));

    // Gnarled dead branches clawing inward from left ink margin
    drawInkLine(buf, 12, 54, 42, 64, PAL.black, 430, 0.8, 0.04, 2);
    drawInkLine(buf, 42, 64, 56, 56, PAL.black, 431, 0.7, 0.08, 1);
    drawInkLine(buf, 34, 62, 48, 72, PAL.black, 432, 0.6, 0.10, 1);
    drawInkLine(buf, 12, 174, 46, 162, PAL.black, 433, 0.8, 0.04, 2);
    drawInkLine(buf, 46, 162, 64, 168, PAL.black, 434, 0.7, 0.10, 1);

    // 8. Irregular Double-Stroked Hand-Drawn Comic Panel Border & Scratched Divider Slash
    drawInkLine(buf, 15, 13, W - 15, 12, PAL.black, 501, 0.9, 0.04, 2);
    drawInkLine(buf, 16, H - 13, W - 16, H - 12, PAL.black, 502, 0.9, 0.04, 2);
    drawInkLine(buf, 15, 13, 16, H - 13, PAL.black, 503, 0.9, 0.04, 2);
    drawInkLine(buf, W - 15, 12, W - 16, H - 12, PAL.black, 504, 0.9, 0.04, 2);
    // Faint dirty-white scratch inside the upper/left edge for vintage inked-plate contrast
    drawInkLine(buf, 18, 16, 224, 15, PAL.mid, 505, 0.5, 0.35, 1);
    drawInkLine(buf, 18, 16, 19, 198, PAL.midDark, 506, 0.5, 0.38, 1);

    // Jagged ink splash block behind the main comic header ("LEAVE 2026")
    drawInkBlot(buf, 126, 44, 96, 18, PAL.black, 510, 0.42);
    for (let s = 0; s < 14; s++) {
      const sx = 32 + hash2(s, 3, 515) * 188;
      const sy = 26 + hash2(s, 7, 515) * 34;
      drawInkBlot(buf, sx, sy, 2 + hash2(s, 9, 515) * 5, 1.5 + hash2(s, 11, 515) * 3, PAL.black, 520 + s, 0.5);
    }
    // Scratched erratic horizontal divider beneath header
    drawInkLine(buf, 28, 64, 232, 62, PAL.black, 530, 1.1, 0.06, 2);
    drawInkLine(buf, 34, 66, 214, 65, PAL.dirty, 531, 0.6, 0.48, 1);

    // Scattered organic ink micro-splatters across the whole distressed comic panel
    for (let sp = 0; sp < 64; sp++) {
      const sx = 20 + Math.floor(hash2(sp, 1, 600) * (W - 40));
      const sy = 16 + Math.floor(hash2(sp, 2, 600) * (H - 32));
      const r = hash2(sp, 3, 600) > 0.78 ? 2 : 1;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy <= r * r && hash2(sx + dx, sy + dy, 601) > 0.25) {
            putPx(buf, sx + dx, sy + dy, PAL.black);
          }
        }
      }
    }
  }

  // =========================================================================
  // HAND-INKED ROUGH BITMAP TEXT RENDERER (Zero Clean Vector Fonts!)
  // =========================================================================
  _drawRoughText(buf, text, startX, startY, scale, rgb, outlineRgb, boilFrame = 0, dissolveAmt = 1.0, seed = 1) {
    const str = String(text).toUpperCase();
    const charW = 6 * scale;
    let cx = Math.round(startX);
    for (let ci = 0; ci < str.length; ci++) {
      const ch = str[ci];
      const bmp = FONT_5X7[ch] || FONT_5X7[' '];
      // Slight irregular comic-letter baseline bounce & micro boiling-line jitter!
      const jx = Math.round((hash2(ci, boilFrame, seed) - 0.5) * (scale >= 2 ? 1.2 : 0.4));
      const jy = Math.round((hash2(ci + 17, boilFrame, seed + 3) - 0.5) * (scale >= 2 ? 1.4 : 0.5));

      for (let row = 0; row < 7; row++) {
        const line = bmp[row];
        for (let col = 0; col < 5; col++) {
          if (line[col] !== '1') continue;
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              const px = cx + col * scale + sx + jx;
              const py = Math.round(startY) + row * scale + sy + jy;

              // Organic dry-brush / ink-erosion dissolve when option fades back into paper!
              if (dissolveAmt < 0.99) {
                const n = this.revealNoise[((py % H + H) % H) * W + ((px % W + W) % W)];
                if (n > dissolveAmt) continue;
              }
              // Subtle hand-inked edge distress (never perfectly smooth vector!)
              const edgeSkip = scale >= 2 && hash2(px, py, seed + boilFrame * 3) > 0.94;
              if (edgeSkip) continue;

              // Thick ragged outline pass first (optional)
              if (outlineRgb) {
                putPx(buf, px - 1, py, outlineRgb);
                putPx(buf, px + 1, py, outlineRgb);
                putPx(buf, px, py - 1, outlineRgb);
                putPx(buf, px, py + 1, outlineRgb);
                if (scale >= 2) {
                  putPx(buf, px + 1, py + 1, outlineRgb);
                  putPx(buf, px - 1, py + 1, outlineRgb);
                }
              }
            }
          }
        }
      }
      // Second pass for crisp foreground ink pixels on top of outline
      for (let row = 0; row < 7; row++) {
        const line = bmp[row];
        for (let col = 0; col < 5; col++) {
          if (line[col] !== '1') continue;
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              const px = cx + col * scale + sx + jx;
              const py = Math.round(startY) + row * scale + sy + jy;
              if (dissolveAmt < 0.99) {
                const n = this.revealNoise[((py % H + H) % H) * W + ((px % W + W) % W)];
                if (n > dissolveAmt) continue;
              }
              if (scale >= 2 && hash2(px, py, seed + boilFrame * 3) > 0.94) continue;
              putPx(buf, px, py, rgb);
            }
          }
        }
      }
      cx += charW;
    }
  }

  // =========================================================================
  // REAL-TIME ORGANIC LIQUID INK STAIN BENEATH SELECTED / DISSOLVING OPTION!
  // =========================================================================
  _drawOptionInkStain(buf, item, boilFrame) {
    const ink = item.ink;         // Fast liquid expansion when selected (0 -> 1)
    const dis = item.dissolve;    // Slower trailing dissolve when deselected (1 -> 0)
    const energy = Math.max(ink, dis);
    if (energy <= 0.02) return;

    const textW = item.label.length * 12;
    const cx = item.x + textW * 0.48;
    const cy = item.y + 7;
    const isExpanding = (item.idx === this.activeIdx);

    // Organic spread radius grows rapidly under active text, erodes via noise when leaving!
    const spreadX = (textW * 0.56 + 26) * Math.pow(energy, 0.72);
    const spreadY = 12.5 * Math.pow(energy, 0.78);
    const x0 = Math.max(16, Math.floor(cx - spreadX - 24));
    const x1 = Math.min(W - 16, Math.ceil(cx + spreadX + 28));
    const y0 = Math.max(16, Math.floor(cy - spreadY - 14));
    const y1 = Math.min(H - 14, Math.ceil(cy + spreadY + 24));

    // 1. Irregular domain-warped viscous black ink pool beneath the menu text
    for (let y = y0; y <= y1; y++) {
      const dy = (y - cy) / Math.max(4, spreadY);
      for (let x = x0; x <= x1; x++) {
        const dx = (x - cx) / Math.max(8, spreadX);
        // Warp distance with multi-octave noise -> irregular organic edges (NEVER a box!)
        const n1 = fbm(x * 0.085 + item.seed * 0.3, y * 0.11 + item.seed * 0.2, item.seed);
        const n2 = vnoise(x * 0.24, y * 0.24, item.seed + 7);
        const dist = Math.hypot(dx * 0.96, dy * 1.05) + (n1 - 0.5) * 0.78 + (n2 - 0.5) * 0.28;

        // When previous option dissolves, organic noise eats holes through the stain!
        const erodeThresh = isExpanding ? 1.0 : (0.35 + dis * 0.68);
        if (dist < erodeThresh) {
          if (!isExpanding) {
            const hole = this.revealNoise[y * W + x];
            if (hole > dis * 1.15) continue;
          }
          // Subtle rough dirty-gray dry-brush edge pixel right at the rim of the black stain
          const nearRim = dist > erodeThresh - 0.075 && isExpanding && n2 > 0.56;
          putPx(buf, x, y, nearRim ? PAL.dark : PAL.black);
        }
      }
    }

    // 2. Irregular Branching Ink Tendrils shooting outward from the stain!
    const tendrilCount = 11;
    for (let t = 0; t < tendrilCount; t++) {
      const angBase = (t / tendrilCount) * Math.PI * 2 + (hash2(t, item.seed, 12) - 0.5) * 0.45;
      const reach = (14 + hash2(t, item.seed, 19) * 26) * Math.pow(energy, 0.85);
      const startX = cx + Math.cos(angBase) * (spreadX * 0.65);
      const startY = cy + Math.sin(angBase) * (spreadY * 0.55);
      const midX = startX + Math.cos(angBase) * (reach * 0.55);
      const midY = startY + Math.sin(angBase) * (reach * 0.45);
      const bend = angBase + (hash2(t, item.seed, 29) - 0.5) * 0.9;
      const tipX = midX + Math.cos(bend) * (reach * 0.5);
      const tipY = midY + Math.sin(bend) * (reach * 0.45);
      const skip = isExpanding ? 0.08 : (1.0 - dis * 0.92);

      drawInkLine(buf, startX, startY, midX, midY, PAL.black, item.seed + t * 5, 0.7, skip, energy > 0.65 ? 2 : 1);
      drawInkLine(buf, midX, midY, tipX, tipY, PAL.black, item.seed + t * 9, 0.8, skip + 0.1, 1);

      // Sub-branch off alternating tendrils
      if ((t & 1) === 0 && energy > 0.42) {
        const ba = bend + (t % 4 === 0 ? 0.65 : -0.65);
        drawInkLine(buf, midX, midY, midX + Math.cos(ba) * reach * 0.35, midY + Math.sin(ba) * reach * 0.35, PAL.black, item.seed + t * 13, 0.6, skip + 0.14, 1);
      }
    }

    // 3. Irregular Scattered Ink Splashes flung outward around the selection
    for (let s = 0; s < 16; s++) {
      const a = hash2(s, item.seed, 41) * Math.PI * 2;
      const rScale = 0.85 + hash2(s, item.seed, 43) * 0.62;
      const sx = cx + Math.cos(a) * spreadX * rScale;
      const sy = cy + Math.sin(a) * (spreadY + 7) * rScale;
      if (!isExpanding && hash2(s, item.seed, 47) > dis) continue;
      const rad = hash2(s, item.seed, 49) > 0.68 ? 2 : 1;
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (dx * dx + dy * dy <= rad * rad) putPx(buf, sx + dx, sy + dy, PAL.black);
        }
      }
    }

    // 4. Subtle Live Gravity Ink Dripping & Bleeding down from the underside of the stain!
    item.drips.forEach((dr, di) => {
      const dx = item.x - 4 + (dr.ox % Math.max(24, textW + 22));
      const cycle = ((this.time * dr.speed + dr.phase) % (dr.maxLen + 8));
      const len = Math.min(dr.maxLen, cycle) * energy;
      if (len < 1.5) return;
      const startY = cy + spreadY * 0.55;
      for (let k = 0; k < len; k++) {
        const wobble = Math.round(Math.sin(k * 0.45 + di) * 0.6);
        if (!isExpanding && hash2(dx, k, di + 5) > dis) continue;
        putPx(buf, dx + wobble, startY + k, PAL.black);
        if (k < len * 0.35) putPx(buf, dx + wobble + 1, startY + k, PAL.black);
      }
      // Teardrop ink bead at bottom tip of drip
      const tipY = startY + len;
      putPx(buf, dx, tipY, PAL.black);
      putPx(buf, dx + 1, tipY, PAL.black);
      putPx(buf, dx, tipY + 1, PAL.black);
      // Tiny dirty-white wet specular pixel on the black ink bead (authentic comic-ink detail!)
      if (energy > 0.7 && (di & 1) === 0) putPx(buf, dx, tipY - 1, PAL.mid);
    });

    // 5. DOOM (1993) x Lovecraftian Pixel Skull Cursor beside the active option!
    if (ink > 0.18) {
      const sx = item.x - 24;
      const sy = item.y + 1 + ((boilFrame & 1) ? 0 : 1);
      // Small ragged ink halo behind skull
      drawInkBlot(buf, sx + 6, sy + 6, 8 * ink, 8 * ink, PAL.black, item.seed + 99, 0.35);
      for (let r = 0; r < SKULL_BMP.length; r++) {
        const row = SKULL_BMP[r];
        for (let c = 0; c < row.length; c++) {
          if (row[c] !== '1') continue;
          const px = sx + c, py = sy + r;
          if (ink < 0.95 && this.revealNoise[py * W + px] > ink) continue;
          // Outlined dirty-white pixel skull with flickering hollow eye sockets!
          const col = (r <= 2 || r === 6) ? PAL.bright : PAL.dirty;
          putPx(buf, px, py, col);
        }
      }
      // Occasional eerie twitching pinprick inside the skull's left eye socket
      if ((boilFrame % 7) < 5 && ink > 0.65) {
        putPx(buf, sx + 4, sy + 4, PAL.ash);
        putPx(buf, sx + 8, sy + 4, PAL.ash);
      }
    }
  }

  // =========================================================================
  // MAIN LOW-RES FRAME RENDER (384x216 -> Nearest-Neighbor Pixelated)
  // =========================================================================
  _renderFrame() {
    const buf = this.frameImg.data;
    // 1. Copy pre-baked Lovecraftian horror comic panel
    buf.set(this.bgBuf);

    // Classic 7.5 fps hand-drawn "boiling line" comic frame index
    const boil = Math.floor(this.time * 7.5);

    // 2. Subtle ambient ink drips bleeding slowly from top border ink pools
    this.ambientDrips.forEach((d, idx) => {
      const len = Math.min(d.len, (this.time * d.speed + d.phase) % (d.len + 16));
      for (let k = 0; k < len; k++) {
        putPx(buf, d.x, d.y0 + k, PAL.black);
        if (k < len * 0.25) putPx(buf, d.x + 1, d.y0 + k, PAL.black);
      }
      if (len > 3) {
        putPx(buf, d.x, d.y0 + len, PAL.black);
        putPx(buf, d.x + 1, d.y0 + len, PAL.black);
        if (idx % 3 === 0) putPx(buf, d.x, d.y0 + len - 1, PAL.dark);
      }
    });

    // 3. Header: Primitive 1993 DOS / Horror Comic Title scratched in dirty white over heavy ink
    this._drawRoughText(buf, '[1993 // NYNM.EXE]', 30, 20, 1, PAL.ash, PAL.black, 0, 1.0, 11);
    this._drawRoughText(buf, 'LEAVE 2026', 32, 34, 3, PAL.bright, PAL.black, boil & 3, 1.0, 22);

    // Subtle live status tag scratched into upper-right comic margin
    const statLine = `${this.contextMeta.anchors} ANCHORS  ${this.contextMeta.timer}`;
    this._drawRoughText(buf, statLine, 224, 20, 1, PAL.paper, PAL.black, 0, 1.0, 33);

    // 4. Draw organic liquid ink stains for ALL options (active spreading + previous dissolving!)
    // Draw dissolving ones first so active ink stain layers boldly on top
    for (let i = 0; i < this.items.length; i++) {
      if (i !== this.activeIdx) this._drawOptionInkStain(buf, this.items[i], boil);
    }
    this._drawOptionInkStain(buf, this.items[this.activeIdx], boil);

    // 5. Draw rough hand-inked menu typography integrated into the stains
    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      const active = (i === this.activeIdx);
      const liftX = Math.round(item.ink * 4);

      if (active) {
        // Prominent bright dirty-white rough lettering carved against deep pitch-black ink!
        this._drawRoughText(buf, item.label, item.x + liftX, item.y, 2, PAL.bright, PAL.black, boil, 0.35 + item.ink * 0.65, 70 + i * 13);
        if (item.sub) {
          this._drawRoughText(buf, item.sub, item.x + liftX + 2, item.y + 16, 1, PAL.ash, PAL.black, 0, item.ink, 140 + i * 7);
        }
      } else {
        // Unselected / dissolving item: weathered faded grayscale, slowly eroding into the paper!
        const col = item.dissolve > 0.35 ? PAL.paper : PAL.mid;
        const vis = 0.68 + item.dissolve * 0.32;
        this._drawRoughText(buf, item.label, item.x + liftX, item.y, 2, col, PAL.black, 0, vis, 70 + i * 13);
      }
    }

    // 6. Bottom distressed DOS navigation legend scratched into lower ink pool
    this._drawRoughText(buf, 'W/S OR ARROWS: MOVE   ENTER: SELECT   ESC: RETURN', 28, H - 22, 1, PAL.ash, PAL.black, 0, 1.0, 99);

    // 7. Organic Ink-Bleed Reveal / Conceal Mask (100% seamless with #000000 WebGL ESC ink!)
    if (this.revealP < 0.999) {
      const thresh = this.revealP;
      for (let i = 0, p = 0; i < W * H; i++, p += 4) {
        if (this.revealNoise[i] > thresh) {
          buf[p] = 0;
          buf[p + 1] = 0;
          buf[p + 2] = 0;
        }
      }
    }

    this.ctx.putImageData(this.frameImg, 0, 0);
  }

  // =========================================================================
  // DOM & INTERACTION (Zero Visible Rectangles — Pure Canvas + Invisible Hitboxes)
  // =========================================================================
  _buildDom() {
    this.containerEl.innerHTML = '';
    this.stage = document.createElement('div');
    this.stage.className = 'comic-esc-stage';
    this.stage.appendChild(this.canvas);

    // Invisible accessible semantic buttons aligned cleanly over the 4 ink-rendered options
    this.hitLayer = document.createElement('nav');
    this.hitLayer.className = 'comic-esc-hitlayer';
    this.hitLayer.setAttribute('aria-label', 'Pause Menu');

    this.hitBtns = this.items.map((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = item.id;
      btn.className = 'comic-esc-hit';
      btn.textContent = item.label;
      btn.dataset.idx = String(idx);
      // Percentage coordinates directly locked to 384x216 pixel layout!
      btn.style.left = `${((item.x - 28) / W) * 100}%`;
      btn.style.top = `${((item.y - 6) / H) * 100}%`;
      btn.style.width = `${(195 / W) * 100}%`;
      btn.style.height = `${(26 / H) * 100}%`;

      btn.addEventListener('mouseenter', () => this.select(idx, true));
      btn.addEventListener('focus', () => this.select(idx, false));
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        this.activate(idx);
      });
      this.hitLayer.appendChild(btn);
      return btn;
    });

    this.stage.appendChild(this.hitLayer);
    this.containerEl.appendChild(this.stage);
  }

  _bindEvents() {
    this._onKeyDown = (e) => {
      if (!this.isOpen) return;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        this.select((this.activeIdx + 1) % this.items.length, true);
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        this.select((this.activeIdx - 1 + this.items.length) % this.items.length, true);
      } else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.activate(this.activeIdx);
      }
    };
    window.addEventListener('keydown', this._onKeyDown);
  }

  setMeta(meta = {}) {
    Object.assign(this.contextMeta, meta);
  }

  select(idx, playSound = true) {
    if (idx < 0 || idx >= this.items.length || idx === this.activeIdx) return;
    this.activeIdx = idx;
    // Give newly selected item a fresh unpredictable ink splash seed!
    this.items[idx].seed = 17 + idx * 43 + ((Math.random() * 900) | 0);
    // Start liquid ink expansion from 0.12 so you visibly watch the stain bloom beneath text!
    this.items[idx].ink = Math.min(this.items[idx].ink, 0.14);
    if (playSound) window.DoomAudio?.sfxMenuMove?.();
  }

  activate(idx = this.activeIdx) {
    const item = this.items[idx];
    if (!item) return;
    window.DoomAudio?.sfxMenuSelect?.();
    if (typeof item.action === 'function') item.action();
  }

  reveal(meta = {}) {
    this.setMeta(meta);
    this.isOpen = true;
    this.activeIdx = 0;
    this.items.forEach((it, i) => {
      it.ink = i === 0 ? 0.15 : 0.0;
      it.dissolve = i === 0 ? 0.15 : 0.0;
    });
    this.revealP = 0.02;
    this.revealTarget = 1.0;
    this.containerEl.hidden = false;
    this._startLoop();
  }

  conceal() {
    this.isOpen = false;
    this.revealTarget = 0.0;
    this._startLoop();
  }

  forceHide() {
    this.isOpen = false;
    this.revealP = 0;
    this.revealTarget = 0;
    this.containerEl.hidden = true;
    if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = null; }
  }

  _startLoop() {
    if (this.rafId) return;
    this.lastT = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.08, (now - this.lastT) / 1000);
      this.lastT = now;
      this.time += dt;

      // Smooth organic ink-bleed reveal / conceal
      if (this.revealTarget > this.revealP) {
        this.revealP = Math.min(1, this.revealP + dt * 3.1);
      } else if (this.revealTarget < this.revealP) {
        this.revealP = Math.max(0, this.revealP - dt * 5.8);
      }

      // Per-option liquid ink expansion vs slow organic dissolve of previous selection!
      for (let i = 0; i < this.items.length; i++) {
        const it = this.items[i];
        if (i === this.activeIdx) {
          // Aggressive organic liquid ink spread beneath selected text
          it.ink = Math.min(1.0, it.ink + dt * 3.2);
          it.dissolve = Math.max(it.dissolve, it.ink);
        } else {
          // Rapidly drop active brightness, but SLOWLY dissolve black ink stain into paper!
          it.ink = Math.max(0.0, it.ink - dt * 2.4);
          it.dissolve = Math.max(0.0, it.dissolve - dt * 0.72);
        }
      }

      this._renderFrame();

      if (!this.isOpen && this.revealP <= 0.001) {
        this.containerEl.hidden = true;
        this.rafId = null;
        return;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }
}

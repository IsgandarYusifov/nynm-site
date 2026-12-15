// =========================================================================
// NYNM // FRAME-BY-FRAME KEYFRAME ANIMATION ENGINE (v40)
// Inspired by Richard Williams' 5-Pose Walk Cycle (Contact -> Down -> Passing -> Up),
// Into the Spider-Verse stepped comic cadence ("on twos"), and ULTRAKILL/DOOM Eternal
// aggressive anticipation / overshoot weapon curves.
// =========================================================================

export const EASE = {
  linear: (t) => t,
  easeOut: (t) => 1 - Math.pow(1 - t, 3),
  easeIn: (t) => t * t * t,
  snappy: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  // Aggressive arcade punch with 8% overshoot bounce at the end
  overshoot: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  // Stepped hold-then-snap for graphic-novel impact frames
  snap: (t) => (t < 0.72 ? Math.pow(t / 0.72, 2.4) * 0.25 : 0.25 + ((t - 0.72) / 0.28) * 0.75)
};

// Reusable output object (ZERO per-frame GC allocations!)
const _poseOut = {
  pelvisY: 0, hipX: 0,
  torsoX: 0, torsoY: 0, torsoZ: 0,
  headX: 0, headY: 0, headZ: 0,
  legL: 0, legR: 0, shinL: -0.14, shinR: -0.14,
  armL: 0, armR: 0, armLZ: 0.1, armRZ: -0.1,
  foreL: 0.35, foreR: 0.35
};

const POSE_KEYS = Object.keys(_poseOut);

/**
 * Evaluates a frame-by-frame pose keyframe track at normalized time u in [0, 1].
 * Optional `steppedFps` quantizes normalized time to give crisp Spider-Verse comic cadence!
 */
export function evalPoseTrack(track, u, loop = true, steppedFrames = 0, out = _poseOut) {
  let t = loop ? ((u % 1) + 1) % 1 : Math.max(0, Math.min(1, u));
  if (steppedFrames > 0) {
    t = Math.floor(t * steppedFrames) / steppedFrames;
  }
  const n = track.length;
  let k0 = track[0], k1 = track[n - 1];
  for (let i = 0; i < n - 1; i++) {
    if (t >= track[i].t && t <= track[i + 1].t) {
      k0 = track[i];
      k1 = track[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, k1.t - k0.t);
  const raw = Math.max(0, Math.min(1, (t - k0.t) / span));
  const easeFn = EASE[k1.ease || 'snappy'] || EASE.snappy;
  const f = easeFn(raw);

  for (let i = 0; i < POSE_KEYS.length; i++) {
    const k = POSE_KEYS[i];
    const a = k0[k] !== undefined ? k0[k] : 0;
    const b = k1[k] !== undefined ? k1[k] : a;
    out[k] = a + (b - a) * f;
  }
  return out;
}

// =========================================================================
// 1. RICHARD WILLIAMS 8-KEYFRAME WALK & RUN CYCLES PER ARCHETYPE
// Exact poses: 0.00 Contact-L -> 0.125 Down-L (weight drop!) -> 0.25 Passing-L
// -> 0.375 Up-L (push-off peak!) -> 0.50 Contact-R -> 0.625 Down-R -> 0.75 Passing-R
// -> 0.875 Up-R -> 1.00 Contact-L
// Note: Positive legX swings leg FORWARD (-Z); negative shinX folds knee BACKWARD (+Z);
// positive foreX flexes elbow FORWARD (-Z).
// =========================================================================

// A. SHAMBLING HORROR STALKER (Hollow Doomer — hunched, asymmetric limp, reaching claws!)
export const WALK_DOOMER = [
  { t: 0.000, pelvisY:  0.00, hipX: -0.05, torsoX: 0.34, torsoY: -0.26, torsoZ:  0.14, headX: -0.18, headY:  0.22, headZ:  0.18, legL:  0.74, shinL: -0.14, legR: -0.58, shinR: -0.28, armL:  0.42, armLZ: 0.16, foreL: 0.98, armR:  0.96, armRZ: -0.18, foreR: 0.88 },
  { t: 0.125, pelvisY: -0.11, hipX: -0.09, torsoX: 0.44, torsoY: -0.18, torsoZ:  0.20, headX: -0.08, headY:  0.14, headZ:  0.24, legL:  0.54, shinL: -0.44, legR: -0.46, shinR: -0.52, armL:  0.52, armLZ: 0.20, foreL: 1.08, armR:  0.84, armRZ: -0.14, foreR: 0.96, ease: 'easeIn' },
  { t: 0.250, pelvisY:  0.03, hipX: -0.03, torsoX: 0.28, torsoY:  0.04, torsoZ:  0.08, headX: -0.22, headY: -0.06, headZ:  0.10, legL:  0.08, shinL: -0.16, legR:  0.26, shinR: -0.96, armL:  0.74, armLZ: 0.14, foreL: 0.92, armR:  0.56, armRZ: -0.16, foreR: 1.02, ease: 'easeOut' },
  { t: 0.375, pelvisY:  0.14, hipX:  0.04, torsoX: 0.24, torsoY:  0.22, torsoZ: -0.04, headX: -0.26, headY: -0.18, headZ:  0.06, legL: -0.34, shinL: -0.10, legR:  0.78, shinR: -0.52, armL:  0.98, armLZ: 0.18, foreL: 0.82, armR:  0.40, armRZ: -0.20, foreR: 0.94, ease: 'overshoot' },
  { t: 0.500, pelvisY:  0.00, hipX:  0.06, torsoX: 0.32, torsoY:  0.26, torsoZ: -0.06, headX: -0.18, headY: -0.20, headZ:  0.12, legL: -0.56, shinL: -0.28, legR:  0.72, shinR: -0.14, armL:  0.94, armLZ: 0.18, foreL: 0.86, armR:  0.44, armRZ: -0.16, foreR: 0.96, ease: 'easeIn' },
  { t: 0.625, pelvisY: -0.09, hipX:  0.09, torsoX: 0.40, torsoY:  0.18, torsoZ: -0.10, headX: -0.10, headY: -0.12, headZ:  0.16, legL: -0.44, shinL: -0.54, legR:  0.52, shinR: -0.42, armL:  0.80, armLZ: 0.14, foreL: 0.96, armR:  0.56, armRZ: -0.20, foreR: 1.06, ease: 'easeIn' },
  { t: 0.750, pelvisY:  0.03, hipX:  0.02, torsoX: 0.28, torsoY: -0.04, torsoZ:  0.04, headX: -0.22, headY:  0.06, headZ:  0.14, legL:  0.28, shinL: -0.98, legR:  0.08, shinR: -0.16, armL:  0.54, armLZ: 0.16, foreL: 1.02, armR:  0.76, armRZ: -0.14, foreR: 0.92, ease: 'easeOut' },
  { t: 0.875, pelvisY:  0.13, hipX: -0.04, torsoX: 0.24, torsoY: -0.22, torsoZ:  0.12, headX: -0.25, headY:  0.18, headZ:  0.20, legL:  0.80, shinL: -0.52, legR: -0.34, shinR: -0.10, armL:  0.40, armLZ: 0.18, foreL: 0.94, armR:  0.98, armRZ: -0.18, foreR: 0.82, ease: 'overshoot' },
  { t: 1.000, pelvisY:  0.00, hipX: -0.05, torsoX: 0.34, torsoY: -0.26, torsoZ:  0.14, headX: -0.18, headY:  0.22, headZ:  0.18, legL:  0.74, shinL: -0.14, legR: -0.58, shinR: -0.28, armL:  0.42, armLZ: 0.16, foreL: 0.98, armR:  0.96, armRZ: -0.18, foreR: 0.88, ease: 'easeIn' }
];

// B. HEAVY APEX STOMP (Liquidation Bear, FUD-Golem, BOBO King — massive weight drop & shoulder swagger!)
export const WALK_HEAVY = [
  { t: 0.000, pelvisY:  0.00, hipX: -0.10, torsoX: 0.22, torsoY: -0.34, torsoZ:  0.18, headX: -0.14, headY:  0.24, headZ: -0.08, legL:  0.62, shinL: -0.16, legR: -0.52, shinR: -0.24, armL: -0.58, armLZ: 0.32, foreL: 0.56, armR:  0.66, armRZ: -0.28, foreR: 0.84 },
  { t: 0.125, pelvisY: -0.16, hipX: -0.15, torsoX: 0.32, torsoY: -0.24, torsoZ:  0.24, headX: -0.04, headY:  0.16, headZ: -0.12, legL:  0.42, shinL: -0.52, legR: -0.40, shinR: -0.44, armL: -0.46, armLZ: 0.38, foreL: 0.68, armR:  0.54, armRZ: -0.26, foreR: 0.96, ease: 'easeIn' },
  { t: 0.250, pelvisY:  0.02, hipX: -0.05, torsoX: 0.18, torsoY:  0.00, torsoZ:  0.06, headX: -0.16, headY:  0.00, headZ: -0.04, legL:  0.06, shinL: -0.18, legR:  0.20, shinR: -0.84, armL:  0.05, armLZ: 0.28, foreL: 0.72, armR:  0.08, armRZ: -0.28, foreR: 0.76, ease: 'easeOut' },
  { t: 0.375, pelvisY:  0.17, hipX:  0.06, torsoX: 0.12, torsoY:  0.28, torsoZ: -0.12, headX: -0.20, headY: -0.20, headZ:  0.06, legL: -0.32, shinL: -0.12, legR:  0.68, shinR: -0.48, armL:  0.62, armLZ: 0.28, foreL: 0.88, armR: -0.52, armRZ: -0.34, foreR: 0.54, ease: 'overshoot' },
  { t: 0.500, pelvisY:  0.00, hipX:  0.10, torsoX: 0.22, torsoY:  0.34, torsoZ: -0.18, headX: -0.14, headY: -0.24, headZ:  0.08, legL: -0.52, shinL: -0.24, legR:  0.62, shinR: -0.16, armL:  0.66, armLZ: 0.28, foreL: 0.84, armR: -0.58, armRZ: -0.32, foreR: 0.56, ease: 'easeIn' },
  { t: 0.625, pelvisY: -0.16, hipX:  0.15, torsoX: 0.32, torsoY:  0.24, torsoZ: -0.24, headX: -0.04, headY: -0.16, headZ:  0.12, legL: -0.40, shinL: -0.44, legR:  0.42, shinR: -0.52, armL:  0.54, armLZ: 0.26, foreL: 0.96, armR: -0.46, armRZ: -0.38, foreR: 0.68, ease: 'easeIn' },
  { t: 0.750, pelvisY:  0.02, hipX:  0.05, torsoX: 0.18, torsoY:  0.00, torsoZ: -0.06, headX: -0.16, headY:  0.00, headZ:  0.04, legL:  0.20, shinL: -0.84, legR:  0.06, shinR: -0.18, armL:  0.08, armLZ: 0.28, foreL: 0.76, armR:  0.05, armRZ: -0.28, foreR: 0.72, ease: 'easeOut' },
  { t: 0.875, pelvisY:  0.17, hipX: -0.06, torsoX: 0.12, torsoY: -0.28, torsoZ:  0.12, headX: -0.20, headY:  0.20, headZ: -0.06, legL:  0.68, shinL: -0.48, legR: -0.32, shinR: -0.12, armL: -0.52, armLZ: 0.34, foreL: 0.54, armR:  0.62, armRZ: -0.28, foreR: 0.88, ease: 'overshoot' },
  { t: 1.000, pelvisY:  0.00, hipX: -0.10, torsoX: 0.22, torsoY: -0.34, torsoZ:  0.18, headX: -0.14, headY:  0.24, headZ: -0.08, legL:  0.62, shinL: -0.16, legR: -0.52, shinR: -0.24, armL: -0.58, armLZ: 0.32, foreL: 0.56, armR:  0.66, armRZ: -0.28, foreR: 0.84, ease: 'easeIn' }
];

// C. ATHLETIC ANIME SPRINT (Dark Wojak — explosive knee drive, sharp sprint lean, pumping elbows!)
export const WALK_AGILE = [
  { t: 0.000, pelvisY:  0.02, hipX: -0.04, torsoX: 0.30, torsoY: -0.38, torsoZ:  0.08, headX: -0.22, headY:  0.30, headZ: -0.05, legL:  0.94, shinL: -0.18, legR: -0.76, shinR: -0.52, armL: -0.82, armLZ: 0.18, foreL: 1.05, armR:  0.92, armRZ: -0.18, foreR: 1.24 },
  { t: 0.125, pelvisY: -0.12, hipX: -0.07, torsoX: 0.38, torsoY: -0.22, torsoZ:  0.12, headX: -0.16, headY:  0.18, headZ: -0.08, legL:  0.62, shinL: -0.56, legR: -0.50, shinR: -0.95, armL: -0.52, armLZ: 0.20, foreL: 1.15, armR:  0.64, armRZ: -0.20, foreR: 1.28, ease: 'easeIn' },
  { t: 0.250, pelvisY:  0.06, hipX:  0.00, torsoX: 0.26, torsoY:  0.06, torsoZ:  0.02, headX: -0.24, headY: -0.04, headZ:  0.00, legL:  0.05, shinL: -0.20, legR:  0.42, shinR: -1.24, armL:  0.18, armLZ: 0.16, foreL: 1.18, armR: -0.14, armRZ: -0.16, foreR: 1.12, ease: 'easeOut' },
  { t: 0.375, pelvisY:  0.22, hipX:  0.05, torsoX: 0.24, torsoY:  0.34, torsoZ: -0.08, headX: -0.24, headY: -0.26, headZ:  0.05, legL: -0.58, shinL: -0.16, legR:  1.02, shinR: -0.64, armL:  0.94, armLZ: 0.18, foreL: 1.26, armR: -0.78, armRZ: -0.18, foreR: 1.02, ease: 'overshoot' },
  { t: 0.500, pelvisY:  0.02, hipX:  0.04, torsoX: 0.30, torsoY:  0.38, torsoZ: -0.08, headX: -0.22, headY: -0.30, headZ:  0.05, legL: -0.76, shinL: -0.52, legR:  0.94, shinR: -0.18, armL:  0.92, armLZ: 0.18, foreL: 1.24, armR: -0.82, armRZ: -0.18, foreR: 1.05, ease: 'easeIn' },
  { t: 0.625, pelvisY: -0.12, hipX:  0.07, torsoX: 0.38, torsoY:  0.22, torsoZ: -0.12, headX: -0.16, headY: -0.18, headZ:  0.08, legL: -0.50, shinL: -0.95, legR:  0.62, shinR: -0.56, armL:  0.64, armLZ: 0.20, foreL: 1.28, armR: -0.52, armRZ: -0.20, foreR: 1.15, ease: 'easeIn' },
  { t: 0.750, pelvisY:  0.06, hipX:  0.00, torsoX: 0.26, torsoY: -0.06, torsoZ: -0.02, headX: -0.24, headY:  0.04, headZ:  0.00, legL:  0.42, shinL: -1.24, legR:  0.05, shinR: -0.20, armL: -0.14, armLZ: 0.16, foreL: 1.12, armR:  0.18, armRZ: -0.16, foreR: 1.18, ease: 'easeOut' },
  { t: 0.875, pelvisY:  0.22, hipX: -0.05, torsoX: 0.24, torsoY: -0.34, torsoZ:  0.08, headX: -0.24, headY:  0.26, headZ: -0.05, legL:  1.02, shinL: -0.64, legR: -0.58, shinR: -0.16, armL: -0.78, armLZ: 0.18, foreL: 1.02, armR:  0.94, armRZ: -0.18, foreR: 1.26, ease: 'overshoot' },
  { t: 1.000, pelvisY:  0.02, hipX: -0.04, torsoX: 0.30, torsoY: -0.38, torsoZ:  0.08, headX: -0.22, headY:  0.30, headZ: -0.05, legL:  0.94, shinL: -0.18, legR: -0.76, shinR: -0.52, armL: -0.82, armLZ: 0.18, foreL: 1.05, armR:  0.92, armRZ: -0.18, foreR: 1.24, ease: 'easeIn' }
];

// D. STRAINING BOULDER MARCH (Sisyphus — deep leg drive against massive stone weight!)
export const WALK_SISYPHUS = [
  { t: 0.000, pelvisY: -0.04, hipX: -0.06, torsoX: 0.28, torsoY: -0.16, torsoZ:  0.10, headX: -0.20, headY:  0.12, headZ: -0.04, legL:  0.66, shinL: -0.32, legR: -0.54, shinR: -0.18, armL: -0.04, armLZ: 0.08, foreL: 0.2, armR: -0.08, armRZ: -0.08, foreR: 0.2 },
  { t: 0.180, pelvisY: -0.14, hipX: -0.09, torsoX: 0.36, torsoY: -0.10, torsoZ:  0.14, headX: -0.14, headY:  0.08, headZ: -0.06, legL:  0.42, shinL: -0.62, legR: -0.36, shinR: -0.44, armL: -0.12, armLZ: 0.12, foreL: 0.2, armR:  0.02, armRZ: -0.08, foreR: 0.2, ease: 'easeIn' },
  { t: 0.340, pelvisY:  0.05, hipX:  0.02, torsoX: 0.22, torsoY:  0.08, torsoZ: -0.02, headX: -0.22, headY: -0.06, headZ:  0.02, legL: -0.14, shinL: -0.22, legR:  0.34, shinR: -0.88, armL:  0.04, armLZ: 0.08, foreL: 0.2, armR: -0.06, armRZ: -0.10, foreR: 0.2, ease: 'easeOut' },
  { t: 0.500, pelvisY: -0.04, hipX:  0.06, torsoX: 0.28, torsoY:  0.16, torsoZ: -0.10, headX: -0.20, headY: -0.12, headZ:  0.04, legL: -0.54, shinL: -0.18, legR:  0.66, shinR: -0.32, armL: -0.08, armLZ: 0.08, foreL: 0.2, armR: -0.04, armRZ: -0.08, foreR: 0.2, ease: 'easeIn' },
  { t: 0.680, pelvisY: -0.14, hipX:  0.09, torsoX: 0.36, torsoY:  0.10, torsoZ: -0.14, headX: -0.14, headY: -0.08, headZ:  0.06, legL: -0.36, shinL: -0.44, legR:  0.42, shinR: -0.62, armL:  0.02, armLZ: 0.08, foreL: 0.2, armR: -0.12, armRZ: -0.12, foreR: 0.2, ease: 'easeIn' },
  { t: 0.840, pelvisY:  0.05, hipX: -0.02, torsoX: 0.22, torsoY: -0.08, torsoZ:  0.02, headX: -0.22, headY:  0.06, headZ: -0.02, legL:  0.34, shinL: -0.88, legR: -0.14, shinR: -0.22, armL: -0.06, armLZ: 0.10, foreL: 0.2, armR:  0.04, armRZ: -0.08, foreR: 0.2, ease: 'easeOut' },
  { t: 1.000, pelvisY: -0.04, hipX: -0.06, torsoX: 0.28, torsoY: -0.16, torsoZ:  0.10, headX: -0.20, headY:  0.12, headZ: -0.04, legL:  0.66, shinL: -0.32, legR: -0.54, shinR: -0.18, armL: -0.04, armLZ: 0.08, foreL: 0.2, armR: -0.08, armRZ: -0.08, foreR: 0.2, ease: 'easeIn' }
];

// E. EERIE GLIDING PHANTOM (Liquidator & Bear Acolyte — floating predatory drift, poised scythe/staff!)
export const WALK_PHANTOM = [
  { t: 0.000, pelvisY:  0.10, hipX: -0.04, torsoX: 0.24, torsoY:  0.22, torsoZ:  0.08, headX: -0.18, headY: -0.18, headZ: -0.08, legL:  0.38, shinL: -0.28, legR: -0.34, shinR: -0.42, armL:  0.28, armLZ: 0.26, foreL: 0.68, armR: -0.18, armRZ: -0.32, foreR: 0.64 },
  { t: 0.250, pelvisY:  0.22, hipX:  0.02, torsoX: 0.18, torsoY:  0.12, torsoZ: -0.05, headX: -0.12, headY: -0.08, headZ:  0.06, legL: -0.08, shinL: -0.54, legR:  0.22, shinR: -0.58, armL:  0.46, armLZ: 0.34, foreL: 0.78, armR: -0.04, armRZ: -0.26, foreR: 0.56, ease: 'easeOut' },
  { t: 0.500, pelvisY:  0.08, hipX:  0.05, torsoX: 0.28, torsoY:  0.28, torsoZ: -0.09, headX: -0.22, headY: -0.22, headZ:  0.09, legL: -0.34, shinL: -0.44, legR:  0.38, shinR: -0.28, armL:  0.20, armLZ: 0.22, foreL: 0.62, armR: -0.26, armRZ: -0.36, foreR: 0.72, ease: 'easeIn' },
  { t: 0.750, pelvisY:  0.21, hipX: -0.02, torsoX: 0.18, torsoY:  0.16, torsoZ:  0.06, headX: -0.12, headY: -0.10, headZ: -0.06, legL:  0.22, shinL: -0.58, legR: -0.08, shinR: -0.54, armL:  0.44, armLZ: 0.32, foreL: 0.76, armR: -0.08, armRZ: -0.28, foreR: 0.58, ease: 'easeOut' },
  { t: 1.000, pelvisY:  0.10, hipX: -0.04, torsoX: 0.24, torsoY:  0.22, torsoZ:  0.08, headX: -0.18, headY: -0.18, headZ: -0.08, legL:  0.38, shinL: -0.28, legR: -0.34, shinR: -0.42, armL:  0.28, armLZ: 0.26, foreL: 0.68, armR: -0.18, armRZ: -0.32, foreR: 0.64, ease: 'easeIn' }
];

// =========================================================================
// 2. MULTI-FRAME COMBAT KEYFRAME SEQUENCES (ANTICIPATION -> SNAP -> FOLLOW-THROUGH!)
// =========================================================================

// Heavy Overhead Smash / Claw Strike (Doomer, Bear, Bobo, FUD-Golem)
export const ATK_SMASH = [
  { t: 0.00, pelvisY:  0.00, hipX: 0.00, torsoX: -0.18, torsoY: -0.38, torsoZ: -0.12, headX: -0.16, headY:  0.28, headZ: -0.08, legL:  0.24, shinL: -0.36, legR: -0.22, shinR: -0.28, armL:  1.65, armLZ: 0.42, foreL: 1.05, armR:  2.25, armRZ: -0.52, foreR: 1.18 },
  { t: 0.38, pelvisY:  0.12, hipX: -0.06, torsoX: -0.36, torsoY: -0.54, torsoZ: -0.18, headX: -0.26, headY:  0.40, headZ: -0.12, legL:  0.34, shinL: -0.22, legR: -0.32, shinR: -0.20, armL:  2.28, armLZ: 0.56, foreL: 1.22, armR:  2.65, armRZ: -0.68, foreR: 1.32, ease: 'easeOut' },
  { t: 0.56, pelvisY: -0.18, hipX:  0.10, torsoX:  0.54, torsoY:  0.58, torsoZ:  0.18, headX:  0.24, headY: -0.36, headZ:  0.12, legL:  0.48, shinL: -0.58, legR: -0.44, shinR: -0.34, armL:  0.42, armLZ: 0.16, foreL: 0.22, armR:  0.72, armRZ:  0.36, foreR: 0.18, ease: 'overshoot' },
  { t: 1.00, pelvisY: -0.02, hipX:  0.02, torsoX:  0.16, torsoY:  0.14, torsoZ:  0.04, headX:  0.04, headY: -0.08, headZ:  0.02, legL:  0.18, shinL: -0.24, legR: -0.18, shinR: -0.22, armL:  0.22, armLZ: 0.18, foreL: 0.48, armR:  0.32, armRZ: -0.16, foreR: 0.46, ease: 'easeOut' }
];

// Wide Horizontal Phantom Scythe Cleave (Liquidator)
export const ATK_SCYTHE = [
  { t: 0.00, pelvisY: 0.16, hipX: -0.08, torsoX: -0.14, torsoY: -0.82, torsoZ: -0.16, headX: -0.10, headY:  0.65, headZ: -0.10, legL:  0.28, shinL: -0.35, legR: -0.30, shinR: -0.48, armL:  0.75, armLZ: 0.48, foreL: 0.92, armR:  1.95, armRZ: -0.95, foreR: 1.15 },
  { t: 0.42, pelvisY: 0.26, hipX: -0.12, torsoX: -0.24, torsoY: -1.08, torsoZ: -0.22, headX: -0.14, headY:  0.88, headZ: -0.14, legL:  0.32, shinL: -0.28, legR: -0.36, shinR: -0.52, armL:  0.92, armLZ: 0.58, foreL: 1.08, armR:  2.35, armRZ: -1.18, foreR: 1.28, ease: 'easeOut' },
  { t: 0.60, pelvisY: 0.04, hipX:  0.12, torsoX:  0.48, torsoY:  0.96, torsoZ:  0.22, headX:  0.16, headY: -0.68, headZ:  0.14, legL:  0.44, shinL: -0.52, legR: -0.24, shinR: -0.36, armL: -0.42, armLZ: 0.24, foreL: 0.44, armR:  0.54, armRZ:  0.88, foreR: 0.16, ease: 'overshoot' },
  { t: 1.00, pelvisY: 0.14, hipX:  0.02, torsoX:  0.20, torsoY:  0.24, torsoZ:  0.04, headX: -0.08, headY: -0.18, headZ:  0.02, legL:  0.16, shinL: -0.34, legR: -0.16, shinR: -0.36, armL:  0.22, armLZ: 0.26, foreL: 0.62, armR: -0.12, armRZ: -0.28, foreR: 0.56, ease: 'easeOut' }
];

// Sinister Staff / Spell Cast + Recoil (Bear Acolyte, Bobo Ranged, Dark Wojak Ranged)
export const ATK_CAST = [
  { t: 0.00, pelvisY:  0.04, hipX:  0.00, torsoX: -0.12, torsoY: -0.32, torsoZ: -0.08, headX: -0.12, headY:  0.24, headZ: -0.06, legL:  0.18, shinL: -0.24, legR: -0.18, shinR: -0.24, armL:  0.85, armLZ: 0.42, foreL: 0.92, armR:  1.45, armRZ: -0.34, foreR: 0.78 },
  { t: 0.45, pelvisY:  0.18, hipX: -0.04, torsoX: -0.28, torsoY: -0.44, torsoZ: -0.12, headX: -0.24, headY:  0.32, headZ: -0.10, legL:  0.22, shinL: -0.20, legR: -0.22, shinR: -0.22, armL:  1.35, armLZ: 0.68, foreL: 1.08, armR:  2.15, armRZ: -0.48, foreR: 0.52, ease: 'easeOut' },
  { t: 0.62, pelvisY: -0.06, hipX:  0.06, torsoX:  0.34, torsoY:  0.38, torsoZ:  0.10, headX:  0.14, headY: -0.24, headZ:  0.08, legL:  0.28, shinL: -0.42, legR: -0.28, shinR: -0.32, armL:  0.95, armLZ: 0.24, foreL: 0.20, armR:  1.28, armRZ: -0.12, foreR: 0.14, ease: 'overshoot' },
  { t: 1.00, pelvisY:  0.02, hipX:  0.00, torsoX:  0.06, torsoY:  0.08, torsoZ:  0.02, headX: -0.04, headY: -0.04, headZ:  0.00, legL:  0.12, shinL: -0.18, legR: -0.12, shinR: -0.18, armL:  0.26, armLZ: 0.22, foreL: 0.54, armR:  0.36, armRZ: -0.18, foreR: 0.46, ease: 'easeOut' }
];

// =========================================================================
// 3. FIRST-PERSON WEAPON FRAME-BY-FRAME KEYFRAME SEQUENCER
// (Revolver Fire + Hammer-Cock, Revolver Tilt-Dump-Slam Reload, Naga Fang 3-Hit Combo!)
// NOTE: Shotgun [0] break-action reload & stats are strictly untouched in game.js!
// =========================================================================

const _wpnOut = { px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0, hammerX: 0, cylSpin: 0 };
const WPN_KEYS = Object.keys(_wpnOut);

export function evalWeaponTrack(track, u, out = _wpnOut) {
  const t = Math.max(0, Math.min(1, u));
  const n = track.length;
  let k0 = track[0], k1 = track[n - 1];
  for (let i = 0; i < n - 1; i++) {
    if (t >= track[i].t && t <= track[i + 1].t) { k0 = track[i]; k1 = track[i + 1]; break; }
  }
  const span = Math.max(0.0001, k1.t - k0.t);
  const raw = Math.max(0, Math.min(1, (t - k0.t) / span));
  const f = (EASE[k1.ease || 'easeOut'] || EASE.easeOut)(raw);
  for (let i = 0; i < WPN_KEYS.length; i++) {
    const k = WPN_KEYS[i];
    const a = k0[k] !== undefined ? k0[k] : 0;
    const b = k1[k] !== undefined ? k1[k] : a;
    out[k] = a + (b - a) * f;
  }
  return out;
}

// 5-Stage .44 Revolver Fire Choreography (Ignition Snap -> High Climb -> Thumb Hammer Cock -> Heavy Drop Overshoot -> Settle)
export const WPN_REV_FIRE = [
  { t: 0.00, px:  0.000, py:  0.000, pz:  0.000, rx:  0.00, ry:  0.00, rz:  0.00, hammerX:  0.00, cylSpin: 0.00 },
  { t: 0.11, px:  0.012, py:  0.048, pz:  0.145, rx:  0.62, ry: -0.05, rz: -0.14, hammerX:  0.15, cylSpin: 0.00, ease: 'easeOut' },
  { t: 0.34, px:  0.020, py:  0.062, pz:  0.095, rx:  0.54, ry: -0.08, rz: -0.18, hammerX: -0.88, cylSpin: 0.65, ease: 'snappy' },
  { t: 0.66, px: -0.006, py: -0.018, pz: -0.016, rx: -0.08, ry:  0.02, rz:  0.04, hammerX: -0.20, cylSpin: 1.06, ease: 'overshoot' },
  { t: 1.00, px:  0.000, py:  0.000, pz:  0.000, rx:  0.00, ry:  0.00, rz:  0.00, hammerX:  0.00, cylSpin: 1.00, ease: 'easeOut' }
];

// 5-Stage .44 Revolver Reload Choreography (Tilt Left -> Flick Dump Casings -> Insert Speedloader -> Snap Wrist Shut -> Settle!)
export const WPN_REV_RELOAD = [
  { t: 0.00, px:  0.00, py:  0.00, pz:  0.00, rx:  0.00, ry:  0.00, rz:  0.00, hammerX:  0.00, cylSpin: 0.0 },
  { t: 0.18, px: -0.06, py: -0.05, pz:  0.04, rx:  0.36, ry:  0.28, rz:  0.88, hammerX: -0.35, cylSpin: 0.5, ease: 'easeOut' },
  { t: 0.38, px: -0.10, py: -0.13, pz:  0.08, rx:  0.62, ry:  0.34, rz:  1.15, hammerX: -0.40, cylSpin: 3.2, ease: 'overshoot' },
  { t: 0.68, px: -0.04, py: -0.17, pz:  0.05, rx:  0.22, ry:  0.22, rz:  0.76, hammerX: -0.25, cylSpin: 6.4, ease: 'snappy' },
  { t: 0.84, px:  0.04, py:  0.03, pz: -0.03, rx: -0.10, ry: -0.14, rz: -0.22, hammerX:  0.00, cylSpin: 7.5, ease: 'overshoot' },
  { t: 1.00, px:  0.00, py:  0.00, pz:  0.00, rx:  0.00, ry:  0.00, rz:  0.00, hammerX:  0.00, cylSpin: 7.5, ease: 'easeOut' }
];

// 3-Hit Naga Fang Frame-by-Frame Combo (Hit 0: Right->Left Diagonal Cleave, Hit 1: Left->Right Backhand, Hit 2: Lunging Venom Stab!)
export const WPN_NAGA_COMBO = [
  // Combo 1: High-Right Anticipation -> Blazing Diagonal Cleave -> Crisp Recovery
  [
    { t: 0.00, px:  0.00, py:  0.00, pz:  0.00, rx:  0.00, ry:  0.00, rz:  0.00 },
    { t: 0.22, px:  0.19, py:  0.13, pz:  0.09, rx:  0.34, ry: -0.42, rz: -0.62, ease: 'easeOut' },
    { t: 0.48, px: -0.36, py: -0.14, pz: -0.36, rx: -0.56, ry:  1.12, rz:  1.38, ease: 'overshoot' },
    { t: 0.72, px: -0.30, py: -0.11, pz: -0.16, rx: -0.34, ry:  0.82, rz:  1.05, ease: 'snappy' },
    { t: 1.00, px:  0.00, py:  0.00, pz:  0.00, rx:  0.00, ry:  0.00, rz:  0.00, ease: 'easeOut' }
  ],
  // Combo 2: Low-Left Coil -> Snappy Reverse Backhand Slash
  [
    { t: 0.00, px:  0.00, py:  0.00, pz:  0.00, rx:  0.00, ry:  0.00, rz:  0.00 },
    { t: 0.22, px: -0.24, py: -0.06, pz:  0.08, rx: -0.22, ry:  0.56, rz:  0.78, ease: 'easeOut' },
    { t: 0.48, px:  0.26, py:  0.14, pz: -0.34, rx:  0.32, ry: -1.04, rz: -1.22, ease: 'overshoot' },
    { t: 0.74, px:  0.18, py:  0.08, pz: -0.14, rx:  0.16, ry: -0.64, rz: -0.78, ease: 'snappy' },
    { t: 1.00, px:  0.00, py:  0.00, pz:  0.00, rx:  0.00, ry:  0.00, rz:  0.00, ease: 'easeOut' }
  ],
  // Combo 3: Finisher — Pull Back & Twist -> Explosive Forward Venom Lunge!
  [
    { t: 0.00, px:  0.00, py:  0.00, pz:  0.00, rx:  0.00, ry:  0.00, rz:  0.00 },
    { t: 0.26, px:  0.10, py: -0.08, pz:  0.18, rx: -0.18, ry:  0.12, rz: -0.95, ease: 'easeOut' },
    { t: 0.50, px: -0.08, py:  0.04, pz: -0.52, rx: -0.68, ry:  0.24, rz:  0.48, ease: 'overshoot' },
    { t: 0.72, px: -0.06, py:  0.02, pz: -0.44, rx: -0.58, ry:  0.20, rz:  0.42, ease: 'snappy' },
    { t: 1.00, px:  0.00, py:  0.00, pz:  0.00, rx:  0.00, ry:  0.00, rz:  0.00, ease: 'easeOut' }
  ]
];

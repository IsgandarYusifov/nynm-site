/* ==========================================================================
   NYNM // OPEN-WORLD WINTER NOIR AUDIO ENGINE (v10)
   City Convolution Reverb · Multi-Layer Gunshots & Mechanical Reload Foley
   Snow Footsteps & Slide Crunch · Cold Night Wind · Adaptive Explore/Combat Score
   ========================================================================== */
(() => {
  let ctx = null;
  let master = null;
  let reverb = null;
  let noiseBuf = null;
  let windNode = null;
  let windGain = null;
  let humGain = null;
  let tensionGain = null;
  let musicOn = true;
  let dialogueDuck = false;
  let combatHeat = 0;
  let bossMode = false;
  let awakenedMode = false;
  let awakenTimer = null;
  let awakenStep = 0;
  let ambTimer = null;
  let nextEventAt = 0;

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.72;
      master.connect(ctx.destination);

      // Build shared 1.5s pink-ish noise buffer for realistic gunshots, snow & wind!
      const len = ctx.sampleRate * 2.0;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        d[i] = (b0 + b1 + b2 + w * 0.18) * 1.6;
      }

      // Enormous Empty-City Cavernous Reverb Impulse (1.75s cold stone reflection)
      const rLen = Math.floor(ctx.sampleRate * 1.75);
      const rBuf = ctx.createBuffer(2, rLen, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const rd = rBuf.getChannelData(ch);
        for (let i = 0; i < rLen; i++) {
          const env = Math.pow(1 - i / rLen, 2.35);
          rd[i] = (Math.random() * 2 - 1) * env * 0.42;
        }
      }
      reverb = ctx.createConvolver();
      reverb.buffer = rBuf;
      const revGain = ctx.createGain();
      revGain.gain.value = 0.44;
      reverb.connect(revGain);
      revGain.connect(master);

      startOppressiveAmbience();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function startOppressiveAmbience() {
    if (!ctx || windNode) return;
    // 1. Thin, hollow cold void wind breathing slowly through abandoned streets
    windNode = ctx.createBufferSource();
    windNode.buffer = noiseBuf;
    windNode.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 265;
    bp.Q.value = 3.2;
    windGain = ctx.createGain();
    windGain.gain.value = 0.032;
    windNode.connect(bp);
    bp.connect(windGain);
    windGain.connect(master);
    if (reverb) windGain.connect(reverb);
    windNode.start();

    // 2. Uncomfortable low-frequency distant industrial hum (37Hz + 37.65Hz slow binaural beat!)
    const humFilt = ctx.createBiquadFilter();
    humFilt.type = 'lowpass';
    humFilt.frequency.value = 98;
    humGain = ctx.createGain();
    humGain.gain.value = 0.075;
    [37.0, 37.65].forEach((hz, idx) => {
      const o = ctx.createOscillator();
      o.type = idx === 0 ? 'sine' : 'triangle';
      o.frequency.value = hz;
      o.connect(humFilt);
      o.start();
    });
    humFilt.connect(humGain);
    humGain.connect(master);

    // 3. Restrained oppressive low bowed-metal combat tension layer (silent during exploration!)
    const tFilt = ctx.createBiquadFilter();
    tFilt.type = 'bandpass';
    tFilt.frequency.value = 132;
    tFilt.Q.value = 4.5;
    tensionGain = ctx.createGain();
    tensionGain.gain.value = 0.0001;
    [55.0, 58.3].forEach((hz) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz;
      o.connect(tFilt);
      o.start();
    });
    tFilt.connect(tensionGain);
    tensionGain.connect(master);
    if (reverb) tensionGain.connect(reverb);
  }

  function playSpatialEvent(fn) {
    const c = ensureCtx(); if (!c || !musicOn) return;
    const pan = c.createStereoPanner ? c.createStereoPanner() : null;
    if (pan) {
      pan.pan.value = (Math.random() * 2 - 1) * 0.85;
      pan.connect(master);
      if (reverb) pan.connect(reverb);
    }
    fn(c, pan || master);
  }

  // Subtle distant structural wood/iron creak echoing across empty blocks
  function triggerDistantCreak() {
    playSpatialEvent((c, dest) => {
      const now = c.currentTime;
      const dur = 1.1 + Math.random() * 1.4;
      const o = c.createOscillator();
      o.type = 'sawtooth';
      const f0 = 78 + Math.random() * 52;
      o.frequency.setValueAtTime(f0, now);
      o.frequency.exponentialRampToValueAtTime(f0 * (0.68 + Math.random() * 0.16), now + dur);
      const flt = c.createBiquadFilter();
      flt.type = 'bandpass'; flt.frequency.value = 340 + Math.random() * 260; flt.Q.value = 8.5;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(0.026, now + dur * 0.35);
      g.gain.exponentialRampToValueAtTime(0.0004, now + dur);
      o.connect(flt); flt.connect(g); g.connect(dest);
      o.start(now); o.stop(now + dur + 0.05);
    });
  }

  // Far-off hollow metallic resonance / distant subway girder clang
  function triggerDistantMetal() {
    playSpatialEvent((c, dest) => {
      const now = c.currentTime;
      const base = 148 + Math.random() * 110;
      [1.0, 1.414, 2.76].forEach((ratio, idx) => {
        const o = c.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(base * ratio, now);
        o.frequency.exponentialRampToValueAtTime(base * ratio * 0.96, now + 2.4);
        const g = c.createGain();
        const v = 0.018 / (idx + 1);
        g.gain.setValueAtTime(0.0004, now);
        g.gain.linearRampToValueAtTime(v, now + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0003, now + 2.3);
        o.connect(g); g.connect(dest);
        o.start(now); o.stop(now + 2.4);
      });
    });
  }

  function playNoise(dur, filterType, freq, q, vol, toReverb = false, startOff = 0) {
    const c = ensureCtx(); if (!c) return;
    const now = c.currentTime + startOff;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const flt = c.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(freq, now);
    flt.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    src.connect(flt); flt.connect(g); g.connect(master);
    if (toReverb && reverb) g.connect(reverb);
    src.start(now, Math.random() * 0.6, dur + 0.02);
  }

  function playTone(type, f1, f2, dur, vol, toReverb = false, startOff = 0) {
    const c = ensureCtx(); if (!c) return;
    const now = c.currentTime + startOff;
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), now + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(g); g.connect(master);
    if (toReverb && reverb) g.connect(reverb);
    osc.start(now); osc.stop(now + dur + 0.02);
  }

  // ---- MULTI-LAYERED WEAPONS & FOLEY ----
  function sfxShotgun() {
    // Layer 1: Chest-thumping 55Hz sub-bass punch
    playTone('sine', 125, 34, 0.24, 0.72, true);
    // Layer 2: Crisp gunpowder crack transient
    playNoise(0.26, 'lowpass', 2400, 0.9, 0.68, true);
    // Layer 3: High mechanical snap
    playNoise(0.06, 'highpass', 3200, 1.1, 0.34, false);
  }

  function sfxChaingun() {
    // Heavy .44 Noir Magnum Revolver!
    playTone('triangle', 220, 48, 0.16, 0.56, true);
    playNoise(0.18, 'bandpass', 1800, 0.85, 0.58, true);
    playTone('sine', 1650, 920, 0.04, 0.12, false);
  }

  function sfxBFG() {
    // Deep Bass Anchor Shatter / Shockwave Slam!
    playTone('sine', 95, 24, 0.68, 0.82, true);
    playNoise(0.55, 'lowpass', 1200, 0.7, 0.62, true);
  }

  function sfxReloadBreak() {
    playTone('triangle', 980, 420, 0.06, 0.22, false);
    playNoise(0.08, 'bandpass', 2400, 2.5, 0.18, false, 0.03);
  }

  function sfxReloadInsert() {
    playTone('sine', 340, 180, 0.05, 0.24, false, 0.0);
    playTone('sine', 370, 195, 0.05, 0.24, false, 0.13);
    playNoise(0.06, 'highpass', 2800, 1.5, 0.16, false, 0.28);
    playTone('triangle', 640, 240, 0.07, 0.26, false, 0.28);
  }

  function sfxSnowStep() {
    const p = 950 + Math.random() * 550;
    playNoise(0.085, 'bandpass', p, 1.4, 0.11, false);
  }

  function sfxSlide() {
    playNoise(0.38, 'bandpass', 1100, 0.8, 0.22, false);
    playTone('sine', 140, 62, 0.22, 0.14, false);
  }

  function sfxDash() {
    playNoise(0.16, 'bandpass', 1900, 1.1, 0.22, false);
    playTone('sine', 320, 110, 0.14, 0.18, false);
  }

  function sfxDoubleJump() {
    playNoise(0.12, 'highpass', 1600, 1.0, 0.16, false);
    playTone('sine', 240, 440, 0.11, 0.15, false);
  }

  function sfxHit() {
    playNoise(0.05, 'bandpass', 2800, 2.0, 0.24, false);
    playTone('triangle', 520, 180, 0.05, 0.20, false);
  }

  function sfxKill() {
    playTone('sine', 160, 42, 0.22, 0.44, true);
    playNoise(0.18, 'lowpass', 1400, 1.0, 0.34, true);
  }

  function sfxJackpot() {
    [784, 988, 1175, 1568].forEach((f, i) => playTone('triangle', f, f * 1.01, 0.14, 0.18, true, i * 0.065));
  }

  function sfxPickup() {
    playTone('triangle', 440, 660, 0.09, 0.20, true);
    playTone('triangle', 660, 880, 0.11, 0.18, true, 0.07);
  }

  function sfxHurt() {
    playTone('sawtooth', 140, 52, 0.20, 0.38, false);
    playNoise(0.14, 'lowpass', 720, 1.0, 0.32, false);
  }

  function sfxFireworkDistant() {
    playTone('sine', 90, 32, 0.28, 0.08, true);
    playNoise(0.24, 'bandpass', 780 + Math.random() * 400, 1.2, 0.06, true, 0.06);
  }

  function sfxVictory() {
    [261.6, 329.6, 392.0, 523.2, 659.3].forEach((f, i) => playTone('triangle', f, f, 0.55, 0.16, true, i * 0.12));
  }

  // ---- NEAR-SILENT OPPRESSIVE COSMIC-INDUSTRIAL SOUND SCHEDULER ----
  function tickAmbience() {
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // Smoothly swell oppressive low bowed-metal drone ONLY under combat/boss tension
    if (tensionGain) {
      const target = musicOn ? (bossMode ? 0.085 : combatHeat * 0.055) : 0.0001;
      tensionGain.gain.setTargetAtTime(Math.max(0.0001, target), now, 0.85);
    }
    // Subtle breathing swell in the distant industrial hum & wind
    if (humGain && windGain && musicOn) {
      const breath = 0.5 + 0.5 * Math.sin(now * 0.19);
      humGain.gain.setTargetAtTime(0.048 + breath * 0.036, now, 0.6);
      windGain.gain.setTargetAtTime(0.018 + (1 - breath) * 0.026, now, 0.7);
    }

    // Long stretches of near-silence (9–18s) broken by sparse, distant eerie sounds
    if (musicOn && now >= nextEventAt) {
      nextEventAt = now + 9 + Math.random() * 11;
      if (Math.random() < 0.58) triggerDistantCreak();
      else triggerDistantMetal();
    }
  }

  function sfxFlashlightToggle(on) {
    ensureCtx();
    // Dry tactile 1990s heavy metal flashlight click
    playNoise(0.025, 'highpass', on ? 2600 : 1900, 1.4, 0.28, false);
    playTone('square', on ? 680 : 480, on ? 220 : 160, 0.022, 0.09, false);
  }

  function startMusic() {
    const c = ensureCtx();
    if (ambTimer) return;
    if (c) nextEventAt = c.currentTime + 5 + Math.random() * 6;
    ambTimer = setInterval(tickAmbience, 450);
  }

  function toggleMusic() {
    musicOn = !musicOn;
    if (ctx) {
      const now = ctx.currentTime;
      if (windGain) windGain.gain.setTargetAtTime(musicOn ? 0.028 : 0.0001, now, 0.25);
      if (humGain) humGain.gain.setTargetAtTime(musicOn ? 0.065 : 0.0001, now, 0.25);
      if (tensionGain && !musicOn) tensionGain.gain.setTargetAtTime(0.0001, now, 0.2);
    }
    return musicOn;
  }

  function sfxMenuMove() {
    ensureCtx();
    playNoise(0.055, 'bandpass', 1450, 2.2, 0.24, true);
    playTone('square', 148, 72, 0.045, 0.12, false);
  }

  function sfxMenuSelect() {
    ensureCtx();
    playNoise(0.11, 'bandpass', 720, 1.4, 0.34, true);
    playTone('sawtooth', 110, 42, 0.14, 0.22, true);
  }

  function sfxAwakening() {
    // Deep slow-mo heartbeat thump + soaring emerald harmonic chord!
    playTone('sine', 78, 32, 0.42, 0.78, true, 0.0);
    playTone('sine', 72, 30, 0.45, 0.72, true, 0.34);
    [146.8, 220.0, 293.7, 369.9, 440.0, 587.3].forEach((f, i) => {
      playTone('sawtooth', f * 0.98, f, 1.85, 0.085, true, 0.45 + i * 0.05);
    });
  }

  function sfxGreenCandle() {
    // Seismic ground rupture + massive ascending emerald bull-surge chord!
    playTone('sine', 110, 28, 0.65, 0.85, true, 0.0);
    playNoise(0.48, 'lowpass', 1150, 0.8, 0.62, true, 0.0);
    [220, 329.6, 440, 554.4, 659.3, 880].forEach((f, i) => {
      playTone('triangle', f * 0.85, f, 0.42, 0.16, true, i * 0.045);
    });
  }

  // Epic Awakened Boss Anthem (136 BPM driving heroic D-minor synth-brass & drums!)
  const AWAKEN_BASS = [73.42, 73.42, 73.42, 87.31, 98.00, 98.00, 87.31, 65.41, 73.42, 73.42, 110.0, 98.00, 87.31, 87.31, 82.41, 65.41];
  const AWAKEN_LEAD = [293.66, 0, 349.23, 440.0, 523.25, 0, 440.0, 392.0, 440.0, 0, 587.33, 523.25, 440.0, 392.0, 349.23, 329.63];
  function tickAwakenedMusic() {
    if (!ctx || !musicOn || !awakenedMode) return;
    const step = awakenStep % 16;
    awakenStep += 1;
    // Driving war-drum kick + metallic snare
    if (step % 4 === 0 || step === 14) playTone('sine', 120, 34, 0.18, 0.46, false);
    if (step % 4 === 2) playNoise(0.11, 'bandpass', 1600, 1.1, 0.22, true);
    // Pulsing distorted bassline
    const bf = AWAKEN_BASS[step];
    playTone('sawtooth', bf, bf * 0.99, 0.20, 0.16, false);
    // Soaring heroic lead melody
    const lf = AWAKEN_LEAD[step];
    if (lf > 0) {
      playTone('sawtooth', lf, lf, 0.34, 0.11, true);
      playTone('triangle', lf * 1.5, lf * 1.5, 0.30, 0.055, true);
    }
  }

  function setAwakenedMusic(on) {
    awakenedMode = !!on;
    if (awakenedMode) {
      ensureCtx();
      if (!awakenTimer) {
        awakenStep = 0;
        awakenTimer = setInterval(tickAwakenedMusic, 220); // ~136 BPM eighth notes
      }
    } else if (awakenTimer) {
      clearInterval(awakenTimer);
      awakenTimer = null;
    }
  }

  function setDialogueDuck(on) {
    dialogueDuck = !!on;
    if (ctx && master) {
      master.gain.setTargetAtTime(dialogueDuck ? 0.24 : 0.72, ctx.currentTime, 0.12);
    }
  }

  function sfxHeartbeat(intensity = 0.5) {
    if (!ctx || !musicOn) return;
    const g = 0.14 + Math.min(1, Math.max(0, intensity)) * 0.22;
    playTone('sine', 64, 34, 0.13, g, false, 0.0);
    playTone('sine', 54, 28, 0.16, g * 0.78, false, 0.19);
  }

  function setCombatHeat(v) { combatHeat = Math.max(0, Math.min(1, v)); }
  function setBossMode(on) { bossMode = !!on; }

  window.DoomAudio = {
    startMusic, toggleMusic, setCombatHeat, setBossMode, setAwakenedMusic, setDialogueDuck,
    sfxShotgun, sfxChaingun, sfxBFG, sfxReloadBreak, sfxReloadInsert,
    sfxSnowStep, sfxSlide, sfxDash, sfxDoubleJump,
    sfxHit, sfxKill, sfxJackpot, sfxPickup, sfxHurt, sfxFireworkDistant, sfxVictory,
    sfxMenuMove, sfxMenuSelect, sfxFlashlightToggle, sfxAwakening, sfxGreenCandle, sfxHeartbeat
  };
})();

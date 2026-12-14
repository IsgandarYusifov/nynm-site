/* ==========================================================================
   NYNM KINETIC WEBAUDIO SOUNDSCAPE (Zero External Audio Files)
   ========================================================================== */
(function () {
  const Sound = {
    enabled: false,
    ctx: null,
    droneOsc: null,
    droneGain: null,

    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    },

    toggle() {
      this.enabled = !this.enabled;
      if (this.enabled) {
        this.ensure();
        this.startSubHum();
        this.click();
      } else {
        this.stopSubHum();
      }
      return this.enabled;
    },

    startSubHum() {
      if (!this.ctx || this.droneOsc) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 55; // Deep warm A1 cinematic pulse
      gain.gain.value = 0.018;
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      this.droneOsc = osc;
      this.droneGain = gain;
    },

    stopSubHum() {
      if (this.droneOsc) {
        try { this.droneOsc.stop(); } catch {}
        this.droneOsc = null;
        this.droneGain = null;
      }
    },

    tone(freq, dur, type = 'triangle', vol = 0.05, endFreq = null) {
      if (!this.enabled) return;
      this.ensure();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.0005, now + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur);
    },

    click() {
      this.tone(480, 0.035, 'triangle', 0.04, 240);
    },

    impact() {
      // Heavy Nike-style bass lock-in drop
      this.tone(130, 0.32, 'sine', 0.18, 36);
      setTimeout(() => this.tone(660, 0.14, 'triangle', 0.045, 880), 40);
    }
  };

  window.NYNMSound = Sound;
})();

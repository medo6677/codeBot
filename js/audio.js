/**
 * CodeBot AR — Procedural sound effects (Web Audio API)
 * ------------------------------------------------------------
 * Zero external audio files. Every sound is synthesized on demand.
 * The AudioContext is created lazily after a user gesture.
 */

export class SoundEngine {
  constructor({ muted = false } = {}) {
    this.muted = Boolean(muted);
    this.ctx = null;
    this.master = null;
    this.volume = 0.7;
  }

  /** Creates or resumes the AudioContext. Safe to call on every user gesture. */
  unlock() {
    const ctx = this._ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.master && this.ctx) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, now, 0.02);
    }
  }

  _ensure() {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.ctx.destination);
      return this.ctx;
    } catch (error) {
      console.warn('Web Audio unavailable', error);
      this.ctx = null;
      return null;
    }
  }

  _tone({
    freq,
    endFreq = null,
    type = 'sine',
    duration = 0.12,
    gain = 0.1,
    delay = 0,
    attack = 0.008,
  }) {
    if (this.muted) return;
    const ctx = this._ensure();
    if (!ctx || !this.master) return;
    try {
      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (endFreq != null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
      }
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(gain, start + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(g);
      g.connect(this.master);
      osc.start(start);
      osc.stop(start + duration + 0.03);
    } catch (error) {
      console.warn('tone failed', error);
    }
  }

  _noise({ duration = 0.16, gain = 0.07, delay = 0, filterFreq = 700 }) {
    if (this.muted) return;
    const ctx = this._ensure();
    if (!ctx || !this.master) return;
    try {
      const sampleRate = ctx.sampleRate;
      const length = Math.floor(sampleRate * duration);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      const g = ctx.createGain();
      const start = ctx.currentTime + delay;
      g.gain.setValueAtTime(gain, start);
      g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      source.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      source.start(start);
    } catch (error) {
      console.warn('noise failed', error);
    }
  }

  /** Soft UI click. */
  click() {
    this._tone({ freq: 620, endFreq: 760, type: 'sine', duration: 0.045, gain: 0.045 });
  }

  /** Robot forward step. */
  step() {
    this._tone({ freq: 185, endFreq: 235, type: 'triangle', duration: 0.09, gain: 0.11 });
    this._noise({ duration: 0.05, gain: 0.025, filterFreq: 900 });
  }

  /** Robot rotation. */
  turn() {
    this._tone({ freq: 430, endFreq: 590, type: 'triangle', duration: 0.1, gain: 0.08 });
    this._tone({ freq: 860, endFreq: 1180, type: 'sine', duration: 0.08, gain: 0.025 });
  }

  /** Jump arc. */
  jump() {
    this._tone({ freq: 260, endFreq: 700, type: 'sine', duration: 0.28, gain: 0.11 });
    this._tone({ freq: 520, endFreq: 1400, type: 'triangle', duration: 0.2, gain: 0.03, delay: 0.02 });
  }

  /** Battery collected — happy arpeggio. */
  battery() {
    const notes = [880, 1174.66, 1567.98];
    notes.forEach((freq, i) => {
      this._tone({
        freq,
        type: 'triangle',
        duration: 0.16,
        gain: 0.09,
        delay: i * 0.075,
      });
    });
  }

  /** Collision — harsh low buzz + noise. */
  collision() {
    this._tone({ freq: 160, endFreq: 55, type: 'sawtooth', duration: 0.32, gain: 0.1 });
    this._noise({ duration: 0.18, gain: 0.08, filterFreq: 520 });
  }

  /** Victory fanfare. */
  victory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this._tone({
        freq,
        type: 'triangle',
        duration: 0.26,
        gain: 0.1,
        delay: i * 0.115,
      });
      this._tone({
        freq: freq / 2,
        type: 'sine',
        duration: 0.24,
        gain: 0.045,
        delay: i * 0.115,
      });
    });
    // Final bright chord
    [1046.5, 1318.5, 1568].forEach((freq) => {
      this._tone({ freq, type: 'triangle', duration: 0.45, gain: 0.055, delay: 0.52 });
    });
  }

  /** Gentle error / invalid-program sound. */
  error() {
    this._tone({ freq: 300, endFreq: 220, type: 'square', duration: 0.1, gain: 0.055 });
    this._tone({ freq: 220, endFreq: 160, type: 'square', duration: 0.14, gain: 0.05, delay: 0.12 });
  }
}

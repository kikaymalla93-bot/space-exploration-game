// Procedural sound for Stellar Cartographer: tiny WebAudio bleeps, no files.
// The context is created on the first user gesture (browsers require that),
// and every effect is a short oscillator envelope.
export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  tone(freq, seconds, type, gainValue, slideTo) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
    gain.gain.setValueAtTime(gainValue, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  scanTick() { this.tone(880, 0.06, 'sine', 0.05); }
  scanStart() { this.tone(440, 0.08, 'sine', 0.05, 660); }
  scanDone() {
    this.tone(523, 0.12, 'triangle', 0.09);
    setTimeout(() => this.tone(784, 0.18, 'triangle', 0.09), 110);
  }
  pod() { this.tone(392, 0.1, 'sine', 0.08, 784); }
  hit() { this.tone(110, 0.22, 'sawtooth', 0.12, 55); }
  dock() { this.tone(660, 0.1, 'triangle', 0.07, 990); }
  sold() {
    this.tone(659, 0.09, 'triangle', 0.07);
    setTimeout(() => this.tone(880, 0.14, 'triangle', 0.07), 90);
  }
  win() {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.22, 'triangle', 0.09), i * 140));
  }
  lose() {
    [330, 262, 196].forEach((f, i) => setTimeout(() => this.tone(f, 0.3, 'sawtooth', 0.06), i * 200));
  }
}

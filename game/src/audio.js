// Emberline GP — sound with no audio files: a WebAudio engine hum that follows the car's
// speed, a filtered-noise skid, and short beeps for the countdown and the chequered flag.
// Everything is synthesised; nothing is fetched. Silent until the first key or click.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.skidSource = null;
    this.skidGain = null;
    this.skidFilter = null;
  }

  /** Create the context on the first user gesture (browsers demand one). */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.ctx = new AudioContext();
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 60;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const engineFilter = this.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    this.engineOsc.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();

    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    this.skidSource = this.ctx.createBufferSource();
    this.skidSource.buffer = buffer;
    this.skidSource.loop = true;
    this.skidFilter = this.ctx.createBiquadFilter();
    this.skidFilter.type = 'bandpass';
    this.skidFilter.frequency.value = 1100;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    this.skidSource.connect(this.skidFilter);
    this.skidFilter.connect(this.skidGain);
    this.skidGain.connect(this.ctx.destination);
    this.skidSource.start();
  }

  /** Engine pitch and skid volume follow the player's car, called every frame. */
  update(speed, topSpeed, drifting, racing) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const ratio = Math.max(0, Math.min(1, speed / topSpeed));
    this.engineOsc.frequency.setTargetAtTime(55 + ratio * 220 + (racing ? 8 : 0), t, 0.05);
    this.engineGain.gain.setTargetAtTime(racing ? 0.05 + ratio * 0.05 : 0, t, 0.1);
    this.skidGain.gain.setTargetAtTime(drifting && racing ? 0.06 : 0, t, 0.05);
  }

  beep(freq, duration, when = 0) {
    if (!this.ctx || this.muted) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = freq;
    const gain = this.ctx.createGain();
    const start = this.ctx.currentTime + when;
    gain.gain.setValueAtTime(0.12, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  countdownTick(final) {
    this.beep(final ? 880 : 440, final ? 0.5 : 0.18);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) {
      const t = this.ctx.currentTime;
      this.engineGain.gain.setTargetAtTime(0, t, 0.05);
      this.skidGain.gain.setTargetAtTime(0, t, 0.05);
    }
    return this.muted;
  }
}

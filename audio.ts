import { GameSettings } from './types';

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambientStarted = false;
  private musicInterval: number | null = null;
  private stepIdx = 0;

  private settings: GameSettings = {
    soundEnabled: true,
    musicEnabled: true,
    ambientEnabled: true,
    touchSensitivity: 1.0,
    highQuality: true,
  };

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.settings.soundEnabled ? 0.75 : 0;
      this.masterGain.connect(this.ctx.destination);

      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = this.settings.ambientEnabled ? 0.14 : 0;
      this.ambientGain.connect(this.masterGain);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.settings.musicEnabled ? 0.12 : 0;
      this.musicGain.connect(this.masterGain);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.ambientStarted && this.ctx) {
      this.startAmbientBed();
      this.startMusicLoop();
      this.ambientStarted = true;
    }
  }

  public applySettings(next: GameSettings): void {
    this.settings = { ...next };
    if (!this.ctx || !this.masterGain || !this.ambientGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(next.soundEnabled ? 0.75 : 0, now, 0.05);
    this.ambientGain.gain.setTargetAtTime(next.ambientEnabled ? 0.14 : 0, now, 0.08);
    this.musicGain.gain.setTargetAtTime(next.musicEnabled ? 0.12 : 0, now, 0.08);
  }

  private startAmbientBed(): void {
    if (!this.ctx || !this.ambientGain) return;
    // Soft filtered pink/brown noise bed simulating distant city traffic & air
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.5;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;

    noise.connect(filter);
    filter.connect(this.ambientGain);
    noise.start();
  }

  private startMusicLoop(): void {
    if (this.musicInterval !== null) return;
    // Upbeat urban groove (pentatonic bass + light chord pluck)
    const bassNotes = [130.81, 130.81, 155.56, 174.61, 196.0, 174.61, 155.56, 146.83];
    const leadNotes = [523.25, 0, 622.25, 587.33, 523.25, 0, 698.46, 622.25];

    this.musicInterval = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || !this.settings.soundEnabled || !this.settings.musicEnabled) return;
      if (this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const idx = this.stepIdx % bassNotes.length;
      this.stepIdx++;

      // Bass pulse
      const bassOsc = this.ctx.createOscillator();
      const bassEnv = this.ctx.createGain();
      bassOsc.type = 'triangle';
      bassOsc.frequency.setValueAtTime(bassNotes[idx], now);
      bassEnv.gain.setValueAtTime(0.001, now);
      bassEnv.gain.linearRampToValueAtTime(0.28, now + 0.02);
      bassEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      bassOsc.connect(bassEnv);
      bassEnv.connect(this.musicGain);
      bassOsc.start(now);
      bassOsc.stop(now + 0.3);

      // Lead pluck
      const leadFreq = leadNotes[idx];
      if (leadFreq > 0) {
        const leadOsc = this.ctx.createOscillator();
        const leadEnv = this.ctx.createGain();
        leadOsc.type = 'sine';
        leadOsc.frequency.setValueAtTime(leadFreq, now);
        leadEnv.gain.setValueAtTime(0.001, now);
        leadEnv.gain.linearRampToValueAtTime(0.14, now + 0.015);
        leadEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        leadOsc.connect(leadEnv);
        leadEnv.connect(this.musicGain);
        leadOsc.start(now);
        leadOsc.stop(now + 0.24);
      }
    }, 320);
  }

  public playSlapSound(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.settings.soundEnabled) return;
    const now = this.ctx.currentTime;

    // 1. Crisp non-graphic comic slap transient (bandpass noise burst)
    const length = Math.floor(this.ctx.sampleRate * 0.11);
    const buf = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, 2.2);
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, now);
    bp.Q.value = 1.4;

    const slapGain = this.ctx.createGain();
    slapGain.gain.setValueAtTime(0.95, now);
    slapGain.gain.exponentialRampToValueAtTime(0.01, now + 0.11);

    noise.connect(bp);
    bp.connect(slapGain);
    slapGain.connect(this.masterGain);
    noise.start(now);

    // 2. Punchy comic pop body
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.09);
    oscGain.gain.setValueAtTime(0.55, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playCoinSound(): void {
    if (!this.ctx || !this.masterGain || !this.settings.soundEnabled) return;
    const now = this.ctx.currentTime;
    const notes = [987.77, 1318.51]; // B5 -> E6
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.28, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public playPenaltySound(): void {
    if (!this.ctx || !this.masterGain || !this.settings.soundEnabled) return;
    const now = this.ctx.currentTime;
    [210, 155].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + i * 0.11;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  public playLevelCompleteSound(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.settings.soundEnabled) return;
    const now = this.ctx.currentTime;
    const fanfare = [523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.095;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.28, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  public playFootstep(running: boolean): void {
    if (!this.ctx || !this.masterGain || !this.settings.soundEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(running ? 115 : 95, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.045);
    gain.gain.setValueAtTime(running ? 0.09 : 0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public dispose(): void {
    if (this.musicInterval !== null) {
      clearInterval(this.musicInterval);
      this.musicInterval = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const soundEngine = new GameAudioEngine();

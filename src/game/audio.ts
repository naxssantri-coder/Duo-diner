export interface AudioSettings {
  master: number; // 0..1
  music: number; // 0..1
  sfx: number; // 0..1
  muted: boolean;
}

const AUDIO_STORAGE_KEY = 'duo_diner_audio_v1';

const DEFAULT_AUDIO: AudioSettings = {
  master: 0.85,
  music: 0.42,
  sfx: 0.9,
  muted: false,
};

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0.5;
  return Math.max(0, Math.min(1, v));
}

function loadAudioSettings(): AudioSettings {
  try {
    const raw = window.localStorage.getItem(AUDIO_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO };
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    return {
      master: typeof parsed.master === 'number' ? clamp01(parsed.master) : DEFAULT_AUDIO.master,
      music: typeof parsed.music === 'number' ? clamp01(parsed.music) : DEFAULT_AUDIO.music,
      sfx: typeof parsed.sfx === 'number' ? clamp01(parsed.sfx) : DEFAULT_AUDIO.sfx,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { ...DEFAULT_AUDIO };
  }
}

function saveAudioSettings(settings: AudioSettings): void {
  try {
    window.localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / WebView restriction errors
  }
}

// Cozy original C-major / F-major / G7 pastel bistro chord progression (MIDI notes)
const BGM_CHORDS: number[][] = [
  [60, 64, 67, 71], // Cmaj7
  [57, 60, 64, 67], // Am7
  [53, 57, 60, 64], // Fmaj7
  [55, 59, 62, 65], // G7
];
const BGM_MELODY: number[] = [72, 76, 74, 71, 69, 72, 74, 76, 79, 76, 74, 72, 71, 69, 67, 71];

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class DinerAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private settings: AudioSettings = loadAudioSettings();
  private paused = false;
  private lastFootstep = 0;

  // Original background music + ambience scheduler
  private bgmInterval: number | null = null;
  private bgmStep = 0;
  private bgmActive = false;

  // Soft looping ambience node
  private ambienceSource: AudioBufferSourceNode | null = null;
  private ambienceGain: GainNode | null = null;

  // Stove sizzle burst loop state
  private sizzleSource: AudioBufferSourceNode | null = null;
  private sizzleGain: GainNode | null = null;
  private sizzleActive = false;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyGains();
      this.startAmbienceAndMusic();
    } else if (this.ctx.state === 'suspended' && !this.paused) {
      this.ctx.resume().catch(() => undefined);
    }
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public isMuted(): boolean {
    return this.settings.muted;
  }

  public toggleMute(): boolean {
    this.settings.muted = !this.settings.muted;
    saveAudioSettings(this.settings);
    this.applyGains();
    return this.settings.muted;
  }

  public setMasterVolume(v: number): void {
    this.settings.master = clamp01(v);
    if (this.settings.master > 0 && this.settings.muted) {
      this.settings.muted = false;
    }
    saveAudioSettings(this.settings);
    this.applyGains();
  }

  public setMusicVolume(v: number): void {
    this.settings.music = clamp01(v);
    saveAudioSettings(this.settings);
    this.applyGains();
  }

  public setSfxVolume(v: number): void {
    this.settings.sfx = clamp01(v);
    saveAudioSettings(this.settings);
    this.applyGains();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!this.ctx) return;
    if (paused) {
      this.ctx.suspend().catch(() => undefined);
    } else if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
  }

  public setSizzling(active: boolean): void {
    if (this.sizzleActive === active) return;
    this.sizzleActive = active;
    if (!this.ctx || !this.sizzleGain) return;
    const now = this.ctx.currentTime;
    this.sizzleGain.gain.cancelScheduledValues(now);
    this.sizzleGain.gain.setTargetAtTime(active ? 0.055 : 0.0, now, 0.14);
  }

  private applyGains(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const m = this.settings.muted ? 0 : this.settings.master;
    this.masterGain.gain.setTargetAtTime(m, now, 0.03);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfx, now, 0.03);
    this.musicGain.gain.setTargetAtTime(this.settings.music, now, 0.05);
  }

  private getSfxDest(): { ctx: AudioContext; dest: AudioNode } | null {
    if (this.settings.muted || this.paused) return null;
    if (!this.ctx || !this.sfxGain) return null;
    if (this.ctx.state === 'suspended') return null;
    return { ctx: this.ctx, dest: this.sfxGain };
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private startAmbienceAndMusic(): void {
    if (!this.ctx || !this.musicGain || !this.sfxGain || this.bgmActive) return;
    this.bgmActive = true;

    // 1. Soft cozy cafe ambience (warm low-passed filtered noise floor)
    try {
      const ambBuf = this.createNoiseBuffer(this.ctx, 2.0);
      const ambSrc = this.ctx.createBufferSource();
      ambSrc.buffer = ambBuf;
      ambSrc.loop = true;
      const ambFilter = this.ctx.createBiquadFilter();
      ambFilter.type = 'lowpass';
      ambFilter.frequency.setValueAtTime(340, this.ctx.currentTime);
      const ambGain = this.ctx.createGain();
      ambGain.gain.setValueAtTime(0.018, this.ctx.currentTime);
      ambSrc.connect(ambFilter);
      ambFilter.connect(ambGain);
      ambGain.connect(this.musicGain);
      ambSrc.start();
      this.ambienceSource = ambSrc;
      this.ambienceGain = ambGain;
    } catch {
      // Ignore ambience failures on restricted WebViews
    }

    // 2. Looping stove sizzle noise bed (fades in when stove cooks)
    try {
      const sizBuf = this.createNoiseBuffer(this.ctx, 1.5);
      const sizSrc = this.ctx.createBufferSource();
      sizSrc.buffer = sizBuf;
      sizSrc.loop = true;
      const sizFilter = this.ctx.createBiquadFilter();
      sizFilter.type = 'bandpass';
      sizFilter.frequency.setValueAtTime(3400, this.ctx.currentTime);
      sizFilter.Q.setValueAtTime(0.85, this.ctx.currentTime);
      const sizGain = this.ctx.createGain();
      sizGain.gain.setValueAtTime(this.sizzleActive ? 0.055 : 0.0, this.ctx.currentTime);
      sizSrc.connect(sizFilter);
      sizFilter.connect(sizGain);
      sizGain.connect(this.sfxGain);
      sizSrc.start();
      this.sizzleSource = sizSrc;
      this.sizzleGain = sizGain;
    } catch {
      // Ignore sizzle failures
    }

    // 3. Original gentle bistro music loop (~105 BPM eighth-note step = 285ms)
    this.bgmInterval = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.paused || this.settings.muted) return;
      if (this.ctx.state !== 'running' || this.settings.music <= 0.01) return;

      const now = this.ctx.currentTime;
      const step = this.bgmStep++;
      const chordIdx = Math.floor(step / 8) % BGM_CHORDS.length;
      const chord = BGM_CHORDS[chordIdx];

      // Warm electric-piano chord pad on downbeat
      if (step % 8 === 0) {
        chord.forEach((midi, idx) => {
          const osc = this.ctx!.createOscillator();
          const gain = this.ctx!.createGain();
          osc.type = idx === 0 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(midiToHz(midi), now);
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.linearRampToValueAtTime(idx === 0 ? 0.045 : 0.022, now + 0.09);
          gain.gain.exponentialRampToValueAtTime(0.0008, now + 2.15);
          osc.connect(gain);
          gain.connect(this.musicGain!);
          osc.start(now);
          osc.stop(now + 2.2);
        });
      }

      // Playful marimba/music-box melody pluck on alternating steps
      if (step % 2 === 0) {
        const noteMidi = BGM_MELODY[Math.floor(step / 2) % BGM_MELODY.length];
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(midiToHz(noteMidi), now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.036, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0006, now + 0.42);
        osc.connect(gain);
        gain.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.44);
      }

      // Soft warm bass pulse on beats 1 and 5
      if (step % 4 === 0) {
        const bassMidi = chord[0] - 12;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(midiToHz(bassMidi), now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.055, now + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.55);
        osc.connect(gain);
        gain.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.58);
      }
    }, 285);
  }

  public playUiTap(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.05);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playCustomerArrive(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    [659, 880].forEach((freq, i) => {
      const t = now + i * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.085, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  }

  public playCoin(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    [1318, 1760].forEach((freq, i) => {
      const t = now + i * 0.06;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public playHappy(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    [523, 659, 784].forEach((freq, i) => {
      const t = now + i * 0.06;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playPickup(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.085);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playPlace(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.08);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playBell(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const freqs = [1568, 3136, 4186];
    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const peak = i === 0 ? 0.14 : i === 1 ? 0.05 : 0.025;
      const dur = i === 0 ? 0.95 : 0.45;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    });
  }

  public playTrash(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.15);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playChop(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    [0, 0.09].forEach((delay, idx) => {
      const t = now + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 0 ? 290 : 340, t);
      osc.frequency.exponentialRampToValueAtTime(110, t + 0.045);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.06);
    });
  }

  public playWater(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const buffer = this.createNoiseBuffer(ctx, 0.22);
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.Q.setValueAtTime(1.8, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    noise.start(now);
    noise.stop(now + 0.22);
  }

  public playFootstep(nowMs: number): void {
    if (nowMs - this.lastFootstep < 245) return;
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    this.lastFootstep = nowMs;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const pitch = 115 + Math.random() * 28;
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.045);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.038, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playCookReady(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    [880, 1175].forEach((f, i) => {
      const t = now + i * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public playBurn(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.linearRampToValueAtTime(92, now + 0.28);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  public playAssemble(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    [523, 659, 784, 1047].forEach((f, i) => {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playServeSuccess(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    [988, 1319, 1568].forEach((f, i) => {
      const t = now + i * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.15, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playHint(): void {
    const out = this.getSfxDest();
    if (!out) return;
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.linearRampToValueAtTime(240, now + 0.14);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public dispose(): void {
    if (this.bgmInterval !== null) {
      window.clearInterval(this.bgmInterval);
      this.bgmInterval = null;
    }
    this.bgmActive = false;
    try {
      this.ambienceSource?.stop();
      this.sizzleSource?.stop();
    } catch {
      // Ignore already stopped sources
    }
    this.ambienceSource = null;
    this.ambienceGain = null;
    this.sizzleSource = null;
    this.sizzleGain = null;
    if (this.ctx) {
      this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }
}

// Synthesized 8-bit Web Audio arcade sound chip for City Connection

const NOTE_FREQ: Record<string, number> = {
  C3: 130.81, Db3: 138.59, D3: 146.83, Eb3: 155.56, E3: 164.81, F3: 174.61,
  Gb3: 185.0, G3: 196.0, Ab3: 207.65, A3: 220.0, Bb3: 233.08, B3: 246.94,
  C4: 261.63, Db4: 277.18, D4: 293.66, Eb4: 311.13, E4: 329.63, F4: 349.23,
  Gb4: 369.99, G4: 392.0, Ab4: 415.3, A4: 440.0, Bb4: 466.16, B4: 493.88,
  C5: 523.25, Db5: 554.37, D5: 587.33, Eb5: 622.25, E5: 659.25, F5: 698.46,
  Gb5: 739.99, G5: 783.99, Ab5: 830.61, A5: 880.0, Bb5: 932.33, B5: 987.77,
  C6: 1046.5,
};

// Upbeat 8-bit arcade melody inspired by City Connection's energetic highway theme
// (playful tribute to Tchaikovsky's Piano Concerto No. 1 motif in Db Major / Bb minor)
const BGM_LEAD: (string | null)[] = [
  // Phrase A
  'F5', null, 'Eb5', 'Db5', 'C5', null, 'Bb4', 'C5',
  'Db5', null, 'F5', null, 'Eb5', null, null, null,
  'Eb5', null, 'Db5', 'C5', 'Bb4', null, 'Ab4', 'Bb4',
  'C5', null, 'Eb5', null, 'Db5', null, null, null,
  // Phrase B (soaring highway chorus)
  'F5', 'F5', 'Gb5', 'Ab5', 'Bb5', null, 'Ab5', 'Gb5',
  'F5', null, 'Eb5', 'Db5', 'C5', null, 'Eb5', null,
  'Db5', null, 'C5', 'Bb4', 'C5', null, 'Eb5', 'Db5',
  'Bb4', null, null, null, 'C5', null, 'Eb5', null,
];

const BGM_BASS: (string | null)[] = [
  'Db3', 'Ab3', 'Db3', 'Ab3', 'C3', 'Ab3', 'C3', 'Ab3',
  'Bb3', 'F3', 'Bb3', 'F3', 'Eb3', 'Bb3', 'Eb3', 'Bb3',
  'Ab3', 'Eb3', 'Ab3', 'Eb3', 'Gb3', 'Db3', 'Gb3', 'Db3',
  'F3', 'C3', 'Ab3', 'Eb3', 'Db3', 'Ab3', 'Db3', 'F3',
  'Db3', 'Ab3', 'Db3', 'Ab3', 'Gb3', 'Db3', 'Gb3', 'Db3',
  'F3', 'C3', 'Bb3', 'F3', 'Eb3', 'Bb3', 'Ab3', 'Eb3',
  'Gb3', 'Db3', 'F3', 'C3', 'Eb3', 'Bb3', 'Ab3', 'Eb3',
  'Bb3', 'F3', 'Bb3', 'F3', 'Ab3', 'Eb3', 'Ab3', 'Eb3',
];

class ArcadeAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private musicEnabled = true;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmTempoMs = 135;
  private lastPaintSoundAt = 0;
  private noiseBuffer: AudioBuffer | null = null;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.28;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 0.4;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.28, this.ctx.currentTime, 0.02);
    }
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (!enabled) {
      this.stopMusic();
    }
  }

  public startMusic(tempoBoost = 0): void {
    this.unlock();
    if (!this.musicEnabled) return;
    this.stopMusic();
    this.bgmTempoMs = Math.max(98, 138 - tempoBoost * 8);
    this.bgmStep = 0;
    this.bgmTimer = window.setInterval(() => {
      this.tickMusic();
    }, this.bgmTempoMs);
  }

  public stopMusic(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private tickMusic(): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.musicEnabled) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const step = this.bgmStep % BGM_LEAD.length;
    const leadNote = BGM_LEAD[step];
    const bassNote = BGM_BASS[step];
    const dur = (this.bgmTempoMs / 1000) * 0.85;

    if (leadNote && NOTE_FREQ[leadNote]) {
      this.playTone(NOTE_FREQ[leadNote], 'square', now, dur * 1.05, 0.14);
    }
    if (bassNote && NOTE_FREQ[bassNote]) {
      this.playTone(NOTE_FREQ[bassNote], 'triangle', now, dur * 0.9, 0.22);
    }
    // Crisp arcade hi-hat / snare pulse on beats
    if (step % 4 === 2) {
      this.playNoise(now, 0.04, 4200, 0.06);
    } else if (step % 2 === 1) {
      this.playNoise(now, 0.02, 7500, 0.025);
    }

    this.bgmStep++;
  }

  private playTone(
    freq: number,
    type: OscillatorType,
    startTime: number,
    duration: number,
    volume: number,
    endFreq?: number
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    }
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  private playNoise(startTime: number, duration: number, filterFreq: number, volume: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(startTime);
    src.stop(startTime + duration + 0.01);
  }

  public playJump(high = false): void {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this.playTone(high ? 260 : 210, 'square', now, high ? 0.19 : 0.14, 0.22, high ? 740 : 540);
  }

  public playTurn(): void {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this.playNoise(now, 0.11, 2400, 0.14);
    this.playTone(340, 'sawtooth', now, 0.08, 0.08, 180);
  }

  public playPaintTick(): void {
    if (!this.ctx || this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastPaintSoundAt < 75) return;
    this.lastPaintSoundAt = nowMs;
    const now = this.ctx.currentTime;
    this.playTone(580 + Math.random() * 120, 'triangle', now, 0.04, 0.06, 760);
  }

  public playOilPickup(): void {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this.playTone(587.33, 'square', now, 0.07, 0.2);
    this.playTone(880, 'square', now + 0.07, 0.13, 0.22);
  }

  public playOilThrow(): void {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this.playTone(620, 'sawtooth', now, 0.11, 0.16, 200);
  }

  public playPoliceSpin(): void {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this.playTone(720, 'square', now, 0.08, 0.2, 420);
    this.playTone(420, 'square', now + 0.08, 0.08, 0.2, 820);
    this.playTone(820, 'square', now + 0.16, 0.09, 0.18, 360);
  }

  public playPoliceLaunch(): void {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this.playNoise(now, 0.16, 900, 0.25);
    this.playTone(523.25, 'square', now + 0.04, 0.08, 0.22);
    this.playTone(659.25, 'square', now + 0.11, 0.08, 0.22);
    this.playTone(783.99, 'square', now + 0.18, 0.09, 0.22);
    this.playTone(1046.5, 'square', now + 0.26, 0.18, 0.24);
  }

  public playBalloon(): void {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this.playTone(659.25, 'square', now, 0.07, 0.2);
    this.playTone(783.99, 'square', now + 0.07, 0.07, 0.2);
    this.playTone(1046.5, 'square', now + 0.14, 0.16, 0.24);
  }

  public playCatAlert(): void {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this.playTone(880, 'triangle', now, 0.11, 0.2, 1280);
    this.playTone(1240, 'triangle', now + 0.11, 0.12, 0.18, 720);
  }

  public playCeilingBonk(): void {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this.playNoise(now, 0.07, 1800, 0.18);
    this.playTone(210, 'square', now, 0.08, 0.2, 95);
  }

  public playCrash(): void {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this.playNoise(now, 0.34, 650, 0.32);
    this.playTone(300, 'sawtooth', now, 0.14, 0.24, 140);
    this.playTone(220, 'square', now + 0.15, 0.18, 0.2, 95);
    this.playTone(165, 'square', now + 0.34, 0.26, 0.18, 75);
  }

  public playStageClear(): void {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.1, 0.2, 0.3, 0.44, 0.56];
    const durs = [0.09, 0.09, 0.09, 0.13, 0.1, 0.34];
    notes.forEach((n, i) => {
      this.playTone(n, 'square', now + times[i], durs[i], 0.24);
      this.playTone(n / 2, 'triangle', now + times[i], durs[i], 0.2);
    });
  }

  public playGameOver(): void {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [392.0, 369.99, 349.23, 329.63, 261.63];
    notes.forEach((n, i) => {
      this.playTone(n, 'square', now + i * 0.17, i === notes.length - 1 ? 0.45 : 0.15, 0.22);
    });
  }
}

export const arcadeAudio = new ArcadeAudio();

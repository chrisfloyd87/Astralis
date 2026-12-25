// Procedural Web Audio API Engine: Cinematic Orchestral Soundtrack + Flight & Combat SFX

export type MusicMood = 'space' | 'surface' | 'combat' | 'station';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  private musicTimer: number | null = null;
  private stepIndex = 0;
  private mood: MusicMood = 'space';
  private muted = false;
  private musicVolume = 0.42;
  private sfxVolume = 0.65;
  private initialized = false;
  private readonly MAX_MASTER_GAIN = 0.72;

  // Lydian & Dorian cosmic chord progressions (Hz)
  private readonly SPACE_CHORDS = [
    [130.81, 196.0, 246.94, 293.66, 369.99], // Cmaj9#11
    [146.83, 220.0, 293.66, 369.99, 440.0], // Dadd9
    [110.0, 164.81, 220.0, 261.63, 329.63], // Am9
    [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
  ];

  private readonly COMBAT_CHORDS = [
    [110.0, 164.81, 220.0, 261.63],
    [116.54, 174.61, 233.08, 293.66],
    [98.0, 146.83, 196.0, 233.08],
    [130.81, 196.0, 246.94, 311.13],
  ];

  private readonly SURFACE_CHORDS = [
    [146.83, 220.0, 261.63, 329.63, 440.0], // Dm9
    [174.61, 220.0, 293.66, 349.23, 440.0], // F6/9
    [130.81, 220.0, 261.63, 329.63, 392.0], // Cadd9
    [196.0, 246.94, 293.66, 392.0, 440.0], // G6
  ];

  public init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      // Gentle master limiter + capped master GainNode prevents any audio clipping
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.006;
      this.compressor.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.MAX_MASTER_GAIN;
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicVolume;
      this.musicGain.connect(this.compressor);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume;
      this.sfxGain.connect(this.compressor);

      // Pre-generate 1.2s white-noise buffer once for filtered scan & braking hiss
      const noiseLen = Math.floor(this.ctx.sampleRate * 1.2);
      const nb = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
      const ch = nb.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) {
        ch[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = nb;

      // Continuous velocity-mapped engine thruster bed
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 140;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.03;

      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 54;

      this.engineSubOsc = this.ctx.createOscillator();
      this.engineSubOsc.type = 'sine';
      this.engineSubOsc.frequency.value = 36;

      this.engineOsc.connect(this.engineFilter);
      this.engineSubOsc.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.sfxGain);

      this.engineOsc.start();
      this.engineSubOsc.start();

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }

      this.initialized = true;
      this.startOrchestralLoop();
    } catch {
      // Browser audio blocked until user gesture
    }
  }

  public setMood(mood: MusicMood) {
    this.mood = mood;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    this.applyMasterGain();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicVolume(v: number) {
    this.musicVolume = Math.max(0, Math.min(1, v));
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicVolume, this.ctx.currentTime, 0.08);
    }
  }

  public setSfxVolume(v: number) {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.08);
    }
  }

  private applyMasterGain() {
    if (!this.masterGain || !this.ctx) return;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.MAX_MASTER_GAIN, this.ctx.currentTime, 0.05);
  }

  public updateEngine(speedRatio: number, boosting: boolean, surfaceMode: boolean) {
    if (!this.initialized || !this.ctx || !this.engineOsc || !this.engineSubOsc || !this.engineGain || !this.engineFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1.5, speedRatio));
    const baseFreq = surfaceMode ? 44 : 52;
    this.engineOsc.frequency.setTargetAtTime(baseFreq + clamped * 68 + (boosting ? 35 : 0), now, 0.08);
    this.engineSubOsc.frequency.setTargetAtTime(32 + clamped * 26 + (boosting ? 14 : 0), now, 0.08);
    this.engineFilter.frequency.setTargetAtTime(120 + clamped * 380 + (boosting ? 420 : 0), now, 0.08);
    this.engineGain.gain.setTargetAtTime(
      surfaceMode ? 0.015 + clamped * 0.03 : 0.025 + clamped * 0.065 + (boosting ? 0.05 : 0),
      now,
      0.08,
    );
  }

  private startOrchestralLoop() {
    if (this.musicTimer !== null) return;
    const scheduleBar = () => {
      if (this.ctx && this.musicGain && !this.muted && this.ctx.state === 'running') {
        const chords =
          this.mood === 'combat'
            ? this.COMBAT_CHORDS
            : this.mood === 'surface'
              ? this.SURFACE_CHORDS
              : this.SPACE_CHORDS;
        const chord = chords[this.stepIndex % chords.length];
        this.playStringPad(chord, this.mood === 'combat' ? 3.2 : 5.4);
        if (this.mood === 'combat') {
          this.playBrassPulse(chord[0] * 0.5);
        } else {
          this.playCelestaMotif(chord);
        }
        this.stepIndex++;
      }
      this.musicTimer = window.setTimeout(scheduleBar, this.mood === 'combat' ? 2800 : 4800);
    };
    scheduleBar();
  }

  private playStringPad(freqs: number[], duration: number) {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.linearRampToValueAtTime(1100, now + duration * 0.45);
    filter.frequency.linearRampToValueAtTime(480, now + duration);

    const padGain = this.ctx.createGain();
    padGain.gain.setValueAtTime(0.0001, now);
    padGain.gain.linearRampToValueAtTime(0.075, now + 1.3);
    padGain.gain.setValueAtTime(0.065, now + duration - 1.2);
    padGain.gain.exponentialRampToValueAtTime(0.0001, now + duration + 0.4);

    filter.connect(padGain);
    padGain.connect(this.musicGain);

    freqs.forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.detune.setValueAtTime((idx % 2 === 0 ? 1 : -1) * (4 + idx * 1.5), now);
      const voiceGain = this.ctx.createGain();
      voiceGain.gain.value = idx === 0 ? 0.35 : 0.16;
      osc.connect(voiceGain);
      voiceGain.connect(filter);
      osc.start(now);
      osc.stop(now + duration + 0.5);
    });
  }

  private playCelestaMotif(chord: number[]) {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const notes = [chord[2] * 2, chord[3] * 2, chord[4] ? chord[4] * 2 : chord[1] * 4];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.musicGain) return;
      const t = now + 0.6 + i * 0.85;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.045, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);

      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 2.0);
    });
  }

  private playBrassPulse(rootFreq: number) {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    for (let beat = 0; beat < 4; beat++) {
      const t = now + beat * 0.68;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(rootFreq, t);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, t);
      filter.frequency.exponentialRampToValueAtTime(120, t + 0.45);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.56);
    }
  }

  public playLaser(variant: 'pulse' | 'plasma' | 'railgun' | 'ion' = 'pulse') {
    this.init();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    if (variant === 'railgun') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.24);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    } else if (variant === 'plasma') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.2);
      g.gain.setValueAtTime(0.2, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    } else if (variant === 'ion') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1280, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.18);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    } else {
      osc.type = 'square';
      osc.frequency.setValueAtTime(780, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.13);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    }

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playExplosion() {
    this.init();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const bufferSize = this.ctx.sampleRate * 0.45;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(70, now + 0.42);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    noise.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    noise.start(now);
  }

  public playWarpJump() {
    this.init();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(60, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.75);
    osc.frequency.exponentialRampToValueAtTime(48, now + 1.35);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(1600, now + 0.75);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.26, now + 0.65);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.4);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 1.45);
  }

  public playChime(type: 'craft' | 'mine' | 'dock' | 'alert' = 'craft') {
    this.init();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes =
      type === 'alert'
        ? [340, 260]
        : type === 'mine'
          ? [520, 680]
          : type === 'dock'
            ? [392, 494, 587]
            : [523.25, 659.25, 783.99];
    notes.forEach((n, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.08;
      const osc = this.ctx.createOscillator();
      osc.type = type === 'alert' ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(n, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  /**
   * Directional anomaly beacon ping:
   * - Crisp sine + soft triangle harmonic with short exponential decay
   * - Pitch scales smoothly 420Hz -> 880Hz with alignment (0..1) and proximity (0..1)
   * - Stereo panned left/right via StereoPannerNode based on relative heading bearing
   */
  public playBeaconPing(alignment: number, proximity: number, stereoPan: number) {
    if (!this.initialized || !this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') {
      return;
    }
    const now = this.ctx.currentTime;
    const alignClamped = Math.max(0, Math.min(1, alignment));
    const proxClamped = Math.max(0, Math.min(1, proximity));
    const blend = Math.max(0, Math.min(1, alignClamped * 0.72 + proxClamped * 0.28));

    // Smooth pitch range: 420Hz (off-axis / distant) -> 880Hz (aligned / close)
    const freq = 420 + blend * 460;
    const peakGain = 0.045 + blend * 0.075;
    const decay = 0.19 - blend * 0.055; // snappier decay when tightly locked

    const primaryOsc = this.ctx.createOscillator();
    primaryOsc.type = 'sine';
    primaryOsc.frequency.setValueAtTime(freq, now);
    primaryOsc.frequency.exponentialRampToValueAtTime(freq * 1.012, now + 0.035);

    const harmonicOsc = this.ctx.createOscillator();
    harmonicOsc.type = 'triangle';
    harmonicOsc.frequency.setValueAtTime(freq * 1.5, now);

    const primaryEnv = this.ctx.createGain();
    primaryEnv.gain.setValueAtTime(0.0001, now);
    primaryEnv.gain.linearRampToValueAtTime(peakGain, now + 0.008);
    primaryEnv.gain.exponentialRampToValueAtTime(0.0001, now + decay);

    const harmonicEnv = this.ctx.createGain();
    harmonicEnv.gain.setValueAtTime(0.0001, now);
    harmonicEnv.gain.linearRampToValueAtTime(peakGain * 0.26, now + 0.006);
    harmonicEnv.gain.exponentialRampToValueAtTime(0.0001, now + decay * 0.75);

    primaryOsc.connect(primaryEnv);
    harmonicOsc.connect(harmonicEnv);

    // Subtle stereo panning left/right of ship heading
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.82, Math.min(0.82, stereoPan)), now);
      primaryEnv.connect(panner);
      harmonicEnv.connect(panner);
      panner.connect(this.sfxGain);
    } else {
      primaryEnv.connect(this.sfxGain);
      harmonicEnv.connect(this.sfxGain);
    }

    primaryOsc.start(now);
    harmonicOsc.start(now);
    primaryOsc.stop(now + decay + 0.03);
    harmonicOsc.stop(now + decay + 0.02);
  }

  /**
   * Soft filtered-noise hiss for Deep Scan pulses and RCS braking/reversing
   */
  public playFilteredNoiseHiss(kind: 'scan' | 'brake', intensity = 1) {
    if (kind === 'scan') this.init();
    if (!this.initialized || !this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted || this.ctx.state !== 'running') {
      return;
    }
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    const clampedIntensity = Math.max(0.2, Math.min(1.2, intensity));

    if (kind === 'scan') {
      filter.type = 'bandpass';
      filter.Q.value = 3.2;
      filter.frequency.setValueAtTime(880, now);
      filter.frequency.exponentialRampToValueAtTime(2450, now + 0.16);
      filter.frequency.exponentialRampToValueAtTime(640, now + 0.36);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.065 * clampedIntensity, now + 0.045);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

      // Subtle radio carrier whisper accompanying the scan sweep
      const carrier = this.ctx.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(520, now);
      carrier.frequency.exponentialRampToValueAtTime(840, now + 0.24);
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.0001, now);
      cg.gain.linearRampToValueAtTime(0.038, now + 0.03);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      carrier.connect(cg);
      cg.connect(this.sfxGain);
      carrier.start(now);
      carrier.stop(now + 0.3);

      src.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      src.start(now, Math.random() * 0.4, 0.42);
    } else {
      filter.type = 'bandpass';
      filter.Q.value = 1.6;
      filter.frequency.setValueAtTime(680, now);
      filter.frequency.exponentialRampToValueAtTime(340, now + 0.18);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.034 * clampedIntensity, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

      src.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      src.start(now, Math.random() * 0.6, 0.22);
    }
  }

  /**
   * Quiet, non-intrusive low-fuel warning chirp synced to the HUD amber/crimson edge vignette
   */
  public playLowFuelChirp() {
    if (!this.initialized || !this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') {
      return;
    }
    const now = this.ctx.currentTime;
    const notes = [510, 392];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.12;
      const osc = this.ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.042, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);

      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  public playBeaconResolved(rewardType: 'fuel_cache' | 'data_shard' | 'captains_log') {
    this.init();
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes =
      rewardType === 'fuel_cache'
        ? [440, 554.37, 659.25]
        : rewardType === 'data_shard'
          ? [523.25, 659.25, 880, 1046.5]
          : [392, 493.88, 587.33, 783.99];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.075;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.085, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.35);
    });
  }

  public playRefuelChime() {
    this.init();
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [349.23, 440, 523.25].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.09;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.075, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.31);
    });
  }

  public dispose() {
    if (this.musicTimer !== null) {
      clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
  }
}

export const audioEngine = new AudioEngine();

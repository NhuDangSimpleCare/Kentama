// Modern Cozy-Anime / Nintendo-Inspired Game Audio Engine
// Pure FM Electric Piano (Rhodes), Wooden Marimba/Kalimba, Juicy Tactile UI Pops,
// Sparkle Bell Chimes, and Upbeat 108 BPM Kawaii Lo-fi Game BGM (zero harsh sawtooth waves).

export type BgmMode = "off" | "builtin" | "file";

// Cheerful C-Major pentatonic UI pop ladder
const POP_NOTES = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

// Upbeat 64-step (8-bar, 8th-note grid @ 108 BPM) Bright Kawaii Marimba + Rhodes melody (C Major / Fmaj7)
const BGM_MELODY: (number | null)[] = [
  // Bar 1 (Fmaj7)
  659.25, null, 783.99, null, 880.0, 783.99, 659.25, 523.25,
  // Bar 2 (G6)
  587.33, null, 659.25, 783.99, null, 659.25, 587.33, null,
  // Bar 3 (Em7)
  493.88, null, 587.33, 659.25, 783.99, null, 987.77, 880.0,
  // Bar 4 (Am9)
  783.99, null, 659.25, null, 523.25, 587.33, 659.25, null,
  // Bar 5 (Fmaj7)
  880.0, null, 783.99, 880.0, 1046.5, null, 880.0, 783.99,
  // Bar 6 (G6)
  659.25, null, 783.99, null, 587.33, 659.25, 783.99, null,
  // Bar 7 (Dm9 -> G13)
  659.25, 587.33, 523.25, 587.33, 659.25, null, 783.99, 880.0,
  // Bar 8 (Cmaj9 resolution)
  1046.5, null, 783.99, null, 659.25, null, null, null,
];

// Lush City-Pop / Anime Lo-fi Chords (Fmaj7 -> G6 -> Em7 -> Am9)
const BGM_CHORDS: number[][] = [
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [196.0, 246.94, 293.66, 329.63], // G6
  [164.81, 196.0, 246.94, 293.66], // Em7
  [220.0, 261.63, 329.63, 392.0],  // Am7
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [196.0, 246.94, 293.66, 329.63], // G6
  [146.83, 220.0, 261.63, 329.63], // Dm9
  [130.81, 196.0, 246.94, 329.63], // Cmaj7
];

class CozyAnimeAudioEngine {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  public enabled = true;
  public bgmMode: BgmMode = "builtin";
  public bgmVolume = 0.34;
  private speechDucked = false;

  private bgmPlaying = false;
  private schedulerTimer: ReturnType<typeof setInterval> | null = null;
  private nextStepTime = 0;
  private currentStep = 0;
  private popIdx = 0;
  private tickAlt = false;

  private customAudio: HTMLAudioElement | null = null;
  private customUrl: string | null = null;

  public init() {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Studio Mastering Chain: Warmth + Soft Limiter
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 20;
      compressor.ratio.value = 3.5;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.14;

      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.92;
      masterGain.connect(compressor);
      compressor.connect(ctx.destination);

      const sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.95;
      sfxBus.connect(masterGain);

      const bgmBus = ctx.createGain();
      bgmBus.gain.value = this.bgmVolume;
      bgmBus.connect(masterGain);

      // Silky short room reverb (0.95s — crisp modern game mix, never muddy!)
      const reverb = ctx.createConvolver();
      reverb.buffer = this.createRoomImpulse(ctx, 0.95, 3.2);
      const revFilter = ctx.createBiquadFilter();
      revFilter.type = "lowpass";
      revFilter.frequency.value = 4200;

      const reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.24;
      reverbSend.connect(reverb);
      reverb.connect(revFilter);
      revFilter.connect(masterGain);

      this.noiseBuffer = this.createNoiseBuffer(ctx, 1.0);
      this.sfxBus = sfxBus;
      this.bgmBus = bgmBus;
      this.reverbSend = reverbSend;
    }

    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    return buf;
  }

  private createRoomImpulse(ctx: AudioContext, dur: number, decay: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  // ==================== MODERN COZY-ANIME INSTRUMENTS ====================

  /**
   * Warm Wooden Marimba / Kalimba (clean sine fundamental + quick 4x wooden mallet overtone)
   */
  private playMarimba(
    freq: number,
    time: number,
    volume = 0.2,
    duration = 0.34,
    pan = 0,
    bus: "sfx" | "bgm" = "sfx"
  ) {
    if (!this.ctx || !this.sfxBus || !this.bgmBus || !this.reverbSend) return;
    const ctx = this.ctx;
    const dest = bus === "bgm" ? this.bgmBus : this.sfxBus;

    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, time);
    out.gain.linearRampToValueAtTime(volume, time + 0.003);
    out.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    // Warm resonant wooden body
    const osc1 = ctx.createOscillator();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(freq, time);

    // Quick woody mallet 4th harmonic (dies in 35ms)
    const osc2 = ctx.createOscillator();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(freq * 4, time);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(volume * 0.22, time);
    g2.gain.exponentialRampToValueAtTime(0.0001, time + 0.035);

    osc1.connect(out);
    osc2.connect(g2);
    g2.connect(out);

    if (typeof ctx.createStereoPanner === "function") {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      out.connect(p);
      p.connect(dest);
      const rev = ctx.createGain();
      rev.gain.value = 0.22;
      p.connect(rev);
      rev.connect(this.reverbSend);
    } else {
      out.connect(dest);
    }

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + duration + 0.02);
    osc2.stop(time + 0.05);
  }

  /**
   * Glossy FM Electric Piano / Rhodes Tine (classic Nintendo / Persona / Lo-fi anime vibe)
   */
  private playRhodes(
    freq: number,
    time: number,
    volume = 0.14,
    duration = 0.85,
    bus: "sfx" | "bgm" = "bgm"
  ) {
    if (!this.ctx || !this.sfxBus || !this.bgmBus || !this.reverbSend) return;
    const ctx = this.ctx;
    const dest = bus === "bgm" ? this.bgmBus : this.sfxBus;

    // 2-op FM bell-tine attack -> warm sine sustain
    const carrier = ctx.createOscillator();
    carrier.type = "sine";
    carrier.frequency.setValueAtTime(freq, time);

    const mod = ctx.createOscillator();
    mod.type = "sine";
    mod.frequency.setValueAtTime(freq * 2, time);

    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(freq * 0.9, time);
    modGain.gain.exponentialRampToValueAtTime(0.1, time + 0.18);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(volume, time + 0.008);
    env.gain.exponentialRampToValueAtTime(volume * 0.35, time + 0.25);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    env.connect(dest);

    const rev = ctx.createGain();
    rev.gain.value = 0.32;
    env.connect(rev);
    rev.connect(this.reverbSend);

    carrier.start(time);
    mod.start(time);
    carrier.stop(time + duration + 0.03);
    mod.stop(time + 0.22);
  }

  /**
   * Soft Lo-fi Kick Drum
   */
  private playSoftKick(time: number, volume = 0.26, bus: "sfx" | "bgm" = "bgm") {
    if (!this.ctx || !this.sfxBus || !this.bgmBus) return;
    const ctx = this.ctx;
    const dest = bus === "bgm" ? this.bgmBus : this.sfxBus;

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(128, time);
    osc.frequency.exponentialRampToValueAtTime(46, time + 0.075);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(volume, time + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.17);

    osc.connect(g);
    g.connect(dest);
    osc.start(time);
    osc.stop(time + 0.19);
  }

  /**
   * Crisp Lo-fi Closed Hi-Hat / Brush
   */
  private playHiHat(time: number, volume = 0.055, open = false) {
    if (!this.ctx || !this.bgmBus || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 6800;

    const dur = open ? 0.11 : 0.036;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(volume, time + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    src.connect(hp);
    hp.connect(g);
    g.connect(this.bgmBus);
    src.start(time);
    src.stop(time + dur + 0.02);
  }

  /**
   * Airy Whoosh Transition Sweep
   */
  private playWhoosh(time: number, volume = 0.14) {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(420, time);
    bp.frequency.exponentialRampToValueAtTime(2800, time + 0.14);
    bp.frequency.exponentialRampToValueAtTime(900, time + 0.24);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(volume, time + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.25);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start(time);
    src.stop(time + 0.27);
  }

  // ==================== PUBLIC TACTILE GAME SFX ====================

  // Juicy Nintendo/Animal-Crossing bubble-marimba pop on UI & part select
  public pop() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx || !this.sfxBus) return;
      const now = this.ctx.currentTime;
      const note = POP_NOTES[this.popIdx % POP_NOTES.length];
      this.popIdx = (this.popIdx + 1) % POP_NOTES.length;

      // Crisp upward bubble chirp (22ms)
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(note * 0.72, now);
      osc.frequency.exponentialRampToValueAtTime(note, now + 0.024);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.22, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.13);

      // Subtle warm marimba ring underneath
      this.playMarimba(note * 1.5, now + 0.01, 0.09, 0.18, 0, "sfx");
    } catch {
      // ignore
    }
  }

  // Clean modern anime swoosh + sparkle chime on phase transition
  public clapper() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.playWhoosh(now, 0.15);
      this.playRhodes(783.99, now + 0.03, 0.14, 0.36, "sfx"); // G5
      this.playRhodes(1174.66, now + 0.11, 0.16, 0.48, "sfx"); // D6
    } catch {
      // ignore
    }
  }

  // Satisfying tactile Nintendo-Switch snap + warm low thump on submit
  public stamp() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.playSoftKick(now, 0.34, "sfx");
      this.playMarimba(1318.5, now + 0.008, 0.16, 0.09, 0, "sfx");
    } catch {
      // ignore
    }
  }

  // Alternating wristwatch tick-tock (urgent adds crisp double chime pulse)
  public tick(urgent = false) {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.tickAlt = !this.tickAlt;
      if (urgent) {
        this.playMarimba(this.tickAlt ? 1174.66 : 987.77, now, 0.16, 0.08, 0, "sfx");
        this.playSoftKick(now, 0.16, "sfx");
      } else {
        this.playMarimba(this.tickAlt ? 880 : 740, now, 0.08, 0.06, 0, "sfx");
      }
    } catch {
      // ignore
    }
  }

  // Joyful Nintendo / Duolingo-style sparkle victory fanfare (C Major 9th arpeggio)
  public win() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.playSoftKick(now, 0.24, "sfx");
      const fanfare = [523.25, 659.25, 783.99, 987.77, 1046.5]; // C5 E5 G5 B5 C6
      fanfare.forEach((f, i) => {
        const pan = -0.3 + i * 0.15;
        this.playMarimba(f, now + i * 0.065, 0.18, 0.42, pan, "sfx");
        this.playRhodes(f, now + i * 0.065, 0.13, 0.72, "sfx");
      });
      // Final shimmering high sparkle
      this.playRhodes(1567.98, now + 0.34, 0.11, 0.9, "sfx"); // G6
    } catch {
      // ignore
    }
  }

  // Playful, cute anime "Nope / Boing!" downward cadence (matches ✕ crossed-arms pose!)
  public lose() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.playMarimba(440.0, now, 0.18, 0.22, -0.18, "sfx");       // A4
      this.playRhodes(392.0, now + 0.11, 0.15, 0.26, "sfx");        // G4
      this.playMarimba(329.63, now + 0.22, 0.2, 0.42, 0.18, "sfx"); // E4
      this.playSoftKick(now + 0.22, 0.18, "sfx");
    } catch {
      // ignore
    }
  }

  // ==================== BGM ENGINE (108 BPM COZY ANIME LO-FI GROOVE) ====================

  public setCustomBgmFile(file: File) {
    if (this.customUrl) URL.revokeObjectURL(this.customUrl);
    this.customUrl = URL.createObjectURL(file);
    if (!this.customAudio && typeof Audio !== "undefined") {
      this.customAudio = new Audio();
      this.customAudio.loop = true;
    }
    if (this.customAudio) {
      this.customAudio.src = this.customUrl;
      this.customAudio.volume = this.bgmVolume;
    }
    this.bgmMode = "file";
  }

  public hasCustomFile(): boolean {
    return Boolean(this.customUrl);
  }

  public setBgmVolume(vol: number) {
    this.bgmVolume = Math.min(1, Math.max(0, vol));
    if (this.customAudio) this.customAudio.volume = this.bgmVolume;
    if (this.ctx && this.bgmBus && this.bgmPlaying) {
      this.bgmBus.gain.setTargetAtTime(this.bgmVolume, this.ctx.currentTime, 0.06);
    }
  }

  public isBgmPlaying(): boolean {
    return this.bgmPlaying;
  }

  private scheduleBgmStep(stepIdx: number, time: number) {
    const stepInLoop = stepIdx % BGM_MELODY.length;
    const stepInBar = stepInLoop % 8;

    // 1. Warm Rhodes City-Pop chords on beat 1 (and gentle bounce on beat 3.5)
    if (stepInBar === 0) {
      const chordIdx = Math.floor(stepInLoop / 8) % BGM_CHORDS.length;
      const chord = BGM_CHORDS[chordIdx];
      chord.forEach((f, idx) => {
        this.playRhodes(f, time + idx * 0.018, 0.072, 1.85, "bgm");
      });
    }

    // 2. Bouncy Kawaii Marimba lead melody
    const note = BGM_MELODY[stepInLoop];
    if (note) {
      const accent = stepInBar === 0 || stepInBar === 4 ? 1.0 : 0.82;
      const pan = Math.sin(stepInLoop * 0.5) * 0.28;
      this.playMarimba(note, time, 0.135 * accent, 0.36, pan, "bgm");
    }

    // 3. Cozy Lo-fi Pop Groove (soft kick on 1 & 3.5, light brush hi-hat on off-beats)
    if (stepInBar === 0 || stepInBar === 5) {
      this.playSoftKick(time, stepInBar === 0 ? 0.19 : 0.13, "bgm");
    }
    if (stepInBar === 2 || stepInBar === 6) {
      this.playHiHat(time, 0.055, stepInBar === 6);
    } else if (stepInBar === 4) {
      this.playHiHat(time, 0.032, false);
    }
  }

  public startBgm() {
    this.stopBgm();
    if (!this.enabled || this.bgmMode === "off") return;

    if (this.bgmMode === "file") {
      if (!this.customAudio || !this.customUrl) return;
      this.customAudio.volume = this.bgmVolume;
      this.customAudio.play().catch(() => {});
      this.bgmPlaying = true;
      return;
    }

    if (this.bgmMode === "builtin") {
      this.init();
      if (!this.ctx || !this.bgmBus) return;
      this.bgmPlaying = true;
      this.currentStep = 0;

      const now = this.ctx.currentTime;
      this.bgmBus.gain.cancelScheduledValues(now);
      this.bgmBus.gain.setValueAtTime(0.0001, now);
      this.bgmBus.gain.linearRampToValueAtTime(Math.max(0.001, this.bgmVolume), now + 0.6);

      const eighthDur = 60 / 108 / 2; // Upbeat 108 BPM eighth-note (~0.278s)
      this.nextStepTime = now + 0.05;

      const lookahead = () => {
        if (!this.bgmPlaying || !this.enabled || !this.ctx) return;
        while (this.nextStepTime < this.ctx.currentTime + 0.18) {
          this.scheduleBgmStep(this.currentStep, this.nextStepTime);
          this.nextStepTime += eighthDur;
          this.currentStep++;
        }
      };

      lookahead();
      this.schedulerTimer = setInterval(lookahead, 55);
    }
  }

  public setSpeechDuck(ducked: boolean) {
    this.speechDucked = ducked;
    if (!this.bgmPlaying) return;
    const factor = ducked ? 0.38 : 1.0;
    const target = Math.max(0.001, this.bgmVolume * factor);
    if (this.ctx && this.bgmBus) {
      const now = this.ctx.currentTime;
      this.bgmBus.gain.cancelScheduledValues(now);
      this.bgmBus.gain.setTargetAtTime(target, now, 0.12);
    }
    if (this.customAudio) {
      this.customAudio.volume = Math.min(1, target);
    }
  }

  public stopBgm() {
    this.bgmPlaying = false;
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.ctx && this.bgmBus) {
      const now = this.ctx.currentTime;
      this.bgmBus.gain.cancelScheduledValues(now);
      this.bgmBus.gain.setTargetAtTime(0.0001, now, 0.08);
    }
    if (this.customAudio) {
      this.customAudio.pause();
    }
  }
}

export const audioEngine = new CozyAnimeAudioEngine();

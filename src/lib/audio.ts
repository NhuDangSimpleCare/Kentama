// Studio-grade Web Audio API Japanese Acoustic Engine
// Physical-modeled Koto plucks, Hyoshigi oak clappers, Taiko drum, Mokugyo woodblock,
// Furin glass wind chimes, procedural Kyoto hall convolution reverb, and 4-layer BGM sequencer.

export type BgmMode = "off" | "builtin" | "file";

// Yo-pentatonic (D minor / F major Japanese folk palette)
const UI_POP_SCALE = [587.33, 659.25, 783.99, 880.0, 1046.5]; // D5, E5, G5, A5, C6

// 32-step (8-bar, 8th-note grid @ 88 BPM) Kyoto Atelier Koto melody (null = rest for natural breathing)
const BGM_MELODY: (number | null)[] = [
  // Bar 1 (Dm9)
  587.33, null, 659.25, 783.99, 880.0, null, 783.99, 659.25,
  // Bar 2 (Bbmaj7)
  587.33, null, 440.0, null, 523.25, 587.33, 659.25, null,
  // Bar 3 (C6)
  783.99, null, 880.0, 1046.5, 880.0, null, 783.99, 659.25,
  // Bar 4 (Am7)
  523.25, null, 440.0, null, 392.0, null, 440.0, null,
  // Bar 5 (Dm9)
  587.33, 659.25, 783.99, null, 1046.5, null, 880.0, 783.99,
  // Bar 6 (Bbmaj7)
  659.25, null, 587.33, 523.25, 440.0, null, 587.33, null,
  // Bar 7 (C6 -> A7sus4)
  659.25, null, 783.99, 880.0, 783.99, 659.25, 587.33, 523.25,
  // Bar 8 (Dm9 resolution)
  587.33, null, null, 440.0, 587.33, null, null, null,
];

// 4-bar chord progression (changes every 8 eighth-notes): Dm9 -> Bbmaj7 -> C6 -> Am7
const BGM_CHORDS: number[][] = [
  [146.83, 220.0, 261.63, 329.63], // Dm9 (D3, A3, C4, E4)
  [116.54, 174.61, 220.0, 293.66], // Bbmaj7 (Bb2, F3, A3, D4)
  [130.81, 196.0, 220.0, 329.63],  // C6 (C3, G3, A3, E4)
  [110.0, 164.81, 196.0, 261.63],  // Am7 (A2, E3, G3, C4)
];

class JapaneseAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  public enabled = true;
  public bgmMode: BgmMode = "builtin";
  public bgmVolume = 0.36;

  private bgmPlaying = false;
  private schedulerTimer: ReturnType<typeof setInterval> | null = null;
  private nextStepTime = 0;
  private currentStep = 0;
  private popStepIdx = 0;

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

      // Master Studio Bus: Gentle warmth EQ -> Limiter/Compressor -> Output
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.16;

      const masterEqLow = ctx.createBiquadFilter();
      masterEqLow.type = "lowshelf";
      masterEqLow.frequency.value = 180;
      masterEqLow.gain.value = 2.2;

      const masterEqHigh = ctx.createBiquadFilter();
      masterEqHigh.type = "highshelf";
      masterEqHigh.frequency.value = 6500;
      masterEqHigh.gain.value = -1.8; // Smooth out digital harshness

      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.9;

      masterGain.connect(masterEqLow);
      masterEqLow.connect(masterEqHigh);
      masterEqHigh.connect(compressor);
      compressor.connect(ctx.destination);

      // Separate SFX & BGM buses
      const sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.92;
      sfxBus.connect(masterGain);

      const bgmBus = ctx.createGain();
      bgmBus.gain.value = this.bgmVolume;
      bgmBus.connect(masterGain);

      // Procedural Kyoto Wooden Hall Convolution Reverb (1.75s warm stereo room)
      const reverbNode = ctx.createConvolver();
      reverbNode.buffer = this.createHallImpulse(ctx, 1.75, 2.8);

      const reverbFilter = ctx.createBiquadFilter();
      reverbFilter.type = "lowpass";
      reverbFilter.frequency.value = 3400;

      const reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.34;
      reverbSend.connect(reverbNode);
      reverbNode.connect(reverbFilter);
      reverbFilter.connect(masterGain);

      // Shared white-noise buffer for organic wooden/pick/brush transients
      this.noiseBuffer = this.createNoiseBuffer(ctx, 1.2);
      this.masterGain = masterGain;
      this.sfxBus = sfxBus;
      this.bgmBus = bgmBus;
      this.reverbNode = reverbNode;
      this.reverbSend = reverbSend;
    }

    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createHallImpulse(
    ctx: AudioContext,
    duration: number,
    decay: number
  ): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Soft pre-delay + smooth exponential room tail
        const env = i < rate * 0.012 ? i / (rate * 0.012) : Math.pow(1 - t, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return impulse;
  }

  // ==================== PHYSICAL-MODELED JAPANESE INSTRUMENTS ====================

  /**
   * Silk-stringed Japanese Koto pluck:
   * - Brief pick transient (filtered noise burst)
   * - Rich harmonic body (detuned sawtooth + triangle) through a fast-closing lowpass filter
   * - Natural stereo pan + warm Kyoto hall reverb send
   */
  private playKoto(
    freq: number,
    time: number,
    volume = 0.22,
    duration = 1.15,
    pan = 0,
    bus: "sfx" | "bgm" = "sfx",
    bendSemitones = 0
  ) {
    if (!this.ctx || !this.sfxBus || !this.bgmBus || !this.reverbSend) return;
    const ctx = this.ctx;
    const dest = bus === "bgm" ? this.bgmBus : this.sfxBus;

    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, time);
    out.gain.linearRampToValueAtTime(volume, time + 0.004);
    out.gain.exponentialRampToValueAtTime(volume * 0.36, time + 0.14);
    out.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    // Dynamic string brightness filter (bright plectrum attack -> warm woody sustain)
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.value = 1.8;
    lp.frequency.setValueAtTime(Math.min(7200, freq * 7.5), time);
    lp.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.6), time + 0.24);

    // Dual slightly detuned oscillators for authentic silk-string shimmer
    const osc1 = ctx.createOscillator();
    osc1.type = "sawtooth";
    const osc2 = ctx.createOscillator();
    osc2.type = "triangle";

    const startFreq = bendSemitones
      ? freq * Math.pow(2, bendSemitones / 12)
      : freq;
    osc1.frequency.setValueAtTime(startFreq, time);
    osc2.frequency.setValueAtTime(startFreq * 2.002, time); // subtle 2nd harmonic
    if (bendSemitones) {
      osc1.frequency.exponentialRampToValueAtTime(freq, time + 0.09);
      osc2.frequency.exponentialRampToValueAtTime(freq * 2.002, time + 0.09);
    }

    const g1 = ctx.createGain();
    g1.gain.value = 0.72;
    const g2 = ctx.createGain();
    g2.gain.value = 0.28;

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(lp);
    g2.connect(lp);

    // Plectrum (tsume) pick transient
    if (this.noiseBuffer) {
      const pick = ctx.createBufferSource();
      pick.buffer = this.noiseBuffer;
      const pickBp = ctx.createBiquadFilter();
      pickBp.type = "bandpass";
      pickBp.frequency.value = Math.min(4800, freq * 4);
      pickBp.Q.value = 2.4;
      const pickGain = ctx.createGain();
      pickGain.gain.setValueAtTime(volume * 0.45, time);
      pickGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.018);
      pick.connect(pickBp);
      pickBp.connect(pickGain);
      pickGain.connect(out);
      pick.start(time);
      pick.stop(time + 0.025);
    }

    lp.connect(out);

    if (typeof ctx.createStereoPanner === "function") {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      out.connect(panner);
      panner.connect(dest);
      const revTap = ctx.createGain();
      revTap.gain.value = bus === "bgm" ? 0.42 : 0.28;
      panner.connect(revTap);
      revTap.connect(this.reverbSend);
    } else {
      out.connect(dest);
    }

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + duration + 0.04);
    osc2.stop(time + duration + 0.04);
  }

  /**
   * Authentic oak wood clack / Hyoshigi / Mokugyo woodblock using narrow-Q resonant formants
   */
  private playWoodHit(
    time: number,
    baseFreq: number,
    volume = 0.24,
    decay = 0.055,
    bus: "sfx" | "bgm" = "sfx"
  ) {
    if (!this.ctx || !this.sfxBus || !this.bgmBus || !this.reverbSend) return;
    const ctx = this.ctx;
    const dest = bus === "bgm" ? this.bgmBus : this.sfxBus;

    // Two inharmonic wooden resonant modes (1.0x and 2.58x)
    const freqs = [baseFreq, baseFreq * 2.58];
    const gains = [volume, volume * 0.45];

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f * 1.06, time);
      osc.frequency.exponentialRampToValueAtTime(f, time + 0.012);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(gains[idx], time + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, time + decay * (idx === 0 ? 1 : 0.65));

      osc.connect(g);
      g.connect(dest);
      if (idx === 0) {
        const rev = ctx.createGain();
        rev.gain.value = 0.22;
        g.connect(rev);
        rev.connect(this.reverbSend!);
      }
      osc.start(time);
      osc.stop(time + decay + 0.02);
    });

    // Crisp hardwood click transient
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = baseFreq * 1.8;
      bp.Q.value = 5.0;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(volume * 0.55, time);
      ng.gain.exponentialRampToValueAtTime(0.0001, time + 0.014);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(dest);
      src.start(time);
      src.stop(time + 0.02);
    }
  }

  /**
   * Warm Japanese Taiko drum (pitched skin drop + leather stick impact)
   */
  private playTaiko(
    time: number,
    pitchStart = 148,
    pitchEnd = 54,
    volume = 0.34,
    duration = 0.34,
    bus: "sfx" | "bgm" = "sfx"
  ) {
    if (!this.ctx || !this.sfxBus || !this.bgmBus || !this.reverbSend) return;
    const ctx = this.ctx;
    const dest = bus === "bgm" ? this.bgmBus : this.sfxBus;

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(pitchStart, time);
    osc.frequency.exponentialRampToValueAtTime(pitchEnd, time + 0.085);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(volume, time + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc.connect(g);
    g.connect(dest);

    const rev = ctx.createGain();
    rev.gain.value = 0.25;
    g.connect(rev);
    rev.connect(this.reverbSend);

    osc.start(time);
    osc.stop(time + duration + 0.03);

    // Bachi stick slap on stretched skin
    if (this.noiseBuffer) {
      const slap = ctx.createBufferSource();
      slap.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = "bandpass";
      lp.frequency.value = 720;
      lp.Q.value = 1.4;
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(volume * 0.38, time);
      sg.gain.exponentialRampToValueAtTime(0.0001, time + 0.032);
      slap.connect(lp);
      lp.connect(sg);
      sg.connect(dest);
      slap.start(time);
      slap.stop(time + 0.04);
    }
  }

  /**
   * Delicate Japanese Furin glass wind-chime shimmer
   */
  private playFurinChime(
    freq: number,
    time: number,
    volume = 0.08,
    pan = 0,
    bus: "sfx" | "bgm" = "sfx"
  ) {
    if (!this.ctx || !this.sfxBus || !this.bgmBus || !this.reverbSend) return;
    const ctx = this.ctx;
    const dest = bus === "bgm" ? this.bgmBus : this.sfxBus;

    const ratios = [1, 2.756]; // Glass bell partial
    ratios.forEach((r, idx) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq * r, time);
      const g = ctx.createGain();
      const v = idx === 0 ? volume : volume * 0.3;
      const dur = idx === 0 ? 0.95 : 0.42;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(v, time + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      osc.connect(g);
      if (typeof ctx.createStereoPanner === "function") {
        const panner = ctx.createStereoPanner();
        panner.pan.value = pan;
        g.connect(panner);
        panner.connect(dest);
        const rev = ctx.createGain();
        rev.gain.value = 0.55;
        panner.connect(rev);
        rev.connect(this.reverbSend!);
      } else {
        g.connect(dest);
      }
      osc.start(time);
      osc.stop(time + dur + 0.03);
    });
  }

  /**
   * Soft warm ambient Kyoto pad chord for BGM bed
   */
  private playPadChord(notes: number[], time: number, duration: number) {
    if (!this.ctx || !this.bgmBus || !this.reverbSend) return;
    const ctx = this.ctx;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 880;
    filter.Q.value = 0.7;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.075, time + 0.75);
    env.gain.setValueAtTime(0.075, time + duration - 0.85);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    filter.connect(env);
    env.connect(this.bgmBus);
    const rev = ctx.createGain();
    rev.gain.value = 0.5;
    env.connect(rev);
    rev.connect(this.reverbSend);

    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(f, time);
      osc.detune.value = (idx % 2 === 0 ? -1 : 1) * 4.5;
      const g = ctx.createGain();
      g.gain.value = idx === 0 ? 0.42 : 0.24;
      osc.connect(g);
      g.connect(filter);
      osc.start(time);
      osc.stop(time + duration + 0.05);
    });
  }

  /**
   * Soft bamboo shaker brush for BGM groove
   */
  private playShaker(time: number, volume = 0.05) {
    if (!this.ctx || !this.bgmBus || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = "bandpass";
    hp.frequency.value = 5400;
    hp.Q.value = 2.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(volume, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.065);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.bgmBus);
    src.start(time);
    src.stop(time + 0.08);
  }

  // ==================== PUBLIC GAME SFX ====================

  // Crisp tactile wood-click + musical Yo-pentatonic Koto pluck on UI / part select
  public pop() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const note = UI_POP_SCALE[this.popStepIdx % UI_POP_SCALE.length];
      this.popStepIdx = (this.popStepIdx + 1) % UI_POP_SCALE.length;
      this.playWoodHit(now, 1080, 0.1, 0.028, "sfx");
      this.playKoto(note, now + 0.004, 0.17, 0.38, (Math.random() - 0.5) * 0.25, "sfx");
    } catch {
      // ignore autoplay blocks
    }
  }

  // Authentic Kabuki Hyoshigi oak clappers ("KA-KACK!") for phase transitions
  public clapper() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.playWoodHit(now, 1460, 0.22, 0.065, "sfx");
      this.playWoodHit(now + 0.155, 1620, 0.26, 0.075, "sfx");
    } catch {
      // ignore
    }
  }

  // Hanko vermilion seal press + resonant Taiko thump
  public stamp() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.playTaiko(now, 160, 52, 0.36, 0.32, "sfx");
      this.playWoodHit(now + 0.01, 620, 0.16, 0.045, "sfx");
    } catch {
      // ignore
    }
  }

  // Mokugyo hollow woodblock countdown tick (urgent adds double-accent + heartbeat)
  public tick(urgent = false) {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (urgent) {
        this.playWoodHit(now, 1180, 0.16, 0.045, "sfx");
        this.playTaiko(now, 96, 48, 0.14, 0.12, "sfx");
      } else {
        this.playWoodHit(now, 840, 0.09, 0.038, "sfx");
      }
    } catch {
      // ignore
    }
  }

  // Lush Japanese Victory Fanfare: Taiko + Koto Yo-pentatonic glissando + stereo Furin wind chimes
  public win() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.playTaiko(now, 140, 56, 0.28, 0.38, "sfx");
      const notes = [587.33, 659.25, 783.99, 880.0, 1174.66]; // D5 E5 G5 A5 D6
      notes.forEach((f, idx) => {
        const pan = -0.35 + idx * 0.175;
        this.playKoto(f, now + idx * 0.068, 0.2, 0.95, pan, "sfx", idx === 4 ? -1 : 0);
      });
      this.playFurinChime(2349.32, now + 0.31, 0.09, -0.45, "sfx");
      this.playFurinChime(2637.02, now + 0.39, 0.075, 0.45, "sfx");
    } catch {
      // ignore
    }
  }

  // Authentic Japanese Quiz Batsu ("Bu-buu!") wooden miss cue + gentle Shamisen sigh
  public lose() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      // Classic gentle 2-beat Japanese quiz-show Batsu cue
      this.playWoodHit(now, 360, 0.2, 0.09, "sfx");
      this.playKoto(293.66, now, 0.16, 0.26, -0.2, "sfx", 0.5); // D4
      this.playWoodHit(now + 0.17, 285, 0.22, 0.12, "sfx");
      this.playKoto(220.0, now + 0.17, 0.18, 0.55, 0.2, "sfx", 1.0); // A3 sigh down
      this.playTaiko(now + 0.17, 92, 46, 0.18, 0.24, "sfx");
    } catch {
      // ignore
    }
  }

  // ==================== BGM ENGINE (CUSTOM FILE OR 4-LAYER KYOTO STUDIO BGM) ====================

  public setCustomBgmFile(file: File) {
    if (this.customUrl) {
      URL.revokeObjectURL(this.customUrl);
    }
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
    if (this.customAudio) {
      this.customAudio.volume = this.bgmVolume;
    }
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

    // 1. Warm ambient Kyoto pad chord on beat 1 of each bar
    if (stepInBar === 0) {
      const chordIdx = Math.floor(stepInLoop / 8) % BGM_CHORDS.length;
      const barDuration = (60 / 88) * 4;
      this.playPadChord(BGM_CHORDS[chordIdx], time, barDuration + 0.15);
    }

    // 2. Expressive Koto melody with subtle human dynamics & stereo movement
    const note = BGM_MELODY[stepInLoop];
    if (note) {
      const accent = stepInBar === 0 || stepInBar === 4 ? 1.0 : 0.78;
      const pan = Math.sin(stepInLoop * 0.45) * 0.32;
      const graceBend = stepInLoop === 4 || stepInLoop === 20 ? -1 : 0;
      this.playKoto(note, time, 0.15 * accent, 1.05, pan, "bgm", graceBend);
    }

    // 3. Soft Taiko pulse & bamboo shaker brush
    if (stepInBar === 0) {
      this.playTaiko(time, 118, 48, 0.16, 0.28, "bgm");
    } else if (stepInBar === 4) {
      this.playWoodHit(time, 520, 0.05, 0.04, "bgm");
    } else if (stepInBar === 2 || stepInBar === 6) {
      this.playShaker(time, 0.042);
    }

    // 4. Delicate Furin wind chime sparkle every 4 bars
    if (stepInLoop === 0 || stepInLoop === 16) {
      this.playFurinChime(stepInLoop === 0 ? 1760 : 2093, time + 0.12, 0.036, stepInLoop === 0 ? -0.45 : 0.45, "bgm");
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

      // Smooth 0.7s fade-in
      const now = this.ctx.currentTime;
      this.bgmBus.gain.cancelScheduledValues(now);
      this.bgmBus.gain.setValueAtTime(0.0001, now);
      this.bgmBus.gain.linearRampToValueAtTime(Math.max(0.001, this.bgmVolume), now + 0.7);

      const eighthDur = 60 / 88 / 2; // 88 BPM eighth-note (~0.341s)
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
      this.schedulerTimer = setInterval(lookahead, 60);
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

export const audioEngine = new JapaneseAudioEngine();

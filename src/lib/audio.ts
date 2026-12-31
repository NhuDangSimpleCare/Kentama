// Web Audio API synthesizer inspired by Japanese Koto, Hyoshigi clappers, and Taiko drums

export type BgmMode = "off" | "builtin" | "file";

class JapaneseAudioEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;
  public bgmMode: BgmMode = "builtin";
  public bgmVolume = 0.32;
  private bgmPlaying = false;
  private bgmTimer: ReturnType<typeof setInterval> | null = null;
  private noteIdx = 0;
  private customAudio: HTMLAudioElement | null = null;
  private customUrl: string | null = null;

  // Sakura Miyako-bushi pentatonic scale (Hz)
  private melody = [
    440, 440, 493.88, 440, 440, 493.88, 440, 493.88, 523.25, 493.88, 440,
    392, 349.23, 329.63, 392, 440,
  ];

  public init() {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = "sine",
    volume = 0.14,
    delay = 0
  ) {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore WebAudio autoplay restrictions before gesture
    }
  }

  // Koto pluck on part select
  public pop() {
    this.playTone(587.33, 0.14, "triangle", 0.14, 0);
    this.playTone(880, 0.1, "sine", 0.07, 0.02);
  }

  // Hyoshigi wooden clapper for phase transitions
  public clapper() {
    this.playTone(1320, 0.055, "square", 0.06, 0);
    this.playTone(1760, 0.04, "triangle", 0.09, 0.01);
    this.playTone(1320, 0.055, "square", 0.06, 0.14);
    this.playTone(1760, 0.045, "triangle", 0.09, 0.15);
  }

  // Hanko stamp thud
  public stamp() {
    this.playTone(150, 0.11, "sine", 0.22, 0);
    this.playTone(95, 0.14, "triangle", 0.16, 0.02);
  }

  // Countdown tick
  public tick(urgent = false) {
    this.playTone(urgent ? 980 : 660, 0.055, "triangle", urgent ? 0.08 : 0.04);
  }

  // Victory pentatonic flourish
  public win() {
    this.playTone(523.25, 0.16, "triangle", 0.16, 0);
    this.playTone(659.25, 0.16, "triangle", 0.16, 0.09);
    this.playTone(783.99, 0.18, "triangle", 0.17, 0.18);
    this.playTone(1046.5, 0.42, "sine", 0.2, 0.28);
  }

  // Gentle miss chord
  public lose() {
    this.playTone(261.63, 0.2, "triangle", 0.11, 0);
    this.playTone(220, 0.34, "sawtooth", 0.07, 0.14);
  }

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
  }

  public isBgmPlaying(): boolean {
    return this.bgmPlaying;
  }

  public startBgm() {
    this.stopBgm();
    if (!this.enabled || this.bgmMode === "off") return;
    if (this.bgmMode === "file") {
      if (!this.customAudio || !this.customUrl) return;
      this.customAudio.volume = this.bgmVolume;
      this.customAudio.play().catch(() => {});
      this.bgmPlaying = true;
    } else if (this.bgmMode === "builtin") {
      this.bgmPlaying = true;
      this.noteIdx = 0;
      const playStep = () => {
        if (!this.bgmPlaying || !this.enabled) return;
        const freq = this.melody[this.noteIdx % this.melody.length];
        this.playTone(freq, 0.65, "sine", this.bgmVolume * 0.14, 0);
        this.playTone(freq * 2, 0.25, "triangle", this.bgmVolume * 0.035, 0.01);
        this.noteIdx++;
      };
      playStep();
      this.bgmTimer = setInterval(playStep, 720);
    }
  }

  public stopBgm() {
    this.bgmPlaying = false;
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.customAudio) {
      this.customAudio.pause();
    }
  }
}

export const audioEngine = new JapaneseAudioEngine();

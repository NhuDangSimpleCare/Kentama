import { audioEngine } from "@/lib/audio";
import { VOICE_MANIFEST, VtuberVoiceId } from "@/data/voiceManifest";

export type VrmViseme = "aa" | "ih" | "ou" | "ee" | "oh" | "rest";
export type VoiceGender = "female" | "male";
export type VoiceProfileId = VtuberVoiceId;

export interface LipSyncFrame {
  speaking: boolean;
  viseme: VrmViseme;
  /** 0..1 real-time acoustic + syllable mouth openness */
  openness: number;
}

interface VisemeSegment {
  viseme: VrmViseme;
  weight: number;
  peak: number;
}

const MALE_NAMES = new Set(["kenji", "haruto", "ren", "sota", "kaito"]);
const MALE_HAIRS = new Set([
  "kenji_short",
  "haruto_curly",
  "ren_mullet",
  "sota_bangs",
  "kaito_spiky",
  "samurai_ponytail",
]);

export function inferCharacterGender(
  name: string,
  hairStyle?: string
): VoiceGender {
  const n = (name || "").trim().toLowerCase();
  if (MALE_NAMES.has(n)) return "male";
  if (hairStyle && MALE_HAIRS.has(hairStyle)) return "male";
  return "female";
}

const GURA_NAMES = new Set(["sakura", "hina", "mei"]);
const SUISEI_NAMES = new Set(["yuki", "aoi"]);

/**
 * Casts each character to a real pre-rendered Hololive / Holostars RVC VTuber voice:
 * - marine: Houshou Marine (Hololive JP) — warm, elegant female (Reina)
 * - gura: Gawr Gura (Hololive EN) — bright, playful anime female (Sakura, Hina, Mei)
 * - suisei: Hoshimachi Suisei (Hololive JP) — crisp, cool female (Yuki, Aoi)
 * - altare: Regis Altare (Holostars EN) — warm, expressive young male (Kenji, Haruto, Ren, Sota, Kaito)
 */
export function inferCharacterVoiceProfile(
  name: string,
  hairStyle?: string
): { gender: VoiceGender; voice: VoiceProfileId } {
  const n = (name || "").trim().toLowerCase();
  const gender = inferCharacterGender(name, hairStyle);
  if (gender === "male") {
    return { gender, voice: "altare" };
  }
  if (GURA_NAMES.has(n)) return { gender, voice: "gura" };
  if (SUISEI_NAMES.has(n)) return { gender, voice: "suisei" };
  return { gender, voice: "marine" };
}

function normalizeForTts(raw: string): string {
  return raw
    .replace(/360°/g, "360 độ")
    .replace(/\bx(\d+)\b/gi, "nhân $1")
    .replace(/(\d+)\/(\d+)/g, "$1 trên $2")
    .replace(/~/g, "")
    .replace(/\.\.\./g, ", ")
    .replace(/\s+/g, " ")
    .trim();
}

function resolveStaticVtuberVoiceUrl(
  voice: VoiceProfileId,
  normalizedText: string
): string | null {
  const bank = VOICE_MANIFEST[voice];
  if (!bank) return null;
  if (bank[normalizedText]) return bank[normalizedText];
  // Map dynamic combo counts ("Chuỗi nhân 3/4/5... rồi") to the pre-rendered combo celebration line
  if (normalizedText.startsWith("Đỉnh quá! Chuỗi nhân ")) {
    return (
      bank["Đỉnh quá! Chuỗi thắng liên tiếp rồi, đúng chuẩn trí nhớ siêu phàm!"] ||
      null
    );
  }
  return null;
}

function syllableToViseme(word: string): { viseme: VrmViseme; peak: number } {
  const clean = word
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");

  if (clean.includes("a")) return { viseme: "aa", peak: 0.92 };
  if (clean.includes("o")) return { viseme: "oh", peak: 0.82 };
  if (clean.includes("u")) return { viseme: "ou", peak: 0.74 };
  if (clean.includes("e")) return { viseme: "ee", peak: 0.78 };
  if (clean.includes("i") || clean.includes("y")) return { viseme: "ih", peak: 0.68 };
  return { viseme: "aa", peak: 0.65 };
}

function buildVisemeTimeline(text: string): VisemeSegment[] {
  const segments: VisemeSegment[] = [];
  const tokenRegex = /([^\s,.!?~]+)|([,.!?~]+)/g;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    const token = match[0];
    if (match[2]) {
      const isLong = /[.!?]/.test(token);
      segments.push({ viseme: "rest", weight: isLong ? 1.4 : 0.8, peak: 0 });
    } else {
      const { viseme, peak } = syllableToViseme(token);
      const lenW = Math.min(1.3, Math.max(0.8, token.length / 3.5));
      segments.push({ viseme, weight: lenW, peak });
      segments.push({ viseme: "rest", weight: 0.18, peak: 0 });
    }
  }
  return segments;
}

class VietnameseSpeechEngine {
  public enabled = true;

  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private timeData: Uint8Array<ArrayBuffer> | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private decodedCache = new Map<string, AudioBuffer>();

  private speaking = false;
  private segments: VisemeSegment[] = [];
  private totalWeight = 1;
  private startedAtMs = 0;
  private durationMs = 1500;
  private hasLiveAudioAnalyser = false;
  private fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private activeRunId = 0;
  private listeners = new Set<(speaking: boolean) => void>();

  public subscribe(fn: (speaking: boolean) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notifySpeaking(state: boolean) {
    this.speaking = state;
    audioEngine.setSpeechDuck(state);
    this.listeners.forEach((fn) => fn(state));
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.45;
      this.timeData = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public stop() {
    this.activeRunId++;
    if (this.fallbackTimer) {
      clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // ignore already stopped source
      }
      this.activeSource = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    this.hasLiveAudioAnalyser = false;
    this.segments = [];
    if (this.speaking) {
      this.notifySpeaking(false);
    }
  }

  public async speak(
    rawText: string,
    gender: VoiceGender = "female",
    voiceProfile?: VoiceProfileId
  ) {
    if (!this.enabled || typeof window === "undefined") return;
    const text = normalizeForTts(rawText);
    if (!text) return;

    const voice: VoiceProfileId =
      voiceProfile || (gender === "male" ? "altare" : "marine");

    this.stop();
    const myId = ++this.activeRunId;

    const timeline = buildVisemeTimeline(text);
    const totalW = Math.max(
      0.1,
      timeline.reduce((acc, s) => acc + s.weight, 0)
    );
    const estDurationMs = Math.max(950, totalW * 190);

    const finish = () => {
      if (myId !== this.activeRunId) return;
      if (this.fallbackTimer) {
        clearTimeout(this.fallbackTimer);
        this.fallbackTimer = null;
      }
      this.activeSource = null;
      this.hasLiveAudioAnalyser = false;
      this.segments = [];
      this.notifySpeaking(false);
    };

    try {
      const ctx = this.ensureAudioContext();
      if (!ctx || !this.analyser) throw new Error("No AudioContext");

      const staticUrl = resolveStaticVtuberVoiceUrl(voice, text);
      const cacheKey = staticUrl ? `vieneu3|${staticUrl}` : `vi2|${voice}|${text}`;
      let audioBuffer = this.decodedCache.get(cacheKey);
      if (!audioBuffer) {
        const fetchUrl = staticUrl
          ? `${staticUrl}?v=vieneu3`
          : `/api/tts?q=${encodeURIComponent(text)}&gender=${gender}&voice=${voice}&v=2`;
        const res = await fetch(fetchUrl);
        if (myId !== this.activeRunId) return;
        if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
        const arrayBuf = await res.arrayBuffer();
        if (myId !== this.activeRunId) return;
        audioBuffer = await ctx.decodeAudioData(arrayBuf.slice(0));
        if (myId !== this.activeRunId) return;
        if (this.decodedCache.size > 80) {
          const oldest = this.decodedCache.keys().next().value;
          if (oldest) this.decodedCache.delete(oldest);
        }
        this.decodedCache.set(cacheKey, audioBuffer);
      }

      if (myId !== this.activeRunId) return;
      if (ctx.state === "suspended") {
        await ctx.resume().catch(() => {});
      }

      const rate = 1.0;
      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.playbackRate.value = rate;

      const gain = ctx.createGain();
      gain.gain.value = 1.02;

      source.connect(this.analyser);
      this.analyser.connect(gain);
      gain.connect(ctx.destination);

      this.activeSource = source;
      this.segments = timeline;
      this.totalWeight = totalW;
      this.startedAtMs = performance.now();
      this.durationMs = Math.max(400, (audioBuffer.duration * 1000) / rate);
      this.hasLiveAudioAnalyser = true;

      source.onended = () => {
        finish();
      };

      this.notifySpeaking(true);
      source.start(0);

      // Safety fallback in case AudioContext is suspended in a headless tab
      this.fallbackTimer = setTimeout(finish, this.durationMs + 450);
    } catch {
      if (myId !== this.activeRunId) return;
      // Graceful fallback: Web Speech API + guaranteed syllable-timeline 3D lip-sync
      this.segments = timeline;
      this.totalWeight = totalW;
      this.startedAtMs = performance.now();
      this.durationMs = estDurationMs;
      this.hasLiveAudioAnalyser = false;
      this.notifySpeaking(true);

      if ("speechSynthesis" in window) {
        try {
          const utter = new SpeechSynthesisUtterance(text);
          utter.lang = "vi-VN";
          utter.pitch = gender === "male" ? 0.88 : 1.14;
          utter.rate = 1.04;
          utter.onend = () => finish();
          window.speechSynthesis.speak(utter);
        } catch {
          // keep timeline lip-sync running
        }
      }
      this.fallbackTimer = setTimeout(finish, estDurationMs + 250);
    }
  }

  /**
   * Called at 60fps from KokeshiStage3D.tsx:
   * Combines real-time audio waveform RMS amplitude from AnalyserNode with the
   * Vietnamese syllable viseme shape (aa / oh / ou / ee / ih) for lifelike 3D mouth motion!
   */
  public getLipSyncState(): LipSyncFrame {
    if (!this.speaking || this.segments.length === 0) {
      return { speaking: false, viseme: "rest", openness: 0 };
    }

    const elapsed = performance.now() - this.startedAtMs;
    const progress = Math.min(0.999, Math.max(0, elapsed / Math.max(1, this.durationMs)));
    const targetWeight = progress * this.totalWeight;

    let acc = 0;
    let activeSeg = this.segments[this.segments.length - 1];
    let localProgress = 0.5;

    for (const seg of this.segments) {
      if (acc + seg.weight >= targetWeight) {
        activeSeg = seg;
        localProgress = (targetWeight - acc) / Math.max(0.001, seg.weight);
        break;
      }
      acc += seg.weight;
    }

    // Measure live acoustic loudness from the real Vietnamese MP3 waveform
    let audioAmp = 0;
    if (this.hasLiveAudioAnalyser && this.analyser && this.timeData) {
      this.analyser.getByteTimeDomainData(this.timeData);
      let sumSq = 0;
      for (let i = 0; i < this.timeData.length; i++) {
        const v = (this.timeData[i] - 128) / 128;
        sumSq += v * v;
      }
      const rms = Math.sqrt(sumSq / this.timeData.length);
      // Map typical speech RMS (0.02..0.24) into crisp 0..1 mouth openness
      audioAmp = Math.min(1, Math.max(0, (rms - 0.012) * 5.2));
    }

    if (activeSeg.viseme === "rest" && audioAmp < 0.12) {
      return { speaking: true, viseme: "rest", openness: 0 };
    }

    const syllableEnv = Math.sin(Math.min(1, Math.max(0, localProgress)) * Math.PI);
    const viseme: VrmViseme = activeSeg.viseme === "rest" ? "aa" : activeSeg.viseme;

    // Blend real acoustic RMS (75%) with syllable envelope (25%) when live audio is playing;
    // use pure syllable envelope if AudioContext is muted/suspended in background
    const openness =
      this.hasLiveAudioAnalyser && audioAmp > 0.02
        ? Math.min(1, audioAmp * 0.8 + syllableEnv * activeSeg.peak * 0.25)
        : syllableEnv * activeSeg.peak;

    return {
      speaking: true,
      viseme,
      openness,
    };
  }
}

export const speechEngine = new VietnameseSpeechEngine();

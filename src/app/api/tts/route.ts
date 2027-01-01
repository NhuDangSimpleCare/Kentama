import { NextRequest, NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

export const runtime = "nodejs";

export type VoiceProfileId = "ava" | "emma" | "andrew" | "brian";

const VOICE_MAP: Record<
  VoiceProfileId,
  { voice: string; rate: string; pitch: string; fallback: string }
> = {
  // 100% native Vietnamese Neural voices (clean, authentic Vietnamese pronunciation, zero foreign accent)
  ava: {
    voice: "vi-VN-HoaiMyNeural",
    rate: "+2%",
    pitch: "+0Hz",
    fallback: "vi-VN-HoaiMyNeural",
  },
  emma: {
    voice: "vi-VN-HoaiMyNeural",
    rate: "+5%",
    pitch: "+3Hz",
    fallback: "vi-VN-HoaiMyNeural",
  },
  andrew: {
    voice: "vi-VN-NamMinhNeural",
    rate: "+3%",
    pitch: "+2Hz",
    fallback: "vi-VN-NamMinhNeural",
  },
  brian: {
    voice: "vi-VN-NamMinhNeural",
    rate: "+0%",
    pitch: "-2Hz",
    fallback: "vi-VN-NamMinhNeural",
  },
};

const ttsCache = new Map<string, { buf: ArrayBuffer; usedVoice: string }>();
const MAX_CACHE_ENTRIES = 120;

async function synthesizeWithVoice(
  text: string,
  voiceName: string,
  rate: string,
  pitch: string
): Promise<ArrayBuffer> {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(
      voiceName,
      OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3
    );
    const { audioStream } = tts.toStream(text, { rate, pitch });
    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const merged = Buffer.concat(chunks);
    return merged.buffer.slice(
      merged.byteOffset,
      merged.byteOffset + merged.byteLength
    );
  } finally {
    try {
      tts.close();
    } catch {
      // ignore close errors
    }
  }
}

export async function GET(req: NextRequest) {
  const raw = (req.nextUrl.searchParams.get("q") || "").trim();
  if (!raw) {
    return new NextResponse("Missing query", { status: 400 });
  }

  const gender: "female" | "male" =
    req.nextUrl.searchParams.get("gender") === "male" ? "male" : "female";
  const rawVoice = (req.nextUrl.searchParams.get("voice") || "").toLowerCase();
  const profileId: VoiceProfileId =
    rawVoice === "ava" ||
    rawVoice === "emma" ||
    rawVoice === "andrew" ||
    rawVoice === "brian"
      ? rawVoice
      : gender === "male"
        ? "andrew"
        : "ava";

  const cfg = VOICE_MAP[profileId];
  const text = raw.slice(0, 180);
  const cacheKey = `${profileId}|${text}`;

  const cached = ttsCache.get(cacheKey);
  if (cached) {
    return new NextResponse(cached.buf, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400",
        "X-TTS-Voice": cached.usedVoice,
      },
    });
  }

  try {
    let buf: ArrayBuffer;
    let usedVoice = cfg.voice;
    try {
      buf = await synthesizeWithVoice(text, cfg.voice, cfg.rate, cfg.pitch);
      if (buf.byteLength < 100) throw new Error("Empty neural audio");
    } catch {
      // Retry once after brief pause in case Edge WebSocket dropped on burst
      await new Promise((r) => setTimeout(r, 250));
      usedVoice = cfg.fallback;
      buf = await synthesizeWithVoice(text, cfg.fallback, cfg.rate, cfg.pitch);
      if (buf.byteLength < 100) throw new Error("Empty retry neural audio");
    }

    if (ttsCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = ttsCache.keys().next().value;
      if (oldestKey) ttsCache.delete(oldestKey);
    }
    ttsCache.set(cacheKey, { buf, usedVoice });

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400",
        "X-TTS-Voice": usedVoice,
      },
    });
  } catch {
    return new NextResponse("TTS synthesis failed", { status: 502 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

export const runtime = "nodejs";

// In-memory cache keyed by `${gender}|${text}` so repeated lines play at 0ms
const ttsCache = new Map<string, ArrayBuffer>();
const MAX_CACHE_ENTRIES = 120;

async function synthesizeEdgeNeural(
  text: string,
  gender: "female" | "male"
): Promise<ArrayBuffer> {
  const voice =
    gender === "male" ? "vi-VN-NamMinhNeural" : "vi-VN-HoaiMyNeural";
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(
      voice,
      OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3
    );
    const { audioStream } = tts.toStream(text, {
      rate: gender === "male" ? "+2%" : "+4%",
      pitch: gender === "male" ? "-2Hz" : "+3Hz",
    });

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
  const text = raw.slice(0, 180);
  const cacheKey = `${gender}|${text}`;

  const cached = ttsCache.get(cacheKey);
  if (cached) {
    return new NextResponse(cached, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400",
        "X-TTS-Voice":
          gender === "male" ? "vi-VN-NamMinhNeural" : "vi-VN-HoaiMyNeural",
      },
    });
  }

  try {
    const buf = await synthesizeEdgeNeural(text, gender);
    if (buf.byteLength < 100) {
      throw new Error("Empty neural audio");
    }

    if (ttsCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = ttsCache.keys().next().value;
      if (oldestKey) ttsCache.delete(oldestKey);
    }
    ttsCache.set(cacheKey, buf);

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400",
        "X-TTS-Voice":
          gender === "male" ? "vi-VN-NamMinhNeural" : "vi-VN-HoaiMyNeural",
      },
    });
  } catch {
    // Fallback to Google Translate TTS if Edge Neural WS is temporarily unreachable
    try {
      const upstreamUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=vi&q=${encodeURIComponent(
        text
      )}`;
      const res = await fetch(upstreamUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          Referer: "https://translate.google.com/",
        },
      });
      if (!res.ok) return new NextResponse("TTS upstream error", { status: 502 });
      const buf = await res.arrayBuffer();
      return new NextResponse(buf, {
        status: 200,
        headers: {
          "Content-Type": "audio/mpeg",
          "Cache-Control": "public, max-age=3600",
          "X-TTS-Voice": "fallback-vi",
        },
      });
    } catch {
      return new NextResponse("TTS fetch failed", { status: 502 });
    }
  }
}

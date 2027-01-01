import { NextRequest, NextResponse } from "next/server";

// Simple in-memory cache so repeated character lines play instantly with 0ms network delay
const ttsCache = new Map<string, ArrayBuffer>();
const MAX_CACHE_ENTRIES = 80;

export async function GET(req: NextRequest) {
  const raw = (req.nextUrl.searchParams.get("q") || "").trim();
  if (!raw) {
    return new NextResponse("Missing query", { status: 400 });
  }

  const text = raw.slice(0, 180);
  const cached = ttsCache.get(text);
  if (cached) {
    return new NextResponse(cached, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400",
      },
    });
  }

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

    if (!res.ok) {
      return new NextResponse("TTS upstream error", { status: 502 });
    }

    const buf = await res.arrayBuffer();
    if (buf.byteLength < 100) {
      return new NextResponse("Empty audio", { status: 502 });
    }

    if (ttsCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = ttsCache.keys().next().value;
      if (oldestKey) ttsCache.delete(oldestKey);
    }
    ttsCache.set(text, buf);

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch {
    return new NextResponse("TTS fetch failed", { status: 502 });
  }
}

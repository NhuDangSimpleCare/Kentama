// Persistent Cache Storage + RAM ArrayBuffer cache for all 3D VRM models & core visual assets.
// First visit downloads all unique VRM files once with byte-level progress;
// subsequent reloads (F5) hydrate from local Cache Storage in ~200ms with zero network wait!

const CACHE_NAME = "kentama-vrm-assets-v1";
const memoryBufferCache = new Map<string, ArrayBuffer>();
let bootCompleted = false;

export interface BootProgress {
  percent: number;
  loadedBytes: number;
  totalBytes: number;
  statusText: string;
  done: boolean;
}

export function isBootPreloadComplete(): boolean {
  return bootCompleted;
}

export function getCachedModelBuffer(url: string): ArrayBuffer | null {
  return memoryBufferCache.get(url) || null;
}

async function fetchWithProgress(
  url: string,
  cache: Cache | null,
  onBytes: (loaded: number, total: number) => void
): Promise<ArrayBuffer> {
  // 1. RAM hit (instant)
  const mem = memoryBufferCache.get(url);
  if (mem) {
    onBytes(mem.byteLength, mem.byteLength);
    return mem;
  }

  // 2. Persistent Cache Storage hit (instant local disk read on F5/revisit)
  if (cache) {
    try {
      const cachedRes = await cache.match(url);
      if (cachedRes && cachedRes.ok) {
        const buf = await cachedRes.arrayBuffer();
        memoryBufferCache.set(url, buf);
        onBytes(buf.byteLength, buf.byteLength);
        return buf;
      }
    } catch {
      // ignore cache read error and fall back to network
    }
  }

  // 3. Network fetch with streaming byte-level progress
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url} (${res.status})`);
  }

  const contentLength = Number(res.headers.get("content-length") || 0);
  const reader = res.body?.getReader();

  if (!reader) {
    const buf = await res.arrayBuffer();
    memoryBufferCache.set(url, buf);
    onBytes(buf.byteLength, buf.byteLength);
    if (cache) {
      cache
        .put(
          url,
          new Response(buf.slice(0), {
            headers: { "Content-Type": "application/octet-stream" },
          })
        )
        .catch(() => {});
    }
    return buf;
  }

  const chunks: Uint8Array[] = [];
  let loaded = 0;
  const estTotal = contentLength > 0 ? contentLength : 15_000_000;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      onBytes(loaded, Math.max(estTotal, loaded));
    }
  }

  const merged = new Uint8Array(loaded);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }

  const buf = merged.buffer;
  memoryBufferCache.set(url, buf);
  onBytes(loaded, loaded);

  if (cache) {
    cache
      .put(
        url,
        new Response(buf.slice(0), {
          headers: { "Content-Type": "application/octet-stream" },
        })
      )
      .catch(() => {});
  }

  return buf;
}

function preloadImage(src: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve();
      return;
    }
    const img = new Image();
    img.onload = () => resolve();
    img.onerror = () => resolve();
    img.src = src;
  });
}

export async function preloadAllGameAssets(
  rawModelUrls: string[],
  onProgress: (p: BootProgress) => void
): Promise<void> {
  const uniqueModels = Array.from(
    new Set(rawModelUrls.filter((u) => Boolean(u && u.trim())))
  );

  if (uniqueModels.length === 0) {
    bootCompleted = true;
    onProgress({
      percent: 100,
      loadedBytes: 0,
      totalBytes: 0,
      statusText: "Sẵn sàng vào sân khấu!",
      done: true,
    });
    return;
  }

  let cache: Cache | null = null;
  if (typeof window !== "undefined" && "caches" in window) {
    try {
      cache = await window.caches.open(CACHE_NAME);
    } catch {
      cache = null;
    }
  }

  const perFileLoaded = new Map<string, number>();
  const perFileTotal = new Map<string, number>();
  for (const u of uniqueModels) {
    perFileLoaded.set(u, 0);
    perFileTotal.set(u, 14_800_000);
  }

  const emitProgress = (statusText: string, done = false) => {
    let sumLoaded = 0;
    let sumTotal = 0;
    for (const u of uniqueModels) {
      sumLoaded += perFileLoaded.get(u) || 0;
      sumTotal += perFileTotal.get(u) || 0;
    }
    const rawPct = sumTotal > 0 ? Math.round((sumLoaded / sumTotal) * 100) : 100;
    const percent = done ? 100 : Math.min(99, Math.max(2, rawPct));
    onProgress({
      percent,
      loadedBytes: sumLoaded,
      totalBytes: sumTotal,
      statusText,
      done,
    });
  };

  emitProgress(`Đang nạp ${uniqueModels.length} mô hình 3D VTuber vào bộ nhớ đệm...`);

  // Preload static visuals in parallel with the 4 VRM models
  const bgPromise = Promise.all([
    preloadImage("/textures/kyoto-atelier-bg.jpg"),
    preloadImage("/icon.png"),
  ]);

  let completedCount = 0;
  await Promise.all(
    uniqueModels.map(async (url) => {
      try {
        await fetchWithProgress(url, cache, (loaded, total) => {
          perFileLoaded.set(url, loaded);
          perFileTotal.set(url, total);
          emitProgress(
            `Đang nạp tài nguyên 3D (${completedCount}/${uniqueModels.length} mô hình)...`
          );
        });
      } catch {
        // Never block boot if a single model fails; KokeshiStage3D has procedural fallback
        perFileLoaded.set(url, perFileTotal.get(url) || 0);
      } finally {
        completedCount++;
        emitProgress(
          completedCount < uniqueModels.length
            ? `Đang nạp tài nguyên 3D (${completedCount}/${uniqueModels.length} mô hình)...`
            : "Đang khởi tạo sân khấu Kyoto 3D..."
        );
      }
    })
  );

  await bgPromise;
  bootCompleted = true;
  emitProgress("Hoàn tất! Sẵn sàng trải nghiệm mượt mà 100%", true);
}

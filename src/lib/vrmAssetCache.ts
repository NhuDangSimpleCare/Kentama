import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRM, VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import {
  VrmFacePaintContext,
  prepareVrmFacePainter,
  stabilizeVrmSpringBones,
} from "@/lib/vrmFacePainter";

// Persistent Cache Storage + RAM ArrayBuffer + Pre-parsed live VRM cache.
// BootLoader downloads all 4 unique .vrm files once (cached in Cache Storage for F5),
// AND pre-parses + prepares all 4 VRM instances upfront so switching characters is < 5ms (0 loading spinner!).

const CACHE_NAME = "kentama-vrm-assets-v1";
const memoryBufferCache = new Map<string, ArrayBuffer>();
const prebuiltVrmCache = new Map<string, PrebuiltVrmEntry>();
let bootCompleted = false;

export interface PrebuiltVrmEntry {
  url: string;
  vrm: VRM;
  painter: VrmFacePaintContext | null;
}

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

export function getPrebuiltVrm(url: string): PrebuiltVrmEntry | null {
  return prebuiltVrmCache.get(url) || null;
}

export function getAllPrebuiltVrms(): PrebuiltVrmEntry[] {
  return Array.from(prebuiltVrmCache.values());
}

export function isPrebuiltVrm(vrm: VRM | null): boolean {
  if (!vrm) return false;
  for (const entry of prebuiltVrmCache.values()) {
    if (entry.vrm === vrm) return true;
  }
  return false;
}

function yieldFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== "undefined") {
      requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 16);
    }
  });
}

async function fetchWithProgress(
  url: string,
  cache: Cache | null,
  onBytes: (loaded: number, total: number) => void
): Promise<ArrayBuffer> {
  const mem = memoryBufferCache.get(url);
  if (mem) {
    onBytes(mem.byteLength, mem.byteLength);
    return mem;
  }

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

function parseAndPrepareVrm(url: string, buffer: ArrayBuffer): Promise<PrebuiltVrmEntry | null> {
  return new Promise((resolve) => {
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));

    loader.parse(
      buffer.slice(0),
      "",
      (gltf) => {
        try {
          const vrm = gltf.userData?.vrm as VRM | undefined;
          if (!vrm) {
            resolve(null);
            return;
          }

          VRMUtils.rotateVRM0(vrm);
          const painter = prepareVrmFacePainter(vrm);

          // Relax arms from T-pose into natural poised VTuber stance
          const lUpper = vrm.humanoid?.getNormalizedBoneNode("leftUpperArm");
          const rUpper = vrm.humanoid?.getNormalizedBoneNode("rightUpperArm");
          const lLower = vrm.humanoid?.getNormalizedBoneNode("leftLowerArm");
          const rLower = vrm.humanoid?.getNormalizedBoneNode("rightLowerArm");
          if (lUpper) {
            lUpper.rotation.z = 1.24;
            lUpper.rotation.x = 0.08;
          }
          if (rUpper) {
            rUpper.rotation.z = -1.24;
            rUpper.rotation.x = 0.08;
          }
          if (lLower) lLower.rotation.z = 0.08;
          if (rLower) rLower.rotation.z = -0.08;

          // Auto-frame bust cleanly above the Hinoki pedestal
          const headBone = vrm.humanoid?.getNormalizedBoneNode("head");
          const box = new THREE.Box3().setFromObject(vrm.scene);
          const size = box.getSize(new THREE.Vector3());
          const fullHeight = Math.max(0.5, size.y);
          const scale = (3.4 / fullHeight) * 2.15;
          vrm.scene.scale.setScalar(scale);

          vrm.scene.updateMatrixWorld(true);
          const headWorld = new THREE.Vector3(0, fullHeight * 0.86 * scale, 0);
          if (headBone) {
            headBone.getWorldPosition(headWorld);
          }
          vrm.scene.position.set(-headWorld.x, -0.05 - headWorld.y, -headWorld.z);

          vrm.scene.updateMatrixWorld(true);
          stabilizeVrmSpringBones(vrm);

          const entry: PrebuiltVrmEntry = { url, vrm, painter };
          prebuiltVrmCache.set(url, entry);
          resolve(entry);
        } catch {
          resolve(null);
        }
      },
      () => resolve(null)
    );
  });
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

  const getByteTotals = () => {
    let sumLoaded = 0;
    let sumTotal = 0;
    for (const u of uniqueModels) {
      sumLoaded += perFileLoaded.get(u) || 0;
      sumTotal += perFileTotal.get(u) || 0;
    }
    return { sumLoaded, sumTotal };
  };

  // Phase 1 (0% -> 65%): Download / hydrate all .vrm files into RAM & Cache Storage
  const emitDownloadProgress = (statusText: string) => {
    const { sumLoaded, sumTotal } = getByteTotals();
    const ratio = sumTotal > 0 ? sumLoaded / sumTotal : 1;
    const percent = Math.min(65, Math.max(3, Math.round(ratio * 65)));
    onProgress({
      percent,
      loadedBytes: sumLoaded,
      totalBytes: sumTotal,
      statusText,
      done: false,
    });
  };

  emitDownloadProgress(`Đang tải ${uniqueModels.length} mô hình 3D vào bộ nhớ đệm...`);

  const bgPromise = Promise.all([
    preloadImage("/textures/kyoto-atelier-bg.jpg"),
    preloadImage("/icon.png"),
  ]);

  let downloadedCount = 0;
  await Promise.all(
    uniqueModels.map(async (url) => {
      try {
        await fetchWithProgress(url, cache, (loaded, total) => {
          perFileLoaded.set(url, loaded);
          perFileTotal.set(url, total);
          emitDownloadProgress(
            `Đang nạp dữ liệu 3D (${downloadedCount}/${uniqueModels.length} mô hình)...`
          );
        });
      } catch {
        perFileLoaded.set(url, perFileTotal.get(url) || 0);
      } finally {
        downloadedCount++;
        emitDownloadProgress(
          `Đã nạp dữ liệu 3D (${downloadedCount}/${uniqueModels.length} mô hình)...`
        );
      }
    })
  );

  // Phase 2 (65% -> 99%): Pre-parse & prepare ALL live VRM instances upfront so in-game switching is 0ms!
  let parsedCount = 0;
  for (const url of uniqueModels) {
    const { sumLoaded, sumTotal } = getByteTotals();
    onProgress({
      percent: Math.min(
        98,
        65 + Math.round((parsedCount / uniqueModels.length) * 33)
      ),
      loadedBytes: sumLoaded,
      totalBytes: sumTotal,
      statusText: `Đang dựng sẵn sân khấu 3D (${parsedCount + 1}/${uniqueModels.length})...`,
      done: false,
    });
    await yieldFrame();

    if (!prebuiltVrmCache.has(url)) {
      const buf = memoryBufferCache.get(url);
      if (buf) {
        await parseAndPrepareVrm(url, buf);
      }
    }
    parsedCount++;
  }

  await bgPromise;
  const { sumLoaded, sumTotal } = getByteTotals();
  bootCompleted = true;
  onProgress({
    percent: 100,
    loadedBytes: sumLoaded,
    totalBytes: sumTotal,
    statusText: "Hoàn tất! Chuyển nhân vật tức thì 0ms",
    done: true,
  });
}

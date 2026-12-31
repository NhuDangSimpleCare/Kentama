import * as THREE from "three";
import { CharacterData } from "@/lib/gameTypes";
import { findPart } from "@/data/parts";
import { FaceFeaturesInput } from "@/lib/faceTexture";

export interface AnimePortraitSpec {
  src: string;
  /** Hue rotation in degrees applied only to non-skin pixels (hair & outfit) for distinct variants */
  hueShift: number;
  /** Fine face feature placement tuning per base portrait (normalized 0..1) */
  faceCenterY: number;
  faceScale: number;
}

const PORTRAIT_BY_HAIR: Record<string, AnimePortraitSpec> = {
  sakura_bob: { src: "/anime/sakura.jpg", hueShift: 0, faceCenterY: 0.505, faceScale: 0.92 },
  kenji_short: { src: "/anime/kenji.jpg", hueShift: 0, faceCenterY: 0.52, faceScale: 0.92 },
  yuki_long: { src: "/anime/yuki.jpg", hueShift: 0, faceCenterY: 0.51, faceScale: 0.92 },
  haruto_curly: { src: "/anime/haruto.jpg", hueShift: 0, faceCenterY: 0.515, faceScale: 0.92 },
  aoi_halfup: { src: "/anime/aoi.jpg", hueShift: 0, faceCenterY: 0.51, faceScale: 0.92 },
  ren_mullet: { src: "/anime/ren.jpg", hueShift: 0, faceCenterY: 0.515, faceScale: 0.92 },
  hina_buns: { src: "/anime/sakura.jpg", hueShift: -24, faceCenterY: 0.505, faceScale: 0.92 },
  sota_bangs: { src: "/anime/haruto.jpg", hueShift: 42, faceCenterY: 0.515, faceScale: 0.92 },
  mei_headband: { src: "/anime/aoi.jpg", hueShift: 68, faceCenterY: 0.51, faceScale: 0.92 },
  kaito_spiky: { src: "/anime/kenji.jpg", hueShift: 185, faceCenterY: 0.52, faceScale: 0.92 },
  twintails_idol: { src: "/anime/aoi.jpg", hueShift: -55, faceCenterY: 0.51, faceScale: 0.92 },
  hime_cut: { src: "/anime/yuki.jpg", hueShift: 30, faceCenterY: 0.51, faceScale: 0.92 },
  samurai_ponytail: { src: "/anime/ren.jpg", hueShift: -35, faceCenterY: 0.515, faceScale: 0.92 },
  kitsune_ears: { src: "/anime/sakura.jpg", hueShift: 35, faceCenterY: 0.505, faceScale: 0.92 },
  miko_braids: { src: "/anime/yuki.jpg", hueShift: -40, faceCenterY: 0.51, faceScale: 0.92 },
  beret_bob: { src: "/anime/sakura.jpg", hueShift: 120, faceCenterY: 0.505, faceScale: 0.92 },
};

export function getPortraitSpec(char: CharacterData): AnimePortraitSpec {
  return PORTRAIT_BY_HAIR[char.hairStyle] || PORTRAIT_BY_HAIR.sakura_bob;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  let r: number, g: number, b: number;
  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

const processedPortraitCache = new Map<string, HTMLCanvasElement>();

/**
 * Loads a pure Japanese anime bust portrait, cleanly removes the #00FF00 chroma-key green
 * background with anti-aliased edge despill, and optionally shifts non-skin colors for variants.
 */
export function loadKeyedAnimePortrait(
  spec: AnimePortraitSpec
): Promise<HTMLCanvasElement> {
  const key = `${spec.src}|${spec.hueShift}`;
  const cached = processedPortraitCache.get(key);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const size = 1024;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) {
        resolve(canvas);
        return;
      }

      ctx.drawImage(img, 0, 0, size, size);
      const imageData = ctx.getImageData(0, 0, size, size);
      const d = imageData.data;

      for (let i = 0; i < d.length; i += 4) {
        let r = d[i];
        let g = d[i + 1];
        let b = d[i + 2];

        // Chroma-key green detection + soft edge feathering
        const maxRB = Math.max(r, b);
        const greenDominance = g - maxRB;

        if (g > 90 && greenDominance > 38) {
          // Strong green background -> fully transparent
          d[i + 3] = 0;
          continue;
        } else if (g > 75 && greenDominance > 14) {
          // Anti-aliased transition fringe -> feather alpha & despill green
          const alphaFactor = Math.max(0, Math.min(1, (38 - greenDominance) / 24));
          d[i + 3] = Math.round(255 * alphaFactor);
          g = Math.min(g, Math.round((r + b) * 0.52));
          d[i + 1] = g;
        }

        // Optional non-skin hue shift so variants have distinct hair & kimono colors
        if (spec.hueShift !== 0 && d[i + 3] > 20) {
          const isSkin =
            r > 185 &&
            g > 135 &&
            b > 110 &&
            r > g &&
            g >= b - 12 &&
            r - b < 95;
          if (!isSkin) {
            const [h, s, l] = rgbToHsl(r, g, b);
            if (s > 0.12) {
              const nextH = (h + spec.hueShift / 360 + 1) % 1;
              const [nr, ng, nb] = hslToRgb(nextH, Math.min(1, s * 1.08), l);
              d[i] = nr;
              d[i + 1] = ng;
              d[i + 2] = nb;
            }
          }
        }
      }

      ctx.putImageData(imageData, 0, 0);
      processedPortraitCache.set(key, canvas);
      resolve(canvas);
    };
    img.onerror = () => {
      const fallback = document.createElement("canvas");
      fallback.width = 512;
      fallback.height = 512;
      resolve(fallback);
    };
    img.src = spec.src;
  });
}

const featureLayerCache = new Map<string, HTMLCanvasElement>();

/**
 * Renders the 4 facial features (brows, eyes, nose, mouth) onto a transparent 1024x1024 layer
 * precisely registered to the blank face region of the AI anime portraits.
 */
export function renderAnimeFaceFeaturesCanvas(
  features: FaceFeaturesInput,
  spec: AnimePortraitSpec,
  hideFeatures = false
): Promise<HTMLCanvasElement> {
  const key = `${spec.faceCenterY}|${spec.faceScale}|${hideFeatures ? "H" : `${features.brows || ""}_${features.eyes || ""}_${features.nose || ""}_${features.mouth || ""}`}`;
  const cached = featureLayerCache.get(key);
  if (cached) return Promise.resolve(cached);

  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(canvas);

  if (hideFeatures) {
    return Promise.resolve(canvas);
  }

  const browsSvg = features.brows ? findPart("brows", features.brows).svg : "";
  const eyesSvg = features.eyes ? findPart("eyes", features.eyes).svg : "";
  const noseSvg = features.nose ? findPart("nose", features.nose).svg : "";
  const mouthSvg = features.mouth ? findPart("mouth", features.mouth).svg : "";

  // Map SVG face coordinate space (200x200 with eyes at y=103, mouth at y=147)
  // directly onto the centered anime bust face region (x: 33%..67%, y: 38%..64%)
  const svgW = 540 * spec.faceScale;
  const svgH = 540 * spec.faceScale;
  const drawX = (size - svgW) / 2;
  const drawY = size * spec.faceCenterY - svgH * 0.56;

  const svgString = `
    <svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="30 50 140 140">
      <g>${browsSvg}</g>
      <g>${eyesSvg}</g>
      <g>${noseSvg}</g>
      <g>${mouthSvg}</g>
    </svg>
  `;

  return new Promise((resolve) => {
    const img = new Image();
    const blob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(img, drawX, drawY, svgW, svgH);
      URL.revokeObjectURL(url);
      if (featureLayerCache.size > 80) {
        const firstKey = featureLayerCache.keys().next().value;
        if (firstKey) featureLayerCache.delete(firstKey);
      }
      featureLayerCache.set(key, canvas);
      resolve(canvas);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    img.src = url;
  });
}

export function createCrispTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

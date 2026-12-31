import * as THREE from "three";
import { findPart } from "@/data/parts";
import { SkinTone } from "@/lib/gameTypes";

export interface FaceFeaturesInput {
  brows?: string | null;
  eyes?: string | null;
  nose?: string | null;
  mouth?: string | null;
}

const textureCache = new Map<string, HTMLCanvasElement>();

/**
 * Renders the 4 facial features + soft cheek blush onto a high-res transparent canvas
 * mapped cleanly onto the curved front shell of the 3D Kokeshi head.
 */
export function renderFaceTextureCanvas(
  skin: SkinTone,
  features: FaceFeaturesInput,
  hideFeatures = false,
  withSkinMask = false
): Promise<HTMLCanvasElement> {
  const key = `${skin.face}|${skin.cheek}|${withSkinMask ? "M" : "T"}|${hideFeatures ? "H" : `${features.brows || ""}_${features.eyes || ""}_${features.nose || ""}_${features.mouth || ""}`}`;
  const cached = textureCache.get(key);
  if (cached) {
    return Promise.resolve(cached);
  }

  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(canvas);

  const browsSvg = !hideFeatures && features.brows ? findPart("brows", features.brows).svg : "";
  const eyesSvg = !hideFeatures && features.eyes ? findPart("eyes", features.eyes).svg : "";
  const noseSvg = !hideFeatures && features.nose ? findPart("nose", features.nose).svg : "";
  const mouthSvg = !hideFeatures && features.mouth ? findPart("mouth", features.mouth).svg : "";

  const skinMaskSvg = withSkinMask
    ? `
      <defs>
        <radialGradient id="vrmSkinMask" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fde8dd" stop-opacity="1"/>
          <stop offset="72%" stop-color="#fde8dd" stop-opacity="1"/>
          <stop offset="92%" stop-color="#fde8dd" stop-opacity="0.78"/>
          <stop offset="100%" stop-color="#fde8dd" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="118" rx="54" ry="52" fill="url(#vrmSkinMask)"/>
    `
    : "";

  // Crop viewBox around the face area so brows, eyes, nose & mouth sit squarely below the hairline
  const svgString = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="40 62 120 112">
      <defs>
        <radialGradient id="blushL" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${skin.cheek}" stop-opacity="0.52"/>
          <stop offset="100%" stop-color="${skin.cheek}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      ${skinMaskSvg}
      <ellipse cx="64" cy="126" rx="13" ry="8" fill="url(#blushL)"/>
      <ellipse cx="136" cy="126" rx="13" ry="8" fill="url(#blushL)"/>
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
      ctx.drawImage(img, 0, 0, size, size);
      URL.revokeObjectURL(url);
      if (textureCache.size > 60) {
        const firstKey = textureCache.keys().next().value;
        if (firstKey) textureCache.delete(firstKey);
      }
      textureCache.set(key, canvas);
      resolve(canvas);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    img.src = url;
  });
}

export function createThreeCanvasTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

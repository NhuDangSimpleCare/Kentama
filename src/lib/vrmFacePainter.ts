import * as THREE from "three";
import { VRM } from "@pixiv/three-vrm";
import { findPart } from "@/data/parts";
import { FaceFeaturesInput } from "@/lib/faceTexture";

export interface VrmRibbonTailRig {
  geometry: THREE.BufferGeometry;
  basePositions: Float32Array;
  tFactors: Float32Array;
  /** Keep front tail strictly in front of chest (never swing backward into bust!) */
  preventBackClip: boolean;
}

export interface VrmShoulderBowPhysics {
  group: THREE.Group;
  sideSign: number;
  fwdSign: number;
  tails: VrmRibbonTailRig[];
  swayX: number;
  velX: number;
  swayZ: number;
  velZ: number;
}

export interface VrmHairBounceBone {
  bone: THREE.Object3D;
  baseQuat: THREE.Quaternion;
  weight: number;
}

export interface VrmHairBouncePhysics {
  bones: VrmHairBounceBone[];
  sway: number;
  swayVel: number;
  bounce: number;
  bounceVel: number;
  bunBaseY: number | null;
}

export interface VrmFacePaintContext {
  vrm: VRM;
  skinMaterials: THREE.Material[];
  mouthMaterials: {
    mat: THREE.Material;
    origMap: THREE.Texture | null;
    origShadeMap: THREE.Texture | null;
    origColor: THREE.Color;
  }[];
  browMaterials: THREE.Material[];
  irisMaterials: THREE.Material[];
  eyeWhiteMaterials: THREE.Material[];
  eyelineMaterials: THREE.Material[];
  baseSkinCanvas: HTMLCanvasElement;
  baseEyeWhiteCanvas: HTMLCanvasElement;
  skinColorHex: string;
  lipSkinHex: string;
  /** Exact measured UV pixel coordinates (on 1024x1024 Face_00_SKIN) from this VRM's 3D geometry */
  noseTipPx: { x: number; y: number };
  mouthCenterPx: { x: number; y: number };
  /** Exact UV pixel split between stationary 3D upper lip and jaw-moving 3D lower lip (from Fcl_MTH_A morph) */
  upperLipEdgePx: number;
  lowerLipEdgePx: number;
  /** Exact 3D bounding box (center + half-extents) in VRM rawHeadBone local space for each facial part */
  partLocalBounds: Record<
    "brows" | "eyes" | "nose" | "mouth",
    { center: THREE.Vector3; halfW: number; halfH: number }
  >;
  skinCanvas: HTMLCanvasElement;
  skinTexture: THREE.CanvasTexture;
  speakingSkinCanvas: HTMLCanvasElement;
  speakingSkinTexture: THREE.CanvasTexture;
  isUsingSpeakingSkin: boolean;
  browCanvas: HTMLCanvasElement;
  browTexture: THREE.CanvasTexture;
  irisCanvas: HTMLCanvasElement;
  irisTexture: THREE.CanvasTexture;
  eyeWhiteCanvas: HTMLCanvasElement;
  eyeWhiteTexture: THREE.CanvasTexture;
  glassesGroup: THREE.Group | null;
  earringsGroup: THREE.Group | null;
  hairBunGroup: THREE.Group | null;
  shoulderBowGroup: THREE.Group | null;
  shoulderBowPhysics: VrmShoulderBowPhysics | null;
  hairBouncePhysics: VrmHairBouncePhysics | null;
}

/**
 * Automatically measures the exact 3D nose tip & lip-seam UV pixel coordinates
 * directly from the loaded VRM's 3D Face_00_SKIN geometry (boundary edges of the lip seam)
 * so nose & mouth NEVER drift or float above the 3D lip crease on any VRoid model!
 */
function measureVrmFaceAnchors(vrm: VRM): {
  noseTipPx: { x: number; y: number };
  mouthCenterPx: { x: number; y: number };
  upperLipEdgePx: number;
  lowerLipEdgePx: number;
  mouthHalfW: number;
  partLocalBounds: Record<
    "brows" | "eyes" | "nose" | "mouth",
    { center: THREE.Vector3; halfW: number; halfH: number }
  >;
} {
  let noseTip = { z: -999, u: 0.5, v: 0.668 };
  let mouthCenter = { u: 0.5, v: 0.757 };
  let mouthHalfW = 0.045;
  let upperLipBottomV: number | null = null;
  let lowerLipTopV: number | null = null;

  vrm.update(0);
  vrm.scene.updateMatrixWorld(true);
  // Use RAW head bone — the 3D Face SkinnedMesh is skinned directly to rawHeadBone!
  const headBone =
    vrm.humanoid?.getRawBoneNode("head") ||
    vrm.humanoid?.getNormalizedBoneNode("head") ||
    null;

  const noseTipWorld = new THREE.Vector3();
  let hasNoseWorld = false;

  const mouthBox = new THREE.Box3();
  const browBox = new THREE.Box3();
  const eyeBox = new THREE.Box3();

  const tmpV = new THREE.Vector3();

  const addLocalToBox = (box: THREE.Box3, mesh: THREE.Mesh, vx: number, vy: number, vz: number) => {
    tmpV.set(vx, vy, vz);
    mesh.localToWorld(tmpV);
    if (headBone) headBone.worldToLocal(tmpV);
    box.expandByPoint(tmpV);
  };

  vrm.scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const posAttr = mesh.geometry.getAttribute("position");
    const uvAttr = mesh.geometry.getAttribute("uv");
    if (!posAttr || !uvAttr) return;

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const groups = mesh.geometry.groups?.length
      ? mesh.geometry.groups
      : [{ start: 0, count: mesh.geometry.index ? mesh.geometry.index.count : posAttr.count, materialIndex: 0 }];
    const indexAttr = mesh.geometry.index;

    for (const g of groups) {
      const matName = (mats[g.materialIndex ?? 0]?.name || "").toLowerCase();

      // Measure real 3D eyebrow & eye bounding boxes directly in rawHeadBone local space
      if (matName.includes("brow")) {
        for (let i = g.start; i < g.start + g.count; i++) {
          const vi = indexAttr ? indexAttr.getX(i) : i;
          addLocalToBox(browBox, mesh, posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi));
        }
        continue;
      }
      if (matName.includes("eyewhite") || matName.includes("eye_white")) {
        for (let i = g.start; i < g.start + g.count; i++) {
          const vi = indexAttr ? indexAttr.getX(i) : i;
          addLocalToBox(eyeBox, mesh, posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi));
        }
        continue;
      }

      if (!(matName.includes("face") && matName.includes("skin"))) continue;

      // Track edge usage to find exact 3D lip-seam open boundary vertices on Face_00_SKIN
      const edgeCount = new Map<string, number>();

      for (let i = g.start; i < g.start + g.count; i += 3) {
        const i0 = indexAttr ? indexAttr.getX(i) : i;
        const i1 = indexAttr ? indexAttr.getX(i + 1) : i + 1;
        const i2 = indexAttr ? indexAttr.getX(i + 2) : i + 2;
        const tri = [i0, i1, i2];

        for (let e = 0; e < 3; e++) {
          const vi = tri[e];
          const x = posAttr.getX(vi);
          const y = posAttr.getY(vi);
          const z = posAttr.getZ(vi);
          const v = uvAttr.getY(vi);
          const absZ = Math.abs(z);

          if (Math.abs(x) < 0.008 && v > 0.58 && v < 0.71 && absZ > noseTip.z) {
            noseTip = { z: absZ, u: 0.5, v };
            noseTipWorld.set(x, y, z);
            mesh.localToWorld(noseTipWorld);
            hasNoseWorld = true;
          }

          const a = tri[e];
          const b = tri[(e + 1) % 3];
          const key = a < b ? `${a}_${b}` : `${b}_${a}`;
          edgeCount.set(key, (edgeCount.get(key) || 0) + 1);
        }
      }

      // Collect boundary edges (used by exactly 1 triangle) in the mouth UV region
      let sumV = 0;
      let countV = 0;
      let minU = 1;
      let maxU = 0;

      edgeCount.forEach((count, key) => {
        if (count !== 1) return;
        const [aStr, bStr] = key.split("_");
        for (const vi of [Number(aStr), Number(bStr)]) {
          const u = uvAttr.getX(vi);
          const v = uvAttr.getY(vi);
          if (Math.abs(u - 0.5) < 0.095 && v > 0.71 && v < 0.85) {
            sumV += v;
            countV++;
            if (u < minU) minU = u;
            if (u > maxU) maxU = u;
            addLocalToBox(mouthBox, mesh, posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi));
          }
        }
      });

      if (countV > 0) {
        mouthCenter = { u: 0.5, v: sumV / countV };
        if (maxU > minU) {
          mouthHalfW = (maxU - minU) / 2;
        }
      }

      // Measure EXACT upper-lip vs lower-lip UV split directly from the Fcl_MTH_A morph target!
      // Vertices that drop downward (dy < -0.003) belong to the 3D LOWER lip;
      // vertices that stay stationary (dy > -0.0015) belong to the 3D UPPER lip.
      const dict = mesh.morphTargetDictionary;
      const morphPosArr = mesh.geometry.morphAttributes?.position;
      if (dict && morphPosArr) {
        let mthAIdx = -1;
        for (const [mName, mIdx] of Object.entries(dict)) {
          const up = mName.toUpperCase();
          if (up.endsWith("FCL_MTH_A") || up === "MTH_A" || up === "A" || up === "AA") {
            mthAIdx = mIdx;
            break;
          }
        }
        if (mthAIdx >= 0 && morphPosArr[mthAIdx]) {
          const mPos = morphPosArr[mthAIdx];
          const isRel = mesh.geometry.morphTargetsRelative !== false;
          const lowerVs: number[] = [];
          const upperVs: number[] = [];
          const seen = new Set<number>();

          for (let i = g.start; i < g.start + g.count; i++) {
            const vi = indexAttr ? indexAttr.getX(i) : i;
            if (seen.has(vi)) continue;
            seen.add(vi);
            const u = uvAttr.getX(vi);
            const v = uvAttr.getY(vi);
            if (Math.abs(u - 0.5) > 0.055 || v < 0.70 || v > 0.86) continue;

            const dy = isRel ? mPos.getY(vi) : mPos.getY(vi) - posAttr.getY(vi);
            if (dy < -0.0032) {
              lowerVs.push(v);
            } else if (dy > -0.0015) {
              upperVs.push(v);
            }
          }

          if (lowerVs.length > 0 && upperVs.length > 0) {
            const minLower = Math.min(...lowerVs);
            const validUpper = upperVs.filter((v) => v <= minLower + 0.008);
            if (validUpper.length > 0) {
              lowerLipTopV = minLower;
              upperLipBottomV = Math.max(...validUpper);
              // Snap mouthCenter.v onto the exact anatomical lip seam!
              mouthCenter = { u: 0.5, v: (upperLipBottomV + lowerLipTopV) / 2 };
            }
          }
        }
      }
    }
  });

  const toHeadLocal = (worldPt: THREE.Vector3, fallback: THREE.Vector3): THREE.Vector3 => {
    if (!headBone) return fallback.clone();
    const out = worldPt.clone();
    headBone.worldToLocal(out);
    out.x = 0;
    return out;
  };

  const boxToBounds = (
    box: THREE.Box3,
    fallbackCenter: THREE.Vector3,
    minHalfW: number,
    minHalfH: number,
    padW = 0.008,
    padH = 0.006
  ) => {
    if (box.isEmpty()) {
      return { center: fallbackCenter.clone(), halfW: minHalfW, halfH: minHalfH };
    }
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    center.x = 0; // Keep strictly centered on face symmetry plane
    // Push Z slightly toward front surface of the bounding box so reticle hugs the front face cleanly
    const frontZ = Math.abs(box.max.z) > Math.abs(box.min.z) ? box.max.z : box.min.z;
    center.z = center.z * 0.4 + frontZ * 0.6;
    return {
      center,
      halfW: Math.max(minHalfW, size.x * 0.5 + padW),
      halfH: Math.max(minHalfH, size.y * 0.5 + padH),
    };
  };

  const noseCenter = hasNoseWorld
    ? toHeadLocal(noseTipWorld, new THREE.Vector3(0, 0.045, 0.105))
    : new THREE.Vector3(0, 0.045, 0.105);

  const partLocalBounds = {
    brows: boxToBounds(
      browBox,
      new THREE.Vector3(0, noseCenter.y + 0.064, noseCenter.z * 0.88),
      0.048,
      0.011,
      0.004,
      0.003
    ),
    eyes: boxToBounds(
      eyeBox,
      new THREE.Vector3(0, noseCenter.y + 0.028, noseCenter.z * 0.9),
      0.054,
      0.018,
      0.006,
      0.005
    ),
    nose: {
      center: noseCenter,
      halfW: 0.017,
      halfH: 0.015,
    },
    mouth: boxToBounds(
      mouthBox,
      new THREE.Vector3(0, noseCenter.y - 0.032, noseCenter.z * 0.92),
      0.029,
      0.014,
      0.01,
      0.008
    ),
  };

  const seamY = Math.round(mouthCenter.v * 1024);
  const upperLipEdgePx =
    upperLipBottomV !== null ? Math.round(upperLipBottomV * 1024) : seamY - 2;
  const lowerLipEdgePx =
    lowerLipTopV !== null ? Math.round(lowerLipTopV * 1024) : seamY + 2;

  return {
    noseTipPx: { x: Math.round(noseTip.u * 1024), y: Math.round(noseTip.v * 1024) },
    mouthCenterPx: { x: Math.round(mouthCenter.u * 1024), y: seamY },
    upperLipEdgePx,
    lowerLipEdgePx,
    mouthHalfW,
    partLocalBounds,
  };
}

function getMaterialMap(mat: THREE.Material): THREE.Texture | null {
  const m = mat as unknown as {
    map?: THREE.Texture | null;
    uniforms?: { map?: { value?: THREE.Texture | null } };
  };
  return m.map || m.uniforms?.map?.value || null;
}

function applyTextureToMaterial(mat: THREE.Material, tex: THREE.CanvasTexture) {
  const m = mat as unknown as {
    map?: THREE.Texture | null;
    shadeMultiplyTexture?: THREE.Texture | null;
    uniforms?: {
      map?: { value?: THREE.Texture | null };
      shadeMultiplyTexture?: { value?: THREE.Texture | null };
    };
  };
  if ("map" in m) m.map = tex;
  if ("shadeMultiplyTexture" in m && m.shadeMultiplyTexture) {
    m.shadeMultiplyTexture = tex;
  }
  if (m.uniforms?.map) m.uniforms.map.value = tex;
  if (m.uniforms?.shadeMultiplyTexture) {
    m.uniforms.shadeMultiplyTexture.value = tex;
  }
  mat.needsUpdate = true;
}

function sampleFaceColor(canvas: HTMLCanvasElement, u: number, v: number): string {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return "#fff4ea";
  const px = ctx.getImageData(
    Math.round(canvas.width * u),
    Math.round(canvas.height * v),
    1,
    1
  ).data;
  const toHex = (n: number) => n.toString(16).padStart(2, "0");
  return `#${toHex(px[0])}${toHex(px[1])}${toHex(px[2])}`;
}

/**
 * Tunes VRM SpringBones for clearly visible, silky anime physics when rotating the character:
 * - Flowing hair, ribbons & skirts that visibly whip and sway with rotation momentum
 * - Responsive, clearly visible female bust SpringBone physics (stiff=0.26, drag=0.06)
 *   that reacts immediately when spinning the character and settles smoothly when stopped
 */
export function stabilizeVrmSpringBones(vrm: VRM) {
  const mgr = vrm.springBoneManager;
  if (!mgr) return;
  const toDelete: Array<typeof mgr.joints extends Set<infer T> ? T : never> = [];
  mgr.joints.forEach((joint) => {
    const boneName = (joint.bone?.name || "").toLowerCase();
    if (
      boneName.includes("bust") ||
      boneName.includes("breast") ||
      boneName.includes("chest") ||
      boneName.includes("boob")
    ) {
      // Strictly within Verlet stability range (stiffness <= 1.0) so bust never explodes or clips
      joint.settings.stiffness = 1.0;
      joint.settings.dragForce = 0.92;
      joint.settings.gravityPower = 0.08;
    } else if (boneName.includes("hair")) {
      // "Hairspray" form-lock: disable raw Verlet SpringBones on hair so strands NEVER fly wildly
      // or explode into spikes; soft bust-like bouncy jiggle is driven by updateVrmHairBouncePhysics!
      joint.bone.rotation.set(0, 0, 0);
      toDelete.push(joint);
    } else if (boneName.includes("skirt")) {
      joint.settings.stiffness = 1.0;
      joint.settings.dragForce = 0.9;
      joint.settings.gravityPower = 0.85;
    } else {
      // Ribbons, hood strings
      joint.settings.stiffness = 0.7;
      joint.settings.dragForce = 0.65;
    }
  });
  toDelete.forEach((j) => mgr.deleteJoint(j));
  vrm.scene.updateMatrixWorld(true);
  mgr.reset();
}

/**
 * Tints a VRM model's hair & clothing materials so every character sharing a base VRM
 * has a vividly distinct hair color and outfit color! Passing "#ffffff" preserves the original texture.
 */
export function tintVrmHairAndOutfit(
  vrm: VRM,
  hairColorHex?: string,
  outfitColorHex?: string
) {
  const applyTint = (mat: THREE.Material, hex: string) => {
    const target = new THREE.Color(hex);
    const shade = target.clone().multiplyScalar(0.72);
    const m = mat as unknown as {
      color?: THREE.Color;
      shadeColorFactor?: THREE.Color;
      uniforms?: {
        litFactor?: { value?: THREE.Color };
        shadeColorFactor?: { value?: THREE.Color };
      };
    };
    if (m.color) m.color.copy(target);
    if (m.shadeColorFactor) m.shadeColorFactor.copy(shade);
    if (m.uniforms?.litFactor?.value) m.uniforms.litFactor.value.copy(target);
    if (m.uniforms?.shadeColorFactor?.value) {
      m.uniforms.shadeColorFactor.value.copy(shade);
    }
    mat.needsUpdate = true;
  };

  const hairHex = (hairColorHex || "#ffffff").toLowerCase();
  const clothHex = (outfitColorHex || "#ffffff").toLowerCase();

  vrm.scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m) => {
      const n = (m?.name || "").toLowerCase();
      if (n.includes("hair")) {
        applyTint(m, hairHex);
      } else if (
        n.includes("cloth") ||
        n.includes("tops") ||
        n.includes("bottoms") ||
        n.includes("onepiece") ||
        n.includes("coat") ||
        n.includes("accessory")
      ) {
        applyTint(m, clothHex);
      }
    });
  });
}

function createCanvasTex(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false; // glTF / VRM UV convention
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Builds a sleek 3D Japanese anime eyewear (megane) mesh — thin gunmetal-titanium Boston-oval
 * rims, gold bridge & hinges, glossy translucent lenses, and full 3D temple arms resting over
 * the ears — fitted automatically to this VRM's measured 3D EyeIris coordinates on the head bone.
 */
function buildVrmGlasses3D(vrm: VRM): THREE.Group | null {
  const headBone =
    vrm.humanoid?.getRawBoneNode("head") ||
    vrm.humanoid?.getNormalizedBoneNode("head");
  if (!headBone) return null;

  vrm.scene.updateMatrixWorld(true);

  // Measure exact EyeIris 3D positions in headBone's local space
  let sumAbsX = 0;
  let sumY = 0;
  let sumZ = 0;
  let count = 0;
  let maxAbsZ = 0;
  let zSign = -1;
  const tmpV = new THREE.Vector3();

  vrm.scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const posAttr = mesh.geometry.getAttribute("position");
    if (!posAttr) return;

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const groups = mesh.geometry.groups?.length
      ? mesh.geometry.groups
      : [{ start: 0, count: mesh.geometry.index ? mesh.geometry.index.count : posAttr.count, materialIndex: 0 }];
    const indexAttr = mesh.geometry.index;

    for (const g of groups) {
      const matName = (mats[g.materialIndex ?? 0]?.name || "").toLowerCase();
      if (!matName.includes("eyeiris")) continue;
      for (let i = g.start; i < g.start + g.count; i++) {
        const vi = indexAttr ? indexAttr.getX(i) : i;
        tmpV.fromBufferAttribute(posAttr, vi);
        mesh.localToWorld(tmpV);
        headBone.worldToLocal(tmpV);
        sumAbsX += Math.abs(tmpV.x);
        sumY += tmpV.y;
        sumZ += tmpV.z;
        if (Math.abs(tmpV.z) > maxAbsZ) {
          maxAbsZ = Math.abs(tmpV.z);
          zSign = Math.sign(tmpV.z) || -1;
        }
        count++;
      }
    }
  });

  const irisHalfX = count > 0 ? sumAbsX / count : 0.039;
  const irisY = count > 0 ? sumY / count : 0.053;
  const frontEyeZ = count > 0 ? zSign * maxAbsZ : -0.09;
  // Place lens plane cleanly 17mm in front of eye surface (right over nose bridge, clear of lashes)
  const lensZ = frontEyeZ + zSign * 0.0175;
  const lensY = irisY - 0.0015;

  const group = new THREE.Group();
  group.name = "VrmGlasses3D";
  group.visible = false;

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x262933,
    metalness: 0.78,
    roughness: 0.24,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9b86c,
    metalness: 0.85,
    roughness: 0.22,
  });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0.14,
    roughness: 0.06,
    metalness: 0.08,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const glintMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const rx = 0.0255;
  const ry = 0.0205;
  const rimTube = 0.0018;

  // Create Boston-oval (subtle soft-squared anime) closed loop points for each lens
  const buildRimPoints = (cx: number) => {
    const pts: THREE.Vector3[] = [];
    const steps = 36;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      // Superellipse (n=2.45) gives an authentic modern Japanese Boston-oval silhouette
      const sx = Math.sign(cos) * Math.pow(Math.abs(cos), 0.84) * rx;
      // Slightly tapered bottom edge like classic anime eyewear
      const bottomTaper = sin < 0 ? 0.94 : 1.0;
      const sy = Math.sign(sin) * Math.pow(Math.abs(sin), 0.86) * ry * bottomTaper;
      // Subtle wrap-around curvature matching the 3D face contour
      const wrapZ = -zSign * (sx * sx) * 2.2;
      pts.push(new THREE.Vector3(cx + sx, lensY + sy, lensZ + wrapZ));
    }
    return pts;
  };

  for (const side of [-1, 1]) {
    const cx = side * irisHalfX;
    const rimPts = buildRimPoints(cx);
    const rimCurve = new THREE.CatmullRomCurve3(rimPts, true);
    const rimMesh = new THREE.Mesh(
      new THREE.TubeGeometry(rimCurve, 48, rimTube, 10, true),
      frameMat
    );
    group.add(rimMesh);

    // Translucent optical lens disc matching the superellipse shape
    const lensShape = new THREE.Shape();
    rimPts.forEach((p, idx) => {
      const lx = p.x - cx;
      const ly = p.y - lensY;
      if (idx === 0) lensShape.moveTo(lx, ly);
      else lensShape.lineTo(lx, ly);
    });
    lensShape.closePath();
    const lensMesh = new THREE.Mesh(new THREE.ShapeGeometry(lensShape, 24), lensMat);
    lensMesh.position.set(cx, lensY, lensZ);
    group.add(lensMesh);

    // Subtle anime diagonal glass reflection glint
    const glintGeo = new THREE.PlaneGeometry(0.0055, 0.024);
    const glintMesh = new THREE.Mesh(glintGeo, glintMat);
    glintMesh.position.set(cx - side * 0.006, lensY + 0.002, lensZ + zSign * 0.0008);
    glintMesh.rotation.z = -0.52;
    group.add(glintMesh);

    // Gold temple end-piece hinge at outer corner
    const outerX = cx + side * (rx + 0.0025);
    const hingeY = lensY + 0.0055;
    const hingeZ = lensZ - zSign * 0.0018;
    const hinge = new THREE.Mesh(
      new THREE.BoxGeometry(0.006, 0.0032, 0.0032),
      goldMat
    );
    hinge.position.set(outerX, hingeY, hingeZ);
    group.add(hinge);

    // Sleek 3D temple arm extending smoothly back over the ear
    const templeX = outerX + side * 0.0035;
    const earX = side * (irisHalfX + rx + 0.011);
    const earZ = -zSign * 0.008;
    const templeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(outerX + side * 0.0015, hingeY, hingeZ),
      new THREE.Vector3(templeX + side * 0.002, hingeY, lensZ - zSign * 0.045),
      new THREE.Vector3(earX, hingeY - 0.002, earZ),
      new THREE.Vector3(earX - side * 0.003, hingeY - 0.015, earZ - zSign * 0.02),
    ]);
    const templeMesh = new THREE.Mesh(
      new THREE.TubeGeometry(templeCurve, 24, 0.00145, 8, false),
      frameMat
    );
    group.add(templeMesh);
  }

  // Arched gold nose bridge connecting left & right inner rims
  const innerSpan = Math.max(0.006, irisHalfX - rx + 0.001);
  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-innerSpan, lensY + 0.0035, lensZ),
    new THREE.Vector3(0, lensY + 0.008, lensZ + zSign * 0.003),
    new THREE.Vector3(innerSpan, lensY + 0.0035, lensZ),
  ]);
  const bridgeMesh = new THREE.Mesh(
    new THREE.TubeGeometry(bridgeCurve, 16, 0.0015, 8, false),
    goldMat
  );
  group.add(bridgeMesh);

  headBone.add(group);
  return group;
}

/**
 * Builds sleek 3D 18K gold hoop earrings mounted cleanly on the VRM head bone,
 * automatically measured from this VRM's exact 3D earlobe vertices so the top of each hoop
 * pierces right through the earlobe with zero floating gap!
 */
function buildVrmGoldEarrings3D(vrm: VRM): THREE.Group | null {
  const headBone =
    vrm.humanoid?.getRawBoneNode("head") ||
    vrm.humanoid?.getNormalizedBoneNode("head");
  if (!headBone) return null;

  vrm.scene.updateMatrixWorld(true);

  // Measure exact 3D earlobe bottom vertices (ear UV region u < 0.22 && v < 0.20, outer side |x| > 0.072)
  const earPts: THREE.Vector3[] = [];
  const tmpV = new THREE.Vector3();
  vrm.scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const posAttr = mesh.geometry.getAttribute("position");
    const uvAttr = mesh.geometry.getAttribute("uv");
    if (!posAttr || !uvAttr) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const groups = mesh.geometry.groups?.length
      ? mesh.geometry.groups
      : [{ start: 0, count: mesh.geometry.index ? mesh.geometry.index.count : posAttr.count, materialIndex: 0 }];
    const indexAttr = mesh.geometry.index;
    for (const g of groups) {
      const matName = (mats[g.materialIndex ?? 0]?.name || "").toLowerCase();
      if (!(matName.includes("face") && matName.includes("skin"))) continue;
      for (let i = g.start; i < g.start + g.count; i++) {
        const vi = indexAttr ? indexAttr.getX(i) : i;
        const u = uvAttr.getX(vi);
        const v = uvAttr.getY(vi);
        if (u < 0.22 && v < 0.2) {
          tmpV.fromBufferAttribute(posAttr, vi);
          mesh.localToWorld(tmpV);
          headBone.worldToLocal(tmpV);
          if (Math.abs(tmpV.x) > 0.072) {
            earPts.push(tmpV.clone());
          }
        }
      }
    }
  });

  let lobeAbsX = 0.0803;
  let lobeY = 0.0296;
  let lobeZ = 0.008;
  if (earPts.length >= 6) {
    earPts.sort((a, b) => a.y - b.y);
    const lowest = earPts.slice(0, 12);
    lobeAbsX = lowest.reduce((s, p) => s + Math.abs(p.x), 0) / lowest.length;
    lobeY = lowest.reduce((s, p) => s + p.y, 0) / lowest.length;
    lobeZ = lowest.reduce((s, p) => s + p.z, 0) / lowest.length;
  }

  const group = new THREE.Group();
  group.name = "VrmGoldEarrings3D";
  group.visible = false;

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe8c166,
    metalness: 0.92,
    roughness: 0.16,
  });

  // Chunky polished 18K gold hoops: top of torus pierces directly through the measured earlobe!
  const hoopRadius = 0.011;
  const hoopGeo = new THREE.TorusGeometry(hoopRadius, 0.0034, 14, 32);
  for (const side of [-1, 1]) {
    const hoop = new THREE.Mesh(hoopGeo, goldMat);
    hoop.position.set(
      side * (lobeAbsX + 0.002),
      lobeY - hoopRadius * 0.12,
      lobeZ
    );
    hoop.rotation.y = Math.PI / 2;
    hoop.rotation.z = side * 0.12;
    group.add(hoop);
  }

  headBone.add(group);
  return group;
}

/**
 * Prepares a VRoid Studio VRM model for native per-channel UV Face Painting:
 * - Brows painted natively onto `FaceBrow_00_FACE` (4:1 UV strip)
 * - Eyes painted natively onto `EyeIris_00_EYE` (2:1 UV map) with original `EyeWhite` & `FaceEyeline`
 * - Nose & Mouth painted natively onto `Face_00_SKIN` at exact small VRoid anime proportions
 * Zero floating mask meshes at any angle!
 */
export function prepareVrmFacePainter(vrm: VRM): VrmFacePaintContext | null {
  const skinMaterials: THREE.Material[] = [];
  const mouthMaterials: {
    mat: THREE.Material;
    origMap: THREE.Texture | null;
    origShadeMap: THREE.Texture | null;
    origColor: THREE.Color;
  }[] = [];
  const browMaterials: THREE.Material[] = [];
  const irisMaterials: THREE.Material[] = [];
  const eyeWhiteMaterials: THREE.Material[] = [];
  const eyelineMaterials: THREE.Material[] = [];

  let sourceSkinTexture: THREE.Texture | null = null;
  let sourceEyeWhiteTexture: THREE.Texture | null = null;

  vrm.scene.traverse((obj) => {
    obj.frustumCulled = false;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

    mats.forEach((m) => {
      const n = (m?.name || "").toLowerCase();

      // Preserve native VRoid MToon hair rendering (only ensure depthWrite so strands sort cleanly)
      if (n.includes("hair")) {
        m.depthWrite = true;
        m.needsUpdate = true;
        return;
      }

      if (n.includes("face") && n.includes("skin")) {
        if (!skinMaterials.includes(m)) skinMaterials.push(m);
        if (!sourceSkinTexture) sourceSkinTexture = getMaterialMap(m);
        // Disable MToon outline on open lip-seam boundary edges of Face_00_SKIN
        const mtoon = m as unknown as {
          outlineWidthMode?: string;
          outlineWidthFactor?: number;
        };
        if ("outlineWidthFactor" in mtoon) mtoon.outlineWidthFactor = 0;
        if ("outlineWidthMode" in mtoon) mtoon.outlineWidthMode = "none";
        m.needsUpdate = true;
        return;
      }

      if (n.includes("facemouth")) {
        // Save original VRoid FaceMouth texture (white upper teeth + deep rose cavity + pink tongue)
        // for Ami PTIT-style open speaking mouth, while filling with skin tone when mouth is closed!
        if (!mouthMaterials.some((entry) => entry.mat === m)) {
          const mtoon = m as unknown as {
            color?: THREE.Color;
            map?: THREE.Texture | null;
            shadeMultiplyTexture?: THREE.Texture | null;
            uniforms?: {
              map?: { value?: THREE.Texture | null };
              shadeMultiplyTexture?: { value?: THREE.Texture | null };
            };
            outlineWidthMode?: string;
            outlineWidthFactor?: number;
          };
          const origMap = mtoon.map || mtoon.uniforms?.map?.value || null;
          const origShadeMap =
            mtoon.shadeMultiplyTexture ||
            mtoon.uniforms?.shadeMultiplyTexture?.value ||
            null;
          const origColor = mtoon.color
            ? mtoon.color.clone()
            : new THREE.Color("#ffffff");
          mouthMaterials.push({ mat: m, origMap, origShadeMap, origColor });

          if (mtoon.color) mtoon.color.set("#fdeae0");
          if ("map" in mtoon) mtoon.map = null;
          if ("shadeMultiplyTexture" in mtoon) mtoon.shadeMultiplyTexture = null;
          if (mtoon.uniforms?.map) mtoon.uniforms.map.value = null;
          if (mtoon.uniforms?.shadeMultiplyTexture) {
            mtoon.uniforms.shadeMultiplyTexture.value = null;
          }
          if ("outlineWidthFactor" in mtoon) mtoon.outlineWidthFactor = 0;
          if ("outlineWidthMode" in mtoon) mtoon.outlineWidthMode = "none";
          m.visible = true;
          m.needsUpdate = true;
        }
        return;
      }

      if (n.includes("brow")) {
        if (!browMaterials.includes(m)) {
          // Authentic Genshin/Honkai anime technique: render eyebrows crisply through front bangs,
          // while FrontSide + per-frame view-angle depthTest prevents bleed-through from the back!
          m.transparent = true;
          m.opacity = 0.9;
          m.side = THREE.FrontSide;
          m.depthTest = false;
          m.depthWrite = false;
          m.needsUpdate = true;
          browMaterials.push(m);
        }
        return;
      }

      if (n.includes("eyeiris")) {
        if (!irisMaterials.includes(m)) irisMaterials.push(m);
        return;
      }

      if (n.includes("eyewhite")) {
        if (!eyeWhiteMaterials.includes(m)) eyeWhiteMaterials.push(m);
        if (!sourceEyeWhiteTexture) sourceEyeWhiteTexture = getMaterialMap(m);
        return;
      }

      if (n.includes("eyeline") || n.includes("eyelash")) {
        if (!eyelineMaterials.includes(m)) eyelineMaterials.push(m);
        return;
      }

      // Hide secondary highlight/extra meshes so our dynamic parts stay crisp
      if (n.includes("eyehighlight") || n.includes("eyeextra")) {
        m.visible = false;
      }
    });
  });

  // Ensure brow sub-meshes render cleanly on top of hair bangs (anime style)
  vrm.scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const hasBrow = mats.some((m) => (m?.name || "").toLowerCase().includes("brow"));
    if (hasBrow && mats.length === 1) {
      mesh.renderOrder = 25;
    }
  });

  if (skinMaterials.length === 0) return null;

  const {
    noseTipPx,
    mouthCenterPx,
    upperLipEdgePx,
    lowerLipEdgePx,
    mouthHalfW,
    partLocalBounds,
  } = measureVrmFaceAnchors(vrm);

  // 1. Base Skin Canvas (1024x1024)
  const skinSize = 1024;
  const baseSkinCanvas = document.createElement("canvas");
  baseSkinCanvas.width = skinSize;
  baseSkinCanvas.height = skinSize;
  const baseCtx = baseSkinCanvas.getContext("2d");
  if (baseCtx) {
    baseCtx.fillStyle = "#fff4ea";
    baseCtx.fillRect(0, 0, skinSize, skinSize);
    const img = (sourceSkinTexture as THREE.Texture | null)?.image as
      | HTMLImageElement
      | HTMLCanvasElement
      | ImageBitmap
      | undefined;
    if (img) baseCtx.drawImage(img, 0, 0, skinSize, skinSize);
  }

  const skinColorHex = sampleFaceColor(baseSkinCanvas, 0.5, 0.61);
  // Sample philtrum skin right above center of lip (u=0.50, v=0.705) — always clean lit skin on every VRoid model
  const lipSkinHex = sampleFaceColor(baseSkinCanvas, 0.5, 0.705);

  // Sync FaceMouth fill color to this exact VRM's local lip skin color
  vrm.scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m) => {
      if ((m?.name || "").toLowerCase().includes("facemouth")) {
        const mtoon = m as unknown as { color?: THREE.Color };
        if (mtoon.color) mtoon.color.set(lipSkinHex);
        m.needsUpdate = true;
      }
    });
  });

  // Cleanly erase baked mouth line, lip shadow halo & tiny nose dot with soft feathered gradients
  if (baseCtx) {
    const eraseSoftEllipse = (
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      hex: string
    ) => {
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      baseCtx.save();
      baseCtx.translate(cx, cy);
      baseCtx.scale(rx, ry);
      const grad = baseCtx.createRadialGradient(0, 0, 0, 0, 0, 1);
      grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
      grad.addColorStop(0.68, `rgba(${r},${g},${b},1)`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      baseCtx.fillStyle = grad;
      baseCtx.beginPath();
      baseCtx.arc(0, 0, 1, 0, Math.PI * 2);
      baseCtx.fill();
      baseCtx.restore();
    };

    const eraseMouthRx = Math.max(skinSize * 0.078, skinSize * (mouthHalfW + 0.025));
    const eraseMouthRy = skinSize * 0.032;
    eraseSoftEllipse(
      mouthCenterPx.x,
      mouthCenterPx.y + 2,
      eraseMouthRx,
      eraseMouthRy,
      lipSkinHex
    );

    eraseSoftEllipse(
      noseTipPx.x,
      noseTipPx.y,
      skinSize * 0.028,
      skinSize * 0.02,
      skinColorHex
    );

    // ==================== HIGH-END ANIME VTUBER SKIN MAKEUP & CONTOUR SHADING ====================
    // Adds sculpted Japanese VTuber color gradients (eyeshadow, aegyo-sal, rosy cheeks,
    // nose-bridge blush, under-lip warmth & forehead/chin contour) so every facial zone
    // (brows, eyelids, cheeks, nose, lips, chin) has unmistakable 3D anime depth!
    const hasBustBones = Array.from(vrm.springBoneManager?.joints || []).some((j) =>
      (j.bone?.name || "").toLowerCase().includes("bust")
    );
    const blushBoost = hasBustBones ? 1.0 : 0.45; // Lush rosy makeup for female VRMs, refined warm contour for male VRMs

    const drawSoftGlow = (
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      rgbaInner: string,
      rgbaMid: string,
      rgbaOuter: string
    ) => {
      baseCtx.save();
      baseCtx.translate(cx, cy);
      baseCtx.scale(rx, ry);
      const grad = baseCtx.createRadialGradient(0, 0, 0, 0, 0, 1);
      grad.addColorStop(0, rgbaInner);
      grad.addColorStop(0.55, rgbaMid);
      grad.addColorStop(1, rgbaOuter);
      baseCtx.fillStyle = grad;
      baseCtx.beginPath();
      baseCtx.arc(0, 0, 1, 0, Math.PI * 2);
      baseCtx.fill();
      baseCtx.restore();
    };

    // 1. Soft upper-forehead ambient occlusion shadow under bangs
    drawSoftGlow(
      512,
      395,
      275,
      105,
      `rgba(182, 128, 138, ${0.14 * blushBoost + 0.06})`,
      `rgba(205, 152, 156, ${0.07 * blushBoost + 0.03})`,
      "rgba(205, 152, 156, 0)"
    );

    // 2. Upper-eyelid warm rose-peach eyeshadow & lower-eyelid aegyo-sal glow (left & right eyes)
    for (const ex of [356, 668]) {
      // Upper eyelid gradient (mí trên)
      drawSoftGlow(
        ex,
        512,
        74,
        36,
        `rgba(222, 138, 146, ${0.24 * blushBoost + 0.08})`,
        `rgba(232, 158, 162, ${0.12 * blushBoost + 0.04})`,
        "rgba(232, 158, 162, 0)"
      );
      // Lower eyelid soft peach aegyo-sal (bọng mắt dưới)
      drawSoftGlow(
        ex,
        604,
        62,
        24,
        `rgba(244, 156, 158, ${0.2 * blushBoost + 0.05})`,
        `rgba(244, 168, 168, ${0.08 * blushBoost})`,
        "rgba(244, 168, 168, 0)"
      );
    }

    // 3. Lush airy Japanese anime cheek blush (má hồng) + subtle specular gloss
    for (const cx of [314, 710]) {
      drawSoftGlow(
        cx,
        652,
        104,
        68,
        `rgba(255, 122, 148, ${0.32 * blushBoost})`,
        `rgba(255, 148, 168, ${0.16 * blushBoost})`,
        "rgba(255, 148, 168, 0)"
      );
      if (hasBustBones) {
        // Tiny porcelain-skin anime cheek highlight speck
        drawSoftGlow(
          cx + (cx < 512 ? -14 : 14),
          638,
          16,
          9,
          "rgba(255, 255, 255, 0.34)",
          "rgba(255, 248, 250, 0.14)",
          "rgba(255, 255, 255, 0)"
        );
      }
    }

    // 4. Nose-bridge & nose-tip sculpted peach blush (đổ màu sống mũi & chóp mũi)
    drawSoftGlow(
      noseTipPx.x,
      noseTipPx.y - 16,
      36,
      54,
      `rgba(236, 134, 128, ${0.24 * blushBoost + 0.08})`,
      `rgba(240, 152, 144, ${0.11 * blushBoost + 0.04})`,
      "rgba(240, 152, 144, 0)"
    );
    // Tiny porcelain nose-bridge light highlight
    drawSoftGlow(
      noseTipPx.x,
      noseTipPx.y - 26,
      11,
      20,
      "rgba(255, 252, 248, 0.34)",
      "rgba(255, 250, 245, 0.12)",
      "rgba(255, 250, 245, 0)"
    );

    // 5. Soft under-lip warmth & chin contour (đổ bóng môi dưới & cằm)
    drawSoftGlow(
      mouthCenterPx.x,
      mouthCenterPx.y + 18,
      46,
      22,
      `rgba(230, 126, 132, ${0.22 * blushBoost + 0.06})`,
      `rgba(236, 148, 150, ${0.1 * blushBoost + 0.02})`,
      "rgba(236, 148, 150, 0)"
    );
    drawSoftGlow(
      512,
      862,
      125,
      48,
      `rgba(196, 132, 134, ${0.15 * blushBoost + 0.06})`,
      `rgba(212, 152, 152, ${0.07 * blushBoost + 0.03})`,
      "rgba(212, 152, 152, 0)"
    );
  }

  const skinCanvas = document.createElement("canvas");
  skinCanvas.width = skinSize;
  skinCanvas.height = skinSize;
  skinCanvas.getContext("2d")?.drawImage(baseSkinCanvas, 0, 0);
  const skinTexture = createCanvasTex(skinCanvas);

  // Separate speaking-mode skin canvas with TRUE 2-layer split lips (upper lip strictly above upperLipEdgePx, lower lip strictly below lowerLipEdgePx)
  const speakingSkinCanvas = document.createElement("canvas");
  speakingSkinCanvas.width = skinSize;
  speakingSkinCanvas.height = skinSize;
  speakingSkinCanvas.getContext("2d")?.drawImage(baseSkinCanvas, 0, 0);
  const speakingSkinTexture = createCanvasTex(speakingSkinCanvas);

  // 2. Native Brow Canvas (1024x256, matching VRoid FaceBrow 4:1 UV strip)
  const browCanvas = document.createElement("canvas");
  browCanvas.width = 1024;
  browCanvas.height = 256;
  const browTexture = createCanvasTex(browCanvas);

  // 3. Native EyeIris Canvas (1024x512, matching VRoid EyeIris 2:1 UV map)
  const irisCanvas = document.createElement("canvas");
  irisCanvas.width = 1024;
  irisCanvas.height = 512;
  const irisTexture = createCanvasTex(irisCanvas);

  // 4. Native EyeWhite Canvas (512x256, switches between original sclera and skin-blank when hidden)
  const baseEyeWhiteCanvas = document.createElement("canvas");
  baseEyeWhiteCanvas.width = 512;
  baseEyeWhiteCanvas.height = 256;
  const baseEwCtx = baseEyeWhiteCanvas.getContext("2d");
  if (baseEwCtx) {
    baseEwCtx.fillStyle = "#ffffff";
    baseEwCtx.fillRect(0, 0, 512, 256);
    const ewImg = (sourceEyeWhiteTexture as THREE.Texture | null)?.image as
      | HTMLImageElement
      | HTMLCanvasElement
      | ImageBitmap
      | undefined;
    if (ewImg) baseEwCtx.drawImage(ewImg, 0, 0, 512, 256);
  }

  const eyeWhiteCanvas = document.createElement("canvas");
  eyeWhiteCanvas.width = 512;
  eyeWhiteCanvas.height = 256;
  eyeWhiteCanvas.getContext("2d")?.drawImage(baseEyeWhiteCanvas, 0, 0);
  const eyeWhiteTexture = createCanvasTex(eyeWhiteCanvas);

  skinMaterials.forEach((m) => applyTextureToMaterial(m, skinTexture));
  browMaterials.forEach((m) => applyTextureToMaterial(m, browTexture));
  irisMaterials.forEach((m) => applyTextureToMaterial(m, irisTexture));
  eyeWhiteMaterials.forEach((m) => applyTextureToMaterial(m, eyeWhiteTexture));

  const glassesGroup = buildVrmGlasses3D(vrm);
  const earringsGroup = buildVrmGoldEarrings3D(vrm);
  const hairBunGroup = buildVrmLowBunClip3D(vrm);
  const shoulderBowPhysics = buildVrmShoulderBow3D(vrm);
  const shoulderBowGroup = shoulderBowPhysics?.group || null;
  const hairBouncePhysics = buildVrmHairBouncePhysics(vrm, hairBunGroup);

  return {
    vrm,
    skinMaterials,
    mouthMaterials,
    browMaterials,
    irisMaterials,
    eyeWhiteMaterials,
    eyelineMaterials,
    baseSkinCanvas,
    baseEyeWhiteCanvas,
    skinColorHex,
    lipSkinHex,
    noseTipPx,
    mouthCenterPx,
    upperLipEdgePx,
    lowerLipEdgePx,
    partLocalBounds,
    skinCanvas,
    skinTexture,
    speakingSkinCanvas,
    speakingSkinTexture,
    isUsingSpeakingSkin: false,
    browCanvas,
    browTexture,
    irisCanvas,
    irisTexture,
    eyeWhiteCanvas,
    eyeWhiteTexture,
    glassesGroup,
    earringsGroup,
    hairBunGroup,
    shoulderBowGroup,
    shoulderBowPhysics,
    hairBouncePhysics,
  };
}

function loadSvgToImage(svgString: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const blob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

// Eyes that use real 3D VRM eyelid BlendShapes instead of painting lines onto open white eyeballs!
const CLOSED_EYELID_EYES = new Set(["eye_happy_arc", "eye_xd"]);

export async function paintFeaturesOntoVrm(
  ctxObj: VrmFacePaintContext,
  features: FaceFeaturesInput,
  hideFeatures = false
): Promise<void> {
  const sCtx = ctxObj.skinCanvas.getContext("2d");
  const bCtx = ctxObj.browCanvas.getContext("2d");
  const iCtx = ctxObj.irisCanvas.getContext("2d");
  const ewCtx = ctxObj.eyeWhiteCanvas.getContext("2d");
  if (!sCtx || !bCtx || !iCtx || !ewCtx) return;

  // 1. Reset all canvases to clean blank-face state
  sCtx.clearRect(0, 0, 1024, 1024);
  sCtx.drawImage(ctxObj.baseSkinCanvas, 0, 0);
  const spCtx = ctxObj.speakingSkinCanvas.getContext("2d");
  if (spCtx) {
    spCtx.clearRect(0, 0, 1024, 1024);
    spCtx.drawImage(ctxObj.baseSkinCanvas, 0, 0);
  }
  bCtx.clearRect(0, 0, 1024, 256);
  iCtx.clearRect(0, 0, 1024, 512);

  const showBrows = !hideFeatures && Boolean(features.brows);
  const showEyes = !hideFeatures && Boolean(features.eyes);
  const showNose = !hideFeatures && Boolean(features.nose);
  const showMouth = !hideFeatures && Boolean(features.mouth);

  const isClosedEye = Boolean(features.eyes && CLOSED_EYELID_EYES.has(features.eyes));
  const isWink = showEyes && features.eyes === "eye_wink";
  const isHalfCool = showEyes && features.eyes === "eye_half_cool";
  const isGlasses = showEyes && features.eyes === "eye_glasses";

  // Drive REAL 3D VRM EYE-ONLY morph targets so closed/wink/half-lidded eyes NEVER warp the 3D mouth!
  // (VRM's compound "happy" preset activates Fcl_ALL_Joy which opens/warps the mouth mesh.)
  const em = ctxObj.vrm.expressionManager;
  if (em) {
    em.setValue("blink", 0);
    em.setValue("blinkLeft", 0);
    em.setValue("blinkRight", 0);
    em.setValue("happy", 0);
    em.setValue("relaxed", 0);
    em.update();
  }

  const setEyeMorph = (targetSuffix: string | null, weight = 1.0) => {
    let applied = false;
    ctxObj.vrm.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.morphTargetDictionary || !mesh.morphTargetInfluences) return;
      const dict = mesh.morphTargetDictionary;
      const infl = mesh.morphTargetInfluences;
      for (const [name, idx] of Object.entries(dict)) {
        const upper = name.toUpperCase();
        if (
          upper.includes("FCL_EYE_JOY") ||
          upper.includes("FCL_EYE_CLOSE") ||
          upper.includes("FCL_EYE_FUN")
        ) {
          infl[idx] = 0;
        }
      }
      if (targetSuffix) {
        const suffixUpper = targetSuffix.toUpperCase();
        for (const [name, idx] of Object.entries(dict)) {
          if (name.toUpperCase().endsWith(suffixUpper)) {
            infl[idx] = weight;
            applied = true;
          }
        }
      }
    });
    return applied;
  };

  // Always reset eye morphs first
  setEyeMorph(null, 0);

  if (showEyes) {
    if (features.eyes === "eye_wink") {
      if (!setEyeMorph("FCL_EYE_CLOSE_L", 1.0) && em) {
        em.setValue("blinkLeft", 1.0);
        em.update();
      }
    } else if (features.eyes === "eye_happy_arc") {
      // Eye-only Joy smiling arc (^ ^) — keeps 3D mouth 100% flat and un-warped!
      if (!setEyeMorph("FCL_EYE_JOY", 1.0) && em) {
        em.setValue("blink", 1.0);
        em.update();
      }
    } else if (features.eyes === "eye_xd") {
      if (!setEyeMorph("FCL_EYE_CLOSE", 1.0) && em) {
        em.setValue("blink", 1.0);
        em.update();
      }
    } else if (isHalfCool) {
      if (!setEyeMorph("FCL_EYE_CLOSE", 0.44) && em) {
        em.setValue("blink", 0.44);
        em.update();
      }
    }
  }

  // Toggle real 3D anime glasses mesh mounted on the VRM head bone!
  if (ctxObj.glassesGroup) {
    ctxObj.glassesGroup.visible = isGlasses;
  }

  // Toggle native VRoid eyelines/eyelashes & sclera cleanly
  ctxObj.eyelineMaterials.forEach((m) => {
    m.visible = showEyes;
  });
  ctxObj.irisMaterials.forEach((m) => {
    m.visible = showEyes && !isClosedEye;
  });
  ctxObj.browMaterials.forEach((m) => {
    m.visible = showBrows;
  });

  if (showEyes) {
    ewCtx.clearRect(0, 0, 512, 256);
    ewCtx.drawImage(ctxObj.baseEyeWhiteCanvas, 0, 0);
  } else {
    // Smooth skin-colored eye socket when eyes are hidden in Rebuild 0/4
    ewCtx.fillStyle = ctxObj.skinColorHex;
    ewCtx.fillRect(0, 0, 512, 256);
  }

  const tasks: Promise<void>[] = [];

  // 2. Native Brow UV Paint onto FaceBrow (1024x256, bold & crisp so brows read clearly through bangs!)
  if (showBrows && features.brows) {
    const browSvg = findPart("brows", features.brows).svg;
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="1024" height="256" viewBox="48 66 104 30">
        ${browSvg}
      </svg>
    `;
    tasks.push(
      loadSvgToImage(svg).then((img) => {
        if (img) bCtx.drawImage(img, 54, 34, 916, 192);
      })
    );
  }

  // 3. Native EyeIris UV Paint onto EyeIris (1024x512) — NEVER paints wink arcs or glasses frames onto eyeballs!
  if (showEyes && features.eyes && !isClosedEye) {
    const eyeSvg = isGlasses
      ? `<defs>
           <linearGradient id="g_navy_3d" x1="0" y1="0" x2="0" y2="1">
             <stop offset="0%" stop-color="#172554"/>
             <stop offset="48%" stop-color="#2563eb"/>
             <stop offset="88%" stop-color="#60a5fa"/>
             <stop offset="100%" stop-color="#dbeafe"/>
           </linearGradient>
         </defs>
         <g>
           <ellipse cx="72" cy="103" rx="11" ry="12" fill="url(#g_navy_3d)" stroke="#0f172a" stroke-width="1.4"/>
           <ellipse cx="72" cy="102.5" rx="4.4" ry="5.2" fill="#0f172a"/>
           <circle cx="67.5" cy="98" r="3.3" fill="#ffffff"/>
           <circle cx="76.5" cy="107" r="1.5" fill="#ffffff"/>
         </g>
         <g>
           <ellipse cx="128" cy="103" rx="11" ry="12" fill="url(#g_navy_3d)" stroke="#0f172a" stroke-width="1.4"/>
           <ellipse cx="128" cy="102.5" rx="4.4" ry="5.2" fill="#0f172a"/>
           <circle cx="123.5" cy="98" r="3.3" fill="#ffffff"/>
           <circle cx="132.5" cy="107" r="1.5" fill="#ffffff"/>
         </g>`
      : findPart("eyes", features.eyes).svg;
    const defsMatch = eyeSvg.match(/<defs>[\s\S]*?<\/defs>/);
    const defsBlock = defsMatch ? defsMatch[0] : "";
    const eyeBody = eyeSvg.replace(/<defs>[\s\S]*?<\/defs>/, "");

    // For wink: only paint the open teal iris on the viewer's left eye (x=102..410);
    // viewer's right eye is physically closed by VRM's real 3D blinkLeft eyelid!
    const rightEyeBlock = isWink
      ? ""
      : `<svg x="614" y="72" width="308" height="368" viewBox="111 86 34 34">${eyeBody}</svg>`;

    const irisSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="1024" height="512" viewBox="0 0 1024 512">
        ${defsBlock}
        <svg x="102" y="72" width="308" height="368" viewBox="55 86 34 34">
          ${eyeBody}
        </svg>
        ${rightEyeBlock}
      </svg>
    `;
    tasks.push(
      loadSvgToImage(irisSvg).then((img) => {
        if (img) iCtx.drawImage(img, 0, 0, 1024, 512);
      })
    );
  }

  // 4. Anatomically anchored Nose & Mouth onto Face_00_SKIN using measured 3D UV anchors!
  if (showNose || showMouth) {
    const noseSvg = showNose && features.nose ? findPart("nose", features.nose).svg : "";
    const mouthSvg = showMouth && features.mouth ? findPart("mouth", features.mouth).svg : "";

    // In parts.ts: nose SVG center is at (100, 123) inside viewBox="76 108 48 28" (53.5% down)
    // Delicate anime proportion (crisp without looking smudged!)
    const noseW = 94;
    const noseH = 54;
    const noseAnchorY =
      features.nose === "nose_bandaid"
        ? ctxObj.noseTipPx.y - 26
        : ctxObj.noseTipPx.y;
    const noseX = Math.round(ctxObj.noseTipPx.x - noseW / 2);
    const noseY = Math.round(noseAnchorY - noseH * 0.56);

    // In parts.ts: mouth SVG lip-parting center is at y=148 inside viewBox="72 134 56 32" (43.75% down)
    // Anchoring to measured Fcl_MTH_A seam ensures upper lip sits on upper-lip UV and lower lip sits on lower-lip UV!
    const mouthW = 144;
    const mouthH = 64;
    const mouthX = Math.round(ctxObj.mouthCenterPx.x - mouthW / 2);
    const mouthY = Math.round(ctxObj.mouthCenterPx.y - mouthH * 0.44);

    const skinPartsSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
        <!-- Nose anchored directly to this VRM's measured 3D nose-tip UV (${ctxObj.noseTipPx.x}, ${ctxObj.noseTipPx.y}) -->
        <svg x="${noseX}" y="${noseY}" width="${noseW}" height="${noseH}" viewBox="76 108 48 28">
          ${noseSvg}
        </svg>
        <!-- Mouth anchored directly to this VRM's measured 3D lip-seam UV (${ctxObj.mouthCenterPx.x}, ${ctxObj.mouthCenterPx.y}) -->
        <svg x="${mouthX}" y="${mouthY}" width="${mouthW}" height="${mouthH}" viewBox="72 134 56 32">
          ${mouthSvg}
        </svg>
      </svg>
    `;
    tasks.push(
      loadSvgToImage(skinPartsSvg).then((img) => {
        if (img) sCtx.drawImage(img, 0, 0, 1024, 1024);
      })
    );

    // 3D-SYNCED 2-LAYER SPEAKING LIPS (per mouth style!):
    // Matches EACH mouth's exact color, width, gloss & signature upper-lip detail (rose gloss, cat :3,
    // anime fang, masculine natural line, etc.), split strictly across uEdge (stationary upper lip)
    // and lEdge (jaw-moving lower lip) so opening the mouth feels 100% seamless with ZERO pop or vanishing lips!
    if (spCtx) {
      const mx = ctxObj.mouthCenterPx.x;
      const uEdge = ctxObj.upperLipEdgePx;
      const lEdge = ctxObj.lowerLipEdgePx;
      const mId = features.mouth || "mouth_smile_soft";

      const isMaleSubtle =
        mId === "mouth_serious" || mId === "mouth_smirk";
      const isRosyGloss = mId === "mouth_rose_gloss";
      const isKiss = mId === "mouth_kiss";
      const isCat = mId === "mouth_cat";
      const isFang = mId === "mouth_fang";
      const isPetiteO = mId === "mouth_o";

      const halfW = isPetiteO ? 32 : isKiss ? 36 : isMaleSubtle ? 42 : 46;
      const upperTint = isRosyGloss
        ? "#e27488"
        : isKiss
          ? "#f472b6"
          : isMaleSubtle
            ? "#c88882"
            : "#dc7c8d";
      const lowerTint = isRosyGloss
        ? "#e67c90"
        : isKiss
          ? "#f472b6"
          : isMaleSubtle
            ? "#d4948c"
            : "#e6909e";
      const rimColor = isRosyGloss
        ? "#a63c52"
        : isKiss
          ? "#be185d"
          : isMaleSubtle
            ? "#9a5058"
            : "#b44d5e";
      const lipOp = isRosyGloss ? 0.94 : isKiss ? 0.86 : isMaleSubtle ? 0.42 : 0.72;

      // Upper lip contour (strictly y <= uEdge): preserves signature cat :3 curve or rose cupid's bow
      const upperPath = isCat
        ? `M ${mx - halfW} ${uEdge} Q ${mx - halfW * 0.5} ${uEdge - 10} ${mx} ${uEdge - 3} Q ${mx + halfW * 0.5} ${uEdge - 10} ${mx + halfW} ${uEdge} Z`
        : `M ${mx - halfW} ${uEdge} Q ${mx - halfW * 0.42} ${uEdge - (isRosyGloss ? 15 : 11)} ${mx} ${uEdge - (isRosyGloss ? 7 : 5)} Q ${mx + halfW * 0.42} ${uEdge - (isRosyGloss ? 15 : 11)} ${mx + halfW} ${uEdge} Z`;

      const upperRim = isCat
        ? `M ${mx - halfW} ${uEdge} Q ${mx - halfW * 0.45} ${uEdge + 2} ${mx} ${uEdge - 3} Q ${mx + halfW * 0.45} ${uEdge + 2} ${mx + halfW} ${uEdge}`
        : `M ${mx - halfW} ${uEdge} Q ${mx} ${uEdge - 2.5} ${mx + halfW} ${uEdge}`;

      // Optional cute anime fang peeking cleanly from upper lip while speaking
      const fangAccent = isFang
        ? `<polygon points="${mx + 14},${uEdge - 1} ${mx + 24},${uEdge - 1} ${mx + 19},${uEdge + 11}" fill="#ffffff" stroke="${rimColor}" stroke-width="1.4" stroke-linejoin="round"/>`
        : "";

      // Lower lip gloss highlight (strictly y >= lEdge)
      const lowerGloss = isRosyGloss
        ? `<ellipse cx="${mx - 6}" cy="${lEdge + 9}" rx="14" ry="3.6" fill="#ffe6ec" opacity="0.92"/>
           <circle cx="${mx + 13}" cy="${lEdge + 8}" r="2.8" fill="#ffffff" opacity="0.9"/>`
        : !isMaleSubtle
          ? `<ellipse cx="${mx}" cy="${lEdge + 8}" rx="11" ry="2.8" fill="#fff0f3" opacity="0.6"/>`
          : "";

      const speakingLipsSvg = showMouth
        ? `
          <defs>
            <linearGradient id="spUpperLip" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stop-color="${upperTint}" stop-opacity="${lipOp}"/>
              <stop offset="68%" stop-color="${upperTint}" stop-opacity="${(lipOp * 0.72).toFixed(2)}"/>
              <stop offset="100%" stop-color="${upperTint}" stop-opacity="0"/>
            </linearGradient>
            <linearGradient id="spLowerLip" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="${lowerTint}" stop-opacity="${lipOp}"/>
              <stop offset="66%" stop-color="${lowerTint}" stop-opacity="${(lipOp * 0.82).toFixed(2)}"/>
              <stop offset="100%" stop-color="${lowerTint}" stop-opacity="0"/>
            </linearGradient>
          </defs>
          <!-- UPPER LIP LAYER (strictly y <= uEdge: glued to stationary 3D upper lip) -->
          <path d="${upperPath}" fill="url(#spUpperLip)"/>
          <path d="${upperRim}" stroke="${rimColor}" stroke-width="2.2" stroke-linecap="round" fill="none" opacity="0.82"/>
          ${fangAccent}
          <!-- LOWER LIP LAYER (strictly y >= lEdge: moves smoothly down with 3D jaw) -->
          <path d="M ${mx - (halfW - 3)} ${lEdge} Q ${mx} ${lEdge + (isRosyGloss ? 24 : 18)} ${mx + (halfW - 3)} ${lEdge} Z" fill="url(#spLowerLip)"/>
          <path d="M ${mx - (halfW - 4)} ${lEdge + 0.5} Q ${mx} ${lEdge + 2.5} ${mx + (halfW - 4)} ${lEdge + 0.5}" stroke="${rimColor}" stroke-width="1.6" stroke-linecap="round" fill="none" opacity="0.52"/>
          ${lowerGloss}
        `
        : "";

      const speakingSvg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
          <svg x="${noseX}" y="${noseY}" width="${noseW}" height="${noseH}" viewBox="76 108 48 28">
            ${noseSvg}
          </svg>
          ${speakingLipsSvg}
        </svg>
      `;
      tasks.push(
        loadSvgToImage(speakingSvg).then((img) => {
          if (img) spCtx.drawImage(img, 0, 0, 1024, 1024);
        })
      );
    }
  }

  await Promise.all(tasks);

  ctxObj.skinTexture.needsUpdate = true;
  ctxObj.speakingSkinTexture.needsUpdate = true;
  ctxObj.browTexture.needsUpdate = true;
  ctxObj.irisTexture.needsUpdate = true;
  ctxObj.eyeWhiteTexture.needsUpdate = true;
}

/**
 * Builds a soft, sculpted black-satin ribbon bow + 2 draping ribbon tails resting snugly
 * on Reina's right shoulder (matching her thumbnail & reference photo), mounted on rawUpperChest
 * so it stays seamlessly flush against the dress even when she claps or crosses her arms!
 */
function buildVrmShoulderBow3D(vrm: VRM): VrmShoulderBowPhysics | null {
  vrm.update(0);
  vrm.scene.updateMatrixWorld(true);

  const upperChest =
    vrm.humanoid?.getRawBoneNode("upperChest") ||
    vrm.humanoid?.getRawBoneNode("chest") ||
    vrm.humanoid?.getNormalizedBoneNode("upperChest");
  const rightShoulder =
    vrm.humanoid?.getRawBoneNode("rightShoulder") ||
    vrm.humanoid?.getNormalizedBoneNode("rightShoulder");
  if (!upperChest) return null;

  // Determine exact +X/-X sign of Reina's right shoulder (viewer's left) in upperChest local space
  const rShPos = new THREE.Vector3(0.08, 0.1, 0);
  if (rightShoulder) {
    rightShoulder.getWorldPosition(rShPos);
    upperChest.worldToLocal(rShPos);
  }
  const sideSign = rShPos.x >= 0 ? 1 : -1;

  // Determine exact forward (+Z vs -Z) direction in upperChest local space using nose/head
  const headNode = vrm.humanoid?.getRawBoneNode("head");
  let fwdSign = -1; // VRM 0.0 raw bones face -Z before rotateVRM0
  if (headNode) {
    const worldFwd = new THREE.Vector3(0, 0, 1);
    const localZero = upperChest.worldToLocal(new THREE.Vector3(0, 0, 0));
    const localFwd = upperChest.worldToLocal(worldFwd);
    fwdSign = localFwd.z - localZero.z >= 0 ? 1 : -1;
  }

  // Measure the exact top-front surface of the black dress on Reina's right shoulder,
  // capture the dress's native MToon material AND the dress meshes for exact Raycaster surface snapping!
  let bestY = -Infinity;
  const anchor = new THREE.Vector3(sideSign * 0.108, rShPos.y + 0.032, fwdSign * 0.015);
  const tmp = new THREE.Vector3();
  const dressMeshes: THREE.Mesh[] = [];
  let sourceDressMat: THREE.Material | null = null;

  vrm.scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const dressMat = mats.find((m) => {
      const n = (m?.name || "").toLowerCase();
      return n.includes("onepiece") || n.includes("tops") || n.includes("dress");
    });
    if (!dressMat) return;
    if (!sourceDressMat) sourceDressMat = dressMat;
    dressMeshes.push(mesh);

    const posAttr = mesh.geometry.getAttribute("position");
    if (!posAttr) return;
    // Strictly search ONLY around the shoulder joint height (never head/collar vertices!)
    const minShoulderY = rShPos.y - 0.02;
    const maxShoulderY = rShPos.y + 0.042;
    for (let i = 0; i < posAttr.count; i++) {
      tmp.fromBufferAttribute(posAttr, i);
      mesh.localToWorld(tmp);
      upperChest.worldToLocal(tmp);
      const sx = tmp.x * sideSign;
      const sz = tmp.z * fwdSign;
      if (
        sx > 0.095 &&
        sx < 0.132 &&
        sz > -0.022 &&
        sz < 0.032 &&
        tmp.y >= minShoulderY &&
        tmp.y <= maxShoulderY &&
        tmp.y > bestY
      ) {
        bestY = tmp.y;
        anchor.copy(tmp);
      }
    }
  });

  // Helper: smooth contoured satin ribbon strip along a 3D CatmullRomCurve3
  const createRibbonStrip = (
    pts: THREE.Vector3[],
    widthFn: (t: number) => number,
    refUp: THREE.Vector3,
    segments = 24
  ): THREE.BufferGeometry => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const tangent = new THREE.Vector3();
    const side = new THREE.Vector3();

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const p = curve.getPoint(t);
      curve.getTangent(t, tangent).normalize();
      side.crossVectors(tangent, refUp);
      if (side.lengthSq() < 1e-5) {
        side.set(1, 0, 0);
      } else {
        side.normalize();
      }
      const hw = widthFn(t) * 0.5;
      positions.push(
        p.x - side.x * hw, p.y - side.y * hw, p.z - side.z * hw,
        p.x + side.x * hw, p.y + side.y * hw, p.z + side.z * hw
      );
      uvs.push(0, t, 1, t);
      if (i < segments) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  // Clone the dress's native MToon material so the bow shares 100% identical anime cel-shading,
  // rim light & black-satin tone as the dress itself (blends seamlessly as one unified garment!)
  let satinMat: THREE.Material;
  if (sourceDressMat) {
    const cloned = (sourceDressMat as THREE.Material).clone();
    const mtoon = cloned as unknown as {
      color?: THREE.Color;
      shadeColorFactor?: THREE.Color;
      map?: THREE.Texture | null;
      shadeMultiplyTexture?: THREE.Texture | null;
      uniforms?: {
        litFactor?: { value?: THREE.Color };
        shadeColorFactor?: { value?: THREE.Color };
        map?: { value?: THREE.Texture | null };
        shadeMultiplyTexture?: { value?: THREE.Texture | null };
      };
      outlineWidthMode?: string;
      outlineWidthFactor?: number;
      side?: THREE.Side;
    };
    if (mtoon.color) mtoon.color.set("#1c1f29");
    if (mtoon.shadeColorFactor) mtoon.shadeColorFactor.set("#0c0e14");
    if (mtoon.uniforms?.litFactor?.value) mtoon.uniforms.litFactor.value.set("#1c1f29");
    if (mtoon.uniforms?.shadeColorFactor?.value) mtoon.uniforms.shadeColorFactor.value.set("#0c0e14");
    if ("map" in mtoon) mtoon.map = null;
    if ("shadeMultiplyTexture" in mtoon) mtoon.shadeMultiplyTexture = null;
    if (mtoon.uniforms?.map) mtoon.uniforms.map.value = null;
    if (mtoon.uniforms?.shadeMultiplyTexture) mtoon.uniforms.shadeMultiplyTexture.value = null;
    if ("outlineWidthFactor" in mtoon) mtoon.outlineWidthFactor = 0;
    if ("outlineWidthMode" in mtoon) mtoon.outlineWidthMode = "none";
    cloned.side = THREE.DoubleSide;
    cloned.needsUpdate = true;
    satinMat = cloned;
  } else {
    satinMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#1d2029"),
      roughness: 0.34,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });
  }

  // Helper: twist-free, solid folded satin bow wing (beveled teardrop-trapezoid ExtrudeGeometry
  // with subtle center pinch crease & gentle shoulder-hugging arc — ZERO Möbius twist, ZERO hollow hole!)
  const createFoldedBowWing = (
    length: number,
    tipWidth: number,
    thickness: number,
    bendDown: number
  ): THREE.BufferGeometry => {
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.0055);
    shape.bezierCurveTo(
      length * 0.38, -tipWidth * 0.42,
      length * 0.86, -tipWidth * 0.56,
      length, -tipWidth * 0.34
    );
    shape.bezierCurveTo(
      length * 1.06, -tipWidth * 0.12,
      length * 1.06, tipWidth * 0.12,
      length, tipWidth * 0.34
    );
    shape.bezierCurveTo(
      length * 0.86, tipWidth * 0.56,
      length * 0.38, tipWidth * 0.42,
      0, 0.0055
    );
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: thickness,
      bevelEnabled: true,
      bevelThickness: thickness * 0.55,
      bevelSize: 0.0032,
      bevelSegments: 5,
      curveSegments: 20,
    });
    geo.translate(0, 0, -thickness * 0.5);

    // Sculpt soft pillowy center pinch & gentle downward curve so the wing drapes organically
    const pos = geo.getAttribute("position");
    const arr = pos.array as Float32Array;
    for (let i = 0; i < pos.count; i++) {
      const vx = arr[i * 3];
      const vy = arr[i * 3 + 1];
      const vz = arr[i * 3 + 2];
      const t = Math.max(0, Math.min(1, vx / Math.max(0.001, length)));
      // Softly pinch thickness near knot (t=0) and create a gentle satin fold dimple along the midline (vy≈0)
      const pinch = 0.55 + 0.55 * Math.sin(t * Math.PI * 0.85);
      const midDimple = 1 - 0.24 * Math.exp(-Math.pow(vy / (tipWidth * 0.18), 2)) * t;
      arr[i * 3 + 2] = vz * pinch * midDimple - t * t * bendDown;
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  };

  const group = new THREE.Group();
  group.name = "ReinaSatinShoulderBow";
  // Seat the center knot flush onto the black dress shoulder ridge
  group.position.set(
    anchor.x + sideSign * 0.004,
    anchor.y - 0.011,
    anchor.z - fwdSign * 0.002
  );
  group.visible = false;

  const s = sideSign;
  const f = fwdSign;

  // 1. Soft beveled wrapped satin center knot (flat, plump fabric band)
  const knotShape = new THREE.Shape();
  const kw = 0.0085;
  const kh = 0.0095;
  knotShape.moveTo(-kw, -kh);
  knotShape.quadraticCurveTo(0, -kh * 1.15, kw, -kh);
  knotShape.quadraticCurveTo(kw * 1.18, 0, kw, kh);
  knotShape.quadraticCurveTo(0, kh * 1.15, -kw, kh);
  knotShape.quadraticCurveTo(-kw * 1.18, 0, -kw, -kh);
  const knotGeo = new THREE.ExtrudeGeometry(knotShape, {
    depth: 0.011,
    bevelEnabled: true,
    bevelThickness: 0.0035,
    bevelSize: 0.0025,
    bevelSegments: 4,
  });
  knotGeo.center();
  const knot = new THREE.Mesh(knotGeo, satinMat);
  knot.position.set(0, 0.003, f * 0.003);
  knot.rotation.set(f * 0.35, s * 0.55, -s * 0.22);
  group.add(knot);

  // 2. Back-upper folded satin wing (sweeps cleanly up & back over outer shoulder, like Image 1!)
  const backWing = new THREE.Mesh(
    createFoldedBowWing(0.056, 0.032, 0.007, 0.006),
    satinMat
  );
  backWing.position.set(s * 0.003, 0.003, -f * 0.002);
  // Aim +X of wing along (s*0.42, +0.26, -f*0.86) and lie flat against shoulder slope
  backWing.rotation.order = "YXZ";
  backWing.rotation.y = s > 0 ? (f > 0 ? 1.12 : -1.12) : (f > 0 ? Math.PI - 1.12 : Math.PI + 1.12);
  backWing.rotation.z = s > 0 ? 0.24 : -0.24;
  backWing.rotation.x = f * 0.42;
  group.add(backWing);

  // 3. Front-lower folded satin wing (sweeps cleanly forward & slightly down along collarbone, like Image 1!)
  const frontWing = new THREE.Mesh(
    createFoldedBowWing(0.052, 0.030, 0.007, 0.007),
    satinMat
  );
  frontWing.position.set(-s * 0.003, 0.002, f * 0.004);
  frontWing.rotation.order = "YXZ";
  frontWing.rotation.y = s > 0 ? (f > 0 ? -1.95 : 1.95) : (f > 0 ? Math.PI + 1.95 : Math.PI - 1.95);
  frontWing.rotation.z = s > 0 ? -0.32 : 0.32;
  frontWing.rotation.x = -f * 0.36;
  group.add(frontWing);

  // 4. Outer-back draping satin ribbon tail (drapes softly outward/back behind outer sleeve, 100% clear of dress!)
  const outerTailPts = [
    new THREE.Vector3(s * 0.005, 0.0, f * 0.002),
    new THREE.Vector3(s * 0.026, -0.022, -f * 0.006),
    new THREE.Vector3(s * 0.044, -0.064, -f * 0.012),
    new THREE.Vector3(s * 0.056, -0.112, -f * 0.014),
    new THREE.Vector3(s * 0.064, -0.148, -f * 0.012),
  ];
  const outerTail = new THREE.Mesh(
    createRibbonStrip(
      outerTailPts,
      (t) => 0.013 + t * 0.011,
      new THREE.Vector3(s * 0.52, 0.16, f * 0.84).normalize(),
      26
    ),
    satinMat
  );
  group.add(outerTail);

  // Exact 3D Raycaster onto the real dress triangle mesh so the front ribbon tail rests
  // 2mm FLUSH against Reina's actual 3D chest/dress surface (zero floating, zero clipping!)
  const raycaster = new THREE.Raycaster();
  const worldOrigin = new THREE.Vector3();
  const worldTarget = new THREE.Vector3();
  const rayDir = new THREE.Vector3();

  const raycastFrontDressZ = (lx: number, ly: number, fallbackZ: number): number => {
    if (dressMeshes.length === 0) return fallbackZ;
    // Start 0.35m in front of upperChest (+f) and shoot straight backward (-f) at (group.x + lx, group.y + ly)
    worldOrigin.set(
      group.position.x + lx,
      group.position.y + ly,
      group.position.z + f * 0.35
    );
    worldTarget.set(
      group.position.x + lx,
      group.position.y + ly,
      group.position.z - f * 0.25
    );
    upperChest.localToWorld(worldOrigin);
    upperChest.localToWorld(worldTarget);
    rayDir.subVectors(worldTarget, worldOrigin).normalize();

    raycaster.set(worldOrigin, rayDir);
    const hits = raycaster.intersectObjects(dressMeshes, false);
    if (hits.length > 0) {
      const hitLocal = hits[0].point.clone();
      upperChest.worldToLocal(hitLocal);
      const relZ = hitLocal.z - group.position.z;
      return relZ + f * 0.0022; // 2.2mm crisp silk thickness above actual dress triangle!
    }
    return fallbackZ;
  };

  // 5. Front-inner draping satin ribbon tail (snapped via Raycaster to exact 3D dress triangles!)
  const innerSamples: [number, number, number][] = [
    [-s * 0.002, 0.0, f * 0.004],
    [-s * 0.006, -0.022, f * 0.022],
    [-s * 0.011, -0.048, f * 0.042],
    [-s * 0.015, -0.078, f * 0.056],
    [-s * 0.017, -0.108, f * 0.062],
    [-s * 0.018, -0.136, f * 0.058],
  ];
  const innerTailPts = innerSamples.map(([lx, ly, fbZ], idx) =>
    new THREE.Vector3(lx, ly, idx === 0 ? fbZ : raycastFrontDressZ(lx, ly, fbZ))
  );
  // Ensure the bottom tip never juts out past the bust apex
  if (innerTailPts.length >= 6) {
    const apexZ = innerTailPts[4].z;
    if (innerTailPts[5].z * f > apexZ * f) {
      innerTailPts[5].z = apexZ;
    }
  }
  const innerTail = new THREE.Mesh(
    createRibbonStrip(
      innerTailPts,
      (t) => 0.013 + t * 0.011,
      new THREE.Vector3(-s * 0.08, 0.14, f * 0.98).normalize(),
      32
    ),
    satinMat
  );
  group.add(innerTail);

  const makeTailRig = (
    geo: THREE.BufferGeometry,
    preventBackClip: boolean
  ): VrmRibbonTailRig => {
    const pos = geo.getAttribute("position");
    const uv = geo.getAttribute("uv");
    const basePositions = new Float32Array(pos.array as Float32Array);
    const tFactors = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      tFactors[i] = uv ? uv.getY(i) : 0;
    }
    return { geometry: geo, basePositions, tFactors, preventBackClip };
  };

  upperChest.add(group);
  return {
    group,
    sideSign,
    fwdSign,
    tails: [
      makeTailRig(outerTail.geometry, false),
      makeTailRig(innerTail.geometry, true),
    ],
    swayX: 0,
    velX: 0,
    swayZ: 0,
    velZ: 0,
  };
}

/**
 * 60fps silky cloth-physics updater for Reina's 2 draping satin ribbon tails:
 * responds to 360° character spin inertia & gentle breathing airflow while keeping the front tail
 * safely clear of Reina's chest (zero clipping!).
 */
export function updateVrmShoulderBowPhysics(
  ctxObj: VrmFacePaintContext | null,
  dt: number,
  yawVel: number,
  timeSec: number
) {
  const phys = ctxObj?.shoulderBowPhysics;
  if (!phys || !phys.group.visible) return;

  const clampedDt = Math.min(dt, 0.04);
  const f = phys.fwdSign;

  // Gentle, realistic silk-ribbon sway (strictly clamped to <= 2.2cm so tails NEVER stretch out like tentacles!)
  const spinMag = Math.abs(yawVel);
  const targetX =
    THREE.MathUtils.clamp(-yawVel * 0.0045, -0.022, 0.022) +
    Math.sin(timeSec * 1.9) * 0.0018;
  const targetZ =
    Math.min(0.014, spinMag * 0.0025) +
    Math.cos(timeSec * 1.65) * 0.0012;

  const stiffness = 24;
  const damping = 7.5;
  phys.velX += ((targetX - phys.swayX) * stiffness - phys.velX * damping) * clampedDt;
  phys.swayX += phys.velX * clampedDt;

  phys.velZ += ((targetZ - phys.swayZ) * stiffness - phys.velZ * damping) * clampedDt;
  phys.swayZ += phys.velZ * clampedDt;

  const waveAmp = 0.0012 + Math.min(0.004, spinMag * 0.0008);

  for (const tail of phys.tails) {
    const posAttr = tail.geometry.getAttribute("position");
    const arr = posAttr.array as Float32Array;
    const base = tail.basePositions;
    const tf = tail.tFactors;

    for (let i = 0; i < posAttr.count; i++) {
      const t = tf[i];
      const bend = t * t;
      const ripple = Math.sin(timeSec * 4.2 - t * 3.0) * waveAmp * bend;
      const dx = (phys.swayX + ripple) * bend;
      const rawDz = (phys.swayZ + Math.cos(timeSec * 3.6 - t * 2.5) * waveAmp * 0.4) * bend;
      // Front tail only lifts softly outward (+f), never clips into chest
      const dz = tail.preventBackClip ? Math.max(0, rawDz) * f : rawDz * f;
      const liftY = Math.min(0.008, (Math.abs(dx) + Math.abs(dz)) * 0.14);

      arr[i * 3] = base[i * 3] + dx;
      arr[i * 3 + 1] = base[i * 3 + 1] + liftY;
      arr[i * 3 + 2] = base[i * 3 + 2] + dz;
    }
    posAttr.needsUpdate = true;
    tail.geometry.computeVertexNormals();
  }
}

const _hairDeltaEuler = new THREE.Euler(0, 0, 0, "XYZ");
const _hairDeltaQuat = new THREE.Quaternion();

/**
 * Builds "hairspray form-lock + soft bust-like bounce" physics for ALL hair chains on a VRM:
 * - Removes raw Verlet SpringBones on hair so strands NEVER fly wildly or explode into spikes
 * - Captures each hair bone's exact styled rest quaternion
 * - Drives only the top 2 chain bones as one cohesive, softly bouncy volume
 */
function buildVrmHairBouncePhysics(
  vrm: VRM,
  hairBunGroup: THREE.Group | null
): VrmHairBouncePhysics | null {
  const springMgr = vrm.springBoneManager;
  const hairBoneSet = new Set<THREE.Object3D>();

  if (springMgr) {
    const hairJoints = Array.from(springMgr.joints).filter((joint) =>
      (joint.bone?.name || "").toLowerCase().includes("hair")
    );
    for (const j of hairJoints) {
      if (j.bone) {
        j.bone.rotation.set(0, 0, 0);
        hairBoneSet.add(j.bone);
      }
      springMgr.deleteJoint(j);
    }
    springMgr.reset();
  }

  // Also capture any hair bones under headBone in case SpringBones were already stripped on a cached VRM
  const headBone =
    vrm.humanoid?.getRawBoneNode("head") ||
    vrm.humanoid?.getNormalizedBoneNode("head");
  if (headBone) {
    headBone.traverse((obj) => {
      if (obj !== headBone && (obj.name || "").toLowerCase().includes("hair")) {
        // Skip procedural bun mesh group
        if ((obj as THREE.Mesh).isMesh) return;
        hairBoneSet.add(obj);
      }
    });
  }

  const bones: VrmHairBounceBone[] = [];
  hairBoneSet.forEach((bone) => {
    const parentIsHair =
      bone.parent != null && hairBoneSet.has(bone.parent);
    // True "hairspray" form-lock: keep every child strand bone 100% rigid (0 bend/split),
    // and only apply soft cohesive bust-like bounce to the root hair bones!
    if (!parentIsHair) {
      bones.push({
        bone,
        baseQuat: bone.quaternion.clone(),
        weight: 1.0,
      });
    } else {
      // Lock child hair segments in their exact neutral rest pose so strands NEVER flare out
      bone.rotation.set(0, 0, 0);
    }
  });

  if (bones.length === 0 && !hairBunGroup) return null;

  return {
    bones,
    sway: 0,
    swayVel: 0,
    bounce: 0,
    bounceVel: 0,
    bunBaseY: hairBunGroup ? hairBunGroup.position.y : null,
  };
}

/**
 * Per-frame soft, plush, bust-like bouncy hair jiggle ("xịt keo giữ form + nhún bồng bềnh êm dịu"):
 * Hair keeps its exact styled shape even during aggressive 360° spins, while softly jiggling
 * with elastic inertia and gentle breathing bounce.
 */
export function updateVrmHairBouncePhysics(
  ctxObj: VrmFacePaintContext | null,
  dt: number,
  yawVel: number,
  timeSec: number
) {
  const phys = ctxObj?.hairBouncePhysics;
  if (!phys) return;

  const clampedDt = Math.min(dt, 0.04);
  const spinMag = Math.abs(yawVel);

  // Soft under-damped harmonic spring (plush elastic rebound like soft bust physics, strictly form-locked!)
  const targetSway =
    THREE.MathUtils.clamp(-yawVel * 0.011, -0.042, 0.042) +
    Math.sin(timeSec * 2.05) * 0.004;
  const targetBounce =
    THREE.MathUtils.clamp(spinMag * 0.0085, 0, 0.032) +
    Math.sin(timeSec * 2.35) * 0.006;

  const swayStiff = 42;
  const swayDamp = 5.6;
  phys.swayVel += ((targetSway - phys.sway) * swayStiff - phys.swayVel * swayDamp) * clampedDt;
  phys.sway = THREE.MathUtils.clamp(phys.sway + phys.swayVel * clampedDt, -0.048, 0.048);

  const bounceStiff = 48;
  const bounceDamp = 5.2;
  phys.bounceVel += ((targetBounce - phys.bounce) * bounceStiff - phys.bounceVel * bounceDamp) * clampedDt;
  phys.bounce = THREE.MathUtils.clamp(phys.bounce + phys.bounceVel * clampedDt, -0.036, 0.036);

  for (const item of phys.bones) {
    const w = item.weight;
    _hairDeltaEuler.set(
      phys.bounce * w,
      phys.sway * 0.42 * w,
      phys.sway * w,
      "XYZ"
    );
    _hairDeltaQuat.setFromEuler(_hairDeltaEuler);
    item.bone.quaternion.copy(item.baseQuat).multiply(_hairDeltaQuat);
  }

  // Sync subtle plush vertical bounce on Reina's low bun so the whole hairstyle feels unified
  if (ctxObj?.hairBunGroup && ctxObj.hairBunGroup.visible && phys.bunBaseY !== null) {
    ctxObj.hairBunGroup.position.y = phys.bunBaseY + phys.bounce * 0.045;
    ctxObj.hairBunGroup.rotation.z = phys.sway * 0.45;
  }
}

const _browHeadPos = new THREE.Vector3();
const _browNosePos = new THREE.Vector3();
const _browFwd = new THREE.Vector3();
const _browToCam = new THREE.Vector3();

/**
 * Keeps eyebrows rendering cleanly over front bangs when facing the camera (anime style),
 * and switches depthTest ON as soon as the character turns past side/back view so eyebrows
 * NEVER bleed through the back of the head or hair on any VRM model!
 */
export function updateVrmBrowDepthForView(
  ctxObj: VrmFacePaintContext | null,
  camera: THREE.Camera
) {
  if (!ctxObj || ctxObj.browMaterials.length === 0) return;
  const headBone =
    ctxObj.vrm.humanoid?.getRawBoneNode("head") ||
    ctxObj.vrm.humanoid?.getNormalizedBoneNode("head");
  if (!headBone) return;

  headBone.getWorldPosition(_browHeadPos);
  _browNosePos.copy(ctxObj.partLocalBounds.nose.center);
  headBone.localToWorld(_browNosePos);

  _browFwd.subVectors(_browNosePos, _browHeadPos);
  _browFwd.y = 0;
  if (_browFwd.lengthSq() < 1e-8) return;
  _browFwd.normalize();

  camera.getWorldPosition(_browToCam).sub(_browHeadPos);
  _browToCam.y = 0;
  if (_browToCam.lengthSq() < 1e-8) return;
  _browToCam.normalize();

  const wantDepthTest = _browFwd.dot(_browToCam) <= 0.22;
  for (const m of ctxObj.browMaterials) {
    if (m.depthTest !== wantDepthTest) {
      m.depthTest = wantDepthTest;
      m.needsUpdate = true;
    }
  }
}

/**
 * Builds a neat, sculpted low chignon bun + chic 18K gold hair barrette clip at the back of Reina's nape,
 * matching her tidy tied-up hairstyle in the thumbnail & reference photo!
 */
function buildVrmLowBunClip3D(vrm: VRM): THREE.Group | null {
  vrm.update(0);
  vrm.scene.updateMatrixWorld(true);

  const headBone =
    vrm.humanoid?.getRawBoneNode("head") ||
    vrm.humanoid?.getNormalizedBoneNode("head");
  if (!headBone) return null;

  // Determine exact backward direction (-fwd) in headBone local space
  const localZero = headBone.worldToLocal(new THREE.Vector3(0, 0, 0));
  const localWorldFwd = headBone.worldToLocal(new THREE.Vector3(0, 0, 1));
  const backSign = localWorldFwd.z - localZero.z >= 0 ? -1 : 1;

  // Clone hair MToon material if available so the bun shares Reina's exact glossy jet-black hair shader!
  let hairMat: THREE.Material | null = null;
  vrm.scene.traverse((obj) => {
    if (hairMat) return;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const found = mats.find((m) => (m?.name || "").toLowerCase().includes("hair"));
    if (found) {
      const cloned = found.clone();
      const mtoon = cloned as unknown as {
        color?: THREE.Color;
        shadeColorFactor?: THREE.Color;
        map?: THREE.Texture | null;
        shadeMultiplyTexture?: THREE.Texture | null;
        uniforms?: {
          litFactor?: { value?: THREE.Color };
          shadeColorFactor?: { value?: THREE.Color };
          map?: { value?: THREE.Texture | null };
          shadeMultiplyTexture?: { value?: THREE.Texture | null };
        };
        outlineWidthFactor?: number;
        outlineWidthMode?: string;
      };
      if (mtoon.color) mtoon.color.set("#110d0f");
      if (mtoon.shadeColorFactor) mtoon.shadeColorFactor.set("#070507");
      if (mtoon.uniforms?.litFactor?.value) mtoon.uniforms.litFactor.value.set("#110d0f");
      if (mtoon.uniforms?.shadeColorFactor?.value) mtoon.uniforms.shadeColorFactor.value.set("#070507");
      if ("map" in mtoon) mtoon.map = null;
      if ("shadeMultiplyTexture" in mtoon) mtoon.shadeMultiplyTexture = null;
      if (mtoon.uniforms?.map) mtoon.uniforms.map.value = null;
      if (mtoon.uniforms?.shadeMultiplyTexture) mtoon.uniforms.shadeMultiplyTexture.value = null;
      if ("outlineWidthFactor" in mtoon) mtoon.outlineWidthFactor = 0;
      if ("outlineWidthMode" in mtoon) mtoon.outlineWidthMode = "none";
      cloned.needsUpdate = true;
      hairMat = cloned;
    }
  });

  if (!hairMat) {
    hairMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#110d0f"),
      roughness: 0.32,
      metalness: 0.08,
    });
  }

  // Chic 18K gold barrette clip matching Reina's 18K gold hoop earrings
  const goldMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#f0c25c"),
    metalness: 0.9,
    roughness: 0.2,
  });

  const group = new THREE.Group();
  group.name = "ReinaLowBunAndClip";
  // Positioned neatly at the lower back of the head / nape
  group.position.set(0, 0.026, backSign * 0.112);
  group.visible = false;

  // 1. Main sculpted low chignon bun (soft wide oval pillow of gathered hair)
  const mainBunGeo = new THREE.SphereGeometry(0.044, 24, 18);
  mainBunGeo.scale(1.18, 0.84, 0.72);
  const mainBun = new THREE.Mesh(mainBunGeo, hairMat);
  group.add(mainBun);

  // 2. Wrapped hair coil band around the base of the bun for authentic twisted updo silhouette
  const coilGeo = new THREE.TorusGeometry(0.036, 0.013, 12, 28);
  coilGeo.scale(1.12, 0.88, 0.85);
  const coil = new THREE.Mesh(coilGeo, hairMat);
  coil.position.set(0, 0.002, -backSign * 0.012);
  group.add(coil);

  // 3. Secondary soft folded hair tuck on lower half of bun
  const tuckGeo = new THREE.SphereGeometry(0.028, 18, 14);
  tuckGeo.scale(1.25, 0.65, 0.68);
  const tuck = new THREE.Mesh(tuckGeo, hairMat);
  tuck.position.set(0, -0.014, backSign * 0.008);
  group.add(tuck);

  // 4. Chic slim curved 18K gold hair barrette gripping the top-center of the bun
  const clipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.034, 0.024, backSign * 0.004),
    new THREE.Vector3(-0.016, 0.028, backSign * 0.020),
    new THREE.Vector3(0.0, 0.029, backSign * 0.024),
    new THREE.Vector3(0.016, 0.028, backSign * 0.020),
    new THREE.Vector3(0.034, 0.024, backSign * 0.004),
  ]);
  const clipBar = new THREE.Mesh(
    new THREE.TubeGeometry(clipCurve, 20, 0.0048, 10, false),
    goldMat
  );
  group.add(clipBar);

  // Small gold pearl/clasp accent at the center of the barrette
  const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 14, 12), goldMat);
  clasp.scale.set(1.25, 0.85, 0.75);
  clasp.position.set(0, 0.029, backSign * 0.026);
  group.add(clasp);

  headBone.add(group);
  return group;
}

export function setVrmGoldEarringsVisible(
  ctxObj: VrmFacePaintContext | null,
  visible: boolean
) {
  if (!ctxObj) return;
  if (ctxObj.earringsGroup) {
    ctxObj.earringsGroup.visible = visible;
  }
  if (ctxObj.hairBunGroup) {
    ctxObj.hairBunGroup.visible = visible;
  }
  if (ctxObj.shoulderBowGroup) {
    ctxObj.shoulderBowGroup.visible = visible;
  }

  // Keep all hair SpringBones disabled across every character so hair holds its "hairsprayed" shape
  // while updateVrmHairBouncePhysics delivers soft, plush, bust-like bouncy jiggle without flying wildly!
  const springMgr = ctxObj.vrm.springBoneManager;
  if (springMgr) {
    const hairJoints = Array.from(springMgr.joints).filter((joint) =>
      (joint.bone?.name || "").toLowerCase().includes("hair")
    );
    hairJoints.forEach((j) => {
      j.bone.rotation.set(0, 0, 0);
      springMgr.deleteJoint(j);
    });
    springMgr.reset();
  }

  // On VRoid dress models with individual bang strand primitives (e.g. Victoria_Rubin.vrm),
  // cleanly hide ONLY the 2 center-most blunt-bang strands so the real hand-painted VRoid
  // side-sweeping curtain bangs form a natural center part ("rẽ ngôi giữa") with ZERO artifacts!
  const headBone =
    ctxObj.vrm.humanoid?.getRawBoneNode("head") ||
    ctxObj.vrm.humanoid?.getNormalizedBoneNode("head");
  if (!headBone) return;

  ctxObj.vrm.scene.updateMatrixWorld(true);
  const headWorld = headBone.getWorldPosition(new THREE.Vector3());
  const tmpPt = new THREE.Vector3();

  ctxObj.vrm.scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const isHairMesh =
      (mesh.name || "").toLowerCase().includes("hair") ||
      mats.some((m) => (m?.name || "").toLowerCase().includes("hair"));
    if (!isHairMesh) return;

    const posAttr = mesh.geometry.getAttribute("position");
    const indexAttr = mesh.geometry.index;
    if (!posAttr || !indexAttr) return;

    // Compute bounding box over ONLY this primitive's indexed vertices (geometry.computeBoundingBox ignores index!)
    let minX = 999,
      maxX = -999,
      minY = 999,
      maxY = -999,
      maxFrontZ = -999;
    const vrmScale = ctxObj.vrm.scene.scale.y || 1;
    for (let i = 0; i < indexAttr.count; i++) {
      const vi = indexAttr.getX(i);
      tmpPt.fromBufferAttribute(posAttr, vi);
      mesh.localToWorld(tmpPt);
      const lx = (tmpPt.x - headWorld.x) / vrmScale;
      const ly = (tmpPt.y - headWorld.y) / vrmScale;
      const lz = (tmpPt.z - headWorld.z) / vrmScale;
      if (lx < minX) minX = lx;
      if (lx > maxX) maxX = lx;
      if (ly < minY) minY = ly;
      if (ly > maxY) maxY = ly;
      if (lz > maxFrontZ) maxFrontZ = lz;
    }

    const cx = (minX + maxX) * 0.5;
    const widthX = maxX - minX;
    const isHair03 = mats.some((m) => (m?.name || "").toLowerCase().includes("hair_03"));

    // 1. Hide ONLY the 2 innermost center blunt-bang strands (#15 & #20)
    const isInnerCenterBang =
      widthX < 0.045 && Math.abs(cx) < 0.018 && minY > 0.075 && maxFrontZ > 0.112;

    // 2. Hide Victoria_Rubin's asymmetric side ponytail & hair tie (#42..#59)
    const isSidePonytail =
      isHair03 || (minX > 0.038 && (maxY > 0.224 || maxX > 0.152));

    if (isInnerCenterBang || isSidePonytail) {
      mesh.visible = !visible;
      return;
    }

    // 3. Sculpt real VRoid hair strands cleanly for Linh (once per geometry):
    //    - Sweep remaining side bangs (#16,#17,#18 & #21,#22) diagonally into a soft inverted-V (^)
    //    - Gather & tuck lower hanging hair strands neatly behind the neck ("buộc gọn tóc ra đằng sau")
    if (visible && !mesh.userData.linhHairStyled) {
      const posArr = posAttr.array as Float32Array;
      const visited = new Set<number>();
      const invMat = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
      const isFrontBang = minY > 0.07 && maxFrontZ > 0.092;

      for (let i = 0; i < indexAttr.count; i++) {
        const vi = indexAttr.getX(i);
        if (visited.has(vi)) continue;
        visited.add(vi);

        tmpPt.fromBufferAttribute(posAttr, vi);
        mesh.localToWorld(tmpPt);
        let lx = (tmpPt.x - headWorld.x) / vrmScale;
        let ly = (tmpPt.y - headWorld.y) / vrmScale;
        let lz = (tmpPt.z - headWorld.z) / vrmScale;
        let modified = false;

        // A. Sleek center-part inverted-V (^) curtain-bang sweep matching the reference photo:
        //    Pull the top crown strands gently inward toward the center part to close any jagged forehead gap,
        //    then sweep the lower bang tips smoothly outward along the temples into a graceful ^ arc!
        if (isFrontBang && ly < 0.215 && lz > 0.052) {
          const side = cx >= 0 ? 1 : -1;
          if (ly > 0.162) {
            // Smooth upper forehead hairline cleanly toward the center part (eliminates sawtooth gap!)
            const topT = Math.max(0, Math.min(1, (ly - 0.162) / 0.053));
            lx -= side * topT * 0.011;
            ly -= topT * 0.010;
            modified = true;
          } else {
            const drop = Math.max(0, Math.min(1, (0.162 - ly) / 0.095));
            const ease = drop * drop * (3 - 2 * drop);
            lx += side * ease * 0.042;
            ly += ease * 0.016;
            lz -= ease * 0.018;
            modified = true;
          }
        }

        // B. Softly drape hair over upper ears while tucking just enough below ear-level so ONLY the 18K gold hoops peek out!
        if (!isFrontBang && ly < 0.062 && Math.abs(lx) > 0.065 && lz > -0.04) {
          const earT = Math.max(0, Math.min(1, (0.062 - ly) / 0.06));
          const earEase = earT * earT * (3 - 2 * earT);
          lz = THREE.MathUtils.lerp(lz, -0.038, earEase * 0.62);
          modified = true;
        }

        // C. Gather ALL lower-hanging hair strands cleanly inward & UP into the tied low bun at the nape
        //    so ZERO loose frayed hair tips hang down over her neck!
        if (!isFrontBang && ly < 0.055) {
          const t = Math.max(0, Math.min(1, (0.055 - ly) / 0.14));
          const ease = t * t * (3 - 2 * t);
          lx *= 1 - ease * 0.82;
          lz = THREE.MathUtils.lerp(lz, -0.098, ease * 0.94);
          ly = THREE.MathUtils.lerp(ly, 0.026, ease * 0.88);
          modified = true;
        }

        if (modified) {
          tmpPt.set(
            headWorld.x + lx * vrmScale,
            headWorld.y + ly * vrmScale,
            headWorld.z + lz * vrmScale
          );
          tmpPt.applyMatrix4(invMat);
          posArr[vi * 3] = tmpPt.x;
          posArr[vi * 3 + 1] = tmpPt.y;
          posArr[vi * 3 + 2] = tmpPt.z;
        }
      }
      posAttr.needsUpdate = true;
      mesh.userData.linhHairStyled = true;
    }
  });

  // Softly sculpt Reina's 3D face contour to match the reference photo's sweet rounded baby-face cheeks & soft chin
  if (visible) {
    ctxObj.vrm.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry || mesh.userData.reinaFaceSculpted) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const isFaceMesh = mats.some((m) => {
        const n = (m?.name || "").toLowerCase();
        return n.includes("face") && n.includes("skin");
      });
      if (!isFaceMesh) return;

      const posAttr = mesh.geometry.getAttribute("position");
      const uvAttr = mesh.geometry.getAttribute("uv");
      if (!posAttr || !uvAttr) return;

      const posArr = posAttr.array as Float32Array;
      for (let i = 0; i < posAttr.count; i++) {
        const u = uvAttr.getX(i);
        const v = uvAttr.getY(i);
        // Lower cheek & jaw fullness (v = 0.66..0.88, sides |u - 0.5| = 0.08..0.32)
        const du = Math.abs(u - 0.5);
        if (v > 0.65 && v < 0.89 && du > 0.06 && du < 0.34) {
          const cheekBand = Math.sin(((v - 0.65) / 0.24) * Math.PI);
          const sideBand = Math.sin(((du - 0.06) / 0.28) * Math.PI);
          const fullness = cheekBand * sideBand;
          posArr[i * 3] *= 1 + fullness * 0.048;
          posArr[i * 3 + 2] *= 1 + fullness * 0.024;
        }
        // Softly round a sharp anime chin tip (v = 0.83..0.92, center du < 0.09)
        if (v > 0.83 && v < 0.93 && du < 0.09) {
          const chinT = Math.sin(((v - 0.83) / 0.10) * Math.PI) * (1 - du / 0.09);
          posArr[i * 3 + 1] += chinT * 0.0028;
        }
      }
      posAttr.needsUpdate = true;
      mesh.userData.reinaFaceSculpted = true;
    });
  }

  // Convert Victoria_Rubin.vrm's long-sleeve dress into a clean SHORT-SLEEVE dress revealing her real 3D bare forearms!
  if (visible) {
    ctxObj.vrm.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

      // Ensure underlying bare arm/neck skin on Body_00_SKIN is opaque, AND remove covered torso/underwear triangles
      // underneath the black dress (|x| < 0.135 && y < 1.322) so underwear can NEVER poke through even on extreme spins!
      const isBodySkin = mats.some((m) => {
        const mn = (m?.name || "").toLowerCase();
        return mn.includes("f00_002_02_body_00_skin");
      });
      if (isBodySkin) {
        mats.forEach((m) => {
          m.alphaTest = 0;
          m.transparent = false;
          m.needsUpdate = true;
        });
        if (!mesh.userData.coveredTorsoTrimmed) {
          const bPos = mesh.geometry.getAttribute("position");
          const bIdx = mesh.geometry.index;
          if (bPos && bIdx) {
            const keptSkin: number[] = [];
            for (let i = 0; i < bIdx.count; i += 3) {
              const i0 = bIdx.getX(i);
              const i1 = bIdx.getX(i + 1);
              const i2 = bIdx.getX(i + 2);
              const avgX = (bPos.getX(i0) + bPos.getX(i1) + bPos.getX(i2)) / 3;
              const maxY = Math.max(bPos.getY(i0), bPos.getY(i1), bPos.getY(i2));
              // Drop covered chest/torso/waist underwear triangles strictly hidden under the black dress
              if (Math.abs(avgX) < 0.135 && maxY < 1.322) continue;
              keptSkin.push(i0, i1, i2);
            }
            if (keptSkin.length > 0 && keptSkin.length < bIdx.count) {
              mesh.geometry.setIndex(keptSkin);
            }
            mesh.userData.coveredTorsoTrimmed = true;
          }
        }
      }

      const isTopsDress = mats.some((m) =>
        (m?.name || "").toLowerCase().includes("f00_002_01_tops_01_cloth")
      );
      if (!isTopsDress || mesh.userData.shortSleeveTrimmed) return;

      const posAttr = mesh.geometry.getAttribute("position");
      const indexAttr = mesh.geometry.index;
      if (!posAttr || !indexAttr) return;

      // Smooth 360-degree neckline edge function (front scoop + clean smooth back neckline — ZERO sawtooth triangles!):
      // 1. Delete triangles whose ALL 3 vertices lie above the neckline curve (or outer long sleeves |x| > 0.275)
      // 2. Clamp any remaining boundary vertices smoothly onto the exact neckline curve so the hem is razor-smooth!
      const necklineLimitY = (x: number, z: number): number => {
        const ax = Math.abs(x);
        if (ax >= 0.095) return 999; // keep outer shoulders & sleeves untouched
        const u = ax / 0.095;
        if (z < 0.02) {
          // Front open scoop neckline (dips smoothly to 1.335 at center, curves cleanly to 1.398 at shoulders)
          return 1.335 + u * u * 0.063;
        }
        // Smooth gentle curved back neckline (1.374 at center spine -> 1.398 at shoulders)
        return 1.374 + u * u * 0.024;
      };

      const posArr = posAttr.array as Float32Array;
      const kept: number[] = [];
      for (let i = 0; i < indexAttr.count; i += 3) {
        const i0 = indexAttr.getX(i);
        const i1 = indexAttr.getX(i + 1);
        const i2 = indexAttr.getX(i + 2);
        const x0 = posAttr.getX(i0), y0 = posAttr.getY(i0), z0 = posAttr.getZ(i0);
        const x1 = posAttr.getX(i1), y1 = posAttr.getY(i1), z1 = posAttr.getZ(i1);
        const x2 = posAttr.getX(i2), y2 = posAttr.getY(i2), z2 = posAttr.getZ(i2);

        // Trim lower long sleeves cleanly at |x| > 0.275
        if (Math.max(Math.abs(x0), Math.abs(x1), Math.abs(x2)) > 0.275) continue;

        const lim0 = necklineLimitY(x0, z0);
        const lim1 = necklineLimitY(x1, z1);
        const lim2 = necklineLimitY(x2, z2);

        // Drop triangles strictly inside the collar/cutout area
        if (y0 >= lim0 && y1 >= lim1 && y2 >= lim2) continue;

        kept.push(i0, i1, i2);
      }

      // Snap any boundary vertex peeking above the neckline cleanly onto the smooth curve (eliminates 100% of sawteeth!)
      const clampedVerts = new Set<number>();
      for (let k = 0; k < kept.length; k++) {
        const vi = kept[k];
        if (clampedVerts.has(vi)) continue;
        clampedVerts.add(vi);
        const vx = posArr[vi * 3];
        const vy = posArr[vi * 3 + 1];
        const vz = posArr[vi * 3 + 2];
        const lim = necklineLimitY(vx, vz);
        if (vy > lim) {
          posArr[vi * 3 + 1] = lim;
        }
      }
      posAttr.needsUpdate = true;
      if (kept.length > 0 && kept.length < indexAttr.count) {
        mesh.geometry.setIndex(kept);
        mesh.userData.shortSleeveTrimmed = true;
      }
    });
  }
}

export function setVrmSpeakingLips(
  ctxObj: VrmFacePaintContext | null,
  speaking: boolean
) {
  if (!ctxObj || ctxObj.isUsingSpeakingSkin === speaking) return;
  ctxObj.isUsingSpeakingSkin = speaking;
  const tex = speaking ? ctxObj.speakingSkinTexture : ctxObj.skinTexture;
  ctxObj.skinMaterials.forEach((m) => applyTextureToMaterial(m, tex));

  // Toggle real 3D FaceMouth interior (white upper teeth + deep rose cavity + pink tongue)
  // ON while speaking like Ami PTIT, and back to clean skin fill when resting closed!
  ctxObj.mouthMaterials.forEach(({ mat, origMap, origShadeMap, origColor }) => {
    const mtoon = mat as unknown as {
      color?: THREE.Color;
      map?: THREE.Texture | null;
      shadeMultiplyTexture?: THREE.Texture | null;
      uniforms?: {
        map?: { value?: THREE.Texture | null };
        shadeMultiplyTexture?: { value?: THREE.Texture | null };
      };
    };
    if (speaking) {
      if (mtoon.color) {
        // Slightly deepen into rich Ami-style berry-rose mouth contrast while preserving white teeth
        mtoon.color.copy(origColor).multiply(new THREE.Color("#f0d4da"));
      }
      if ("map" in mtoon) mtoon.map = origMap;
      if ("shadeMultiplyTexture" in mtoon) {
        mtoon.shadeMultiplyTexture = origShadeMap;
      }
      if (mtoon.uniforms?.map) mtoon.uniforms.map.value = origMap;
      if (mtoon.uniforms?.shadeMultiplyTexture) {
        mtoon.uniforms.shadeMultiplyTexture.value = origShadeMap;
      }
    } else {
      if (mtoon.color) mtoon.color.set(ctxObj.lipSkinHex);
      if ("map" in mtoon) mtoon.map = null;
      if ("shadeMultiplyTexture" in mtoon) mtoon.shadeMultiplyTexture = null;
      if (mtoon.uniforms?.map) mtoon.uniforms.map.value = null;
      if (mtoon.uniforms?.shadeMultiplyTexture) {
        mtoon.uniforms.shadeMultiplyTexture.value = null;
      }
    }
    mat.needsUpdate = true;
  });
}

export function disposeVrmFacePainter(ctxObj: VrmFacePaintContext | null) {
  if (!ctxObj) return;
  for (const grp of [
    ctxObj.glassesGroup,
    ctxObj.earringsGroup,
    ctxObj.hairBunGroup,
    ctxObj.shoulderBowGroup,
  ]) {
    if (!grp) continue;
    grp.parent?.remove(grp);
    grp.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => mat?.dispose());
      }
    });
  }
  ctxObj.skinTexture.dispose();
  ctxObj.speakingSkinTexture.dispose();
  ctxObj.browTexture.dispose();
  ctxObj.irisTexture.dispose();
  ctxObj.eyeWhiteTexture.dispose();
}

"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRM, VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { CharacterData, GamePhase, PartKey } from "@/lib/gameTypes";
import { PART_META } from "@/data/parts";
import {
  FaceFeaturesInput,
  createThreeCanvasTexture,
  renderFaceTextureCanvas,
} from "@/lib/faceTexture";
import {
  addAnimeOutline,
  buildAnime3DHair,
  buildAnime3DOutfit,
  createAnimeToonGradientMap,
  createSculptedAnimeHeadGeometry,
  createSculptedFaceShellGeometry,
} from "@/lib/anime3DBuilder";
import {
  VrmFacePaintContext,
  disposeVrmFacePainter,
  paintFeaturesOntoVrm,
  prepareVrmFacePainter,
  setVrmGoldEarringsVisible,
  setVrmSpeakingLips,
  stabilizeVrmSpringBones,
  tintVrmHairAndOutfit,
  updateVrmShoulderBowPhysics,
  updateVrmHairBouncePhysics,
  updateVrmBrowDepthForView,
} from "@/lib/vrmFacePainter";
import { speechEngine, VrmViseme } from "@/lib/vietnameseSpeech";
import {
  getAllPrebuiltVrms,
  getCachedModelBuffer,
  getPrebuiltVrm,
  isPrebuiltVrm,
} from "@/lib/vrmAssetCache";

export interface ThoughtBubbleData {
  text: string;
  tone: "neutral" | "warn" | "win" | "lose";
}

export interface KokeshiStage3DProps {
  character: CharacterData;
  features: FaceFeaturesInput;
  hideFeatures?: boolean;
  phase: GamePhase;
  pulseKey?: number;
  reaction?: "win" | "lose" | null;
  compact?: boolean;
  thoughtBubble?: ThoughtBubbleData | null;
  activePart?: PartKey | null;
  onReplaySpeech?: () => void;
  onLoadingChange?: (loading: boolean) => void;
  onCharacterReady?: (charName: string) => void;
  className?: string;
}

const discoveredModelCache = new Map<string, string | null>();

function toModelSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

async function resolveCharacterModelUrl(char: CharacterData): Promise<string | null> {
  if (char.modelUrl && char.modelUrl.trim().length > 0) {
    return char.modelUrl.trim();
  }
  const slug = toModelSlug(char.name || "");
  if (!slug) return null;

  if (discoveredModelCache.has(slug)) {
    return discoveredModelCache.get(slug) || null;
  }

  // Check if user placed /models/<slug>.vrm or /models/<slug>.glb in public/models/
  for (const ext of ["vrm", "glb"]) {
    const candidate = `/models/${slug}.${ext}`;
    try {
      const res = await fetch(candidate, { method: "HEAD" });
      if (res.ok) {
        discoveredModelCache.set(slug, candidate);
        return candidate;
      }
    } catch {
      // ignore network error
    }
  }

  discoveredModelCache.set(slug, null);
  return null;
}

function disposeGroup(group: THREE.Group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) {
        (obj as THREE.Mesh).geometry.dispose();
      }
      const mat = (obj as THREE.Mesh).material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else if (mat) {
        mat.dispose();
      }
    });
  }
}

export default function KokeshiStage3D({
  character,
  features,
  hideFeatures = false,
  phase,
  pulseKey = 0,
  reaction = null,
  compact = false,
  thoughtBubble = null,
  activePart = null,
  onReplaySpeech,
  onLoadingChange,
  onCharacterReady,
  className = "",
}: KokeshiStage3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const thoughtElRef = useRef<HTMLDivElement | null>(null);
  const partFocusElRef = useRef<HTMLDivElement | null>(null);
  const activePartRef = useRef<PartKey | null>(activePart);
  activePartRef.current = activePart;
  const hideFeaturesRef = useRef<boolean>(hideFeatures);
  hideFeaturesRef.current = hideFeatures;
  const [loadingModel, setLoadingModel] = useState(false);
  const [hasCustomModel, setHasCustomModel] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const onLoadingChangeRef = useRef(onLoadingChange);
  onLoadingChangeRef.current = onLoadingChange;
  const onCharacterReadyRef = useRef(onCharacterReady);
  onCharacterReadyRef.current = onCharacterReady;

  useEffect(() => {
    if (compact) return;
    return speechEngine.subscribe(setIsSpeaking);
  }, [compact]);

  useEffect(() => {
    onLoadingChangeRef.current?.(loadingModel);
  }, [loadingModel]);

  const characterGroupRef = useRef<THREE.Group | null>(null);
  const proceduralGroupRef = useRef<THREE.Group | null>(null);
  const customModelGroupRef = useRef<THREE.Group | null>(null);
  const customFaceOverlayRef = useRef<THREE.Mesh | null>(null);
  const activeVrmRef = useRef<VRM | null>(null);
  const vrmPainterRef = useRef<VrmFacePaintContext | null>(null);
  const loadedModelUrlRef = useRef<string | null>(null);

  const headGroupRef = useRef<THREE.Group | null>(null);
  const faceShellMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const headMatRef = useRef<THREE.MeshToonMaterial | null>(null);
  const earMatRef = useRef<THREE.MeshToonMaterial | null>(null);
  const neckMatRef = useRef<THREE.MeshToonMaterial | null>(null);
  const hairContainerRef = useRef<THREE.Group | null>(null);
  const outfitContainerRef = useRef<THREE.Group | null>(null);

  const gradientMapRef = useRef<THREE.DataTexture | null>(null);
  const texturesRef = useRef<{
    hinoki: THREE.Texture;
    kimono: THREE.Texture;
    hair: THREE.Texture;
  } | null>(null);

  const ringPulseRef = useRef<{ active: number; mesh: THREE.Mesh | null }>({
    active: 0,
    mesh: null,
  });

  const phaseRef = useRef<GamePhase>(phase);
  const reactionRef = useRef<"win" | "lose" | null>(reaction);
  const featuresEyesRef = useRef<string | null>(features.eyes || null);
  const transitionSpinRef = useRef<number>(0);
  const burstProgressRef = useRef<number>(0);

  phaseRef.current = phase;
  reactionRef.current = reaction;
  featuresEyesRef.current = features.eyes || null;

  useEffect(() => {
    if (phase === "transition") {
      transitionSpinRef.current = 1;
    }
  }, [phase]);

  useEffect(() => {
    if (pulseKey > 0) {
      ringPulseRef.current.active = 1;
    }
  }, [pulseKey]);

  useEffect(() => {
    if (reaction === "win") {
      burstProgressRef.current = 1;
    }
  }, [reaction]);

  // Initialize True 3D Stage supporting VRM (VTuber), GLB, and Procedural Cel-Shaded Anime fallback
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 480;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      compact ? 32 : 34,
      width / height,
      0.1,
      100
    );
    camera.position.set(0, 0.14, compact ? 5.6 : 6.4);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    container.appendChild(renderer.domElement);

    // Studio IBL reflection (balanced so VRM face never blows out to flat white)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.36;

    const gradientMap = createAnimeToonGradientMap();
    gradientMapRef.current = gradientMap;

    const loader = new THREE.TextureLoader();
    const configureTex = (path: string, repeatX = 1, repeatY = 1, srgb = true) => {
      const tex = loader.load(path);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
      tex.anisotropy = 8;
      if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    const hinokiTex = configureTex("/textures/hinoki-wood.jpg", 2, 2, true);
    const kimonoTex = configureTex("/textures/kimono-silk.jpg", 2.2, 2.2, true);
    const hairTex = configureTex("/textures/hair-strands.jpg", 2, 1, false);
    texturesRef.current = { hinoki: hinokiTex, kimono: kimonoTex, hair: hairTex };

    // Balanced Kyoto Studio 3-Point Lighting (preserves facial shading, nose & mouth clarity)
    const ambientLight = new THREE.AmbientLight(0xfff1e2, 0.56);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffebd6, 0.95);
    keyLight.position.set(2.8, 3.6, 4.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xf2c16b, 0.72);
    rimLight.position.set(-3.2, 2.2, -3.5);
    scene.add(rimLight);

    // Lowered dark-walnut & Hinoki floor dais (sits well below waist/sleeves so VRM arms & skirts never clip!)
    const pedestalGroup = new THREE.Group();
    pedestalGroup.position.set(0, -2.78, 0);

    const woodMat = new THREE.MeshPhysicalMaterial({
      color: "#8c6b48",
      map: hinokiTex,
      bumpMap: hinokiTex,
      bumpScale: 0.015,
      roughness: 0.62,
      clearcoat: 0.18,
    });
    const urushiMat = new THREE.MeshPhysicalMaterial({
      color: "#140f0c",
      roughness: 0.25,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    });
    const goldInlayMat = new THREE.MeshPhysicalMaterial({
      color: "#d9a441",
      roughness: 0.24,
      metalness: 0.86,
    });

    const baseDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.42, 1.56, 0.22, 56),
      woodMat
    );
    baseDisc.receiveShadow = true;
    pedestalGroup.add(baseDisc);

    const lowerRim = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 1.66, 0.12, 56),
      urushiMat
    );
    lowerRim.position.y = -0.15;
    pedestalGroup.add(lowerRim);

    const goldRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.43, 0.018, 14, 72),
      goldInlayMat
    );
    goldRing.rotation.x = Math.PI / 2;
    goldRing.position.y = 0.11;
    pedestalGroup.add(goldRing);

    scene.add(pedestalGroup);

    // Kyoto golden halo ring sized cleanly so its top arc never clips off 1280x800 viewport
    if (!compact) {
      const haloRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.48, 0.015, 12, 72),
        goldInlayMat
      );
      haloRing.position.set(0, -0.08, -1.25);
      scene.add(haloRing);
    }

    // Golden Kintsugi pulse ring on feature selection
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0xe8ba5a,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const pulseRing = new THREE.Mesh(
      new THREE.RingGeometry(1.04, 1.12, 56),
      pulseMat
    );
    pulseRing.position.set(0, 0.1, 0.5);
    scene.add(pulseRing);
    ringPulseRef.current.mesh = pulseRing;

    // Root Character Group (rotates 360 on drag & transition)
    const charGroup = new THREE.Group();
    charGroup.position.set(0, -0.04, 0);
    scene.add(charGroup);
    characterGroupRef.current = charGroup;

    // Shared Face Features Material (used by both procedural face shell & custom VRM/GLB overlay)
    const faceShellMat = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      toneMapped: false,
    });
    faceShellMatRef.current = faceShellMat;

    // --- BRANCH A: Custom VRM (VTuber) / GLB Model Container ---
    const customModelGroup = new THREE.Group();
    customModelGroup.visible = false;
    charGroup.add(customModelGroup);
    customModelGroupRef.current = customModelGroup;

    // Curved 3D face features overlay positioned in front of VRM/GLB face for Fukuwarai gameplay
    const customFaceOverlay = new THREE.Mesh(
      createSculptedFaceShellGeometry(),
      faceShellMat
    );
    customFaceOverlay.visible = false;
    charGroup.add(customFaceOverlay);
    customFaceOverlayRef.current = customFaceOverlay;

    // --- BRANCH B: Built-in Procedural 3D Anime Cel-Shaded Character ---
    // Hidden initially if the character has a .vrm/.glb modelUrl so F5 never flashes the old fallback doll!
    const proceduralGroup = new THREE.Group();
    proceduralGroup.visible = !character.modelUrl;
    charGroup.add(proceduralGroup);
    proceduralGroupRef.current = proceduralGroup;

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.16, 0);
    proceduralGroup.add(headGroup);
    headGroupRef.current = headGroup;

    const headMat = new THREE.MeshToonMaterial({
      color: new THREE.Color(character.skin.face),
      gradientMap,
    });
    headMatRef.current = headMat;

    const headMesh = new THREE.Mesh(createSculptedAnimeHeadGeometry(), headMat);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    addAnimeOutline(headMesh, 0.022, "#4a2c2a");
    headGroup.add(headMesh);

    const faceShell = new THREE.Mesh(createSculptedFaceShellGeometry(), faceShellMat);
    headGroup.add(faceShell);

    const earMat = new THREE.MeshToonMaterial({
      color: new THREE.Color(character.skin.face),
      gradientMap,
    });
    earMatRef.current = earMat;
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 16), earMat);
      ear.scale.set(0.55, 0.92, 0.7);
      ear.position.set(side * 0.9, -0.08, -0.04);
      addAnimeOutline(ear, 0.055, "#4a2c2a");
      headGroup.add(ear);
    });

    const hairContainer = new THREE.Group();
    headGroup.add(hairContainer);
    hairContainerRef.current = hairContainer;

    const neckMat = new THREE.MeshToonMaterial({
      color: new THREE.Color(character.skin.shadow),
      gradientMap,
    });
    neckMatRef.current = neckMat;
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.26, 0.44, 24),
      neckMat
    );
    neck.position.set(0, -0.96, -0.02);
    addAnimeOutline(neck, 0.045, "#4a2c2a");
    proceduralGroup.add(neck);

    const outfitContainer = new THREE.Group();
    proceduralGroup.add(outfitContainer);
    outfitContainerRef.current = outfitContainer;

    hairContainer.add(
      buildAnime3DHair(character.hairStyle, character.hairColor, gradientMap, hairTex)
    );
    outfitContainer.add(
      buildAnime3DOutfit(
        character.outfitStyle,
        character.outfitColor,
        gradientMap,
        kimonoTex
      )
    );

    // Sculpted 3D Sakura Petals (heart-notched petal silhouette instead of grey rectangles!)
    const petalCount = compact ? 12 : 34;
    const petalShape = new THREE.Shape();
    petalShape.moveTo(0, -0.06);
    petalShape.bezierCurveTo(0.055, -0.03, 0.065, 0.04, 0.02, 0.065);
    petalShape.lineTo(0, 0.042);
    petalShape.lineTo(-0.02, 0.065);
    petalShape.bezierCurveTo(-0.065, 0.04, -0.055, -0.03, 0, -0.06);
    const petalGeo = new THREE.ShapeGeometry(petalShape);
    const petalMat = new THREE.MeshBasicMaterial({
      color: 0xffb8d4,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    const petals = new THREE.InstancedMesh(petalGeo, petalMat, petalCount);
    const petalData = Array.from({ length: petalCount }, () => ({
      x: (Math.random() - 0.5) * (compact ? 6 : 11),
      y: (Math.random() - 0.5) * 8,
      z: (Math.random() - 0.5) * 4.5,
      speedY: 0.2 + Math.random() * 0.32,
      speedX: (Math.random() - 0.35) * 0.26,
      rotSpeed: (Math.random() - 0.5) * 1.6,
      phase: Math.random() * Math.PI * 2,
    }));
    scene.add(petals);

    // Victory 3D golden burst
    const burstCount = 64;
    const burstGeo = new THREE.OctahedronGeometry(0.055, 0);
    const burstMat = new THREE.MeshBasicMaterial({
      color: 0xe8ba5a,
      transparent: true,
      opacity: 0,
    });
    const burstMesh = new THREE.InstancedMesh(burstGeo, burstMat, burstCount);
    const burstVel = Array.from({ length: burstCount }, () => {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 1.6 + Math.random() * 2.4;
      return new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.abs(Math.cos(phi)) * speed + 0.65,
        Math.sin(phi) * Math.sin(theta) * speed
      );
    });
    scene.add(burstMesh);

    // Full 360-degree drag orbit
    let isDragging = false;
    let lastX = 0;
    let dragYaw = 0;
    let targetDragYaw = 0;
    let prevTotalYaw = 0;
    let swayRoll = 0;
    let swayTwist = 0;
    let pointerNormX = 0;
    let pointerNormY = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastX = e.clientX;
    };
    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNormX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNormY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      if (isDragging) {
        const dx = e.clientX - lastX;
        lastX = e.clientX;
        targetDragYaw += THREE.MathUtils.clamp(dx * 0.015, -0.38, 0.38);
      }
    };
    const onPointerUp = () => {
      isDragging = false;
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const dummy = new THREE.Object3D();
    const headAnchorVec = new THREE.Vector3();
    const partFocusVec = new THREE.Vector3();
    const visemeWeights: Record<"aa" | "ih" | "ou" | "ee" | "oh", number> = {
      aa: 0,
      ih: 0,
      ou: 0,
      ee: 0,
      oh: 0,
    };
    // Ami PTIT-inspired natural Auto-Blink + Win Smiling Eyes state (zero React overhead)
    const CUSTOM_LID_EYES = new Set([
      "eye_happy_arc",
      "eye_xd",
      "eye_wink",
      "eye_half_cool",
    ]);
    let nextBlinkTime = 2.6 + Math.random() * 2.0;
    let blinkElapsed = -1;
    let blinkDoubleQueued = false;
    let winSmileWeight = 0;

    const setVrmEyeOnlyMorph = (vrm: VRM, suffix: string, weight: number) => {
      vrm.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.morphTargetDictionary || !mesh.morphTargetInfluences) return;
        for (const [mName, idx] of Object.entries(mesh.morphTargetDictionary)) {
          if (mName.toUpperCase().endsWith(suffix)) {
            mesh.morphTargetInfluences[idx] = weight;
          }
        }
      });
    };
    const clock = new THREE.Clock();
    let rafId = 0;

    // One-time GPU warmup: compile MToon shaders & upload textures for ALL 4 prebuilt VRMs
    // into VRAM right now so switching to Sakura / Kenji / Yuki during gameplay has 0ms GPU stutter!
    if (!compact) {
      const prebuiltAll = getAllPrebuiltVrms();
      if (prebuiltAll.length > 0) {
        for (const entry of prebuiltAll) {
          if (!entry.vrm.scene.parent) {
            customModelGroup.add(entry.vrm.scene);
          }
        }
        customModelGroup.visible = true;
        try {
          renderer.compile(scene, camera);
          renderer.render(scene, camera);
        } catch {
          // ignore warmup error
        }
        for (const entry of prebuiltAll) {
          if (entry.vrm !== activeVrmRef.current && entry.vrm.scene.parent === customModelGroup) {
            customModelGroup.remove(entry.vrm.scene);
          }
        }
      }
    }

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.getElapsedTime();

      if (!isDragging) {
        targetDragYaw = THREE.MathUtils.lerp(targetDragYaw, 0, dt * 1.8);
      }
      dragYaw = THREE.MathUtils.lerp(dragYaw, targetDragYaw, dt * 14);

      const isWide =
        container.clientWidth >= 560 &&
        container.clientWidth > container.clientHeight;
      const isShortLandscape = isWide && container.clientHeight < 500;
      let targetCamX = 0;
      let targetCamY = 0.14;
      let targetCamZ = compact ? 5.6 : 6.4;
      let lookX = 0;
      let lookY = compact ? -0.22 : -0.32;

      if (!compact) {
        if (phaseRef.current === "start") {
          targetCamX = isWide ? -0.95 : 0;
          targetCamY = 0.12;
          targetCamZ = isWide ? (isShortLandscape ? 7.3 : 7.0) : 7.3;
          lookX = isWide ? -0.78 : 0;
        } else if (phaseRef.current === "memorize") {
          // Close-up portrait framing so brows, eyes, nose & mouth are ~45% larger and crystal-clear!
          targetCamX = 0;
          targetCamY = isShortLandscape ? 0.2 : 0.24;
          targetCamZ = isShortLandscape ? 5.15 : 4.25;
          lookX = 0;
          lookY = isShortLandscape ? 0.02 : 0.04;
        } else if (phaseRef.current === "rebuild") {
          // Closer portrait framing on the left so every facial detail pops next to the tray!
          targetCamX = isWide ? (isShortLandscape ? 1.24 : 0.96) : 0;
          targetCamY = isWide ? (isShortLandscape ? 0.16 : 0.22) : -0.3;
          targetCamZ = isWide ? (isShortLandscape ? 5.65 : 4.85) : 5.6;
          lookX = isWide ? (isShortLandscape ? 1.08 : 0.82) : 0;
          lookY = isWide ? (isShortLandscape ? -0.02 : 0.02) : -0.2;
        } else if (phaseRef.current === "result") {
          // Keep 3D character framed cleanly on the LEFT so the Result card on the right never cuts across the face!
          targetCamX = isWide ? 1.22 : 0;
          targetCamY = isWide ? 0.14 : -0.4;
          targetCamZ = isWide ? (isShortLandscape ? 6.6 : 6.3) : 6.8;
          lookX = isWide ? 1.06 : 0;
        } else if (phaseRef.current === "summary") {
          targetCamX = 0;
          targetCamY = 0.2;
          targetCamZ = 6.2;
          lookX = 0;
        }
      }

      camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetCamX, dt * 3.5);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetCamY, dt * 3.5);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetCamZ, dt * 3.5);
      camera.lookAt(lookX, lookY, 0);

      // Gentle organic Idle Breathing (~1 calm breath every 3.8s, inspired by Ami PTIT)
      const breathWave = Math.sin(t * 1.65);
      charGroup.position.y = -0.04 + (compact ? 0 : breathWave * 0.008);

      let spinOffset = 0;
      if (transitionSpinRef.current > 0) {
        transitionSpinRef.current = Math.max(0, transitionSpinRef.current - dt * 1.25);
        const progress = 1 - transitionSpinRef.current;
        const eased =
          progress < 0.5
            ? 2 * progress * progress
            : 1 - Math.pow(-2 * progress + 2, 2) / 2;
        spinOffset = eased * Math.PI * 2;
      }

      let reactPitch = 0;
      let reactYaw = 0;
      let reactRoll = 0;
      if (reactionRef.current === "win") {
        reactPitch = Math.sin(t * 7.2) * 0.075;
        reactRoll = Math.sin(t * 3.6) * 0.065;
      } else if (reactionRef.current === "lose") {
        reactYaw = Math.sin(t * 10) * 0.22;
      }

      const totalYaw = dragYaw + spinOffset;
      const yawVel = THREE.MathUtils.clamp((totalYaw - prevTotalYaw) / Math.max(dt, 0.008), -12, 12);
      prevTotalYaw = totalYaw;

      charGroup.rotation.y = totalYaw;

      // Update VRM VTuber SpringBone hair & bust physics + smooth cursor-tracking gaze
      if (activeVrmRef.current) {
        try {
          const vrm = activeVrmRef.current;
          const headBone = vrm.humanoid?.getNormalizedBoneNode("head");
          const neckBone = vrm.humanoid?.getNormalizedBoneNode("neck");
          const upperChest =
            vrm.humanoid?.getNormalizedBoneNode("upperChest") ||
            vrm.humanoid?.getNormalizedBoneNode("chest");
          const lShoulder = vrm.humanoid?.getNormalizedBoneNode("leftShoulder");
          const rShoulder = vrm.humanoid?.getNormalizedBoneNode("rightShoulder");

          const isStart = !compact && phaseRef.current === "start";
          // Compute cursor offset relative to the character's actual head position on screen
          // (on Start screen, character stands on the right half ~NDC x=+0.28 so hovering her face looks straight ahead!)
          const refNdcX = isStart ? (isWide ? 0.28 : 0) : phaseRef.current === "rebuild" || phaseRef.current === "result" ? (isWide ? -0.34 : 0) : 0;
          const refNdcY = 0.06;
          const relX = THREE.MathUtils.clamp(pointerNormX - refNdcX, -1.25, 1.25);
          const relY = THREE.MathUtils.clamp(pointerNormY - refNdcY, -1.0, 1.0);

          // Subtle upper-body rotational follow-through + gentle chest breathing + cursor turn
          swayRoll = THREE.MathUtils.lerp(swayRoll, THREE.MathUtils.clamp(-yawVel * 0.008, -0.06, 0.06), dt * 10);
          swayTwist = THREE.MathUtils.lerp(swayTwist, THREE.MathUtils.clamp(-yawVel * 0.014, -0.1, 0.1), dt * 10);
          const chestLookYaw = isStart ? THREE.MathUtils.clamp(relX * 0.13, -0.16, 0.16) : 0;
          const chestLookPitch = isStart ? THREE.MathUtils.clamp(relY * 0.05, -0.06, 0.06) : 0;
          const breathPitch = compact ? 0 : breathWave * 0.016;
          if (upperChest) {
            upperChest.rotation.z = swayRoll;
            upperChest.rotation.y = THREE.MathUtils.lerp(upperChest.rotation.y, swayTwist + chestLookYaw, dt * 6);
            upperChest.rotation.x = THREE.MathUtils.lerp(upperChest.rotation.x, chestLookPitch + breathPitch, dt * 6);
          }
          if (!compact) {
            const shBreath = breathWave * 0.016;
            if (lShoulder) lShoulder.rotation.z = THREE.MathUtils.lerp(lShoulder.rotation.z, shBreath, dt * 6);
            if (rShoulder) rShoulder.rotation.z = THREE.MathUtils.lerp(rShoulder.rotation.z, -shBreath, dt * 6);
          }

          if (neckBone) {
            const neckYaw = isStart ? THREE.MathUtils.clamp(relX * 0.14, -0.18, 0.18) : 0;
            const neckPitch = isStart ? THREE.MathUtils.clamp(relY * 0.08, -0.1, 0.1) : 0;
            neckBone.rotation.y = THREE.MathUtils.lerp(neckBone.rotation.y, neckYaw, dt * 7);
            neckBone.rotation.x = THREE.MathUtils.lerp(neckBone.rotation.x, neckPitch, dt * 7);
          }

          if (headBone) {
            const lip = compact ? { speaking: false, viseme: "rest" as VrmViseme, openness: 0 } : speechEngine.getLipSyncState();
            const talkPitch = lip.speaking ? Math.sin(t * 7.8) * 0.028 * (0.35 + lip.openness) : 0;
            const talkRoll = lip.speaking ? Math.sin(t * 4.3) * 0.024 * (0.35 + lip.openness) : 0;

            const targetHeadYaw = isStart
              ? THREE.MathUtils.clamp(relX * 0.34, -0.44, 0.44)
              : THREE.MathUtils.clamp(relX * 0.14, -0.18, 0.18);
            const targetHeadPitch = isStart
              ? THREE.MathUtils.clamp(relY * 0.22, -0.24, 0.26)
              : THREE.MathUtils.clamp(relY * 0.09, -0.12, 0.12);
            const headLookRoll = isStart ? THREE.MathUtils.clamp(-relX * 0.045, -0.06, 0.06) : 0;

            headBone.rotation.y = THREE.MathUtils.lerp(
              headBone.rotation.y,
              targetHeadYaw + reactYaw - swayTwist * 0.5,
              dt * (isStart ? 7.5 : 5)
            );
            headBone.rotation.x = THREE.MathUtils.lerp(
              headBone.rotation.x,
              targetHeadPitch + reactPitch + talkPitch,
              dt * (isStart ? 7.5 : 6)
            );
            headBone.rotation.z = THREE.MathUtils.lerp(
              headBone.rotation.z,
              talkRoll + reactRoll + headLookRoll,
              dt * 6
            );
          }

          // Real-time 3D VRM Mouth Lip-Sync (Ami PTIT anime VTuber style: crisp rounded-D / oval mouth opening!)
          if (!compact) {
            const lip = speechEngine.getLipSyncState();
            const allowLip = lip.speaking && !hideFeaturesRef.current;
            const visemeKeys: ("aa" | "ih" | "ou" | "ee" | "oh")[] = ["aa", "ih", "ou", "ee", "oh"];
            const lipLerp = Math.min(1, dt * 24);
            const em = vrm.expressionManager;
            let maxViseme = 0;

            for (const vk of visemeKeys) {
              // Delicate Ami PTIT-style anime mouth amplitude (compact rounded-D opening, never gaping wide!)
              let targetW = 0;
              if (allowLip) {
                if (lip.viseme === vk) {
                  const gain = vk === "aa" ? 0.72 : vk === "oh" ? 0.68 : vk === "ou" ? 0.62 : vk === "ee" ? 0.56 : 0.48;
                  targetW = Math.min(0.76, lip.openness * gain);
                } else if (vk === "oh" && lip.viseme === "aa") {
                  targetW = Math.min(0.24, lip.openness * 0.22);
                }
              }
              visemeWeights[vk] = THREE.MathUtils.lerp(visemeWeights[vk], targetW, lipLerp);
              const appliedW = visemeWeights[vk] > 0.004 ? visemeWeights[vk] : 0;
              if (appliedW > maxViseme) maxViseme = appliedW;
              if (em) {
                em.setValue(vk, appliedW);
              }
            }

            // Swap cleanly to 3D-synced 2-layer lips whenever the 3D jaw opens
            setVrmSpeakingLips(vrmPainterRef.current, maxViseme > 0.03);

            // Ami PTIT-inspired Natural Auto-Blink (driven via VRM expressionManager BEFORE vrm.update!)
            const curEyes = featuresEyesRef.current;
            const canAnimateEyelids =
              !hideFeaturesRef.current &&
              Boolean(curEyes) &&
              !CUSTOM_LID_EYES.has(curEyes || "");

            if (canAnimateEyelids) {
              const targetWinSmile = reactionRef.current === "win" ? 0.92 : 0;
              winSmileWeight = THREE.MathUtils.lerp(winSmileWeight, targetWinSmile, Math.min(1, dt * 10));

              if (winSmileWeight > 0.15) {
                blinkElapsed = -1;
                if (em) em.setValue("blink", 0);
              } else {
                if (blinkElapsed < 0 && t >= nextBlinkTime) {
                  blinkElapsed = 0;
                  blinkDoubleQueued = Math.random() < 0.2;
                }
                let blinkW = 0;
                if (blinkElapsed >= 0) {
                  blinkElapsed += dt;
                  // 0..0.11s crisp close, 0.11..0.16s brief hold, 0.16..0.29s smooth open
                  if (blinkElapsed < 0.11) {
                    blinkW = blinkElapsed / 0.11;
                  } else if (blinkElapsed < 0.16) {
                    blinkW = 1;
                  } else if (blinkElapsed < 0.29) {
                    blinkW = 1 - (blinkElapsed - 0.16) / 0.13;
                  } else {
                    blinkW = 0;
                    blinkElapsed = -1;
                    if (blinkDoubleQueued) {
                      blinkDoubleQueued = false;
                      nextBlinkTime = t + 0.18;
                    } else {
                      nextBlinkTime = t + 2.8 + Math.random() * 2.2;
                    }
                  }
                }
                if (em) em.setValue("blink", blinkW);
              }
            }
          }

          // Smooth arm animations:
          // - "win": joyful two-hand clapping in front of upper chest (synced to cheerful nod!)
          // - "lose": Japanese "Batsu" (✕) crossed-arms gesture over sternum
          const lUpper = vrm.humanoid?.getNormalizedBoneNode("leftUpperArm");
          const rUpper = vrm.humanoid?.getNormalizedBoneNode("rightUpperArm");
          const lLower = vrm.humanoid?.getNormalizedBoneNode("leftLowerArm");
          const rLower = vrm.humanoid?.getNormalizedBoneNode("rightLowerArm");
          const lHand = vrm.humanoid?.getNormalizedBoneNode("leftHand");
          const rHand = vrm.humanoid?.getNormalizedBoneNode("rightHand");
          const isLose = reactionRef.current === "lose";
          const isWin = reactionRef.current === "win";
          const armLerp = dt * (isWin ? 18 : isLose ? 9 : 6.5);
          const batsuPulse = isLose ? Math.sin(t * 10) * 0.045 : 0;
          // Crisp clapping cadence (~2.5 claps/sec): 0 = palms meet dead-center, 1 = hands open ~14cm apart
          const clapOpen = isWin ? Math.pow(Math.abs(Math.sin(t * 8.0)), 1.6) : 0;

          if (lUpper) {
            const tx = isWin ? 0.24 : isLose ? 0.05 : 0.08;
            const ty = isWin ? -1.03 + clapOpen * 0.14 : isLose ? -0.96 - batsuPulse : 0;
            const tz = isWin ? 0.86 : isLose ? 0.84 : 1.24;
            lUpper.rotation.x = THREE.MathUtils.lerp(lUpper.rotation.x, tx, armLerp);
            lUpper.rotation.y = THREE.MathUtils.lerp(lUpper.rotation.y, ty, armLerp);
            lUpper.rotation.z = THREE.MathUtils.lerp(lUpper.rotation.z, tz, armLerp);
          }
          if (rUpper) {
            const tx = isWin ? 0.25 : isLose ? 0.24 : 0.08;
            const ty = isWin ? 1.03 - clapOpen * 0.14 : isLose ? 1.28 + batsuPulse : 0;
            const tz = isWin ? -0.86 : isLose ? -0.84 : -1.24;
            rUpper.rotation.x = THREE.MathUtils.lerp(rUpper.rotation.x, tx, armLerp);
            rUpper.rotation.y = THREE.MathUtils.lerp(rUpper.rotation.y, ty, armLerp);
            rUpper.rotation.z = THREE.MathUtils.lerp(rUpper.rotation.z, tz, armLerp);
          }
          if (lLower) {
            const ty = isWin ? -1.58 + clapOpen * 0.36 : isLose ? -1.66 : 0;
            const tz = isWin ? -0.4 : isLose ? -0.72 : 0.08;
            lLower.rotation.x = THREE.MathUtils.lerp(lLower.rotation.x, 0, armLerp);
            lLower.rotation.y = THREE.MathUtils.lerp(lLower.rotation.y, ty, armLerp);
            lLower.rotation.z = THREE.MathUtils.lerp(lLower.rotation.z, tz, armLerp);
          }
          if (rLower) {
            const ty = isWin ? 1.58 - clapOpen * 0.36 : isLose ? 1.56 : 0;
            const tz = isWin ? 0.4 : isLose ? 0.72 : -0.08;
            rLower.rotation.x = THREE.MathUtils.lerp(rLower.rotation.x, 0, armLerp);
            rLower.rotation.y = THREE.MathUtils.lerp(rLower.rotation.y, ty, armLerp);
            rLower.rotation.z = THREE.MathUtils.lerp(rLower.rotation.z, tz, armLerp);
          }
          if (lHand) {
            lHand.rotation.x = THREE.MathUtils.lerp(lHand.rotation.x, isWin ? 0.55 : 0, armLerp);
            lHand.rotation.y = THREE.MathUtils.lerp(lHand.rotation.y, isWin ? -0.22 : 0, armLerp);
            lHand.rotation.z = THREE.MathUtils.lerp(lHand.rotation.z, isWin ? -0.18 : 0, armLerp);
          }
          if (rHand) {
            rHand.rotation.x = THREE.MathUtils.lerp(rHand.rotation.x, isWin ? 0.55 : 0, armLerp);
            rHand.rotation.y = THREE.MathUtils.lerp(rHand.rotation.y, isWin ? 0.22 : 0, armLerp);
            rHand.rotation.z = THREE.MathUtils.lerp(rHand.rotation.z, isWin ? 0.18 : 0, armLerp);
          }

          // Flush world matrices AFTER bone updates and BEFORE SpringBone simulation!
          charGroup.updateMatrixWorld(true);
          vrm.update(dt);
          if (!compact) {
            updateVrmShoulderBowPhysics(vrmPainterRef.current, dt, yawVel, t);
            updateVrmHairBouncePhysics(vrmPainterRef.current, dt, yawVel, t);
            updateVrmBrowDepthForView(vrmPainterRef.current, camera);
          }

          // Apply eye-only joyful smile morph AFTER vrm.update(dt) so expressionManager doesn't overwrite it!
          if (
            !compact &&
            !hideFeaturesRef.current &&
            featuresEyesRef.current &&
            !CUSTOM_LID_EYES.has(featuresEyesRef.current)
          ) {
            if (winSmileWeight > 0.005) {
              setVrmEyeOnlyMorph(vrm, "FCL_EYE_JOY", winSmileWeight);
            }
          }
        } catch {
          // ignore per-frame VRM update errors
        }
      } else {
        headGroup.rotation.y = THREE.MathUtils.lerp(
          headGroup.rotation.y,
          THREE.MathUtils.clamp(pointerNormX * 0.16, -0.2, 0.2) + reactYaw,
          dt * 5
        );
        headGroup.rotation.x = THREE.MathUtils.lerp(
          headGroup.rotation.x,
          THREE.MathUtils.clamp(-pointerNormY * 0.09, -0.12, 0.12) + reactPitch,
          dt * 5
        );
      }

      if (ringPulseRef.current.active > 0) {
        ringPulseRef.current.active = Math.max(0, ringPulseRef.current.active - dt * 2.4);
        const p = 1 - ringPulseRef.current.active;
        const scale = 1 + p * 0.72;
        pulseRing.scale.set(scale, scale, 1);
        pulseMat.opacity = (1 - p) * 0.68;
        const bounce = 1 + Math.sin(p * Math.PI) * 0.05;
        if (!activeVrmRef.current) {
          headGroup.scale.set(bounce, bounce, bounce);
        }
      } else {
        pulseMat.opacity = 0;
        headGroup.scale.set(1, 1, 1);
      }

      for (let i = 0; i < petalCount; i++) {
        const pd = petalData[i];
        pd.y -= pd.speedY * dt;
        pd.x += (pd.speedX + Math.sin(t * 0.8 + pd.phase) * 0.16) * dt;
        if (pd.y < -3.6) {
          pd.y = 4.2;
          pd.x = (Math.random() - 0.5) * (compact ? 6 : 11);
        }
        dummy.position.set(pd.x, pd.y, pd.z);
        dummy.rotation.set(
          t * pd.rotSpeed + pd.phase,
          t * 0.7 + pd.phase,
          Math.sin(t + pd.phase)
        );
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        petals.setMatrixAt(i, dummy.matrix);
      }
      petals.instanceMatrix.needsUpdate = true;

      if (burstProgressRef.current > 0) {
        burstProgressRef.current = Math.max(0, burstProgressRef.current - dt * 0.55);
        const elapsed = 1 - burstProgressRef.current;
        burstMat.opacity = Math.sin(burstProgressRef.current * Math.PI) * 0.95;
        for (let i = 0; i < burstCount; i++) {
          const v = burstVel[i];
          dummy.position.set(
            v.x * elapsed * 1.4,
            v.y * elapsed * 1.3 - 1.8 * elapsed * elapsed,
            v.z * elapsed * 1.2
          );
          dummy.rotation.set(elapsed * 6, elapsed * 4, 0);
          dummy.scale.setScalar(Math.max(0.01, 1 - elapsed * 0.8));
          dummy.updateMatrix();
          burstMesh.setMatrixAt(i, dummy.matrix);
        }
        burstMesh.instanceMatrix.needsUpdate = true;
      } else {
        burstMat.opacity = 0;
      }

      renderer.render(scene, camera);

      // Project 3D character head into exact 2D screen pixels so the thought bubble ALWAYS hugs the head on ANY monitor size!
      const bubbleEl = thoughtElRef.current;
      if (bubbleEl && !compact) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        const isLeftSide =
          phaseRef.current === "rebuild" || phaseRef.current === "result";
        const headBone = activeVrmRef.current?.humanoid?.getNormalizedBoneNode("head");
        if (headBone) {
          headBone.getWorldPosition(headAnchorVec);
        } else {
          headAnchorVec.set(0, 0.25, 0);
        }
        // Anchor neatly beside the upper-right (or upper-left in rebuild/result) of the character's head
        headAnchorVec.x += isLeftSide ? -0.48 : 0.48;
        headAnchorVec.y += 0.56;
        headAnchorVec.project(camera);

        const screenX = (headAnchorVec.x * 0.5 + 0.5) * w;
        const screenY = (-headAnchorVec.y * 0.5 + 0.5) * h;
        const bw = bubbleEl.offsetWidth || 225;
        const bh = bubbleEl.offsetHeight || 64;

        const rawX = isLeftSide ? screenX - bw : screenX;
        const rawY = screenY - bh * 0.65;
        const clampedX = Math.max(16, Math.min(w - bw - 16, rawX));
        const clampedY = Math.max(76, Math.min(h - bh - 56, rawY));

        bubbleEl.style.transform = `translate3d(${Math.round(clampedX)}px, ${Math.round(clampedY)}px, 0)`;
        bubbleEl.style.opacity = "1";
      }

      // Project active facial part (brows / eyes / nose / mouth) using EXACT 3D bounding box corners
      // measured directly on rawHeadBone (the exact bone the Face SkinnedMesh is bound to!)
      const focusEl = partFocusElRef.current;
      const curPart = activePartRef.current;
      if (focusEl && curPart && !compact) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        const rawHead =
          activeVrmRef.current?.humanoid?.getRawBoneNode("head") ||
          activeVrmRef.current?.humanoid?.getNormalizedBoneNode("head");
        const bounds = vrmPainterRef.current?.partLocalBounds?.[curPart];

        if (rawHead && bounds) {
          const { center, halfW, halfH } = bounds;
          let minSx = Infinity;
          let maxSx = -Infinity;
          let minSy = Infinity;
          let maxSy = -Infinity;

          // Project the 4 extreme points (left, right, top, bottom) of this part's 3D box
          const offsets: [number, number][] = [
            [-halfW, 0],
            [halfW, 0],
            [0, -halfH],
            [0, halfH],
          ];
          for (const [ox, oy] of offsets) {
            partFocusVec.set(center.x + ox, center.y + oy, center.z);
            rawHead.localToWorld(partFocusVec);
            partFocusVec.project(camera);
            const sx = (partFocusVec.x * 0.5 + 0.5) * w;
            const sy = (-partFocusVec.y * 0.5 + 0.5) * h;
            if (sx < minSx) minSx = sx;
            if (sx > maxSx) maxSx = sx;
            if (sy < minSy) minSy = sy;
            if (sy > maxSy) maxSy = sy;
          }

          const cx = (minSx + maxSx) * 0.5;
          const cy = (minSy + maxSy) * 0.5;
          const rw = Math.max(28, Math.round(maxSx - minSx));
          const rh = Math.max(22, Math.round(maxSy - minSy));

          focusEl.style.width = `${rw}px`;
          focusEl.style.height = `${rh}px`;
          focusEl.style.transform = `translate3d(${Math.round(cx - rw / 2)}px, ${Math.round(cy - rh / 2)}px, 0)`;
          focusEl.style.opacity = "1";
        } else {
          focusEl.style.opacity = "0";
        }
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      if (activeVrmRef.current) {
        if (isPrebuiltVrm(activeVrmRef.current)) {
          activeVrmRef.current.scene.parent?.remove(activeVrmRef.current.scene);
        } else {
          disposeVrmFacePainter(vrmPainterRef.current);
          VRMUtils.deepDispose(activeVrmRef.current.scene);
        }
        vrmPainterRef.current = null;
        activeVrmRef.current = null;
      }
      gradientMap.dispose();
      hinokiTex.dispose();
      kimonoTex.dispose();
      hairTex.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compact]);

  // Load Custom VRM (VTuber) or GLB model if configured or present in /models/
  useEffect(() => {
    let cancelled = false;

    const hasPrebuilt =
      !compact &&
      Boolean(character.modelUrl) &&
      Boolean(getPrebuiltVrm(character.modelUrl || ""));
    const needsReload =
      !hasPrebuilt &&
      Boolean(character.modelUrl) &&
      character.modelUrl !== loadedModelUrlRef.current;
    if (needsReload) {
      setLoadingModel(true);
      onLoadingChangeRef.current?.(true);
    }

    const loadExternalIfAvailable = async () => {
      const modelUrl = await resolveCharacterModelUrl(character);
      if (cancelled) return;

      // Skip reloading the exact same VRM file if already mounted (only re-tint/repaint!)
      if (modelUrl && modelUrl === loadedModelUrlRef.current && activeVrmRef.current) {
        if (vrmPainterRef.current) {
          await paintFeaturesOntoVrm(vrmPainterRef.current, features, hideFeatures);
        }
        if (cancelled) return;
        setLoadingModel(false);
        onLoadingChangeRef.current?.(false);
        requestAnimationFrame(() => {
          if (!cancelled) onCharacterReadyRef.current?.(character.name);
        });
        return;
      }

      const customGroup = customModelGroupRef.current;
      const procGroup = proceduralGroupRef.current;
      const customOverlay = customFaceOverlayRef.current;
      if (!customGroup || !procGroup || !customOverlay) return;

      // Detach or dispose previous VRM/GLB cleanly (NEVER dispose prebuilt cached VRMs!)
      if (activeVrmRef.current) {
        if (isPrebuiltVrm(activeVrmRef.current)) {
          customGroup.remove(activeVrmRef.current.scene);
        } else {
          disposeVrmFacePainter(vrmPainterRef.current);
          VRMUtils.deepDispose(activeVrmRef.current.scene);
          disposeGroup(customGroup);
        }
        vrmPainterRef.current = null;
        activeVrmRef.current = null;
      } else {
        disposeGroup(customGroup);
      }
      loadedModelUrlRef.current = null;

      if (!modelUrl) {
        customGroup.visible = false;
        customOverlay.visible = false;
        procGroup.visible = true;
        setLoadingModel(false);
        onLoadingChangeRef.current?.(false);
        return;
      }

      // INSTANT 0ms HOT-SWAP from BootLoader's prebuilt live VRM cache (zero parsing, zero loading spinner!)
      const prebuilt = !compact ? getPrebuiltVrm(modelUrl) : null;
      if (prebuilt) {
        const { vrm, painter } = prebuilt;
        activeVrmRef.current = vrm;
        vrmPainterRef.current = painter;
        customGroup.add(vrm.scene);

        tintVrmHairAndOutfit(vrm, character.hairColor, character.outfitColor);
        customOverlay.visible = false;
        if (painter) {
          setVrmSpeakingLips(painter, false);
          setVrmGoldEarringsVisible(painter, character.hairStyle === "linh_updo");
          await paintFeaturesOntoVrm(painter, features, hideFeatures);
        }
        if (cancelled) return;

        procGroup.visible = false;
        customGroup.visible = true;
        loadedModelUrlRef.current = modelUrl;
        setHasCustomModel(true);
        setLoadingModel(false);
        onLoadingChangeRef.current?.(false);
        requestAnimationFrame(() => {
          if (!cancelled) onCharacterReadyRef.current?.(character.name);
        });
        return;
      }

      setLoadingModel(true);
      const gltfLoader = new GLTFLoader();
      gltfLoader.register((parser) => new VRMLoaderPlugin(parser));

      const onGltfLoaded = (gltf: { userData?: { vrm?: VRM }; scene: THREE.Group }) => {
          if (cancelled) return;
          try {
            const vrm = gltf.userData?.vrm as VRM | undefined;

            if (vrm) {
              VRMUtils.rotateVRM0(vrm);

              // Prepare Direct UV Face Painting right onto the VRM model's real 3D Face_00_SKIN & EyeWhite
              const painter = prepareVrmFacePainter(vrm);
              vrmPainterRef.current = painter;

              // Relax arms from T-pose into a natural poised VTuber standing posture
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

              // Auto-frame VTuber bust (head + shoulders) nicely above the Hinoki pedestal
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

              activeVrmRef.current = vrm;
              customGroup.add(vrm.scene);

              // Remove chest SpringBones & reset hair SpringBones AFTER positioning so hair never flies up!
              vrm.scene.updateMatrixWorld(true);
              stabilizeVrmSpringBones(vrm);
              tintVrmHairAndOutfit(vrm, character.hairColor, character.outfitColor);

              // ZERO floating mask mesh on VRM! Paint directly onto the VRM's real 3D face UV!
              customOverlay.visible = false;
              if (painter) {
                setVrmGoldEarringsVisible(painter, character.hairStyle === "linh_updo");
                paintFeaturesOntoVrm(painter, features, hideFeatures);
              }
            } else {
              // Standard GLB (Hunyuan3D / TRELLIS / Meshy / Tripo)
              const root = gltf.scene;
              const box = new THREE.Box3().setFromObject(root);
              const size = box.getSize(new THREE.Vector3());
              const center = box.getCenter(new THREE.Vector3());
              const maxDim = Math.max(size.x, size.y, size.z, 0.001);
              const scale = 3.25 / maxDim;
              root.scale.setScalar(scale);
              root.position.set(
                -center.x * scale,
                -center.y * scale - 0.15,
                -center.z * scale
              );
              customGroup.add(root);

              const off = character.faceOverlayOffset || { y: 0.22, z: 0.14, scale: 0.88 };
              customOverlay.position.set(0, off.y, off.z);
              customOverlay.scale.setScalar(off.scale);
              customOverlay.visible = true;
            }

            procGroup.visible = false;
            customGroup.visible = true;
            loadedModelUrlRef.current = modelUrl;
            setHasCustomModel(true);
            requestAnimationFrame(() => {
              if (!cancelled) onCharacterReadyRef.current?.(character.name);
            });
          } catch (err) {
            console.error("Failed to initialize VRM/GLB model:", err);
            customGroup.visible = false;
            customOverlay.visible = false;
            procGroup.visible = true;
            setHasCustomModel(false);
          } finally {
            setLoadingModel(false);
          }
      };

      const onGltfError = () => {
        if (cancelled) return;
        customGroup.visible = false;
        customOverlay.visible = false;
        procGroup.visible = true;
        setLoadingModel(false);
      };

      // Parse directly from RAM/Cache Storage ArrayBuffer when preloaded by BootLoaderScreen (0ms network!)
      const cachedBuf = getCachedModelBuffer(modelUrl);
      if (cachedBuf) {
        gltfLoader.parse(cachedBuf.slice(0), "", onGltfLoaded, onGltfError);
      } else {
        gltfLoader.load(modelUrl, onGltfLoaded, undefined, onGltfError);
      }
    };

    loadExternalIfAvailable();
    return () => {
      cancelled = true;
    };
  }, [character.name, character.modelUrl]);

  // Live update custom overlay calibration offset without reloading the VRM/GLB
  useEffect(() => {
    if (!customFaceOverlayRef.current) return;
    const off = character.faceOverlayOffset || { y: 0.22, z: 0.14, scale: 0.88 };
    customFaceOverlayRef.current.position.set(0, off.y, off.z);
    customFaceOverlayRef.current.scale.setScalar(off.scale);
  }, [
    character.faceOverlayOffset?.y,
    character.faceOverlayOffset?.z,
    character.faceOverlayOffset?.scale,
  ]);

  // Sync live hair/outfit tint on active VRM + procedural fallback
  useEffect(() => {
    if (activeVrmRef.current) {
      tintVrmHairAndOutfit(
        activeVrmRef.current,
        character.hairColor,
        character.outfitColor
      );
      setVrmGoldEarringsVisible(
        vrmPainterRef.current,
        character.hairStyle === "linh_updo"
      );
    }
    if (headMatRef.current) headMatRef.current.color.set(character.skin.face);
    if (earMatRef.current) earMatRef.current.color.set(character.skin.face);
    if (neckMatRef.current) neckMatRef.current.color.set(character.skin.shadow);
    if (hairContainerRef.current && gradientMapRef.current) {
      disposeGroup(hairContainerRef.current);
      hairContainerRef.current.add(
        buildAnime3DHair(
          character.hairStyle,
          character.hairColor,
          gradientMapRef.current,
          texturesRef.current?.hair || null
        )
      );
    }
    if (outfitContainerRef.current && gradientMapRef.current) {
      disposeGroup(outfitContainerRef.current);
      outfitContainerRef.current.add(
        buildAnime3DOutfit(
          character.outfitStyle,
          character.outfitColor,
          gradientMapRef.current,
          texturesRef.current?.kimono || null
        )
      );
    }
  }, [
    character.skin.face,
    character.skin.shadow,
    character.hairStyle,
    character.hairColor,
    character.outfitStyle,
    character.outfitColor,
  ]);

  // Sync 4 facial features: paint DIRECTLY onto VRM UV textures when VRM is active
  useEffect(() => {
    let cancelled = false;
    if (vrmPainterRef.current) {
      paintFeaturesOntoVrm(vrmPainterRef.current, features, hideFeatures);
    }
    renderFaceTextureCanvas(character.skin, features, hideFeatures, false).then(
      (canvas) => {
        if (cancelled || !faceShellMatRef.current) return;
        const prevMap = faceShellMatRef.current.map;
        const nextMap = createThreeCanvasTexture(canvas);
        faceShellMatRef.current.map = nextMap;
        faceShellMatRef.current.needsUpdate = true;
        if (prevMap) prevMap.dispose();
      }
    );
    return () => {
      cancelled = true;
    };
  }, [
    character.skin,
    features.brows,
    features.eyes,
    features.nose,
    features.mouth,
    hideFeatures,
    hasCustomModel,
  ]);

  return (
    <div
      ref={mountRef}
      className={`relative w-full h-full cursor-grab active:cursor-grabbing select-none touch-none ${className}`}
      aria-label={`Nhân vật 3D ${character.name}`}
    >
      {!compact && activePart && !loadingModel && (
        <div
          ref={partFocusElRef}
          style={{
            opacity: 0,
            willChange: "transform",
            borderColor: PART_META[activePart].accentColor,
            boxShadow: `0 0 18px ${PART_META[activePart].accentColor}80, inset 0 0 12px ${PART_META[activePart].accentColor}30`,
          }}
          className="absolute top-0 left-0 z-20 pointer-events-none rounded-full border-2 transition-[opacity,border-color,box-shadow] duration-200"
        >
          <span
            style={{
              backgroundColor: PART_META[activePart].accentColor,
            }}
            className={`absolute px-2 py-0.5 rounded-full text-[10px] font-bold text-atelier-950 shadow-md whitespace-nowrap ${
              phase === "rebuild"
                ? "bottom-full mb-1 left-1/2 -translate-x-1/2"
                : "left-full ml-1.5 top-1/2 -translate-y-1/2"
            }`}
          >
            {PART_META[activePart].kanji} {PART_META[activePart].label}
          </span>
        </div>
      )}

      {!compact && thoughtBubble && !loadingModel && (
        <div
          ref={thoughtElRef}
          style={{ opacity: 0, willChange: "transform" }}
          className="hidden sm:block [@media(max-height:415px)]:hidden absolute top-0 left-0 z-20 pointer-events-none max-w-[245px] [@media(max-height:520px)]:max-w-[185px] transition-opacity duration-200"
        >
          <div className="animate-thought">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onReplaySpeech?.();
              }}
              title="Bấm để nghe nhân vật nói lại"
              className={`pointer-events-auto cursor-pointer text-left relative rounded-[22px] px-4 py-2.5 text-xs font-semibold leading-snug shadow-xl border-2 transition-all hover:scale-[1.02] active:scale-[0.98] ${
                thoughtBubble.tone === "win"
                  ? "bg-washi-50/95 text-matsu-600 border-matsu-600/35"
                  : thoughtBubble.tone === "lose"
                    ? "bg-washi-50/95 text-shu-600 border-shu-500/40"
                    : thoughtBubble.tone === "warn"
                      ? "bg-washi-50/95 text-shu-600 border-kintsugi-500/60"
                      : "bg-washi-50/95 text-sumi-900 border-sumi-900/15"
              }`}
            >
              {isSpeaking ? (
                <span
                  aria-label="Đang nói"
                  className="inline-flex items-end gap-[2px] h-2.5 mr-2 align-middle"
                >
                  <span className="w-[2.5px] h-1.5 rounded-full bg-shu-500 animate-pulse" />
                  <span className="w-[2.5px] h-2.5 rounded-full bg-shu-500 animate-bounce" />
                  <span className="w-[2.5px] h-2 rounded-full bg-kintsugi-500 animate-pulse" />
                </span>
              ) : (
                <span
                  className={`inline-block w-2 h-2 rounded-full mr-2 align-middle ${
                    thoughtBubble.tone === "win"
                      ? "bg-matsu-600"
                      : thoughtBubble.tone === "lose"
                        ? "bg-shu-500"
                        : thoughtBubble.tone === "warn"
                          ? "bg-kintsugi-500"
                          : "bg-shu-500/80"
                  }`}
                />
              )}
              <span>{thoughtBubble.text}</span>
            </button>
            <div
              className={`mt-1.5 flex items-center gap-1.5 px-4 ${
                phase === "rebuild" || phase === "result"
                  ? "justify-end"
                  : "justify-start"
              }`}
            >
              {phase === "rebuild" || phase === "result" ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-washi-50/85 border border-sumi-900/15 shadow" />
                  <span className="w-3 h-3 rounded-full bg-washi-50/95 border border-sumi-900/15 shadow" />
                </>
              ) : (
                <>
                  <span className="w-3 h-3 rounded-full bg-washi-50/95 border border-sumi-900/15 shadow" />
                  <span className="w-2 h-2 rounded-full bg-washi-50/85 border border-sumi-900/15 shadow" />
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {loadingModel && (
        <div
          className={`absolute top-[46%] -translate-x-1/2 -translate-y-1/2 z-20 px-4 py-2 rounded-lg urushi-panel text-xs font-semibold text-kintsugi-400 pointer-events-none flex items-center gap-2 transition-all duration-300 ${
            compact
              ? "left-1/2"
              : phase === "start"
                ? "left-1/2 lg:left-[60%]"
                : phase === "rebuild"
                  ? "left-1/2 lg:left-[34%]"
                  : "left-1/2"
          }`}
        >
          <span className="w-3.5 h-3.5 rounded-full border-2 border-kintsugi-400/30 border-t-kintsugi-400 animate-spin" />
          <span>Đang nạp mô hình 3D VTuber...</span>
        </div>
      )}
    </div>
  );
}

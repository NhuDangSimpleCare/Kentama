import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRM, VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { CharacterData } from "@/lib/gameTypes";
import {
  VrmFacePaintContext,
  disposeVrmFacePainter,
  paintFeaturesOntoVrm,
  prepareVrmFacePainter,
  stabilizeVrmSpringBones,
  tintVrmHairAndOutfit,
} from "@/lib/vrmFacePainter";

const thumbCache = new Map<string, string>();
let queuePromise: Promise<void> = Promise.resolve();

// Shared single offscreen WebGLRenderer so generating 10 real 3D VRM avatars uses only 1 WebGL context
let offscreenRenderer: THREE.WebGLRenderer | null = null;
let offscreenScene: THREE.Scene | null = null;
let offscreenCamera: THREE.PerspectiveCamera | null = null;

function ensureOffscreenRig() {
  if (offscreenRenderer && offscreenScene && offscreenCamera) {
    return {
      renderer: offscreenRenderer,
      scene: offscreenScene,
      camera: offscreenCamera,
    };
  }
  const size = 256;
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(size, size);
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#182330");

  const ambient = new THREE.AmbientLight(0xfff1e2, 0.72);
  scene.add(ambient);
  const key = new THREE.DirectionalLight(0xffebd6, 1.0);
  key.position.set(2.2, 3.0, 4.2);
  scene.add(key);

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(0, 0.08, 3.15);
  camera.lookAt(0, 0.02, 0);

  offscreenRenderer = renderer;
  offscreenScene = scene;
  offscreenCamera = camera;
  return { renderer, scene, camera };
}

export function getThumbCacheKey(ch: CharacterData): string {
  return [
    ch.modelUrl || "none",
    ch.hairColor,
    ch.outfitColor,
    ch.target.brows,
    ch.target.eyes,
    ch.target.nose,
    ch.target.mouth,
  ].join("|");
}

export function getCachedVrmThumbnail(ch: CharacterData): string | null {
  return thumbCache.get(getThumbCacheKey(ch)) || null;
}

/**
 * Renders a REAL 3D snapshot directly from the character's VRM model with their exact
 * hair/outfit tint and 4 UV-painted facial features, serialized via a lightweight queue.
 */
export function renderRealVrmThumbnail(ch: CharacterData): Promise<string | null> {
  const key = getThumbCacheKey(ch);
  const existing = thumbCache.get(key);
  if (existing) return Promise.resolve(existing);
  if (!ch.modelUrl) return Promise.resolve(null);

  return new Promise((resolve) => {
    queuePromise = queuePromise.then(async () => {
      const recheck = thumbCache.get(key);
      if (recheck) {
        resolve(recheck);
        return;
      }

      try {
        const { renderer, scene, camera } = ensureOffscreenRig();
        const loader = new GLTFLoader();
        loader.register((parser) => new VRMLoaderPlugin(parser));

        const gltf = await loader.loadAsync(ch.modelUrl!);
        const vrm = gltf.userData?.vrm as VRM | undefined;

        if (!vrm) {
          resolve(null);
          return;
        }

        VRMUtils.rotateVRM0(vrm);
        const painter: VrmFacePaintContext | null = prepareVrmFacePainter(vrm);

        // Relax arms down cleanly
        const lUpper = vrm.humanoid?.getNormalizedBoneNode("leftUpperArm");
        const rUpper = vrm.humanoid?.getNormalizedBoneNode("rightUpperArm");
        if (lUpper) lUpper.rotation.z = 1.24;
        if (rUpper) rUpper.rotation.z = -1.24;

        // Frame head & upper shoulders tightly in the 256x256 avatar square
        const headBone = vrm.humanoid?.getNormalizedBoneNode("head");
        const box = new THREE.Box3().setFromObject(vrm.scene);
        const size = box.getSize(new THREE.Vector3());
        const fullHeight = Math.max(0.5, size.y);
        const scale = (3.4 / fullHeight) * 2.15;
        vrm.scene.scale.setScalar(scale);
        vrm.scene.updateMatrixWorld(true);

        const headWorld = new THREE.Vector3(0, fullHeight * 0.86 * scale, 0);
        if (headBone) headBone.getWorldPosition(headWorld);
        vrm.scene.position.set(-headWorld.x, -0.05 - headWorld.y, -headWorld.z);

        scene.add(vrm.scene);
        vrm.scene.updateMatrixWorld(true);
        stabilizeVrmSpringBones(vrm);
        tintVrmHairAndOutfit(vrm, ch.hairColor, ch.outfitColor);

        if (painter) {
          await paintFeaturesOntoVrm(painter, ch.target, false);
        }

        vrm.update(0.016);
        renderer.render(scene, camera);

        const dataUrl = renderer.domElement.toDataURL("image/webp", 0.9);
        thumbCache.set(key, dataUrl);

        scene.remove(vrm.scene);
        disposeVrmFacePainter(painter);
        VRMUtils.deepDispose(vrm.scene);

        resolve(dataUrl);
      } catch {
        resolve(null);
      }
    });
  });
}

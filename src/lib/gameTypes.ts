export type PartKey = "brows" | "eyes" | "nose" | "mouth";

export interface FacePart {
  id: string;
  label: string;
  svg: string;
}

export interface SkinTone {
  face: string;
  shadow: string;
  cheek: string;
}

export interface CharacterTarget {
  brows: string;
  eyes: string;
  nose: string;
  mouth: string;
}

export interface FaceOverlayOffset {
  y: number;
  z: number;
  scale: number;
}

export interface CharacterData {
  name: string;
  desc: string;
  skin: SkinTone;
  hairColor: string;
  outfitColor: string;
  hairStyle: string;
  outfitStyle: string;
  hairBackSVG?: string;
  hairFrontSVG?: string;
  outfitSVG?: string;
  /** Optional custom 3D model URL (.vrm VTuber or .glb) */
  modelUrl?: string;
  /** Fine-tuning offset for the 4 facial features overlay on custom .vrm/.glb models */
  faceOverlayOffset?: FaceOverlayOffset;
  target: CharacterTarget;
}

export type GameModeId = "apprentice" | "artisan" | "master";

export interface GameModeConfig {
  id: GameModeId;
  name: string;
  kanji: string;
  subtitle: string;
  memorizeSec: number;
  rebuildSec: number;
  poolSize: number;
  scoreMultiplier: number;
}

export const GAME_MODES: Record<GameModeId, GameModeConfig> = {
  apprentice: {
    id: "apprentice",
    name: "Tập Sự",
    kanji: "初",
    subtitle: "12s ghi nhớ · 25s lắp · 4 lựa chọn",
    memorizeSec: 12,
    rebuildSec: 25,
    poolSize: 4,
    scoreMultiplier: 1,
  },
  artisan: {
    id: "artisan",
    name: "Nghệ Nhân",
    kanji: "匠",
    subtitle: "10s ghi nhớ · 20s lắp · 6 lựa chọn",
    memorizeSec: 10,
    rebuildSec: 20,
    poolSize: 6,
    scoreMultiplier: 1.5,
  },
  master: {
    id: "master",
    name: "Bậc Thầy",
    kanji: "極",
    subtitle: "6s ghi nhớ · 15s lắp · 8 lựa chọn",
    memorizeSec: 6,
    rebuildSec: 15,
    poolSize: 8,
    scoreMultiplier: 2.2,
  },
};

export type GamePhase =
  | "start"
  | "memorize"
  | "transition"
  | "rebuild"
  | "result"
  | "summary";

export type SelectedPartsMap = Record<PartKey, FacePart | null>;
export type TargetPartsMap = Record<PartKey, FacePart>;

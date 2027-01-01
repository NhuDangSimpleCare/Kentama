"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Volume2,
  VolumeX,
  SlidersHorizontal,
  Trophy,
  Flame,
  RotateCcw,
  ChevronRight,
  Home,
  Check,
  X,
  Sparkles,
  Smartphone,
} from "lucide-react";
import {
  CharacterData,
  FacePart,
  GAME_MODES,
  GameModeId,
  GamePhase,
  PartKey,
  SelectedPartsMap,
  TargetPartsMap,
} from "@/lib/gameTypes";
import { DEFAULT_CHARACTERS } from "@/data/characters";
import { PARTS, PART_KEYS, PART_META, findPart } from "@/data/parts";
import { audioEngine } from "@/lib/audio";
import {
  inferCharacterVoiceProfile,
  speechEngine,
} from "@/lib/vietnameseSpeech";
import {
  BootProgress,
  isBootPreloadComplete,
  preloadAllGameAssets,
} from "@/lib/vrmAssetCache";
import BootLoaderScreen from "@/components/BootLoaderScreen";
import KokeshiStage3D from "@/components/KokeshiStage3D";
import PartBuilderTray from "@/components/PartBuilderTray";
import AdminStudioModal from "@/components/AdminStudioModal";

const CHAR_STORAGE_KEY = "kao_studio_chars_v10_vrm";
const PIN_STORAGE_KEY = "kao_studio_pin_v1";
const HIGH_SCORE_KEY = "kao_studio_highscore_v1";
const BEST_POINTS_KEY = "kao_studio_bestpoints_v1";

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickPoolWithTarget(
  allItems: FacePart[],
  targetItem: FacePart,
  poolSize: number
): FacePart[] {
  const others = shuffle(allItems.filter((p) => p.id !== targetItem.id)).slice(
    0,
    Math.max(1, poolSize - 1)
  );
  return shuffle([targetItem, ...others]);
}

function getArtisanRank(correct: number, total: number): {
  grade: string;
  title: string;
} {
  const ratio = total > 0 ? correct / total : 0;
  if (ratio >= 0.95) return { grade: "S", title: "Quốc Bảo Nghệ Nhân" };
  if (ratio >= 0.75) return { grade: "A", title: "Bậc Thầy Diện Mạo" };
  if (ratio >= 0.5) return { grade: "B", title: "Thợ Lành Nghề" };
  return { grade: "C", title: "Tập Sự Xưởng Kyoto" };
}

export default function FaceGameApp() {
  const [characters, setCharacters] = useState<CharacterData[]>(DEFAULT_CHARACTERS);
  const [adminPin, setAdminPin] = useState("1234");
  const [highScore, setHighScore] = useState(0);
  const [bestPoints, setBestPoints] = useState(0);

  // Boot asset preloader state (caches all 4 VRM models upfront into RAM & Cache Storage)
  const [bootReady, setBootReady] = useState<boolean>(() => isBootPreloadComplete());
  const [bootProgress, setBootProgress] = useState<BootProgress>({
    percent: isBootPreloadComplete() ? 100 : 4,
    loadedBytes: 0,
    totalBytes: 0,
    statusText: "Đang khởi động xưởng 3D Kyoto...",
    done: isBootPreloadComplete(),
  });

  // Showcase character index on start screen
  const [showcaseIdx, setShowcaseIdx] = useState(0);

  // Core game state
  const [modeId, setModeId] = useState<GameModeId>("artisan");
  const [phase, setPhase] = useState<GamePhase>("start");
  const [level, setLevel] = useState(1);
  const [correctCount, setCorrectCount] = useState(0);
  const [points, setPoints] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);

  const [targetParts, setTargetParts] = useState<TargetPartsMap | null>(null);
  const [userParts, setUserParts] = useState<SelectedPartsMap>({
    brows: null,
    eyes: null,
    nose: null,
    mouth: null,
  });
  const [pools, setPools] = useState<Record<PartKey, FacePart[]>>({
    brows: [],
    eyes: [],
    nose: [],
    mouth: [],
  });

  // Timer state
  const [remainSec, setRemainSec] = useState(10);
  const [progressPct, setProgressPct] = useState(100);
  const [isUrgent, setIsUrgent] = useState(false);

  // Peek feature
  const [peeksLeft, setPeeksLeft] = useState(1);
  const [isPeeking, setIsPeeking] = useState(false);
  const [usedPeekThisLevel, setUsedPeekThisLevel] = useState(false);

  // Result state
  const [lastResult, setLastResult] = useState<{
    allCorrect: boolean;
    isTimeout: boolean;
    earnedPoints: number;
    partMatch: Record<PartKey, boolean>;
  } | null>(null);
  const [autoNextSec, setAutoNextSec] = useState(15);

  // 3D Stage FX triggers
  const [pulseKey, setPulseKey] = useState(0);
  const [reaction, setReaction] = useState<"win" | "lose" | null>(null);
  const [isModelLoading, setIsModelLoading] = useState(false);
  const pendingMemorizeCharRef = useRef<string | null>(null);

  // UI controls
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [adminOpen, setAdminOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [focusedPart, setFocusedPart] = useState<PartKey | null>(null);

  // Timers refs
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoNextRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const peekTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTickRef = useRef<number>(-1);
  const remainMsRef = useRef<number>(0);

  // Keep latest values accessible inside interval callbacks
  const userPartsRef = useRef(userParts);
  const targetPartsRef = useRef(targetParts);
  const usedPeekRef = useRef(usedPeekThisLevel);
  const comboRef = useRef(combo);
  const correctCountRef = useRef(correctCount);
  const pointsRef = useRef(points);
  const levelRef = useRef(level);
  const charactersRef = useRef(characters);
  const modeIdRef = useRef(modeId);

  userPartsRef.current = userParts;
  targetPartsRef.current = targetParts;
  usedPeekRef.current = usedPeekThisLevel;
  comboRef.current = combo;
  correctCountRef.current = correctCount;
  pointsRef.current = points;
  levelRef.current = level;
  charactersRef.current = characters;
  modeIdRef.current = modeId;

  const mode = GAME_MODES[modeId];

  // Hydrate persisted data from localStorage & preload all VRM 3D models into Cache Storage + RAM
  useEffect(() => {
    let activeChars = DEFAULT_CHARACTERS;
    try {
      const savedChars = JSON.parse(localStorage.getItem(CHAR_STORAGE_KEY) || "null");
      if (Array.isArray(savedChars) && savedChars.length >= 1 && savedChars[0].target) {
        activeChars = savedChars;
        setCharacters(savedChars);
      }
      const savedPin = localStorage.getItem(PIN_STORAGE_KEY);
      if (savedPin) setAdminPin(savedPin);
      const savedHs = Number(localStorage.getItem(HIGH_SCORE_KEY) || 0);
      if (!Number.isNaN(savedHs)) setHighScore(savedHs);
      const savedPts = Number(localStorage.getItem(BEST_POINTS_KEY) || 0);
      if (!Number.isNaN(savedPts)) setBestPoints(savedPts);
    } catch {
      // ignore storage errors
    }

    if (isBootPreloadComplete()) {
      setBootReady(true);
      return;
    }

    let cancelled = false;
    const modelUrls = activeChars
      .map((c) => c.modelUrl || "")
      .filter((u) => Boolean(u));

    preloadAllGameAssets(modelUrls, (prog) => {
      if (!cancelled) setBootProgress(prog);
    }).then(() => {
      if (!cancelled) {
        setTimeout(() => {
          if (!cancelled) setBootReady(true);
        }, 180);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const clearAllTimers = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (autoNextRef.current) {
      clearInterval(autoNextRef.current);
      autoNextRef.current = null;
    }
    if (peekTimeoutRef.current) {
      clearTimeout(peekTimeoutRef.current);
      peekTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearAllTimers();
      audioEngine.stopBgm();
      speechEngine.stop();
    };
  }, [clearAllTimers]);

  const currentChar: CharacterData = useMemo(() => {
    if (phase === "start") {
      return characters[showcaseIdx % characters.length] || DEFAULT_CHARACTERS[0];
    }
    return characters[level - 1] || characters[0] || DEFAULT_CHARACTERS[0];
  }, [characters, level, phase, showcaseIdx]);

  const persistScores = useCallback(
    (nextCorrect: number, nextPoints: number) => {
      if (nextCorrect > highScore) {
        setHighScore(nextCorrect);
        try {
          localStorage.setItem(HIGH_SCORE_KEY, String(nextCorrect));
        } catch {}
      }
      if (nextPoints > bestPoints) {
        setBestPoints(nextPoints);
        try {
          localStorage.setItem(BEST_POINTS_KEY, String(nextPoints));
        } catch {}
      }
    },
    [bestPoints, highScore]
  );

  const startCountdown = useCallback(
    (durationSec: number, urgentMode: boolean, onComplete: () => void) => {
      clearAllTimers();
      const totalMs = durationSec * 1000;
      const startTime = performance.now();
      lastTickRef.current = durationSec;
      remainMsRef.current = totalMs;
      setRemainSec(durationSec);
      setProgressPct(100);
      setIsUrgent(false);

      timerRef.current = setInterval(() => {
        const elapsed = performance.now() - startTime;
        const remainMs = Math.max(0, totalMs - elapsed);
        remainMsRef.current = remainMs;
        const sec = Math.ceil(remainMs / 1000);
        setProgressPct((remainMs / totalMs) * 100);
        setRemainSec(sec);

        if (sec !== lastTickRef.current && sec > 0) {
          lastTickRef.current = sec;
          if (urgentMode && sec <= 5) {
            setIsUrgent(true);
            audioEngine.tick(true);
          } else if (!urgentMode && sec <= 3) {
            audioEngine.tick(false);
          }
        }

        if (remainMs <= 0) {
          clearAllTimers();
          onComplete();
        }
      }, 50);
    },
    [clearAllTimers]
  );

  // Forward declarations via refs for clean cyclic callbacks
  const startMemorizeRef = useRef<(lvl: number) => void>(() => {});
  const goNextLevelRef = useRef<() => void>(() => {});

  const evaluateResult = useCallback(
    (isTimeout: boolean) => {
      clearAllTimers();
      setIsPeeking(false);
      setPhase("result");

      const tgt = targetPartsRef.current;
      const usr = userPartsRef.current;
      if (!tgt) return;

      const partMatch: Record<PartKey, boolean> = {
        brows: Boolean(usr.brows && usr.brows.id === tgt.brows.id),
        eyes: Boolean(usr.eyes && usr.eyes.id === tgt.eyes.id),
        nose: Boolean(usr.nose && usr.nose.id === tgt.nose.id),
        mouth: Boolean(usr.mouth && usr.mouth.id === tgt.mouth.id),
      };

      const allCorrect =
        !isTimeout &&
        partMatch.brows &&
        partMatch.eyes &&
        partMatch.nose &&
        partMatch.mouth;

      if (allCorrect) {
        audioEngine.stamp();
        setTimeout(() => audioEngine.win(), 110);
        setReaction("win");

        const activeMode = GAME_MODES[modeIdRef.current];
        const nextCombo = comboRef.current + 1;
        const timeBonus = Math.round((remainMsRef.current / 1000) * 15);
        const comboBonus = (nextCombo - 1) * 50;
        let earned = Math.round((150 + timeBonus + comboBonus) * activeMode.scoreMultiplier);
        if (usedPeekRef.current) {
          earned = Math.round(earned * 0.8);
        }

        const nextCorrect = correctCountRef.current + 1;
        const nextPoints = pointsRef.current + earned;
        setCombo(nextCombo);
        setMaxCombo((prev) => Math.max(prev, nextCombo));
        setCorrectCount(nextCorrect);
        setPoints(nextPoints);
        persistScores(nextCorrect, nextPoints);

        setLastResult({
          allCorrect: true,
          isTimeout: false,
          earnedPoints: earned,
          partMatch,
        });

        let secLeft = 15;
        setAutoNextSec(secLeft);
        autoNextRef.current = setInterval(() => {
          secLeft -= 1;
          if (secLeft <= 0) {
            clearAllTimers();
            goNextLevelRef.current();
          } else {
            setAutoNextSec(secLeft);
          }
        }, 1000);
      } else {
        audioEngine.lose();
        setReaction("lose");
        setCombo(0);
        persistScores(correctCountRef.current, pointsRef.current);
        setLastResult({
          allCorrect: false,
          isTimeout,
          earnedPoints: 0,
          partMatch,
        });
      }
    },
    [clearAllTimers, persistScores]
  );

  const startRebuildPhase = useCallback(() => {
    setPhase("rebuild");
    setReaction(null);
    const activeMode = GAME_MODES[modeIdRef.current];
    startCountdown(activeMode.rebuildSec, true, () => evaluateResult(true));
  }, [evaluateResult, startCountdown]);

  const startTransitionToRebuild = useCallback(() => {
    setPhase("transition");
    audioEngine.clapper();
    setTimeout(() => {
      startRebuildPhase();
    }, 920);
  }, [startRebuildPhase]);

  const startMemorizePhase = useCallback(
    (levelNum: number) => {
      clearAllTimers();
      const chars = charactersRef.current;
      const charObj = chars[levelNum - 1] || chars[0];
      const activeMode = GAME_MODES[modeIdRef.current];

      const tgt: TargetPartsMap = {
        brows: findPart("brows", charObj.target.brows),
        eyes: findPart("eyes", charObj.target.eyes),
        nose: findPart("nose", charObj.target.nose),
        mouth: findPart("mouth", charObj.target.mouth),
      };

      setLevel(levelNum);
      setTargetParts(tgt);
      setUserParts({ brows: null, eyes: null, nose: null, mouth: null });
      setPools({
        brows: pickPoolWithTarget(PARTS.brows, tgt.brows, activeMode.poolSize),
        eyes: pickPoolWithTarget(PARTS.eyes, tgt.eyes, activeMode.poolSize),
        nose: pickPoolWithTarget(PARTS.nose, tgt.nose, activeMode.poolSize),
        mouth: pickPoolWithTarget(PARTS.mouth, tgt.mouth, activeMode.poolSize),
      });
      setLastResult(null);
      setReaction(null);
      setIsPeeking(false);
      setUsedPeekThisLevel(false);
      setPhase("memorize");
      setRemainSec(activeMode.memorizeSec);
      setProgressPct(100);
      setIsUrgent(false);

      // Hold the memorize countdown until KokeshiStage3D confirms this exact character's 3D model
      // & painted face are visibly rendered on screen (player ALWAYS gets 100% full memorize time!)
      pendingMemorizeCharRef.current = charObj.name;
    },
    [clearAllTimers]
  );

  // Triggered by KokeshiStage3D right after the active character's 3D VRM & painted face finish rendering
  const handleCharacterReady = useCallback(
    (readyCharName: string) => {
      if (
        phase === "memorize" &&
        pendingMemorizeCharRef.current &&
        pendingMemorizeCharRef.current === readyCharName
      ) {
        pendingMemorizeCharRef.current = null;
        const activeMode = GAME_MODES[modeIdRef.current];
        startCountdown(activeMode.memorizeSec, false, startTransitionToRebuild);
      }
    },
    [phase, startCountdown, startTransitionToRebuild]
  );

  // Fallback: if starting Level 1 on the exact same character already displayed on the Start screen,
  // KokeshiStage3D won't re-run its character-change effect, so start countdown after 1 frame.
  useEffect(() => {
    if (
      phase === "memorize" &&
      pendingMemorizeCharRef.current &&
      !isModelLoading &&
      pendingMemorizeCharRef.current === currentChar.name
    ) {
      const id = setTimeout(() => {
        if (pendingMemorizeCharRef.current === currentChar.name) {
          pendingMemorizeCharRef.current = null;
          const activeMode = GAME_MODES[modeIdRef.current];
          startCountdown(activeMode.memorizeSec, false, startTransitionToRebuild);
        }
      }, 120);
      return () => clearTimeout(id);
    }
  }, [currentChar.name, isModelLoading, phase, startCountdown, startTransitionToRebuild]);

  startMemorizeRef.current = startMemorizePhase;

  const goNextLevel = useCallback(() => {
    clearAllTimers();
    const total = charactersRef.current.length;
    if (levelRef.current >= total) {
      setPhase("summary");
      setReaction(correctCountRef.current >= Math.ceil(total * 0.6) ? "win" : null);
      if (correctCountRef.current >= Math.ceil(total * 0.6)) {
        audioEngine.win();
      }
    } else {
      startMemorizeRef.current(levelRef.current + 1);
    }
  }, [clearAllTimers]);

  goNextLevelRef.current = goNextLevel;

  const handleStartGame = () => {
    audioEngine.init();
    audioEngine.clapper();
    setCorrectCount(0);
    setPoints(0);
    setCombo(0);
    setMaxCombo(0);
    setPeeksLeft(modeId === "master" ? 1 : 2);
    audioEngine.startBgm();
    startMemorizePhase(1);
  };

  const handleGoHome = () => {
    clearAllTimers();
    audioEngine.stopBgm();
    speechEngine.stop();
    setPhase("start");
    setReaction(null);
    setLastResult(null);
  };

  const handleSelectPart = (partKey: PartKey, part: FacePart) => {
    if (phase !== "rebuild") return;
    audioEngine.pop();
    setUserParts((prev) => ({ ...prev, [partKey]: part }));
    setPulseKey((k) => k + 1);
  };

  const handleClearSelection = () => {
    if (phase !== "rebuild") return;
    audioEngine.pop();
    setUserParts({ brows: null, eyes: null, nose: null, mouth: null });
  };

  const handlePeek = () => {
    if (phase !== "rebuild" || peeksLeft <= 0 || isPeeking) return;
    audioEngine.pop();
    setPeeksLeft((p) => p - 1);
    setUsedPeekThisLevel(true);
    setIsPeeking(true);
    peekTimeoutRef.current = setTimeout(() => {
      setIsPeeking(false);
    }, 1500);
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    audioEngine.enabled = next;
    speechEngine.enabled = next;
    if (!next) {
      audioEngine.stopBgm();
      speechEngine.stop();
    } else {
      audioEngine.pop();
      if (phase !== "start") audioEngine.startBgm();
    }
  };

  // Determine which facial features the 3D Kokeshi should display right now
  const stageFeatures = useMemo(() => {
    if (phase === "start" || phase === "memorize" || isPeeking) {
      return currentChar.target;
    }
    if (phase === "transition") {
      return {};
    }
    if (phase === "rebuild") {
      return {
        brows: userParts.brows?.id || null,
        eyes: userParts.eyes?.id || null,
        nose: userParts.nose?.id || null,
        mouth: userParts.mouth?.id || null,
      };
    }
    if (phase === "result") {
      // Always reveal the character's true target face on the 3D model during Result so timeout/miss never shows a blank head!
      return currentChar.target;
    }
    return currentChar.target;
  }, [currentChar.target, isPeeking, lastResult?.allCorrect, phase, userParts]);

  const rank = getArtisanRank(correctCount, characters.length);

  // Dynamic anime thought bubble synced to 3D head position inside KokeshiStage3D
  const thoughtBubble = useMemo<{
    text: string;
    tone: "neutral" | "warn" | "win" | "lose";
  } | null>(() => {
    if (isModelLoading || phase === "transition" || phase === "summary") return null;

    if (phase === "start") {
      const startQuotes = [
        `Chào bạn! Nhớ kỹ gương mặt của ${currentChar.name} nhé~`,
        `Đố bạn nhớ chuẩn cả 4 nét trên mặt mình đấy!`,
        `Quan sát thật kỹ mắt, mũi, miệng rồi hãy bấm chơi nha!`,
        `Xoay thử mình 360° xem có gì thú vị không nè~`,
      ];
      const idx =
        characters.findIndex((c) => c.name === currentChar.name) >= 0
          ? characters.findIndex((c) => c.name === currentChar.name) % startQuotes.length
          : 0;
      return {
        text: startQuotes[idx],
        tone: "neutral",
      };
    }

    if (phase === "memorize") {
      return {
        text:
          remainSec <= 3
            ? "Sắp hết giờ nhìn rồi! Chụp nhanh vào trí nhớ nào!"
            : `Nhìn kỹ ${currentChar.name} đi nào, đừng để sót nét nào nhé!`,
        tone: remainSec <= 3 ? "warn" : "neutral",
      };
    }

    if (phase === "rebuild") {
      if (isPeeking) {
        return {
          text: "Nhìn thoáng thôi nha, nhớ kỹ kẻo quên nữa đấy!",
          tone: "warn",
        };
      }
      if (isUrgent) {
        return {
          text: "Nhanh tay lên! Đồng hồ sắp về 0 rồi!",
          tone: "warn",
        };
      }
      const placedCount = [
        userParts.brows,
        userParts.eyes,
        userParts.nose,
        userParts.mouth,
      ].filter(Boolean).length;
      const rebuildText =
        placedCount === 0
          ? "Ối, mặt mình trống trơn rồi... ghép lại giúp mình đi!"
          : placedCount < 4
            ? `Được ${placedCount}/4 nét rồi... ưm, hình như sắp giống mình đấy!`
            : "Trông ổn chưa nhỉ? Tự tin thì bấm Xác nhận ngay nào!";
      return {
        text: rebuildText,
        tone: "neutral",
      };
    }

    if (phase === "result" && lastResult) {
      if (lastResult.allCorrect) {
        return {
          text:
            combo >= 3
              ? `Đỉnh quá! Chuỗi x${combo} rồi, đúng chuẩn trí nhớ siêu phàm!`
              : "Chuẩn từng milimet luôn! Trí nhớ bạn siêu thật đấy!",
          tone: "win",
        };
      }
      return {
        text: lastResult.isTimeout
          ? "Hết giờ mất rồi! Lần sau nhanh tay hơn chút nha~"
          : "Sai mất rồi! Nhìn kỹ lại gương mặt thật của mình nè~",
        tone: "lose",
      };
    }

    return null;
  }, [
    characters,
    combo,
    currentChar.name,
    isModelLoading,
    isPeeking,
    isUrgent,
    lastResult,
    phase,
    remainSec,
    userParts.brows,
    userParts.eyes,
    userParts.mouth,
    userParts.nose,
  ]);

  const hasUserInteractedRef = useRef(false);
  const lastSpokenTextRef = useRef<string>("");

  const speakCurrentBubble = useCallback(
    (force = false) => {
      if (!bootReady || !soundEnabled || !thoughtBubble?.text || isModelLoading) return;
      if (!force && !hasUserInteractedRef.current) return;
      if (!force && lastSpokenTextRef.current === thoughtBubble.text) return;
      lastSpokenTextRef.current = thoughtBubble.text;
      const { gender, voice } = inferCharacterVoiceProfile(
        currentChar.name,
        currentChar.hairStyle
      );
      speechEngine.speak(thoughtBubble.text, gender, voice);
    },
    [bootReady, currentChar.hairStyle, currentChar.name, isModelLoading, soundEnabled, thoughtBubble?.text]
  );

  const handleReplaySpeech = useCallback(() => {
    hasUserInteractedRef.current = true;
    audioEngine.init();
    if (!soundEnabled) {
      setSoundEnabled(true);
      audioEngine.enabled = true;
      speechEngine.enabled = true;
    }
    if (thoughtBubble?.text) {
      lastSpokenTextRef.current = thoughtBubble.text;
      const { gender, voice } = inferCharacterVoiceProfile(
        currentChar.name,
        currentChar.hairStyle
      );
      speechEngine.speak(thoughtBubble.text, gender, voice);
    }
  }, [currentChar.hairStyle, currentChar.name, soundEnabled, thoughtBubble?.text]);

  // Unlock browser speech synthesis on first user gesture and speak current quote
  useEffect(() => {
    const unlock = () => {
      if (!hasUserInteractedRef.current) {
        hasUserInteractedRef.current = true;
      }
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // Automatically speak Vietnamese & drive 3D mouth lip-sync whenever the thought bubble changes
  useEffect(() => {
    if (!thoughtBubble?.text) {
      lastSpokenTextRef.current = "";
      speechEngine.stop();
      return;
    }
    speakCurrentBubble(false);
  }, [speakCurrentBubble, thoughtBubble?.text]);

  return (
    <div className="relative min-h-[100dvh] w-full overflow-hidden bg-atelier-950 text-washi-100">
      {/* AI-rendered Kyoto Craftsman Atelier Backdrop */}
      <div
        className="fixed inset-0 pointer-events-none z-0 bg-cover bg-center scale-105"
        style={{
          backgroundImage: "url('/textures/kyoto-atelier-bg.jpg')",
        }}
      />
      <div
        className="fixed inset-0 pointer-events-none z-0"
        style={{
          background:
            "radial-gradient(circle at 50% 44%, rgba(15, 22, 30, 0.22) 0%, rgba(15, 22, 30, 0.62) 68%, rgba(12, 18, 25, 0.88) 100%)",
        }}
      />

      {/* FULL-VIEWPORT THREE.JS 3D STAGE (mounts right after boot preloader caches all 4 VRM models!) */}
      {bootReady && (
        <div className="fixed inset-0 z-0">
          <KokeshiStage3D
            character={currentChar}
            features={stageFeatures}
            hideFeatures={phase === "transition"}
            phase={phase}
            pulseKey={pulseKey}
            reaction={reaction}
            thoughtBubble={thoughtBubble}
            activePart={
              phase === "memorize" || phase === "rebuild" ? focusedPart : null
            }
            onReplaySpeech={handleReplaySpeech}
            onLoadingChange={setIsModelLoading}
            onCharacterReady={handleCharacterReady}
          />
        </div>
      )}

      {/* KYOTO ATELIER BOOT PRELOADER (loads & caches all 4 VRM models into RAM + Cache Storage upfront) */}
      {!bootReady && <BootLoaderScreen progress={bootProgress} />}

      {/* MOBILE PORTRAIT ROTATE-DEVICE GATE (blocks portrait mobile with Kyoto lacquer overlay) */}
      <div
        className="portrait-lock-overlay fixed inset-0 z-[100] bg-atelier-950/95 backdrop-blur-xl flex-col items-center justify-center p-8 text-center select-none touch-none"
        role="alert"
        aria-live="polite"
      >
        <div className="urushi-panel rounded-2xl p-7 max-w-xs w-full border border-kintsugi-400/35 shadow-2xl flex flex-col items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icon.png"
            alt="XTEAM MINI GAME"
            className="w-14 h-14 rounded-xl shadow-lg border border-kintsugi-400/40 mb-4"
          />
          <div className="w-14 h-14 rounded-2xl bg-shu-500/15 border border-shu-500/40 flex items-center justify-center text-kintsugi-400 mb-4">
            <Smartphone className="w-8 h-8 animate-rotate-phone" />
          </div>
          <div className="text-[11px] font-semibold uppercase tracking-widest text-kintsugi-400 mb-1.5">
            XTEAM MINI GAME · Kentama 3D
          </div>
          <h2 className="font-display text-xl font-bold text-washi-50 mb-2">
            Vui lòng xoay ngang điện thoại
          </h2>
          <p className="text-xs text-washi-200/80 leading-relaxed">
            Xoay ngang màn hình để ngắm trọn nhân vật 3D và thao tác khay ghép mặt mượt mà, không bị vỡ bố cục.
          </p>
        </div>
      </div>

      {/* FOREGROUND HUD & INTERACTIVE OVERLAYS */}
      <div className="relative z-10 min-h-[100dvh] [@media(max-height:520px)]:h-[100dvh] [@media(max-height:520px)]:overflow-hidden safe-inset-pad flex flex-col justify-between pointer-events-none">
        {/* TOP BAR */}
        <header className="w-full max-w-7xl mx-auto px-4 sm:px-6 [@media(max-height:520px)]:px-3 pt-4 [@media(max-height:520px)]:pt-1.5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={phase === "start" ? undefined : handleGoHome}
            className="pointer-events-auto flex items-center gap-3 [@media(max-height:520px)]:gap-2 text-left group cursor-pointer"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon.png"
              alt="XTEAM MINI GAME"
              className="w-10 h-10 [@media(max-height:520px)]:w-7 [@media(max-height:520px)]:h-7 rounded-lg object-cover shrink-0 shadow-md border border-kintsugi-400/35"
            />
            <div>
              <div className="font-display text-base sm:text-lg [@media(max-height:520px)]:text-xs font-bold text-washi-50 tracking-wide leading-tight">
                XTEAM MINI GAME
              </div>
              <div className="text-[11px] [@media(max-height:520px)]:hidden text-washi-300/75 leading-tight">
                Đoán Mặt · Kentama
              </div>
            </div>
          </button>

          <div className="pointer-events-auto flex items-center gap-2 [@media(max-height:520px)]:gap-1.5">
            {/* Score / Combo pill during active play */}
            {(phase === "memorize" ||
              phase === "transition" ||
              phase === "rebuild" ||
              phase === "result") && (
              <div className="hidden sm:flex items-center gap-3 [@media(max-height:520px)]:gap-2 urushi-panel rounded-lg px-3.5 py-1.5 [@media(max-height:520px)]:px-2 [@media(max-height:520px)]:py-0.5 text-xs [@media(max-height:520px)]:text-[11px]">
                <div>
                  <span className="text-washi-300/65 mr-1.5 [@media(max-height:520px)]:mr-1">Điểm</span>
                  <span className="font-bold text-kintsugi-400 tabular-nums">
                    {points}
                  </span>
                </div>
                {combo > 1 && (
                  <div className="flex items-center gap-1 text-shu-500 font-bold border-l border-washi-200/15 pl-3 [@media(max-height:520px)]:pl-2">
                    <Flame className="w-3.5 h-3.5 [@media(max-height:520px)]:w-3 [@media(max-height:520px)]:h-3" />
                    <span>x{combo}</span>
                  </div>
                )}
              </div>
            )}

            {/* High score badge */}
            <div className="urushi-panel rounded-lg px-3 py-1.5 [@media(max-height:520px)]:px-2 [@media(max-height:520px)]:py-0.5 flex items-center gap-2 [@media(max-height:520px)]:gap-1 text-xs [@media(max-height:520px)]:text-[11px]">
              <Trophy className="w-3.5 h-3.5 [@media(max-height:520px)]:w-3 [@media(max-height:520px)]:h-3 text-kintsugi-400" />
              <span className="text-washi-300/70 hidden sm:inline">Kỷ lục</span>
              <span className="font-bold text-washi-50 tabular-nums">
                {highScore}/{characters.length}
              </span>
            </div>

            <button
              type="button"
              onClick={handleToggleSound}
              className="urushi-panel w-9 h-9 [@media(max-height:520px)]:w-7 [@media(max-height:520px)]:h-7 rounded-lg flex items-center justify-center text-washi-200 hover:text-kintsugi-400 transition cursor-pointer touch-manipulation"
              aria-label={soundEnabled ? "Tắt âm thanh" : "Bật âm thanh"}
              title={soundEnabled ? "Tắt âm thanh" : "Bật âm thanh"}
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 [@media(max-height:520px)]:w-3.5 [@media(max-height:520px)]:h-3.5" />
              ) : (
                <VolumeX className="w-4 h-4 [@media(max-height:520px)]:w-3.5 [@media(max-height:520px)]:h-3.5 text-washi-300/50" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setAdminOpen(true)}
              className="urushi-panel h-9 [@media(max-height:520px)]:h-7 px-3 [@media(max-height:520px)]:px-2 rounded-lg flex items-center gap-1.5 [@media(max-height:520px)]:gap-1 text-xs [@media(max-height:520px)]:text-[11px] font-semibold text-washi-200 hover:text-washi-50 hover:border-kintsugi-400/40 transition cursor-pointer touch-manipulation"
              title="Mở Xưởng Quản Trị"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 [@media(max-height:520px)]:w-3 [@media(max-height:520px)]:h-3" />
              <span className="hidden sm:inline">Xưởng</span>
            </button>
          </div>
        </header>

        {/* MAIN STAGE OVERLAY */}
        <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 [@media(max-height:520px)]:px-3 py-4 [@media(max-height:520px)]:py-1 flex-1 flex flex-col justify-center min-h-0">
          {/* ================= START SCREEN ================= */}
          {phase === "start" && (
            <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-6 [@media(max-height:520px)]:gap-3">
              <div className="sm:col-span-6 md:col-span-5 pointer-events-auto urushi-panel rounded-xl p-6 sm:p-8 [@media(max-height:520px)]:p-3 [@media(max-height:400px)]:p-2.5 shadow-2xl max-h-[calc(100dvh-46px)] overflow-y-auto atelier-scroll">
                <div className="flex items-center gap-2 text-xs [@media(max-height:520px)]:text-[10px] text-kintsugi-400 font-medium mb-3 [@media(max-height:520px)]:mb-1">
                  <Sparkles className="w-3.5 h-3.5 [@media(max-height:520px)]:w-3 [@media(max-height:520px)]:h-3" />
                  <span>{characters.length} nhân vật Anime Nhật Bản 3D</span>
                </div>

                <h1 className="font-display text-3xl sm:text-4xl [@media(max-height:520px)]:text-xl [@media(max-height:400px)]:text-lg font-bold text-washi-50 leading-[1.18] tracking-tight mb-3 [@media(max-height:520px)]:mb-1.5 [@media(max-height:400px)]:mb-1">
                  Đoán Mặt
                  <br className="[@media(max-height:520px)]:hidden" />{" "}
                  Kentama
                </h1>

                <p className="text-sm [@media(max-height:520px)]:text-[11px] [@media(max-height:520px)]:line-clamp-2 [@media(max-height:400px)]:hidden text-washi-200/80 leading-relaxed mb-6 [@media(max-height:520px)]:mb-2">
                  Quan sát kỹ từng đường nét gương mặt Anime thuần Nhật trên sân khấu 3D,
                  ghi nhớ lông mày, đôi mắt, chiếc mũi và khóe miệng — rồi tái tạo lại
                  trước khi thời gian cạn.
                </p>

                {/* Mode selector */}
                <div className="space-y-2 [@media(max-height:520px)]:space-y-1 mb-6 [@media(max-height:520px)]:mb-2">
                  <div className="text-xs [@media(max-height:520px)]:text-[10px] font-semibold text-washi-300/75">
                    Chọn độ thử thách
                  </div>
                  <div className="grid grid-cols-3 gap-2 [@media(max-height:520px)]:gap-1.5">
                    {(Object.keys(GAME_MODES) as GameModeId[]).map((id) => {
                      const m = GAME_MODES[id];
                      const active = modeId === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            audioEngine.init();
                            audioEngine.pop();
                            setModeId(id);
                          }}
                          className={`rounded-lg p-2.5 [@media(max-height:520px)]:p-1.5 [@media(max-height:400px)]:p-1 text-left border transition cursor-pointer touch-manipulation ${
                            active
                              ? "bg-shu-500/18 border-shu-500 text-washi-50"
                              : "bg-atelier-950/60 border-washi-200/12 text-washi-300 hover:border-washi-200/30"
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1 [@media(max-height:520px)]:mb-0.5">
                            <span className="text-xs [@media(max-height:520px)]:text-[11px] font-bold">{m.name}</span>
                            <span
                              className={`font-display text-sm [@media(max-height:520px)]:text-xs ${
                                active ? "text-kintsugi-400" : "text-washi-300/45"
                              }`}
                            >
                              {m.kanji}
                            </span>
                          </div>
                          <div className="text-[10px] [@media(max-height:520px)]:text-[9px] text-washi-300/70 leading-snug">
                            {m.memorizeSec}s nhớ · {m.rebuildSec}s lắp
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleStartGame}
                    className="flex-1 min-w-[160px] py-3.5 [@media(max-height:520px)]:py-2 [@media(max-height:400px)]:py-1.5 px-6 [@media(max-height:520px)]:px-4 rounded-lg bg-shu-500 hover:bg-shu-600 text-washi-50 font-semibold text-sm sm:text-base [@media(max-height:520px)]:text-xs shadow-lg transition cursor-pointer touch-manipulation flex items-center justify-center gap-2"
                  >
                    <span>Bắt đầu thử thách</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Showcase switcher for previewing 3D dolls */}
                <div className="mt-5 [@media(max-height:520px)]:mt-2 pt-4 [@media(max-height:520px)]:pt-1.5 border-t border-washi-200/12 flex items-center justify-between text-xs [@media(max-height:520px)]:text-[11px]">
                  <span className="text-washi-300/70">
                    Đang trưng bày:{" "}
                    <strong className="text-washi-50 font-display">
                      {currentChar.name}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.init();
                      audioEngine.pop();
                      setShowcaseIdx((i) => (i + 1) % characters.length);
                    }}
                    className="text-kintsugi-400 hover:text-kintsugi-400/80 font-semibold cursor-pointer touch-manipulation"
                  >
                    Xem nhân vật khác
                  </button>
                </div>
              </div>

              {/* Right side remains completely unobstructed for the pure Japanese Anime 3D Stage */}
              <div className="hidden sm:block sm:col-span-6 md:col-span-7" />
            </div>
          )}

          {/* ================= MEMORIZE / TRANSITION / REBUILD ================= */}
          {(phase === "memorize" ||
            phase === "transition" ||
            phase === "rebuild") && (
            <div className="flex flex-col flex-1 justify-between gap-4 [@media(max-height:520px)]:gap-1.5 min-h-0">
              {/* Top Timer & Phase Strip */}
              <div className="w-full max-w-xl mx-auto pointer-events-auto urushi-panel rounded-xl px-4 py-2 [@media(max-height:480px)]:px-3 [@media(max-height:480px)]:py-0.5">
                <div className="flex items-center justify-between gap-3 mb-1.5 [@media(max-height:480px)]:mb-0.5">
                  <div className="flex items-center gap-2.5 [@media(max-height:480px)]:gap-1.5">
                    <span className="px-2 py-0.5 rounded bg-washi-100/10 border border-washi-200/15 text-xs [@media(max-height:480px)]:text-[10px] font-semibold text-washi-200 tabular-nums">
                      Mặt {level}/{characters.length}
                    </span>
                    <span className="font-display text-sm sm:text-base [@media(max-height:480px)]:text-xs font-bold text-washi-50">
                      {phase === "memorize" &&
                        (isModelLoading
                          ? "Đang chuẩn bị nhân vật..."
                          : "Quan sát & Ghi nhớ")}
                      {phase === "transition" && "Xoay nhân vật · Ẩn nét mặt"}
                      {phase === "rebuild" &&
                        (isPeeking ? "Đang thoáng nhìn..." : "Tái tạo gương mặt")}
                    </span>
                  </div>

                  <div
                    className={`font-display text-xl sm:text-2xl [@media(max-height:480px)]:text-base font-bold tabular-nums leading-none ${
                      isUrgent
                        ? "text-shu-500 animate-urgent"
                        : "text-kintsugi-400"
                    }`}
                  >
                    {remainSec}
                    <span className="font-sans text-xs [@media(max-height:480px)]:text-[10px] font-medium text-washi-300/70 ml-1">
                      giây
                    </span>
                  </div>
                </div>

                {/* Progress ink bar */}
                <div className="w-full h-1.5 [@media(max-height:480px)]:h-1 bg-atelier-950 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-75 ${
                      isUrgent
                        ? "bg-shu-500"
                        : phase === "memorize"
                          ? "bg-kintsugi-400"
                          : "bg-matsu-500"
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {/* Middle Split Area */}
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 items-end sm:items-center gap-3 [@media(max-height:520px)]:gap-2 min-h-0">
                {/* Left / Center Stage Caption */}
                <div
                  className={`${
                    phase === "rebuild"
                      ? "hidden sm:flex sm:col-span-5 flex-col items-start justify-end self-end pb-1"
                      : "sm:col-span-12 flex flex-col items-center justify-end self-end pb-1"
                  }`}
                >
                  {phase === "transition" && (
                    <div className="mb-3 px-5 py-2 rounded-lg washi-surface text-sumi-900 border-2 border-shu-500 shadow-xl animate-hanko">
                      <span className="font-display text-base font-bold text-shu-600">
                        Đến lượt bạn tái tạo
                      </span>
                    </div>
                  )}

                  {phase !== "transition" && (
                    <div className="urushi-panel rounded-lg px-4 py-2 [@media(max-height:520px)]:px-2.5 [@media(max-height:520px)]:py-1 text-center lg:text-left [@media(max-height:520px)]:flex [@media(max-height:520px)]:items-center [@media(max-height:520px)]:gap-2.5">
                      <div>
                        <div className="font-display text-base [@media(max-height:520px)]:text-xs font-bold text-washi-50">
                          {currentChar.name}
                        </div>
                        <div className="text-xs [@media(max-height:520px)]:hidden text-washi-300/75">
                          {currentChar.desc}
                        </div>
                      </div>
                      {phase === "memorize" && (
                        <div className="mt-2 [@media(max-height:520px)]:mt-0 flex flex-wrap items-center justify-center gap-1.5 [@media(max-height:520px)]:gap-1 pointer-events-auto">
                          {PART_KEYS.map((k) => {
                            const m = PART_META[k];
                            const active = focusedPart === k;
                            return (
                              <button
                                key={k}
                                type="button"
                                onMouseEnter={() => setFocusedPart(k)}
                                onMouseLeave={() => setFocusedPart(null)}
                                onClick={() =>
                                  setFocusedPart((prev) => (prev === k ? null : k))
                                }
                                style={{
                                  borderColor: active
                                    ? m.accentColor
                                    : `${m.accentColor}44`,
                                  backgroundColor: active
                                    ? `${m.accentColor}26`
                                    : "rgba(15, 22, 30, 0.65)",
                                  color: active ? "#faf5ea" : m.accentColor,
                                }}
                                className="px-2.5 py-1 [@media(max-height:520px)]:px-2 [@media(max-height:520px)]:py-0.5 rounded-full border text-[11px] [@media(max-height:520px)]:text-[10px] font-semibold inline-flex items-center gap-1.5 [@media(max-height:520px)]:gap-1 transition cursor-pointer touch-manipulation"
                              >
                                <span
                                  style={{ backgroundColor: m.accentColor }}
                                  className="w-1.5 h-1.5 rounded-full"
                                />
                                <span>{m.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Right Builder Tray during Rebuild (2-column from sm/640px up -> fits mobile landscape 667x375 & 844x390 cleanly!) */}
                {phase === "rebuild" && (
                  <div className="sm:col-span-7 pointer-events-auto mt-[28vh] sm:mt-0">
                    <PartBuilderTray
                      pools={pools}
                      selected={userParts}
                      activePart={focusedPart}
                      onFocusPart={setFocusedPart}
                      onSelect={(k, p) => {
                        setFocusedPart(k);
                        handleSelectPart(k, p);
                      }}
                      onClear={handleClearSelection}
                      onSubmit={() => evaluateResult(false)}
                      onPeek={handlePeek}
                      peeksLeft={peeksLeft}
                      isPeeking={isPeeking}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= RESULT SCREEN (Side-by-side from sm/640px up so mobile landscape stays clean!) ================= */}
          {phase === "result" && lastResult && targetParts && (
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 items-end sm:items-center gap-4 [@media(max-height:520px)]:gap-2">
              <div className="hidden sm:block sm:col-span-5" />
              <div className="sm:col-span-7 flex justify-center sm:justify-end">
                {lastResult.allCorrect ? (
                  <div className="pointer-events-auto urushi-panel rounded-xl p-6 [@media(max-height:520px)]:p-3.5 max-w-md w-full text-center shadow-2xl border-kintsugi-400/40">
                    <div className="inline-block px-4 py-1.5 [@media(max-height:520px)]:px-3 [@media(max-height:520px)]:py-1 rounded-md washi-surface hanko-seal text-lg [@media(max-height:520px)]:text-sm font-bold mb-3 [@media(max-height:520px)]:mb-1.5 animate-hanko">
                      正 · CHÍNH XÁC
                    </div>
                    <h2 className="font-display text-2xl [@media(max-height:520px)]:text-lg font-bold text-washi-50 mb-1">
                      {currentChar.name} hoàn mỹ
                    </h2>
                    <p className="text-xs text-kintsugi-400 font-semibold mb-4 [@media(max-height:520px)]:mb-2.5">
                      +{lastResult.earnedPoints} điểm
                      {combo > 1 ? ` · Chuỗi chính xác x${combo}` : ""}
                    </p>
                    <div className="flex items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.pop();
                          goNextLevel();
                        }}
                        className="px-6 py-2.5 [@media(max-height:520px)]:py-1.5 rounded-lg bg-shu-500 hover:bg-shu-600 text-washi-50 text-sm [@media(max-height:520px)]:text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>Mặt tiếp theo ({autoNextSec}s)</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="pointer-events-auto washi-surface text-sumi-900 rounded-xl p-5 [@media(max-height:520px)]:p-2.5 max-w-lg w-full max-h-[calc(100dvh-46px)] overflow-y-auto atelier-scroll shadow-2xl border border-washi-300">
                    <div className="flex items-center justify-between gap-2 mb-3.5 [@media(max-height:520px)]:mb-2 pb-2.5 [@media(max-height:520px)]:pb-1.5 border-b border-washi-300">
                      <div>
                        <h2 className="font-display text-xl [@media(max-height:520px)]:text-base font-bold text-shu-600">
                          {lastResult.isTimeout ? "Hết thời gian" : "Chưa trùng khớp"}
                        </h2>
                        <p className="text-xs [@media(max-height:520px)]:text-[10px] text-sumi-500">
                          Đối chiếu 4 bộ phận của {currentChar.name} (Bản gốc vs Bạn ghép)
                        </p>
                      </div>
                      <span className="px-2.5 py-1 [@media(max-height:520px)]:px-2 [@media(max-height:520px)]:py-0.5 rounded border border-shu-500/40 text-shu-600 font-display text-sm [@media(max-height:520px)]:text-xs font-bold">
                        惜
                      </span>
                    </div>

                    {/* Per-part direct visual comparison (matches the exact 4 parts painted onto the 3D VRM!) */}
                    <div className="space-y-2 [@media(max-height:520px)]:space-y-1 mb-4 [@media(max-height:520px)]:mb-2">
                      {PART_KEYS.map((k) => {
                        const ok = lastResult.partMatch[k];
                        const meta = PART_META[k];
                        const origPart = targetParts[k];
                        const usrPart = userParts[k];
                        return (
                          <div
                            key={k}
                            className={`grid grid-cols-12 items-center gap-2 [@media(max-height:520px)]:gap-1 rounded-lg border px-2.5 py-1.5 [@media(max-height:520px)]:px-2 [@media(max-height:520px)]:py-0.5 ${
                              ok
                                ? "bg-matsu-500/8 border-matsu-500/35"
                                : "bg-white/85 border-shu-500/35"
                            }`}
                          >
                            <div className="col-span-4 flex items-center gap-1.5 [@media(max-height:520px)]:gap-1">
                              {ok ? (
                                <Check className="w-3.5 h-3.5 [@media(max-height:520px)]:w-3 [@media(max-height:520px)]:h-3 text-matsu-600 shrink-0" />
                              ) : (
                                <X className="w-3.5 h-3.5 [@media(max-height:520px)]:w-3 [@media(max-height:520px)]:h-3 text-shu-600 shrink-0" />
                              )}
                              <span className="text-xs [@media(max-height:520px)]:text-[10px] font-bold text-sumi-900 truncate">
                                {meta.label}
                              </span>
                            </div>

                            <div className="col-span-4 flex items-center gap-1.5 [@media(max-height:520px)]:gap-1 bg-matsu-500/10 rounded px-1.5 py-1 [@media(max-height:520px)]:px-1 [@media(max-height:520px)]:py-0.5">
                              <svg
                                viewBox={meta.viewBox}
                                className="w-8 h-6 [@media(max-height:520px)]:w-6 [@media(max-height:520px)]:h-4 shrink-0"
                                xmlns="http://www.w3.org/2000/svg"
                                dangerouslySetInnerHTML={{ __html: origPart.svg }}
                              />
                              <span className="text-[10px] [@media(max-height:520px)]:text-[9px] font-semibold text-matsu-600 truncate">
                                {origPart.label}
                              </span>
                            </div>

                            <div
                              className={`col-span-4 flex items-center gap-1.5 [@media(max-height:520px)]:gap-1 rounded px-1.5 py-1 [@media(max-height:520px)]:px-1 [@media(max-height:520px)]:py-0.5 ${
                                ok ? "bg-matsu-500/12" : "bg-shu-500/10"
                              }`}
                            >
                              {usrPart ? (
                                <>
                                  <svg
                                    viewBox={meta.viewBox}
                                    className="w-8 h-6 [@media(max-height:520px)]:w-6 [@media(max-height:520px)]:h-4 shrink-0"
                                    xmlns="http://www.w3.org/2000/svg"
                                    dangerouslySetInnerHTML={{ __html: usrPart.svg }}
                                  />
                                  <span
                                    className={`text-[10px] [@media(max-height:520px)]:text-[9px] font-semibold truncate ${
                                      ok ? "text-matsu-600" : "text-shu-600"
                                    }`}
                                  >
                                    {usrPart.label}
                                  </span>
                                </>
                              ) : (
                                <span className="text-[10px] [@media(max-height:520px)]:text-[9px] font-semibold text-sumi-500 px-1">
                                  Chưa chọn
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.pop();
                        goNextLevel();
                      }}
                      className="w-full py-2.5 [@media(max-height:520px)]:py-1.5 rounded-lg bg-sumi-900 hover:bg-sumi-700 text-washi-50 font-semibold text-sm [@media(max-height:520px)]:text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition touch-manipulation"
                    >
                      <span>
                        {level >= characters.length
                          ? "Xem bảng tổng kết"
                          : "Chuyển sang mặt tiếp theo"}
                      </span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= SUMMARY SCREEN ================= */}
          {phase === "summary" && (
            <div className="flex items-center justify-center flex-1">
              <div className="pointer-events-auto washi-surface text-sumi-900 rounded-xl p-6 sm:p-8 [@media(max-height:520px)]:p-3 max-w-lg w-full max-h-[calc(100dvh-46px)] overflow-y-auto atelier-scroll shadow-2xl border border-washi-300 text-center">
                <div className="inline-flex items-center justify-center w-16 h-16 [@media(max-height:520px)]:w-10 [@media(max-height:520px)]:h-10 rounded-lg hanko-seal bg-washi-50 text-3xl [@media(max-height:520px)]:text-xl font-bold mb-3 [@media(max-height:520px)]:mb-1.5 animate-hanko">
                  {rank.grade}
                </div>
                <h2 className="font-display text-2xl sm:text-3xl [@media(max-height:520px)]:text-lg font-bold text-sumi-900 mb-1 [@media(max-height:520px)]:mb-0.5">
                  {rank.title}
                </h2>
                <p className="text-xs sm:text-sm [@media(max-height:520px)]:text-[11px] text-sumi-500 mb-6 [@media(max-height:520px)]:mb-2.5">
                  Hoàn thành bộ {characters.length} nhân vật ở chế độ{" "}
                  <strong>{mode.name}</strong>
                </p>

                <div className="grid grid-cols-3 gap-2.5 [@media(max-height:520px)]:gap-1.5 mb-6 [@media(max-height:520px)]:mb-2.5">
                  <div className="rounded-lg bg-white/85 border border-washi-300 p-3 [@media(max-height:520px)]:p-1.5">
                    <div className="text-[11px] [@media(max-height:520px)]:text-[10px] font-semibold text-sumi-500">
                      Chính xác
                    </div>
                    <div className="font-display text-2xl [@media(max-height:520px)]:text-lg font-bold text-matsu-600 mt-0.5 tabular-nums">
                      {correctCount}/{characters.length}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white/85 border border-washi-300 p-3 [@media(max-height:520px)]:p-1.5">
                    <div className="text-[11px] [@media(max-height:520px)]:text-[10px] font-semibold text-sumi-500">
                      Tổng điểm
                    </div>
                    <div className="font-display text-2xl [@media(max-height:520px)]:text-lg font-bold text-shu-600 mt-0.5 tabular-nums">
                      {points}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white/85 border border-washi-300 p-3 [@media(max-height:520px)]:p-1.5">
                    <div className="text-[11px] [@media(max-height:520px)]:text-[10px] font-semibold text-sumi-500">
                      Chuỗi cao nhất
                    </div>
                    <div className="font-display text-2xl [@media(max-height:520px)]:text-lg font-bold text-kintsugi-600 mt-0.5 tabular-nums">
                      x{maxCombo}
                    </div>
                  </div>
                </div>

                <div className="text-xs [@media(max-height:520px)]:text-[10px] text-sumi-500 mb-6 [@media(max-height:520px)]:mb-2.5">
                  Kỷ lục điểm cao nhất: <strong className="text-sumi-900">{bestPoints}</strong>
                </div>

                <div className="flex flex-row gap-2.5 [@media(max-height:520px)]:gap-2">
                  <button
                    type="button"
                    onClick={handleStartGame}
                    className="flex-1 py-3 [@media(max-height:520px)]:py-1.5 rounded-lg bg-shu-500 hover:bg-shu-600 text-washi-50 font-semibold text-sm [@media(max-height:520px)]:text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
                  >
                    <RotateCcw className="w-4 h-4 [@media(max-height:520px)]:w-3.5 [@media(max-height:520px)]:h-3.5" />
                    <span>Chơi lại</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleGoHome}
                    className="flex-1 py-3 [@media(max-height:520px)]:py-1.5 rounded-lg border border-sumi-900/20 hover:bg-washi-200 text-sumi-900 font-semibold text-sm [@media(max-height:520px)]:text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
                  >
                    <Home className="w-4 h-4 [@media(max-height:520px)]:w-3.5 [@media(max-height:520px)]:h-3.5" />
                    <span>Về sảnh chính</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* HIGH-CONTRAST SUBTLE FOOTER (hidden on short mobile landscape to maximize 3D stage & tray height) */}
        <footer className="w-full max-w-7xl mx-auto px-4 sm:px-6 pb-2.5 flex items-center justify-between text-[11px] text-washi-200/80 [@media(max-height:520px)]:hidden">
          <span className="px-2.5 py-0.5 rounded-full bg-atelier-950/75 border border-washi-200/10">
            XTEAM MINI GAME · Đoán Mặt · Kentama
          </span>
          <span className="hidden sm:inline px-2.5 py-0.5 rounded-full bg-atelier-950/75 border border-washi-200/10">
            Kéo chuột trên nhân vật để xoay 3D · {mode.subtitle}
          </span>
        </footer>
      </div>

      {/* ADMIN STUDIO MODAL */}
      <AdminStudioModal
        open={adminOpen}
        onClose={() => setAdminOpen(false)}
        characters={characters}
        onSaveCharacters={(next) => {
          setCharacters(next);
          try {
            localStorage.setItem(CHAR_STORAGE_KEY, JSON.stringify(next));
          } catch {}
        }}
        adminPin={adminPin}
        onChangePin={(nextPin) => {
          setAdminPin(nextPin);
          try {
            localStorage.setItem(PIN_STORAGE_KEY, nextPin);
          } catch {}
        }}
        onResetHighScore={() => {
          setHighScore(0);
          setBestPoints(0);
          try {
            localStorage.setItem(HIGH_SCORE_KEY, "0");
            localStorage.setItem(BEST_POINTS_KEY, "0");
          } catch {}
        }}
        onNotify={showToast}
      />

      {/* TOAST NOTIFICATION */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-[70] px-4 py-2.5 rounded-lg urushi-panel border-kintsugi-400/40 text-xs font-semibold text-washi-50 shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

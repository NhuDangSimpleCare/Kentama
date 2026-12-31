"use client";

import React, { useMemo, useState } from "react";
import {
  X,
  Upload,
  Download,
  RotateCcw,
  Volume2,
  Play,
  Square,
  KeyRound,
  Trash2,
  Pencil,
  Plus,
  Save,
} from "lucide-react";
import { CharacterData, PartKey } from "@/lib/gameTypes";
import {
  DEFAULT_CHARACTERS,
  HAIR_STYLE_LIST,
  OUTFIT_STYLE_LIST,
  createCharData,
  inferDefaultOutfit,
} from "@/data/characters";
import { PARTS, PART_META } from "@/data/parts";
import { BgmMode, audioEngine } from "@/lib/audio";
import KokeshiStage3D from "@/components/KokeshiStage3D";
import CharacterAvatarThumb from "@/components/CharacterAvatarThumb";

interface AdminStudioModalProps {
  open: boolean;
  onClose: () => void;
  characters: CharacterData[];
  onSaveCharacters: (next: CharacterData[]) => void;
  adminPin: string;
  onChangePin: (newPin: string) => void;
  onResetHighScore: () => void;
  onNotify: (msg: string) => void;
}

const SKIN_PRESETS = ["#fff0ea", "#ffe6dc", "#f8d7bc", "#f3cfa9", "#d9a17c"];
const HAIR_PRESETS = ["#1e2436", "#3a232b", "#6b4428", "#7c2d3a", "#2b3a67"];
const OUTFIT_PRESETS = ["#f472b6", "#3b82f6", "#0d9488", "#8b5cf6", "#1e293b"];

export default function AdminStudioModal({
  open,
  onClose,
  characters,
  onSaveCharacters,
  adminPin,
  onChangePin,
  onResetHighScore,
  onNotify,
}: AdminStudioModalProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState(false);
  const [activeTab, setActiveTab] = useState<"chars" | "bgm" | "settings">("chars");

  // Character Editor state — defaults cleanly to the first VRM character (Sakura) instead of procedural Hana
  const firstChar = characters[0] || DEFAULT_CHARACTERS[0];
  const [editingIndex, setEditingIndex] = useState<number | null>(0);
  const [name, setName] = useState(firstChar.name);
  const [desc, setDesc] = useState(firstChar.desc);
  const [skinHex, setSkinHex] = useState(firstChar.skin?.face || "#ffe6dc");
  const [hairColor, setHairColor] = useState(firstChar.hairColor || "#3a232b");
  const [outfitColor, setOutfitColor] = useState(firstChar.outfitColor || "#f472b6");
  const [hairStyle, setHairStyle] = useState(firstChar.hairStyle || "sakura_bob");
  const [outfitStyle, setOutfitStyle] = useState(firstChar.outfitStyle || "kimono_sakura");
  const [brows, setBrows] = useState(firstChar.target?.brows || "brow_willow");
  const [eyes, setEyes] = useState(firstChar.target?.eyes || "eye_anime_big");
  const [nose, setNose] = useState(firstChar.target?.nose || "nose_dot");
  const [mouth, setMouth] = useState(firstChar.target?.mouth || "mouth_smile_soft");
  const [modelUrl, setModelUrl] = useState(firstChar.modelUrl || "/models/AvatarSample_A.vrm");
  const [modelFileName, setModelFileName] = useState(
    (firstChar.modelUrl || "/models/AvatarSample_A.vrm").split("/").pop() || "AvatarSample_A.vrm"
  );
  const [faceOffsetY, setFaceOffsetY] = useState(firstChar.faceOverlayOffset?.y ?? 0.22);
  const [faceOffsetZ, setFaceOffsetZ] = useState(firstChar.faceOverlayOffset?.z ?? 0.14);
  const [faceOffsetScale, setFaceOffsetScale] = useState(firstChar.faceOverlayOffset?.scale ?? 0.88);

  // BGM state
  const [bgmMode, setBgmMode] = useState<BgmMode>(audioEngine.bgmMode);
  const [bgmVol, setBgmVol] = useState<number>(Math.round(audioEngine.bgmVolume * 100));
  const [bgmFileName, setBgmFileName] = useState<string>("");
  const [bgmPlaying, setBgmPlaying] = useState<boolean>(audioEngine.isBgmPlaying());

  // Settings state
  const [newPin, setNewPin] = useState("");

  const draftChar = useMemo(() => {
    const base = createCharData(
      name.trim() || "Nhân vật mới",
      desc.trim() || "Phong cách Nhật Bản",
      skinHex,
      hairColor,
      outfitColor,
      hairStyle,
      { brows, eyes, nose, mouth },
      outfitStyle
    );
    return {
      ...base,
      modelUrl: modelUrl.trim() || undefined,
      faceOverlayOffset: modelUrl.trim()
        ? { y: faceOffsetY, z: faceOffsetZ, scale: faceOffsetScale }
        : undefined,
    };
  }, [
    name,
    desc,
    skinHex,
    hairColor,
    outfitColor,
    hairStyle,
    outfitStyle,
    brows,
    eyes,
    nose,
    mouth,
    modelUrl,
    faceOffsetY,
    faceOffsetZ,
    faceOffsetScale,
  ]);

  if (!open) return null;

  const handleClose = () => {
    setPinInput("");
    setPinError(false);
    setUnlocked(false);
    onClose();
  };

  const handleUnlock = () => {
    if (pinInput === adminPin) {
      setUnlocked(true);
      setPinError(false);
      setPinInput("");
    } else {
      setPinError(true);
    }
  };

  const loadIntoEditor = (idx: number) => {
    const ch = characters[idx];
    if (!ch) return;
    setEditingIndex(idx);
    setName(ch.name || "");
    setDesc(ch.desc || "");
    setSkinHex(ch.skin?.face || "#ffe6dc");
    setHairColor(ch.hairColor || "#3a232b");
    setOutfitColor(ch.outfitColor || "#f472b6");
    setHairStyle(ch.hairStyle || "sakura_bob");
    setOutfitStyle(ch.outfitStyle || inferDefaultOutfit(ch.hairStyle || "sakura_bob"));
    setBrows(ch.target?.brows || "brow_willow");
    setEyes(ch.target?.eyes || "eye_anime_big");
    setNose(ch.target?.nose || "nose_dot");
    setMouth(ch.target?.mouth || "mouth_smile_soft");
    setModelUrl(ch.modelUrl || "");
    setModelFileName(ch.modelUrl ? ch.modelUrl.split("/").pop() || "Model 3D" : "");
    setFaceOffsetY(ch.faceOverlayOffset?.y ?? 0.22);
    setFaceOffsetZ(ch.faceOverlayOffset?.z ?? 0.14);
    setFaceOffsetScale(ch.faceOverlayOffset?.scale ?? 0.88);
  };

  const handleSaveChar = () => {
    const next = [...characters];
    if (editingIndex !== null && editingIndex >= 0 && editingIndex < next.length) {
      next[editingIndex] = draftChar;
      setEditingIndex(null);
      onNotify("Đã cập nhật nhân vật.");
    } else {
      next.push(draftChar);
      onNotify("Đã thêm nhân vật mới vào xưởng.");
    }
    onSaveCharacters(next);
  };

  const handleDeleteChar = (idx: number) => {
    if (characters.length <= 1) {
      onNotify("Cần giữ lại ít nhất 1 nhân vật.");
      return;
    }
    const next = characters.filter((_, i) => i !== idx);
    if (editingIndex === idx) setEditingIndex(null);
    onSaveCharacters(next);
    onNotify("Đã xóa nhân vật.");
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(characters, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "xteam_mini_game_characters.json";
    a.click();
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].target) {
          onSaveCharacters(parsed);
          onNotify(`Đã nhập ${parsed.length} nhân vật.`);
        } else {
          onNotify("File JSON không đúng định dạng nhân vật.");
        }
      } catch {
        onNotify("Không thể đọc file JSON.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  // PIN Lock Modal
  if (!unlocked) {
    return (
      <div className="fixed inset-0 z-50 bg-atelier-950/80 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="washi-surface text-sumi-900 rounded-xl w-full max-w-xs p-6 shadow-2xl border border-washi-300">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-shu-500" />
              <h3 className="font-display text-lg font-bold">Xưởng Quản Trị</h3>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="p-1 text-sumi-500 hover:text-sumi-900 cursor-pointer"
              aria-label="Đóng"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-sumi-500 mb-3">
            Nhập mã PIN để quản lý nhân vật 3D và âm thanh (mặc định: 1234).
          </p>

          <input
            type="password"
            maxLength={8}
            value={pinInput}
            onChange={(e) => {
              setPinInput(e.target.value);
              setPinError(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleUnlock();
            }}
            placeholder="••••"
            autoFocus
            className="w-full px-3 py-2.5 rounded-lg bg-white border border-washi-300 text-center text-lg font-bold tracking-[0.35em] focus:outline-none focus:border-shu-500"
          />

          {pinError && (
            <p className="text-xs font-semibold text-shu-600 mt-2 text-center">
              Mã PIN không đúng.
            </p>
          )}

          <div className="flex gap-2 mt-4">
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 py-2 rounded-lg border border-washi-300 text-xs font-semibold text-sumi-700 hover:bg-washi-200 transition cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleUnlock}
              className="flex-1 py-2 rounded-lg bg-shu-500 hover:bg-shu-600 text-washi-50 text-xs font-semibold transition cursor-pointer"
            >
              Mở khóa
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-atelier-950/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5">
      <div className="bg-atelier-900 border border-washi-200/15 rounded-xl w-full max-w-6xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-washi-100">
        {/* Header */}
        <div className="px-5 py-4 border-b border-washi-200/12 flex items-center justify-between gap-3 bg-atelier-950/60">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-washi-50">
              Xưởng Quản Trị XTEAM MINI GAME
            </h2>
            <p className="text-xs text-washi-300/70">
              Chỉnh sửa nhân vật 3D trực tiếp, quản lý nhạc nền và cài đặt hệ thống
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-washi-200/20 text-xs font-semibold text-washi-200 hover:bg-washi-100/10 transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Đóng</span>
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 py-2.5 border-b border-washi-200/12 flex gap-2 bg-atelier-950/35">
          {[
            { id: "chars", label: `Nhân vật (${characters.length})` },
            { id: "bgm", label: "Nhạc nền" },
            { id: "settings", label: "Cài đặt" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as "chars" | "bgm" | "settings")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === tab.id
                  ? "bg-shu-500 text-washi-50"
                  : "text-washi-200/75 hover:bg-washi-100/10"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 atelier-scroll space-y-6">
          {activeTab === "chars" && (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 bg-atelier-950/55 border border-washi-200/12 rounded-xl p-4 sm:p-5">
                {/* Live 3D Preview */}
                <div className="lg:col-span-4 flex flex-col">
                  <div className="relative h-72 sm:h-80 rounded-lg overflow-hidden bg-atelier-900 border border-washi-200/12">
                    <span className="absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded bg-atelier-950/80 border border-kintsugi-400/40 text-[10px] font-semibold text-kintsugi-400">
                      Xem trước 3D · Kéo để xoay
                    </span>
                    <KokeshiStage3D
                      character={draftChar}
                      features={draftChar.target}
                      phase="memorize"
                      compact
                    />
                  </div>
                  <div className="mt-2.5 text-center">
                    <div className="font-display text-base font-bold text-washi-50">
                      {draftChar.name}
                    </div>
                    <div className="text-xs text-washi-300/70">{draftChar.desc}</div>
                  </div>
                </div>

                {/* Form Controls */}
                <div className="lg:col-span-8 space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-washi-200/80 font-semibold mb-1">
                        Tên nhân vật
                      </label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-atelier-900 border border-washi-200/20 text-washi-50 focus:outline-none focus:border-kintsugi-400"
                      />
                    </div>
                    <div>
                      <label className="block text-washi-200/80 font-semibold mb-1">
                        Mô tả ngắn
                      </label>
                      <input
                        type="text"
                        value={desc}
                        onChange={(e) => setDesc(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-atelier-900 border border-washi-200/20 text-washi-50 focus:outline-none focus:border-kintsugi-400"
                      />
                    </div>
                  </div>

                  {/* Color pickers (Hair & Outfit tint work LIVE on 3D VRM models too; Skin only for procedural) */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[
                      ...(!modelUrl
                        ? [
                            {
                              label: "Màu da",
                              val: skinHex,
                              set: setSkinHex,
                              presets: SKIN_PRESETS,
                            },
                          ]
                        : []),
                      {
                        label: "Màu tóc (3D)",
                        val: hairColor,
                        set: setHairColor,
                        presets: ["#ffffff", ...HAIR_PRESETS.slice(0, 4)],
                      },
                      {
                        label: "Màu áo (3D)",
                        val: outfitColor,
                        set: setOutfitColor,
                        presets: ["#ffffff", ...OUTFIT_PRESETS.slice(0, 4)],
                      },
                    ].map((c) => (
                      <div
                        key={c.label}
                        className="rounded-lg bg-atelier-900/90 border border-washi-200/12 p-3"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-semibold text-washi-100">{c.label}</span>
                          <span className="text-[10px] text-washi-300/70 uppercase">
                            {c.val}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={c.val}
                            onChange={(e) => c.set(e.target.value)}
                            className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
                          />
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {c.presets.map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                onClick={() => c.set(hex)}
                                className={`w-5 h-5 rounded-full border cursor-pointer transition ${
                                  c.val.toLowerCase() === hex
                                    ? "border-kintsugi-400 scale-110"
                                    : "border-washi-200/30"
                                }`}
                                style={{ backgroundColor: hex }}
                                aria-label={`Chọn màu ${hex}`}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Style & 4 parts selectors */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {!modelUrl && (
                      <>
                    <div>
                      <label className="block text-washi-200/80 font-semibold mb-1">
                        Kiểu tóc ({HAIR_STYLE_LIST.length})
                      </label>
                      <select
                        value={hairStyle}
                        onChange={(e) => setHairStyle(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg bg-atelier-900 border border-washi-200/20 text-washi-50"
                      >
                        {HAIR_STYLE_LIST.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-washi-200/80 font-semibold mb-1">
                        Trang phục ({OUTFIT_STYLE_LIST.length})
                      </label>
                      <select
                        value={outfitStyle}
                        onChange={(e) => setOutfitStyle(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg bg-atelier-900 border border-washi-200/20 text-washi-50"
                      >
                        {OUTFIT_STYLE_LIST.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>
                      </>
                    )}

                    {(
                      [
                        { key: "brows" as PartKey, val: brows, set: setBrows },
                        { key: "eyes" as PartKey, val: eyes, set: setEyes },
                        { key: "nose" as PartKey, val: nose, set: setNose },
                        { key: "mouth" as PartKey, val: mouth, set: setMouth },
                      ] as const
                    ).map((item) => (
                      <div key={item.key}>
                        <label className="block text-washi-200/80 font-semibold mb-1">
                          {PART_META[item.key].label} ({PARTS[item.key].length})
                        </label>
                        <select
                          value={item.val}
                          onChange={(e) => item.set(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-lg bg-atelier-900 border border-washi-200/20 text-washi-50"
                        >
                          {PARTS[item.key].map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>

                  {/* VTuber .vrm / .glb 3D Model Upload & Face Calibration */}
                  <div className="rounded-lg bg-atelier-900/90 border border-kintsugi-400/25 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-kintsugi-400">
                          Model 3D VTuber (.vrm / .glb)
                        </span>
                        <span className="text-[11px] text-washi-300/65 ml-2">
                          {modelFileName || "Đang dùng tượng 3D mặc định"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-kintsugi-500/20 hover:bg-kintsugi-500/30 border border-kintsugi-400/40 text-kintsugi-400 font-semibold cursor-pointer transition">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Tải .vrm / .glb</span>
                          <input
                            type="file"
                            accept=".vrm,.glb"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const blobUrl = URL.createObjectURL(file);
                              setModelUrl(blobUrl);
                              setModelFileName(file.name);
                              onNotify(`Đã nạp model 3D: ${file.name}`);
                              e.target.value = "";
                            }}
                          />
                        </label>
                        {modelUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setModelUrl("");
                              setModelFileName("");
                            }}
                            className="px-2.5 py-1.5 rounded-md border border-shu-500/40 text-shu-500 hover:bg-shu-500/15 font-semibold cursor-pointer"
                          >
                            Gỡ model
                          </button>
                        )}
                      </div>
                    </div>

                    {modelUrl && !modelUrl.toLowerCase().endsWith(".vrm") && (
                      <div className="grid grid-cols-3 gap-3 pt-2 border-t border-washi-200/10">
                        <div>
                          <div className="flex justify-between text-[10px] text-washi-300/75 mb-1">
                            <span>Độ cao mặt (Y)</span>
                            <span>{faceOffsetY.toFixed(2)}</span>
                          </div>
                          <input
                            type="range"
                            min={-0.6}
                            max={1.0}
                            step={0.02}
                            value={faceOffsetY}
                            onChange={(e) => setFaceOffsetY(Number(e.target.value))}
                            className="w-full accent-kintsugi-400"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-[10px] text-washi-300/75 mb-1">
                            <span>Độ nhô mặt (Z)</span>
                            <span>{faceOffsetZ.toFixed(2)}</span>
                          </div>
                          <input
                            type="range"
                            min={-0.4}
                            max={0.8}
                            step={0.02}
                            value={faceOffsetZ}
                            onChange={(e) => setFaceOffsetZ(Number(e.target.value))}
                            className="w-full accent-kintsugi-400"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-[10px] text-washi-300/75 mb-1">
                            <span>Cỡ nét mặt</span>
                            <span>{faceOffsetScale.toFixed(2)}x</span>
                          </div>
                          <input
                            type="range"
                            min={0.35}
                            max={1.5}
                            step={0.02}
                            value={faceOffsetScale}
                            onChange={(e) => setFaceOffsetScale(Number(e.target.value))}
                            className="w-full accent-kintsugi-400"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Form Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSaveChar}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-matsu-500 hover:bg-matsu-600 text-washi-50 font-semibold transition cursor-pointer"
                      >
                        {editingIndex !== null ? (
                          <>
                            <Save className="w-3.5 h-3.5" />
                            <span>Lưu thay đổi</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" />
                            <span>Thêm nhân vật</span>
                          </>
                        )}
                      </button>

                      {editingIndex !== null && (
                        <button
                          type="button"
                          onClick={() => setEditingIndex(null)}
                          className="px-3.5 py-2 rounded-lg border border-washi-200/20 text-washi-200 hover:bg-washi-100/10 font-semibold cursor-pointer"
                        >
                          Hủy sửa
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onSaveCharacters(structuredClone(DEFAULT_CHARACTERS));
                        setEditingIndex(null);
                        onNotify("Đã khôi phục 10 nhân vật gốc.");
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-kintsugi-400/35 text-kintsugi-400 hover:bg-kintsugi-500/10 font-semibold transition cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Khôi phục 10 mặt gốc</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Character Library */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h3 className="font-display text-base font-bold text-washi-50">
                    Thư viện nhân vật ({characters.length})
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportJson}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-washi-200/20 text-xs font-semibold hover:bg-washi-100/10 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Xuất JSON</span>
                    </button>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-matsu-500/50 bg-matsu-500/15 text-xs font-semibold text-washi-50 hover:bg-matsu-500/25 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Nhập JSON</span>
                      <input
                        type="file"
                        accept=".json,application/json"
                        onChange={handleImportJson}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                  {characters.map((ch, idx) => (
                    <div
                      key={`${ch.name}-${idx}`}
                      className={`rounded-lg p-3 border transition flex flex-col items-center text-center ${
                        editingIndex === idx
                          ? "bg-atelier-800 border-kintsugi-400"
                          : "bg-atelier-950/60 border-washi-200/12"
                      }`}
                    >
                      <CharacterAvatarThumb
                        character={ch}
                        className="w-24 h-24 mb-2 shadow-md"
                      />
                      <div className="flex items-center justify-center gap-1.5 w-full">
                        <span className="font-display text-sm font-bold text-washi-50 truncate">
                          {ch.name}
                        </span>
                        {ch.modelUrl && (
                          <span className="px-1.5 py-0.5 rounded bg-kintsugi-500/20 border border-kintsugi-400/35 text-[9px] font-bold text-kintsugi-400 shrink-0">
                            3D VRM
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-washi-300/70 line-clamp-2 min-h-[28px] w-full mt-0.5 mb-2 leading-snug">
                        {ch.desc}
                      </div>
                      <div className="flex items-center gap-1.5 w-full">
                        <button
                          type="button"
                          onClick={() => loadIntoEditor(idx)}
                          className="flex-1 inline-flex items-center justify-center gap-1 py-1 rounded bg-washi-100/10 hover:bg-washi-100/20 text-[11px] font-semibold cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Sửa</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteChar(idx)}
                          className="flex-1 inline-flex items-center justify-center gap-1 py-1 rounded bg-shu-500/20 hover:bg-shu-500/35 text-shu-500 text-[11px] font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Xóa</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {activeTab === "bgm" && (
            <div className="space-y-4 w-full">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(
                  [
                    {
                      id: "off",
                      title: "Tắt nhạc nền",
                      desc: "Chỉ giữ hiệu ứng âm thanh",
                    },
                    {
                      id: "builtin",
                      title: "Giai điệu Sakura",
                      desc: "Ngũ cung Nhật Bản êm dịu",
                    },
                    {
                      id: "file",
                      title: "Tải nhạc riêng",
                      desc: "Hỗ trợ .mp3, .wav, .ogg",
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setBgmMode(item.id);
                      audioEngine.bgmMode = item.id;
                      if (audioEngine.isBgmPlaying()) {
                        audioEngine.startBgm();
                        setBgmPlaying(audioEngine.isBgmPlaying());
                      }
                    }}
                    className={`rounded-lg p-4 text-left border transition cursor-pointer ${
                      bgmMode === item.id
                        ? "bg-shu-500/15 border-shu-500 text-washi-50"
                        : "bg-atelier-950/60 border-washi-200/12 text-washi-200 hover:border-washi-200/30"
                    }`}
                  >
                    <div className="font-semibold text-sm">{item.title}</div>
                    <div className="text-xs text-washi-300/70 mt-1">{item.desc}</div>
                  </button>
                ))}
              </div>

              <label className="flex items-center justify-between gap-3 p-4 rounded-lg border border-dashed border-kintsugi-400/40 bg-atelier-950/40 cursor-pointer hover:bg-atelier-950/70 transition">
                <div>
                  <div className="text-sm font-semibold text-washi-50">
                    Chọn tệp nhạc từ máy
                  </div>
                  <div className="text-xs text-washi-300/70 mt-0.5">
                    {bgmFileName || "Chưa chọn tệp (.mp3, .wav, .ogg)"}
                  </div>
                </div>
                <span className="px-3.5 py-2 rounded-lg bg-washi-100/10 text-xs font-semibold">
                  Tải tệp
                </span>
                <input
                  type="file"
                  accept="audio/*,.mp3,.wav,.ogg"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    audioEngine.setCustomBgmFile(file);
                    setBgmFileName(file.name);
                    setBgmMode("file");
                    onNotify(`Đã tải nhạc nền: ${file.name}`);
                  }}
                />
              </label>

              <div className="p-4 rounded-lg bg-atelier-950/60 border border-washi-200/12 flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex-1">
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <Volume2 className="w-3.5 h-3.5 text-kintsugi-400" />
                      Âm lượng nhạc nền
                    </span>
                    <span className="text-kintsugi-400 font-bold">{bgmVol}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={bgmVol}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setBgmVol(val);
                      audioEngine.setBgmVolume(val / 100);
                    }}
                    className="w-full accent-shu-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.init();
                    if (bgmPlaying) {
                      audioEngine.stopBgm();
                      setBgmPlaying(false);
                    } else {
                      if (bgmMode === "off") {
                        onNotify("Chọn Giai điệu Sakura hoặc tải nhạc để nghe thử.");
                        return;
                      }
                      if (bgmMode === "file" && !audioEngine.hasCustomFile()) {
                        onNotify("Hãy chọn tệp nhạc trước.");
                        return;
                      }
                      audioEngine.startBgm();
                      setBgmPlaying(audioEngine.isBgmPlaying());
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-washi-100/10 hover:bg-washi-100/20 text-xs font-semibold cursor-pointer"
                >
                  {bgmPlaying ? (
                    <>
                      <Square className="w-3.5 h-3.5" />
                      <span>Dừng nghe</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>Nghe thử</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {activeTab === "settings" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
              <div className="p-4 rounded-lg bg-atelier-950/60 border border-washi-200/12 space-y-3">
                <h4 className="font-semibold text-sm text-washi-50">
                  Đổi mã PIN quản trị
                </h4>
                <input
                  type="password"
                  maxLength={8}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="Nhập mã PIN mới"
                  className="w-full px-3 py-2 rounded-lg bg-atelier-900 border border-washi-200/20 text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newPin.trim()) {
                      onNotify("Vui lòng nhập mã PIN mới.");
                      return;
                    }
                    onChangePin(newPin.trim());
                    setNewPin("");
                    onNotify("Đã cập nhật mã PIN mới.");
                  }}
                  className="px-4 py-2 rounded-lg bg-shu-500 hover:bg-shu-600 text-xs font-semibold text-washi-50 cursor-pointer"
                >
                  Lưu mã PIN
                </button>
              </div>

              <div className="p-4 rounded-lg bg-atelier-950/60 border border-washi-200/12 space-y-3">
                <h4 className="font-semibold text-sm text-washi-50">
                  Đặt lại kỷ lục
                </h4>
                <p className="text-xs text-washi-300/70">
                  Xóa điểm kỷ lục cao nhất đang lưu trên trình duyệt này.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onResetHighScore();
                    onNotify("Đã đặt lại kỷ lục về 0.");
                  }}
                  className="px-4 py-2 rounded-lg border border-shu-500/50 text-shu-500 hover:bg-shu-500/15 text-xs font-semibold cursor-pointer"
                >
                  Đặt lại kỷ lục
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import React from "react";
import { Eye, RotateCcw, Check } from "lucide-react";
import { PART_KEYS, PART_META } from "@/data/parts";
import { FacePart, PartKey, SelectedPartsMap } from "@/lib/gameTypes";

interface PartBuilderTrayProps {
  pools: Record<PartKey, FacePart[]>;
  selected: SelectedPartsMap;
  activePart?: PartKey | null;
  onFocusPart?: (partKey: PartKey | null) => void;
  onSelect: (partKey: PartKey, part: FacePart) => void;
  onClear: () => void;
  onSubmit: () => void;
  onPeek: () => void;
  peeksLeft: number;
  isPeeking: boolean;
}

export default function PartBuilderTray({
  pools,
  selected,
  activePart = null,
  onFocusPart,
  onSelect,
  onClear,
  onSubmit,
  onPeek,
  peeksLeft,
  isPeeking,
}: PartBuilderTrayProps) {
  const chosenCount = PART_KEYS.filter((k) => Boolean(selected[k])).length;
  const isReady = chosenCount === 4;

  return (
    <div className="urushi-panel rounded-xl p-3 sm:p-4 [@media(max-height:520px)]:p-1.5 [@media(max-height:400px)]:p-1 flex flex-col gap-2.5 [@media(max-height:520px)]:gap-1 [@media(max-height:400px)]:gap-0.5 shadow-2xl max-h-[calc(100dvh-76px)]">
      <div className="flex items-center justify-between gap-2 pb-2 [@media(max-height:520px)]:pb-0.5 border-b border-washi-200/15">
        <div className="flex items-baseline gap-2">
          <h3 className="font-display text-sm sm:text-base [@media(max-height:520px)]:text-xs font-bold text-washi-50 tracking-wide">
            Khay nét mặt
          </h3>
          <span className="text-[11px] [@media(max-height:520px)]:text-[10px] text-washi-200/70">
            Đã chọn {chosenCount}/4
          </span>
        </div>

        <button
          type="button"
          onClick={onPeek}
          disabled={peeksLeft <= 0 || isPeeking}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 [@media(max-height:520px)]:px-2 [@media(max-height:520px)]:py-0.5 rounded-md border border-kintsugi-400/40 bg-kintsugi-500/10 text-kintsugi-400 text-[11px] [@media(max-height:520px)]:text-[10px] font-semibold hover:bg-kintsugi-500/20 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
          title="Hé nhìn lại khuôn mặt gốc trong 1.5 giây (trừ 20% điểm thưởng màn này)"
        >
          <Eye className="w-3.5 h-3.5 [@media(max-height:520px)]:w-3 [@media(max-height:520px)]:h-3" />
          <span>{isPeeking ? "Đang nhìn..." : `Thoáng nhìn (${peeksLeft})`}</span>
        </button>
      </div>

      {/* 4 compact part rows designed to fit 1280x800 AND short mobile landscape (740x360 / 667x375 / 844x390) with zero scrolling */}
      <div className="flex flex-col gap-2 [@media(max-height:520px)]:gap-1 [@media(max-height:400px)]:gap-0.5">
        {PART_KEYS.map((partKey) => {
          const meta = PART_META[partKey];
          const pool = pools[partKey] || [];
          const current = selected[partKey];
          const gridCols =
            pool.length <= 4
              ? "grid-cols-4"
              : pool.length <= 6
                ? "grid-cols-6"
                : "grid-cols-4 sm:grid-cols-8";

          const isFocused = activePart === partKey;

          return (
            <div
              key={partKey}
              onMouseEnter={() => onFocusPart?.(partKey)}
              onMouseLeave={() => onFocusPart?.(null)}
              style={{
                borderColor: isFocused
                  ? meta.accentColor
                  : "rgba(232, 220, 197, 0.12)",
                boxShadow: isFocused
                  ? `0 0 18px ${meta.accentColor}26`
                  : undefined,
              }}
              className="rounded-lg bg-atelier-950/65 border px-2.5 py-2 [@media(max-height:520px)]:px-1.5 [@media(max-height:520px)]:py-0.5 transition-all duration-200"
            >
              <div className="flex items-center justify-between mb-1.5 [@media(max-height:520px)]:mb-0.5 px-0.5">
                <div className="flex items-center gap-1.5">
                  <span
                    style={{
                      backgroundColor: `${meta.accentColor}22`,
                      borderColor: `${meta.accentColor}66`,
                      color: meta.accentColor,
                    }}
                    className="w-5 h-5 [@media(max-height:520px)]:w-3.5 [@media(max-height:520px)]:h-3.5 rounded border flex items-center justify-center font-display text-[11px] [@media(max-height:520px)]:text-[8px] font-bold"
                  >
                    {meta.kanji}
                  </span>
                  <span className="text-xs [@media(max-height:520px)]:text-[10px] font-semibold text-washi-50">
                    {meta.label}
                  </span>
                  <span
                    style={{ backgroundColor: meta.accentColor }}
                    className="w-1.5 h-1.5 rounded-full opacity-85"
                  />
                </div>
                <span
                  style={current ? { color: meta.accentColor } : undefined}
                  className={`text-[11px] [@media(max-height:520px)]:text-[9px] font-medium ${
                    current ? "" : "text-washi-300/45"
                  }`}
                >
                  {current ? current.label : "Chưa chọn"}
                </span>
              </div>

              <div className={`grid ${gridCols} gap-1.5 [@media(max-height:520px)]:gap-1`}>
                {pool.map((item) => {
                  const isSelected = current?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelect(partKey, item)}
                      title={item.label}
                      className={`group relative min-w-0 flex flex-col items-center justify-center px-1 [@media(max-height:520px)]:px-0.5 py-1 [@media(max-height:520px)]:py-0.5 rounded-md border transition cursor-pointer touch-manipulation ${
                        isSelected
                          ? "bg-white border-shu-500 ring-2 ring-shu-500/45 shadow-sm"
                          : "washi-surface border-washi-300 hover:bg-white hover:border-kintsugi-500"
                      }`}
                    >
                      <svg
                        viewBox={meta.viewBox}
                        className="w-10 h-6 sm:w-11 sm:h-7 [@media(max-height:520px)]:w-full [@media(max-height:520px)]:max-w-[28px] [@media(max-height:520px)]:h-4 [@media(max-height:390px)]:h-3.5 pointer-events-none"
                        xmlns="http://www.w3.org/2000/svg"
                        dangerouslySetInnerHTML={{ __html: item.svg }}
                      />
                      <span
                        className={`text-[9px] font-semibold mt-0.5 truncate max-w-full leading-tight [@media(max-height:470px)]:hidden ${
                          isSelected ? "text-shu-600" : "text-sumi-700"
                        }`}
                      >
                        {item.label}
                      </span>
                      {isSelected && (
                        <span className="absolute top-0.5 right-0.5 w-3 h-3 rounded-full bg-shu-500 text-washi-50 flex items-center justify-center">
                          <Check className="w-2 h-2 stroke-[3]" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Actions */}
      <div className="flex items-center justify-between gap-2 pt-2 [@media(max-height:520px)]:pt-1 border-t border-washi-200/15">
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1.5 px-3 py-2 [@media(max-height:520px)]:px-2.5 [@media(max-height:520px)]:py-1 rounded-lg border border-washi-200/20 text-washi-200 hover:bg-washi-100/10 text-xs [@media(max-height:520px)]:text-[11px] font-semibold transition cursor-pointer touch-manipulation"
        >
          <RotateCcw className="w-3.5 h-3.5 [@media(max-height:520px)]:w-3 [@media(max-height:520px)]:h-3" />
          <span>Chọn lại</span>
        </button>

        <button
          type="button"
          onClick={onSubmit}
          disabled={!isReady}
          className="flex-1 sm:flex-none min-w-[170px] [@media(max-height:520px)]:min-w-[140px] inline-flex items-center justify-center gap-2 px-5 py-2 [@media(max-height:520px)]:px-3.5 [@media(max-height:520px)]:py-1 rounded-lg bg-shu-500 hover:bg-shu-600 disabled:bg-atelier-700 disabled:text-washi-300/40 text-washi-50 font-semibold text-xs sm:text-sm [@media(max-height:520px)]:text-xs shadow-lg transition cursor-pointer disabled:cursor-not-allowed touch-manipulation"
        >
          <span className="font-display text-sm [@media(max-height:520px)]:text-xs leading-none border border-current px-1 py-0.5 rounded-sm">
            印
          </span>
          <span>Xác nhận gương mặt</span>
        </button>
      </div>
    </div>
  );
}

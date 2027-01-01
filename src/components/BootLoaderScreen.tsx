"use client";

import React from "react";
import { Sparkles } from "lucide-react";
import { BootProgress } from "@/lib/vrmAssetCache";

interface BootLoaderScreenProps {
  progress: BootProgress;
}

function formatMB(bytes: number): string {
  if (!bytes || bytes <= 0) return "0.0";
  return (bytes / (1024 * 1024)).toFixed(1);
}

export default function BootLoaderScreen({ progress }: BootLoaderScreenProps) {
  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-atelier-950 text-washi-100 px-6 select-none overflow-hidden"
      role="status"
      aria-live="polite"
    >
      {/* Subtle Kyoto Atelier backdrop */}
      <div
        className="absolute inset-0 bg-cover bg-center opacity-25 scale-105 pointer-events-none"
        style={{ backgroundImage: "url('/textures/kyoto-atelier-bg.jpg')" }}
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(circle at 50% 45%, rgba(212, 160, 57, 0.12) 0%, rgba(15, 22, 30, 0.88) 58%, rgba(10, 15, 22, 0.98) 100%)",
        }}
      />

      <div className="relative z-10 w-full max-w-md urushi-panel rounded-2xl p-6 sm:p-8 [@media(max-height:520px)]:p-4 border border-kintsugi-400/30 shadow-2xl flex flex-col items-center text-center">
        {/* Kintsugi Gold Halo + App Icon */}
        <div className="relative w-20 h-20 [@media(max-height:520px)]:w-14 [@media(max-height:520px)]:h-14 mb-4 [@media(max-height:520px)]:mb-2 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full border-2 border-kintsugi-400/20" />
          <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-kintsugi-400 border-r-shu-500 animate-spin" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icon.png"
            alt="XTEAM MINI GAME"
            className="w-14 h-14 [@media(max-height:520px)]:w-10 [@media(max-height:520px)]:h-10 rounded-xl object-cover shadow-lg border border-kintsugi-400/40"
          />
        </div>

        <div className="inline-flex items-center gap-1.5 text-[11px] [@media(max-height:520px)]:text-[10px] font-semibold uppercase tracking-widest text-kintsugi-400 mb-1">
          <Sparkles className="w-3.5 h-3.5" />
          <span>XTEAM MINI GAME</span>
        </div>

        <h1 className="font-display text-2xl sm:text-3xl [@media(max-height:520px)]:text-lg font-bold text-washi-50 tracking-tight mb-1">
          Đoán Mặt · Kentama 3D
        </h1>

        <p className="text-xs [@media(max-height:520px)]:text-[11px] text-washi-200/75 mb-5 [@media(max-height:520px)]:mb-3">
          Nạp trước toàn bộ mô hình 3D vào bộ nhớ đệm để chuyển màn tức thì không giật lag
        </p>

        {/* Progress Bar */}
        <div className="w-full space-y-2 [@media(max-height:520px)]:space-y-1">
          <div className="flex items-center justify-between text-xs [@media(max-height:520px)]:text-[11px]">
            <span className="text-washi-200/85 font-medium truncate pr-2">
              {progress.statusText}
            </span>
            <span className="font-display font-bold text-kintsugi-400 tabular-nums shrink-0">
              {progress.percent}%
            </span>
          </div>

          <div className="w-full h-2.5 [@media(max-height:520px)]:h-2 rounded-full bg-atelier-950 border border-washi-200/15 overflow-hidden p-[1px]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-shu-500 via-kintsugi-400 to-amber-300 transition-[width] duration-150 ease-out shadow-[0_0_12px_rgba(212,160,57,0.55)]"
              style={{ width: `${progress.percent}%` }}
            />
          </div>

          {progress.totalBytes > 0 && (
            <div className="flex items-center justify-between text-[10px] text-washi-300/60 tabular-nums">
              <span>Cache tự động cho lần mở sau</span>
              <span>
                {formatMB(progress.loadedBytes)} / {formatMB(progress.totalBytes)} MB
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

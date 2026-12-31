"use client";

import React, { useEffect, useState } from "react";
import { CharacterData } from "@/lib/gameTypes";
import {
  getCachedVrmThumbnail,
  renderRealVrmThumbnail,
} from "@/lib/vrmThumbnailer";
import { buildFaceSVGString } from "@/data/characters";

interface CharacterAvatarThumbProps {
  character: CharacterData;
  className?: string;
}

export default function CharacterAvatarThumb({
  character,
  className = "w-24 h-24",
}: CharacterAvatarThumbProps) {
  const [src, setSrc] = useState<string | null>(() =>
    getCachedVrmThumbnail(character)
  );

  useEffect(() => {
    let cancelled = false;
    const cached = getCachedVrmThumbnail(character);
    if (cached) {
      setSrc(cached);
      return;
    }

    if (!character.modelUrl) {
      setSrc(null);
      return;
    }

    renderRealVrmThumbnail(character).then((url) => {
      if (!cancelled && url) setSrc(url);
    });

    return () => {
      cancelled = true;
    };
  }, [
    character,
    character.modelUrl,
    character.hairColor,
    character.outfitColor,
    character.target.brows,
    character.target.eyes,
    character.target.nose,
    character.target.mouth,
  ]);

  return (
    <div
      className={`relative rounded-lg overflow-hidden border border-washi-200/20 bg-atelier-900 flex items-center justify-center ${className}`}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={character.name}
          className="w-full h-full object-cover select-none"
        />
      ) : character.modelUrl ? (
        <div className="flex flex-col items-center gap-1 text-[10px] text-kintsugi-400/80">
          <span className="w-4 h-4 rounded-full border-2 border-kintsugi-400/30 border-t-kintsugi-400 animate-spin" />
          <span>3D</span>
        </div>
      ) : (
        <div
          className="w-full h-full washi-surface p-1"
          dangerouslySetInnerHTML={{ __html: buildFaceSVGString(character) }}
        />
      )}
    </div>
  );
}

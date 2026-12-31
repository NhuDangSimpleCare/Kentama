"use client";

import React, { useState } from "react";
import { CharacterData } from "@/lib/gameTypes";
import { buildFaceSVGString } from "@/data/characters";

const STATIC_AVATAR_SLUGS = new Set([
  "sakura",
  "kenji",
  "yuki",
  "haruto",
  "aoi",
  "ren",
  "hina",
  "sota",
  "mei",
  "kaito",
  "reina",
]);

function getStaticAvatarPath(name: string): string | null {
  const slug = name.trim().toLowerCase();
  if (slug === "reina" || slug === "linh") return "/avatars/linh.jpg";
  if (STATIC_AVATAR_SLUGS.has(slug)) {
    return `/avatars/${slug}.webp`;
  }
  return null;
}

interface CharacterAvatarThumbProps {
  character: CharacterData;
  className?: string;
}

/**
 * Instant 0ms static 3D portrait avatar card (pre-captured WebP from the 3D VRM models).
 * Eliminates heavy offscreen WebGL/VRM loading in Admin Studio!
 */
export default function CharacterAvatarThumb({
  character,
  className = "w-24 h-24",
}: CharacterAvatarThumbProps) {
  const staticPath = getStaticAvatarPath(character.name);
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative rounded-lg overflow-hidden border border-washi-200/20 bg-atelier-900 flex items-center justify-center ${className}`}
    >
      {staticPath && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={staticPath}
          alt={character.name}
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover select-none"
        />
      ) : (
        <div
          className="w-full h-full washi-surface p-1"
          dangerouslySetInnerHTML={{ __html: buildFaceSVGString(character) }}
        />
      )}
    </div>
  );
}

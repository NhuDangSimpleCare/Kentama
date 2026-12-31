import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "XTEAM MINI GAME — Đoán Mặt · Kentama",
    short_name: "Kentama 3D",
    description:
      "Trò chơi Đoán Mặt · Kentama 3D — thử thách siêu trí nhớ với 10 nhân vật Anime VTuber Nhật Bản 3D tương tác xoay 360°.",
    start_url: "/",
    display: "standalone",
    background_color: "#0f161e",
    theme_color: "#0f161e",
    lang: "vi",
    icons: [
      {
        src: "/icon.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

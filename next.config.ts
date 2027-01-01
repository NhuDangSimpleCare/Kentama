import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["msedge-tts", "ws"],
};

export default nextConfig;

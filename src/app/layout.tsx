import type { Metadata } from "next";
import { Noto_Serif, Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";

const displayFont = Noto_Serif({
  subsets: ["latin", "vietnamese"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});

const sansFont = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "XTEAM MINI GAME — Đoán Mặt · Kentama",
  description:
    "Trò chơi Đoán Mặt · Kentama 3D — ghi nhớ và tái tạo gương mặt nhân vật Anime Nhật Bản 3D.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={`${displayFont.variable} ${sansFont.variable}`}>
      <body className="font-sans bg-atelier-950 text-washi-100 antialiased selection:bg-shu-500 selection:text-washi-50 overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}

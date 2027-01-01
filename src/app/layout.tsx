import type { Metadata, Viewport } from "next";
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

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://kentama.rikkeixteam.xyz";

export const viewport: Viewport = {
  themeColor: "#0f161e",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "XTEAM MINI GAME — Đoán Mặt · Kentama 3D",
    template: "%s | XTEAM MINI GAME — Đoán Mặt · Kentama",
  },
  description:
    "Chơi ngay Đoán Mặt · Kentama 3D của XTEAM MINI GAME! Ghi nhớ từng đường nét gương mặt 11 nhân vật Anime VTuber Nhật Bản 3D xoay 360° và ghép lại chính xác trước khi hết giờ.",
  keywords: [
    "Đoán Mặt Kentama",
    "Kentama 3D",
    "XTEAM MINI GAME",
    "game nhớ mặt 3D",
    "game ghép mặt anime",
    "Fukuwarai 3D",
    "VTuber 3D mini game",
    "trò chơi siêu trí nhớ",
    "minigame Nhật Bản",
  ],
  authors: [{ name: "XTEAM MINI GAME" }],
  creator: "XTEAM MINI GAME",
  publisher: "XTEAM MINI GAME",
  applicationName: "XTEAM MINI GAME — Đoán Mặt · Kentama",
  category: "games",
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: [
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/icon.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: ["/favicon-32x32.png"],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    locale: "vi_VN",
    url: "/",
    siteName: "XTEAM MINI GAME",
    title: "XTEAM MINI GAME — Đoán Mặt · Kentama 3D",
    description:
      "Thử thách siêu trí nhớ với 11 nhân vật Anime VTuber Nhật Bản 3D tương tác xoay 360°. Quan sát kỹ lông mày, đôi mắt, chiếc mũi, khóe miệng và tái tạo trước khi hết giờ!",
    images: [
      {
        url: "/og-thumbnail.jpg?v=2",
        width: 1200,
        height: 630,
        type: "image/jpeg",
        alt: "XTEAM MINI GAME — Đoán Mặt · Kentama 3D",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "XTEAM MINI GAME — Đoán Mặt · Kentama 3D",
    description:
      "Thử thách siêu trí nhớ với 11 nhân vật Anime VTuber Nhật Bản 3D xoay 360° — Đoán Mặt · Kentama!",
    images: ["/og-thumbnail.jpg?v=2"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

const gameJsonLd = {
  "@context": "https://schema.org",
  "@type": "VideoGame",
  name: "XTEAM MINI GAME — Đoán Mặt · Kentama",
  alternateName: ["Đoán Mặt Kentama", "Kentama 3D"],
  description:
    "Trò chơi ghi nhớ và tái tạo gương mặt 10 nhân vật Anime VTuber Nhật Bản 3D xoay 360° với 3 chế độ thử thách Tập Sự, Nghệ Nhân và Bậc Thầy.",
  genre: ["Memory Game", "Puzzle", "Casual", "Anime 3D"],
  inLanguage: "vi",
  playMode: "SinglePlayer",
  applicationCategory: "Game",
  operatingSystem: "Web Browser",
  image: `${SITE_URL}/og-thumbnail.jpg`,
  url: SITE_URL,
  author: {
    "@type": "Organization",
    name: "XTEAM MINI GAME",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={`${displayFont.variable} ${sansFont.variable}`}>
      <body className="font-sans bg-atelier-950 text-washi-100 antialiased selection:bg-shu-500 selection:text-washi-50 overflow-x-hidden">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(gameJsonLd) }}
        />
        {children}
      </body>
    </html>
  );
}

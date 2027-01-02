import { FacePart, PartKey } from "@/lib/gameTypes";

export const PART_KEYS: PartKey[] = ["brows", "eyes", "nose", "mouth"];

export const PART_META: Record<
  PartKey,
  { label: string; kanji: string; viewBox: string; accentColor: string }
> = {
  brows: {
    label: "Lông mày",
    kanji: "眉",
    viewBox: "46 68 108 26",
    accentColor: "#f5c558",
  },
  eyes: {
    label: "Đôi mắt",
    kanji: "目",
    viewBox: "48 84 104 38",
    accentColor: "#38bdf8",
  },
  nose: {
    label: "Chiếc mũi",
    kanji: "鼻",
    viewBox: "78 108 44 28",
    accentColor: "#fb7185",
  },
  mouth: {
    label: "Khóe miệng",
    kanji: "口",
    viewBox: "72 134 56 32",
    accentColor: "#f97316",
  },
};

/**
 * 44 freshly crafted Japanese Anime / VTuber facial parts
 * Designed specifically to harmonize with 3D VRoid VTuber faces (per-channel UV painting)
 * as well as crisp Washi tray previews.
 */
export const PARTS: Record<PartKey, FacePart[]> = {
  brows: [
    {
      id: "brow_willow",
      label: "Lá liễu",
      svg: `<path d="M56 84.5 Q71.5 75.2 88 80.6 Q73 79.6 56 84.5 Z" fill="#5c4741"/>
            <path d="M144 84.5 Q128.5 75.2 112 80.6 Q127 79.6 144 84.5 Z" fill="#5c4741"/>
            <path d="M60 83.2 Q72 77.2 85 80.8" stroke="#7d645c" stroke-width="1.3" stroke-linecap="round" fill="none" opacity="0.5"/>
            <path d="M140 83.2 Q128 77.2 115 80.8" stroke="#7d645c" stroke-width="1.3" stroke-linecap="round" fill="none" opacity="0.5"/>`,
    },
    {
      id: "brow_samurai",
      label: "Rậm nam tính",
      svg: `<path d="M54 81 L88 84 L87 88 L56 85 Z" fill="#2c2228"/>
            <path d="M146 81 L112 84 L113 88 L144 85 Z" fill="#2c2228"/>`,
    },
    {
      id: "brow_straight",
      label: "Ngang dịu",
      svg: `<path d="M56 82 Q72 80 88 82 Q72 83.5 56 82 Z" fill="#4a332d"/>
            <path d="M144 82 Q128 80 112 82 Q128 83.5 144 82 Z" fill="#4a332d"/>`,
    },
    {
      id: "brow_gentle_sad",
      label: "Rủ hiền",
      svg: `<path d="M55 86 Q70 81 87 77 Q71 83 55 86 Z" fill="#523730"/>
            <path d="M145 86 Q130 81 113 77 Q129 83 145 86 Z" fill="#523730"/>`,
    },
    {
      id: "brow_sharp",
      label: "Xếch sắc sảo",
      svg: `<path d="M56 76 L88 84 L86 86.5 L55 79 Z" fill="#2d2027"/>
            <path d="M144 76 L112 84 L114 86.5 L145 79 Z" fill="#2d2027"/>`,
    },
    {
      id: "brow_short",
      label: "Ngắn năng động",
      svg: `<path d="M62 81 Q73 77 84 81 Q73 83.5 62 81 Z" fill="#4a322c"/>
            <path d="M138 81 Q127 77 116 81 Q127 83.5 138 81 Z" fill="#4a322c"/>`,
    },
    {
      id: "brow_maro",
      label: "Chấm quý tộc",
      svg: `<ellipse cx="75" cy="80" rx="7.5" ry="4" fill="#3a2826"/>
            <ellipse cx="125" cy="80" rx="7.5" ry="4" fill="#3a2826"/>`,
    },
    {
      id: "brow_arched",
      label: "Cong kiêu kỳ",
      svg: `<path d="M55 84 Q69 71 88 79 Q71 75.5 55 84 Z" fill="#3c2624"/>
            <path d="M145 84 Q131 71 112 79 Q129 75.5 145 84 Z" fill="#3c2624"/>`,
    },
    {
      id: "brow_wavy",
      label: "Lượn sóng",
      svg: `<path d="M55 82 Q64 76 72 82 Q80 86 88 79" stroke="#4a322c" stroke-width="2.6" stroke-linecap="round" fill="none"/>
            <path d="M145 82 Q136 76 128 82 Q120 86 112 79" stroke="#4a322c" stroke-width="2.6" stroke-linecap="round" fill="none"/>`,
    },
    {
      id: "brow_notched",
      label: "Mày khía",
      svg: `<path d="M55 83 L67 80.5 M72 79.5 L88 77.5" stroke="#2d2027" stroke-width="3.2" stroke-linecap="round"/>
            <path d="M145 83 L133 80.5 M128 79.5 L112 77.5" stroke="#2d2027" stroke-width="3.2" stroke-linecap="round"/>`,
    },
  ],

  eyes: [
    {
      id: "eye_anime_big",
      label: "Lam ngọc",
      svg: `<defs>
              <linearGradient id="g_sapphire" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#1e1b4b"/>
                <stop offset="48%" stop-color="#3b5bdb"/>
                <stop offset="85%" stop-color="#60a5fa"/>
                <stop offset="100%" stop-color="#bae6fd"/>
              </linearGradient>
            </defs>
            <g>
              <ellipse cx="72" cy="103" rx="11" ry="12.5" fill="url(#g_sapphire)" stroke="#1e1b4b" stroke-width="1.4"/>
              <ellipse cx="72" cy="102" rx="4.6" ry="5.6" fill="#0f172a"/>
              <path d="M64 108 Q72 114 80 108" stroke="#e0f2fe" stroke-width="2.4" stroke-linecap="round" fill="none" opacity="0.9"/>
              <circle cx="67.5" cy="97.5" r="3.4" fill="#ffffff"/>
              <circle cx="77" cy="107.5" r="1.6" fill="#ffffff"/>
              <circle cx="65.5" cy="104" r="1.2" fill="#e0f2fe" opacity="0.85"/>
            </g>
            <g>
              <ellipse cx="128" cy="103" rx="11" ry="12.5" fill="url(#g_sapphire)" stroke="#1e1b4b" stroke-width="1.4"/>
              <ellipse cx="128" cy="102" rx="4.6" ry="5.6" fill="#0f172a"/>
              <path d="M120 108 Q128 114 136 108" stroke="#e0f2fe" stroke-width="2.4" stroke-linecap="round" fill="none" opacity="0.9"/>
              <circle cx="123.5" cy="97.5" r="3.4" fill="#ffffff"/>
              <circle cx="133" cy="107.5" r="1.6" fill="#ffffff"/>
              <circle cx="121.5" cy="104" r="1.2" fill="#e0f2fe" opacity="0.85"/>
            </g>`,
    },
    {
      id: "eye_sharp",
      label: "Bạc băng",
      svg: `<defs>
              <linearGradient id="g_ice" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#0f172a"/>
                <stop offset="50%" stop-color="#475569"/>
                <stop offset="90%" stop-color="#94a3b8"/>
                <stop offset="100%" stop-color="#e2e8f0"/>
              </linearGradient>
            </defs>
            <g>
              <ellipse cx="72" cy="103" rx="10" ry="11" fill="url(#g_ice)" stroke="#0f172a" stroke-width="1.5"/>
              <ellipse cx="72" cy="102" rx="3.4" ry="4.4" fill="#020617"/>
              <circle cx="68" cy="98.5" r="2.6" fill="#ffffff"/>
              <path d="M65 107.5 Q72 111.5 79 107.5" stroke="#f1f5f9" stroke-width="1.8" stroke-linecap="round" fill="none"/>
            </g>
            <g>
              <ellipse cx="128" cy="103" rx="10" ry="11" fill="url(#g_ice)" stroke="#0f172a" stroke-width="1.5"/>
              <ellipse cx="128" cy="102" rx="3.4" ry="4.4" fill="#020617"/>
              <circle cx="124" cy="98.5" r="2.6" fill="#ffffff"/>
              <path d="M121 107.5 Q128 111.5 135 107.5" stroke="#f1f5f9" stroke-width="1.8" stroke-linecap="round" fill="none"/>
            </g>`,
    },
    {
      id: "eye_happy_arc",
      label: "Híp cười",
      svg: `<path d="M58 106 Q72 93 86 105" stroke="#2c1f24" stroke-width="3.6" stroke-linecap="round" fill="none"/>
            <path d="M56 103 Q59 100 62 101" stroke="#2c1f24" stroke-width="2" stroke-linecap="round" fill="none"/>
            <path d="M114 105 Q128 93 142 106" stroke="#2c1f24" stroke-width="3.6" stroke-linecap="round" fill="none"/>
            <path d="M144 103 Q141 100 138 101" stroke="#2c1f24" stroke-width="2" stroke-linecap="round" fill="none"/>`,
    },
    {
      id: "eye_gentle_droop",
      label: "Hổ phách",
      svg: `<defs>
              <linearGradient id="g_amber" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#451a03"/>
                <stop offset="45%" stop-color="#b45309"/>
                <stop offset="85%" stop-color="#f59e0b"/>
                <stop offset="100%" stop-color="#fef08a"/>
              </linearGradient>
            </defs>
            <g>
              <ellipse cx="72" cy="103" rx="11" ry="12" fill="url(#g_amber)" stroke="#451a03" stroke-width="1.4"/>
              <ellipse cx="72" cy="102.5" rx="4.5" ry="5.4" fill="#291205"/>
              <path d="M64 108 Q72 113.5 80 108" stroke="#fef9c3" stroke-width="2.2" stroke-linecap="round" fill="none"/>
              <circle cx="67.5" cy="98" r="3.4" fill="#ffffff"/>
              <circle cx="76.5" cy="107" r="1.5" fill="#ffffff"/>
            </g>
            <g>
              <ellipse cx="128" cy="103" rx="11" ry="12" fill="url(#g_amber)" stroke="#451a03" stroke-width="1.4"/>
              <ellipse cx="128" cy="102.5" rx="4.5" ry="5.4" fill="#291205"/>
              <path d="M120 108 Q128 113.5 136 108" stroke="#fef9c3" stroke-width="2.2" stroke-linecap="round" fill="none"/>
              <circle cx="123.5" cy="98" r="3.4" fill="#ffffff"/>
              <circle cx="132.5" cy="107" r="1.5" fill="#ffffff"/>
            </g>`,
    },
    {
      id: "eye_wink",
      label: "Nháy tinh nghịch",
      svg: `<defs>
              <linearGradient id="g_teal" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#064e3b"/>
                <stop offset="50%" stop-color="#0d9488"/>
                <stop offset="90%" stop-color="#5eead4"/>
                <stop offset="100%" stop-color="#ccfbf1"/>
              </linearGradient>
            </defs>
            <g>
              <ellipse cx="72" cy="103" rx="11" ry="12" fill="url(#g_teal)" stroke="#064e3b" stroke-width="1.4"/>
              <ellipse cx="72" cy="102.5" rx="4.4" ry="5.2" fill="#042f2e"/>
              <circle cx="67.5" cy="98" r="3.3" fill="#ffffff"/>
              <circle cx="76.5" cy="107" r="1.5" fill="#ffffff"/>
            </g>
            <path d="M116 105 Q128 96 140 104" stroke="#2c1f24" stroke-width="3.6" stroke-linecap="round" fill="none"/>`,
    },
    {
      id: "eye_glasses",
      label: "Kính tri thức",
      svg: `<defs>
              <linearGradient id="g_navy" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#172554"/>
                <stop offset="55%" stop-color="#2563eb"/>
                <stop offset="100%" stop-color="#93c5fd"/>
              </linearGradient>
            </defs>
            <circle cx="72" cy="103" r="13" fill="rgba(255,255,255,0.22)" stroke="#475569" stroke-width="2.2"/>
            <circle cx="128" cy="103" r="13" fill="rgba(255,255,255,0.22)" stroke="#475569" stroke-width="2.2"/>
            <line x1="85" y1="103" x2="115" y2="103" stroke="#475569" stroke-width="2.2"/>
            <ellipse cx="72" cy="103" rx="8.5" ry="9.5" fill="url(#g_navy)"/>
            <circle cx="72" cy="103" r="3.6" fill="#0f172a"/>
            <circle cx="68.5" cy="99" r="2.4" fill="#ffffff"/>
            <ellipse cx="128" cy="103" rx="8.5" ry="9.5" fill="url(#g_navy)"/>
            <circle cx="128" cy="103" r="3.6" fill="#0f172a"/>
            <circle cx="124.5" cy="99" r="2.4" fill="#ffffff"/>`,
    },
    {
      id: "eye_starry",
      label: "Sao thiên hà",
      svg: `<defs>
              <linearGradient id="g_galaxy" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#1e1b4b"/>
                <stop offset="50%" stop-color="#6d28d9"/>
                <stop offset="90%" stop-color="#c084fc"/>
                <stop offset="100%" stop-color="#f5d0fe"/>
              </linearGradient>
            </defs>
            <g>
              <ellipse cx="72" cy="103" rx="11.2" ry="12.5" fill="url(#g_galaxy)" stroke="#1e1b4b" stroke-width="1.4"/>
              <path d="M72 95.5 L74 101 L79.5 103 L74 105 L72 110.5 L70 105 L64.5 103 L70 101 Z" fill="#fef08a"/>
              <circle cx="66.5" cy="97.5" r="2.5" fill="#ffffff"/>
              <circle cx="77" cy="108" r="1.4" fill="#ffffff"/>
            </g>
            <g>
              <ellipse cx="128" cy="103" rx="11.2" ry="12.5" fill="url(#g_galaxy)" stroke="#1e1b4b" stroke-width="1.4"/>
              <path d="M128 95.5 L130 101 L135.5 103 L130 105 L128 110.5 L126 105 L120.5 103 L126 101 Z" fill="#fef08a"/>
              <circle cx="122.5" cy="97.5" r="2.5" fill="#ffffff"/>
              <circle cx="133" cy="108" r="1.4" fill="#ffffff"/>
            </g>`,
    },
    {
      id: "eye_heart",
      label: "Hồng trái tim",
      svg: `<defs>
              <linearGradient id="g_ruby" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#4c0519"/>
                <stop offset="50%" stop-color="#e11d48"/>
                <stop offset="90%" stop-color="#fb7185"/>
                <stop offset="100%" stop-color="#ffe4e6"/>
              </linearGradient>
            </defs>
            <g>
              <ellipse cx="72" cy="103" rx="11" ry="12.2" fill="url(#g_ruby)" stroke="#4c0519" stroke-width="1.4"/>
              <path d="M72 108.5 C72 108.5 65.5 104 65.5 100.5 C65.5 98.5 67.2 97 69 97 C70.5 97 71.5 98 72 99 C72.5 98 73.5 97 75 97 C76.8 97 78.5 98.5 78.5 100.5 C78.5 104 72 108.5 72 108.5 Z" fill="#fff1f2"/>
              <circle cx="67" cy="97.5" r="2.4" fill="#ffffff"/>
            </g>
            <g>
              <ellipse cx="128" cy="103" rx="11" ry="12.2" fill="url(#g_ruby)" stroke="#4c0519" stroke-width="1.4"/>
              <path d="M128 108.5 C128 108.5 121.5 104 121.5 100.5 C121.5 98.5 123.2 97 125 97 C126.5 97 127.5 98 128 99 C128.5 98 129.5 97 131 97 C132.8 97 134.5 98.5 134.5 100.5 C134.5 104 128 108.5 128 108.5 Z" fill="#fff1f2"/>
              <circle cx="123" cy="97.5" r="2.4" fill="#ffffff"/>
            </g>`,
    },
    {
      id: "eye_cat_emerald",
      label: "Mắt mèo lục bảo",
      svg: `<defs>
              <linearGradient id="g_emerald" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#022c22"/>
                <stop offset="50%" stop-color="#059669"/>
                <stop offset="90%" stop-color="#34d399"/>
                <stop offset="100%" stop-color="#d1fae5"/>
              </linearGradient>
            </defs>
            <g>
              <ellipse cx="72" cy="103" rx="10.8" ry="12" fill="url(#g_emerald)" stroke="#022c22" stroke-width="1.4"/>
              <ellipse cx="72" cy="103" rx="2.3" ry="8" fill="#020617"/>
              <circle cx="67.5" cy="98" r="2.8" fill="#ffffff"/>
              <circle cx="76" cy="107.5" r="1.4" fill="#ffffff"/>
            </g>
            <g>
              <ellipse cx="128" cy="103" rx="10.8" ry="12" fill="url(#g_emerald)" stroke="#022c22" stroke-width="1.4"/>
              <ellipse cx="128" cy="103" rx="2.3" ry="8" fill="#020617"/>
              <circle cx="123.5" cy="98" r="2.8" fill="#ffffff"/>
              <circle cx="132" cy="107.5" r="1.4" fill="#ffffff"/>
            </g>`,
    },
    {
      id: "eye_shoujo_lashes",
      label: "Hồng Shoujo",
      svg: `<defs>
              <linearGradient id="g_shoujo" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#3b0764"/>
                <stop offset="48%" stop-color="#db2777"/>
                <stop offset="85%" stop-color="#f472b6"/>
                <stop offset="100%" stop-color="#fce7f3"/>
              </linearGradient>
            </defs>
            <g>
              <ellipse cx="72" cy="103" rx="11.2" ry="12.5" fill="url(#g_shoujo)" stroke="#3b0764" stroke-width="1.4"/>
              <ellipse cx="72" cy="102" rx="4.5" ry="5.5" fill="#2e1065"/>
              <path d="M64 108.5 Q72 114 80 108.5" stroke="#fdf2f8" stroke-width="2.4" stroke-linecap="round" fill="none"/>
              <circle cx="67.5" cy="97.5" r="3.5" fill="#ffffff"/>
              <circle cx="76.5" cy="107" r="1.8" fill="#ffffff"/>
              <circle cx="74" cy="96.5" r="1.3" fill="#ffffff"/>
            </g>
            <g>
              <ellipse cx="128" cy="103" rx="11.2" ry="12.5" fill="url(#g_shoujo)" stroke="#3b0764" stroke-width="1.4"/>
              <ellipse cx="128" cy="102" rx="4.5" ry="5.5" fill="#2e1065"/>
              <path d="M120 108.5 Q128 114 136 108.5" stroke="#fdf2f8" stroke-width="2.4" stroke-linecap="round" fill="none"/>
              <circle cx="123.5" cy="97.5" r="3.5" fill="#ffffff"/>
              <circle cx="132.5" cy="107" r="1.8" fill="#ffffff"/>
              <circle cx="130" cy="96.5" r="1.3" fill="#ffffff"/>
            </g>`,
    },
    {
      id: "eye_half_cool",
      label: "Lờ đờ Kuudere",
      svg: `<defs>
              <linearGradient id="g_kuudere" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#0f172a"/>
                <stop offset="55%" stop-color="#334155"/>
                <stop offset="100%" stop-color="#64748b"/>
              </linearGradient>
            </defs>
            <g>
              <path d="M61 100 L83 100 A11 12 0 0 1 61 100 Z" fill="url(#g_kuudere)"/>
              <ellipse cx="72" cy="105" rx="10" ry="8.5" fill="url(#g_kuudere)"/>
              <line x1="60" y1="99" x2="84" y2="99" stroke="#1e293b" stroke-width="3.2" stroke-linecap="round"/>
              <circle cx="68.5" cy="104" r="2.2" fill="#ffffff"/>
            </g>
            <g>
              <ellipse cx="128" cy="105" rx="10" ry="8.5" fill="url(#g_kuudere)"/>
              <line x1="116" y1="99" x2="140" y2="99" stroke="#1e293b" stroke-width="3.2" stroke-linecap="round"/>
              <circle cx="124.5" cy="104" r="2.2" fill="#ffffff"/>
            </g>`,
    },
    {
      id: "eye_xd",
      label: "Mắt tít > <",
      svg: `<path d="M60 97 L80 103 L60 109" stroke="#2c1f24" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
            <path d="M140 97 L120 103 L140 109" stroke="#2c1f24" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
    },
    {
      id: "eye_dark_pearl",
      label: "Ngọc trai đen",
      svg: `<defs>
              <linearGradient id="g_obsidian" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#0b0707"/>
                <stop offset="48%" stop-color="#211412"/>
                <stop offset="82%" stop-color="#432a25"/>
                <stop offset="100%" stop-color="#805950"/>
              </linearGradient>
            </defs>
            <g>
              <ellipse cx="72" cy="103" rx="10.8" ry="11.6" fill="url(#g_obsidian)" stroke="#0d0808" stroke-width="1.5"/>
              <ellipse cx="72" cy="102.5" rx="5.2" ry="5.8" fill="#070404"/>
              <path d="M65.5 108.2 Q72 112.4 78.5 108.2" stroke="#e9cfc7" stroke-width="1.7" stroke-linecap="round" fill="none" opacity="0.62"/>
              <circle cx="67.2" cy="97.8" r="3.4" fill="#ffffff"/>
              <circle cx="76.2" cy="107.2" r="1.6" fill="#ffffff" opacity="0.92"/>
              <circle cx="74.5" cy="97.2" r="1.1" fill="#ffffff" opacity="0.8"/>
            </g>
            <g>
              <ellipse cx="128" cy="103" rx="10.8" ry="11.6" fill="url(#g_obsidian)" stroke="#0d0808" stroke-width="1.5"/>
              <ellipse cx="128" cy="102.5" rx="5.2" ry="5.8" fill="#070404"/>
              <path d="M121.5 108.2 Q128 112.4 134.5 108.2" stroke="#e9cfc7" stroke-width="1.7" stroke-linecap="round" fill="none" opacity="0.62"/>
              <circle cx="123.2" cy="97.8" r="3.4" fill="#ffffff"/>
              <circle cx="132.2" cy="107.2" r="1.6" fill="#ffffff" opacity="0.92"/>
              <circle cx="130.5" cy="97.2" r="1.1" fill="#ffffff" opacity="0.8"/>
            </g>`,
    },
  ],

  nose: [
    {
      id: "nose_dot",
      label: "Chấm anime",
      svg: `<ellipse cx="100" cy="123" rx="2.2" ry="1.5" fill="#b87062"/>
            <circle cx="99.3" cy="122" r="0.9" fill="#ffffff" opacity="0.85"/>`,
    },
    {
      id: "nose_slim",
      label: "Sống mũi thanh",
      svg: `<path d="M101 114.5 L98.5 124 L102 125.8" stroke="#aa6558" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
    },
    {
      id: "nose_curve",
      label: "Cong nhỏ",
      svg: `<path d="M99 117 Q103.5 122.5 98.5 126.8" stroke="#aa6558" stroke-width="2.2" stroke-linecap="round" fill="none"/>`,
    },
    {
      id: "nose_triangle",
      label: "Bóng tam giác",
      svg: `<polygon points="100,116.5 96,125.5 104,125.5" fill="#cf8a7c" opacity="0.85"/>`,
    },
    {
      id: "nose_dash",
      label: "Gạch mảnh",
      svg: `<line x1="96" y1="124" x2="104" y2="124" stroke="#aa6558" stroke-width="2.3" stroke-linecap="round"/>`,
    },
    {
      id: "nose_u",
      label: "Chữ U mềm",
      svg: `<path d="M95.5 122 Q100 127.2 104.5 122" stroke="#aa6558" stroke-width="2.2" stroke-linecap="round" fill="none"/>`,
    },
    {
      id: "nose_bandaid",
      label: "Băng dán",
      svg: `<rect x="86" y="118" width="28" height="9" rx="3.5" fill="#fde68a" stroke="#d97706" stroke-width="1.3"/>
            <rect x="95" y="119.5" width="10" height="6" rx="1.2" fill="#fffbeb"/>
            <circle cx="90" cy="122.5" r="0.9" fill="#d97706" opacity="0.55"/>
            <circle cx="110" cy="122.5" r="0.9" fill="#d97706" opacity="0.55"/>`,
    },
    {
      id: "nose_button_shine",
      label: "Nút hồng",
      svg: `<ellipse cx="100" cy="123.6" rx="4.8" ry="2.7" fill="#d99488" opacity="0.52"/>
            <path d="M96.2 124.2 Q100 126.2 103.8 124.2" stroke="#c07e73" stroke-width="1.2" stroke-linecap="round" fill="none" opacity="0.65"/>
            <ellipse cx="100" cy="122.2" rx="2.4" ry="1.3" fill="#ffffff" opacity="0.92"/>
            <ellipse cx="100" cy="117.5" rx="1.2" ry="3.2" fill="#ffffff" opacity="0.55"/>`,
    },
    {
      id: "nose_cat_pink",
      label: "Mũi mèo",
      svg: `<path d="M95.5 120.5 Q100 119.5 104.5 120.5 L100 126 Z" fill="#f472b6"/>`,
    },
    {
      id: "nose_drop",
      label: "Dọc thanh tú",
      svg: `<line x1="100" y1="114.5" x2="100" y2="122" stroke="#aa6558" stroke-width="2.1" stroke-linecap="round"/>
            <circle cx="100" cy="126.2" r="1.5" fill="#aa6558"/>`,
    },
  ],

  mouth: [
    {
      id: "mouth_smile_soft",
      label: "Cười mỉm",
      svg: `<path d="M87 146 Q100 153.5 113 146" stroke="#c85a68" stroke-width="2.8" stroke-linecap="round" fill="none"/>
            <path d="M94 152.5 Q100 155 106 152.5" stroke="#f4a5ae" stroke-width="1.8" stroke-linecap="round" fill="none" opacity="0.7"/>`,
    },
    {
      id: "mouth_cat",
      label: "Miệng mèo :3",
      svg: `<path d="M84 146 Q92 153 100 146.5 Q108 153 116 146" stroke="#c85a68" stroke-width="2.8" stroke-linecap="round" fill="none"/>`,
    },
    {
      id: "mouth_o",
      label: "Chữ O nhỏ",
      svg: `<ellipse cx="100" cy="148" rx="5.5" ry="7" fill="#e6677a" stroke="#a63c4d" stroke-width="1.6"/>
            <ellipse cx="100" cy="151.5" rx="3.2" ry="2.2" fill="#fda4af"/>`,
    },
    {
      id: "mouth_serious",
      label: "Nghiêm túc",
      svg: `<path d="M87 148 Q100 147.2 113 148" stroke="#a64b56" stroke-width="2.8" stroke-linecap="round" fill="none"/>`,
    },
    {
      id: "mouth_open_happy",
      label: "Rạng rỡ",
      svg: `<path d="M83 144 Q100 163 117 144 Q100 146 83 144 Z" fill="#dc5a6e" stroke="#9e3548" stroke-width="1.8"/>
            <path d="M88 145.5 L112 145.5 L110 149.5 L90 149.5 Z" fill="#ffffff"/>
            <path d="M92 154.5 Q100 151 108 154.5 Q100 158.5 92 154.5 Z" fill="#fda4af"/>`,
    },
    {
      id: "mouth_smirk",
      label: "Cười nhếch",
      svg: `<path d="M87 149 Q102 150.5 114 142.5" stroke="#a64b56" stroke-width="2.8" stroke-linecap="round" fill="none"/>`,
    },
    {
      id: "mouth_fang",
      label: "Răng khểnh",
      svg: `<path d="M85 146 Q100 154 115 146" stroke="#c85a68" stroke-width="2.8" stroke-linecap="round" fill="none"/>
            <polygon points="106.5,148 111.5,147 109,153.5" fill="#ffffff" stroke="#c85a68" stroke-width="1.2" stroke-linejoin="round"/>`,
    },
    {
      id: "mouth_tongue",
      label: "Lè lưỡi :P",
      svg: `<path d="M86 146 Q100 150.5 114 146" stroke="#a63c4d" stroke-width="2.6" stroke-linecap="round" fill="none"/>
            <path d="M94 147.5 L94 154.5 A6 6 0 0 0 106 154.5 L106 147.5 Z" fill="#fb7185" stroke="#a63c4d" stroke-width="1.5"/>
            <line x1="100" y1="148.5" x2="100" y2="154" stroke="#e11d48" stroke-width="1.2" stroke-linecap="round"/>`,
    },
    {
      id: "mouth_grin_teeth",
      label: "Nhe răng",
      svg: `<path d="M84 144.5 Q100 158 116 144.5 Q100 146.5 84 144.5 Z" fill="#ffffff" stroke="#a63c4d" stroke-width="2"/>
            <line x1="92" y1="145.5" x2="92" y2="150.5" stroke="#e2e8f0" stroke-width="1.2"/>
            <line x1="100" y1="146" x2="100" y2="152" stroke="#e2e8f0" stroke-width="1.2"/>
            <line x1="108" y1="145.5" x2="108" y2="150.5" stroke="#e2e8f0" stroke-width="1.2"/>`,
    },
    {
      id: "mouth_pout",
      label: "Chu môi",
      svg: `<path d="M90 150 Q100 144.5 110 150" stroke="#c85a68" stroke-width="2.8" stroke-linecap="round" fill="none"/>
            <path d="M95 152.5 Q100 154.5 105 152.5" stroke="#f4a5ae" stroke-width="1.6" stroke-linecap="round" fill="none" opacity="0.7"/>`,
    },
    {
      id: "mouth_kiss",
      label: "Chúm chím",
      svg: `<path d="M92 146 Q96 143 100 145.5 Q104 143 108 146 Q104 152 100 152 Q96 152 92 146 Z" fill="#f472b6" opacity="0.85"/>
            <path d="M95 147.5 Q100 149 105 147.5" stroke="#be185d" stroke-width="1.6" stroke-linecap="round" fill="none"/>`,
    },
    {
      id: "mouth_wavy",
      label: "Lượn sóng",
      svg: `<path d="M85 148 Q92.5 143.5 100 148 Q107.5 152.5 115 148" stroke="#c85a68" stroke-width="2.6" stroke-linecap="round" fill="none"/>`,
    },
    {
      id: "mouth_rose_gloss",
      label: "Môi hồng mọng",
      svg: `<defs>
              <linearGradient id="g_reina_lip" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#d46c80"/>
                <stop offset="48%" stop-color="#e38295"/>
                <stop offset="100%" stop-color="#d97287"/>
              </linearGradient>
            </defs>
            <path d="M82 146.8 Q91.5 141.6 100 144.6 Q108.5 141.6 118 146.8 Q110 156.8 100 156.8 Q90 156.8 82 146.8 Z" fill="url(#g_reina_lip)"/>
            <path d="M81 146.2 Q100 152.2 119 146.2" stroke="#9e3d53" stroke-width="1.9" stroke-linecap="round" fill="none"/>
            <ellipse cx="98.5" cy="152.2" rx="7.2" ry="2.0" fill="#ffebf0" opacity="0.92"/>
            <circle cx="107.2" cy="151.6" r="1.4" fill="#ffffff" opacity="0.92"/>
            <ellipse cx="95.5" cy="144.8" rx="2.6" ry="0.8" fill="#ffe6ec" opacity="0.55"/>`,
    },
  ],
};

export function findPart(type: PartKey, id?: string | null): FacePart {
  if (!id) return PARTS[type][0];
  return PARTS[type].find((p) => p.id === id) || PARTS[type][0];
}

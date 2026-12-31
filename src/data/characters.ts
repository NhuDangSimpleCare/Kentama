import { CharacterData, CharacterTarget, SkinTone } from "@/lib/gameTypes";
import { findPart } from "@/data/parts";

export function makeSkinFromHex(faceHex?: string): SkinTone {
  const clean = (faceHex || "#ffe6dc").replace("#", "");
  const r = parseInt(clean.substring(0, 2), 16) || 255;
  const g = parseInt(clean.substring(2, 4), 16) || 230;
  const b = parseInt(clean.substring(4, 6), 16) || 220;
  const sr = Math.max(0, Math.round(r * 0.91));
  const sg = Math.max(0, Math.round(g * 0.85));
  const sb = Math.max(0, Math.round(b * 0.81));
  const toHex = (n: number) => n.toString(16).padStart(2, "0");
  return {
    face: `#${toHex(r)}${toHex(g)}${toHex(b)}`,
    shadow: `#${toHex(sr)}${toHex(sg)}${toHex(sb)}`,
    cheek: "#ff9eb5",
  };
}

export const HAIR_STYLE_LIST = [
  { id: "sakura_bob", label: "Tóc bob hoa anh đào", defaultOutfit: "kimono_sakura" },
  { id: "kenji_short", label: "Tóc ngắn nam sinh", defaultOutfit: "gakuran" },
  { id: "yuki_long", label: "Tóc dài rẽ ngôi", defaultOutfit: "school_collar" },
  { id: "haruto_curly", label: "Tóc xoăn bồng bềnh", defaultOutfit: "turtleneck" },
  { id: "aoi_halfup", label: "Tóc buộc nửa gắn nơ", defaultOutfit: "sweet_round" },
  { id: "ren_mullet", label: "Tóc mullet cá tính", defaultOutfit: "haori" },
  { id: "hina_buns", label: "Tóc búi đôi Odango", defaultOutfit: "matsuri_kimono" },
  { id: "sota_bangs", label: "Tóc mái rủ thư sinh", defaultOutfit: "shirt_collar" },
  { id: "mei_headband", label: "Tóc ngắn cài băng đô", defaultOutfit: "pastel_knit" },
  { id: "kaito_spiky", label: "Tóc vuốt cao Yukata", defaultOutfit: "yukata_cross" },
  { id: "twintails_idol", label: "Tóc buộc đôi Idol", defaultOutfit: "sailor_fuku" },
  { id: "hime_cut", label: "Tóc Hime Hoàng gia", defaultOutfit: "kimono_sakura" },
  { id: "samurai_ponytail", label: "Đuôi ngựa Samurai", defaultOutfit: "haori" },
  { id: "kitsune_ears", label: "Tai hồ ly Kitsune", defaultOutfit: "miko_shrine" },
  { id: "miko_braids", label: "Tóc tết đôi Miko", defaultOutfit: "miko_shrine" },
  { id: "beret_bob", label: "Tóc ngắn mũ nồi", defaultOutfit: "sailor_fuku" },
];

export const OUTFIT_STYLE_LIST = [
  { id: "kimono_sakura", label: "Kimono cổ trắng" },
  { id: "gakuran", label: "Đồng phục Gakuran" },
  { id: "sailor_fuku", label: "Thủy thủ Sailor" },
  { id: "miko_shrine", label: "Áo Miko đền thần" },
  { id: "yukata_cross", label: "Yukata mùa hè" },
  { id: "haori", label: "Áo khoác Haori" },
  { id: "matsuri_kimono", label: "Kimono lễ hội" },
  { id: "school_collar", label: "Cổ lá sen trắng" },
  { id: "turtleneck", label: "Áo len cổ lọ" },
  { id: "sweet_round", label: "Cổ tròn viền trắng" },
  { id: "shirt_collar", label: "Sơ mi học đường" },
  { id: "pastel_knit", label: "Áo len dệt kim" },
];

export function inferDefaultOutfit(hairStyle: string): string {
  const found = HAIR_STYLE_LIST.find((h) => h.id === hairStyle);
  return found ? found.defaultOutfit : "kimono_sakura";
}

export function buildHairSVGById(
  styleId: string,
  hairColor: string
): { hairBackSVG: string; hairFrontSVG: string } {
  const hc = hairColor || "#3a232b";
  const map: Record<string, { hairBackSVG: string; hairFrontSVG: string }> = {
    sakura_bob: {
      hairBackSVG: `<path d="M36 120 C32 48, 64 22, 100 22 C136 22, 168 48, 164 120 C164 140, 148 148, 144 140 L148 92 L52 92 L56 140 C52 148, 36 140, 36 120 Z" fill="${hc}"/>`,
      hairFrontSVG: `<path d="M40 84 C40 42, 68 24, 100 24 C132 24, 160 42, 160 84 L150 76 L138 66 L120 68 L100 66 L80 68 L62 66 L50 76 Z" fill="${hc}"/>
        <g transform="translate(136 58)">
          <circle cx="0" cy="-6" r="5" fill="#fbcfe8"/><circle cx="6" cy="-1" r="5" fill="#fbcfe8"/>
          <circle cx="4" cy="6" r="5" fill="#fbcfe8"/><circle cx="-4" cy="6" r="5" fill="#fbcfe8"/>
          <circle cx="-6" cy="-1" r="5" fill="#fbcfe8"/><circle cx="0" cy="0" r="3" fill="#fb7185"/>
        </g>`,
    },
    kenji_short: {
      hairBackSVG: ``,
      hairFrontSVG: `<path d="M40 90 C36 42, 68 20, 100 22 C134 20, 164 44, 160 90 L152 80 L144 58 L130 68 L116 48 L100 66 L82 48 L68 68 L54 58 L48 80 Z" fill="${hc}"/>
        <path d="M88 24 L98 8 L110 24 Z" fill="${hc}"/>`,
    },
    yuki_long: {
      hairBackSVG: `<path d="M36 90 C36 42, 66 20, 100 20 C134 20, 164 42, 164 90 L166 196 L142 196 L146 95 L54 95 L58 196 L34 196 Z" fill="${hc}"/>`,
      hairFrontSVG: `<path d="M40 88 C38 40, 68 22, 100 22 C132 22, 162 40, 160 88 C144 62, 122 48, 100 44 C78 48, 56 62, 40 88 Z" fill="${hc}"/>`,
    },
    haruto_curly: {
      hairBackSVG: ``,
      hairFrontSVG: `<circle cx="52" cy="60" r="19" fill="${hc}"/>
        <circle cx="76" cy="38" r="21" fill="${hc}"/><circle cx="104" cy="34" r="22" fill="${hc}"/>
        <circle cx="132" cy="40" r="20" fill="${hc}"/><circle cx="150" cy="64" r="18" fill="${hc}"/>
        <path d="M44 76 Q84 44 156 76 Q128 54 88 60 Q64 62 44 76 Z" fill="${hc}"/>`,
    },
    aoi_halfup: {
      hairBackSVG: `<path d="M38 110 C34 44, 66 22, 100 22 C134 22, 166 44, 162 110 L164 166 L142 162 L148 92 L52 92 L58 162 L36 166 Z" fill="${hc}"/>`,
      hairFrontSVG: `<path d="M42 86 C40 42, 68 24, 100 24 C132 24, 160 42, 158 86 Q130 56 100 62 Q70 56 42 86 Z" fill="${hc}"/>
        <g transform="translate(100 20)">
          <path d="M0 0 L-18 -10 L-14 8 Z" fill="#60a5fa"/><path d="M0 0 L18 -10 L14 8 Z" fill="#60a5fa"/>
          <circle cx="0" cy="0" r="5" fill="#2563eb"/>
        </g>`,
    },
    ren_mullet: {
      hairBackSVG: `<path d="M40 100 L30 154 L56 146 L52 100 Z" fill="${hc}"/>
        <path d="M160 100 L170 154 L144 146 L148 100 Z" fill="${hc}"/>`,
      hairFrontSVG: `<path d="M38 90 C36 42, 68 22, 100 22 C132 22, 164 42, 162 90 L146 68 L128 74 L106 54 L88 74 L68 62 L52 80 Z" fill="${hc}"/>`,
    },
    hina_buns: {
      hairBackSVG: `<circle cx="52" cy="42" r="21" fill="${hc}"/><circle cx="148" cy="42" r="21" fill="${hc}"/>
        <circle cx="58" cy="54" r="6" fill="#fde047"/><circle cx="142" cy="54" r="6" fill="#fde047"/>`,
      hairFrontSVG: `<path d="M42 86 C40 44, 68 26, 100 26 C132 26, 160 44, 158 86 L146 70 Q100 54 54 70 Z" fill="${hc}"/>`,
    },
    sota_bangs: {
      hairBackSVG: ``,
      hairFrontSVG: `<path d="M38 92 C36 42, 68 22, 100 22 C132 22, 164 42, 162 92 L152 82 L140 62 L124 72 L106 58 L88 72 L72 60 L54 76 Z" fill="${hc}"/>`,
    },
    mei_headband: {
      hairBackSVG: `<path d="M36 116 C34 46, 66 22, 100 22 C134 22, 166 46, 164 116 C164 134, 152 146, 144 136 L148 90 L52 90 L56 136 C48 146, 36 134, 36 116 Z" fill="${hc}"/>`,
      hairFrontSVG: `<path d="M40 86 C40 42, 68 24, 100 24 C132 24, 160 42, 160 86 L148 68 Q100 58 52 68 Z" fill="${hc}"/>
        <path d="M46 60 Q100 42 154 60" stroke="#f9a8d4" stroke-width="5" fill="none" stroke-linecap="round"/>`,
    },
    kaito_spiky: {
      hairBackSVG: ``,
      hairFrontSVG: `<path d="M42 84 C34 42, 62 18, 100 14 C138 18, 166 42, 158 84 L148 70 Q124 44 100 48 Q76 44 52 70 Z" fill="${hc}"/>
        <path d="M68 24 L84 8 L96 22 L114 6 L128 24 Z" fill="${hc}"/>`,
    },
    twintails_idol: {
      hairBackSVG: `<path d="M38 64 C14 70, 14 148, 28 188 C36 184, 44 166, 46 122 Z" fill="${hc}"/>
        <path d="M162 64 C186 70, 186 148, 172 188 C164 184, 156 166, 154 122 Z" fill="${hc}"/>`,
      hairFrontSVG: `<path d="M42 84 C40 42, 68 24, 100 24 C132 24, 160 42, 158 84 L146 68 L124 64 L100 68 L76 64 L54 68 Z" fill="${hc}"/>
        <circle cx="40" cy="62" r="8" fill="#fb7185"/><circle cx="160" cy="62" r="8" fill="#fb7185"/>`,
    },
    hime_cut: {
      hairBackSVG: `<path d="M36 86 C36 40, 66 20, 100 20 C134 20, 164 40, 164 86 L168 198 L32 198 Z" fill="${hc}"/>`,
      hairFrontSVG: `<path d="M42 82 C42 40, 68 22, 100 22 C132 22, 158 40, 158 82 L158 134 L143 134 L143 66 L57 66 L57 134 L42 134 Z" fill="${hc}"/>
        <circle cx="147" cy="58" r="5" fill="#fbbf24"/><line x1="147" y1="63" x2="147" y2="77" stroke="#fbbf24" stroke-width="2.5" stroke-linecap="round"/>`,
    },
    samurai_ponytail: {
      hairBackSVG: `<path d="M88 26 C84 2, 122 2, 134 28 C142 44, 130 56, 114 40 Z" fill="${hc}"/>`,
      hairFrontSVG: `<rect x="92" y="18" width="16" height="7" rx="3" fill="#e11d48"/>
        <path d="M40 88 C38 42, 68 22, 100 22 C132 22, 162 42, 160 88 L148 64 L126 70 L100 50 L74 70 L52 64 Z" fill="${hc}"/>`,
    },
    kitsune_ears: {
      hairBackSVG: `<path d="M38 114 C34 48, 66 24, 100 24 C134 24, 166 48, 162 114 L160 174 L142 168 L146 94 L54 94 L58 168 L40 174 Z" fill="${hc}"/>`,
      hairFrontSVG: `<polygon points="46,52 58,10 82,36" fill="${hc}"/><polygon points="53,44 60,20 74,36" fill="#fbcfe8"/>
        <polygon points="154,52 142,10 118,36" fill="${hc}"/><polygon points="147,44 140,20 126,36" fill="#fbcfe8"/>
        <path d="M42 86 C42 42, 68 24, 100 24 C132 24, 158 42, 158 86 L146 68 Q100 56 54 68 Z" fill="${hc}"/>`,
    },
    miko_braids: {
      hairBackSVG: `<g fill="${hc}">
          <ellipse cx="42" cy="134" rx="10" ry="13"/><ellipse cx="40" cy="154" rx="9" ry="12"/><ellipse cx="39" cy="174" rx="8" ry="11"/>
          <ellipse cx="158" cy="134" rx="10" ry="13"/><ellipse cx="160" cy="154" rx="9" ry="12"/><ellipse cx="161" cy="174" rx="8" ry="11"/>
        </g>
        <rect x="33" y="181" width="12" height="5" rx="2" fill="#e11d48"/>
        <rect x="155" y="181" width="12" height="5" rx="2" fill="#e11d48"/>`,
      hairFrontSVG: `<path d="M40 90 C38 42, 68 22, 100 22 C132 22, 162 42, 160 90 L148 72 L124 64 L100 66 L76 64 L52 72 Z" fill="${hc}"/>`,
    },
    beret_bob: {
      hairBackSVG: `<path d="M36 118 C34 52, 66 28, 100 28 C134 28, 166 52, 164 118 C164 136, 150 144, 144 136 L148 92 L52 92 L56 136 C50 144, 36 136, 36 118 Z" fill="${hc}"/>`,
      hairFrontSVG: `<path d="M42 84 C42 46, 68 30, 100 30 C132 30, 158 46, 158 84 L146 70 Q100 62 54 70 Z" fill="${hc}"/>
        <ellipse cx="102" cy="36" rx="60" ry="22" fill="#fb7185" transform="rotate(-7 102 36)"/>
        <path d="M98 14 L104 8" stroke="#be123c" stroke-width="4" stroke-linecap="round"/>`,
    },
  };
  return map[styleId] || map.sakura_bob;
}

export function buildOutfitSVGById(outfitId: string, outfitColor: string): string {
  const oc = outfitColor || "#f472b6";
  const map: Record<string, string> = {
    kimono_sakura: `<path d="M52 184 Q100 174 148 184 L156 200 L44 200 Z" fill="${oc}"/>
      <path d="M80 178 L100 198 L120 178" fill="none" stroke="#ffffff" stroke-width="7" stroke-linejoin="round"/>`,
    gakuran: `<path d="M50 182 Q100 170 150 182 L158 200 L42 200 Z" fill="${oc}"/>
      <rect x="86" y="166" width="28" height="16" rx="4" fill="rgba(0,0,0,0.28)"/>
      <circle cx="100" cy="176" r="3" fill="#fbbf24"/><circle cx="100" cy="190" r="3" fill="#fbbf24"/>`,
    school_collar: `<path d="M52 184 Q100 174 148 184 L156 200 L44 200 Z" fill="${oc}"/>
      <path d="M76 178 L100 194 L124 178 L116 172 L100 184 L84 172 Z" fill="#ffffff"/>`,
    turtleneck: `<path d="M52 184 Q100 172 148 184 L156 200 L44 200 Z" fill="${oc}"/>
      <rect x="78" y="164" width="44" height="22" rx="10" fill="rgba(0,0,0,0.2)"/>`,
    sweet_round: `<path d="M52 184 Q100 174 148 184 L156 200 L44 200 Z" fill="${oc}"/>
      <path d="M84 176 Q100 192 116 176" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round"/>`,
    haori: `<path d="M48 184 Q100 172 152 184 L160 200 L40 200 Z" fill="${oc}"/>
      <path d="M84 176 L100 198 L116 176" fill="none" stroke="#f8fafc" stroke-width="6"/>`,
    matsuri_kimono: `<path d="M52 184 Q100 174 148 184 L156 200 L44 200 Z" fill="${oc}"/>
      <path d="M78 176 L100 196 L122 176" fill="none" stroke="#fef08a" stroke-width="5"/>`,
    shirt_collar: `<path d="M50 184 Q100 174 150 184 L158 200 L42 200 Z" fill="${oc}"/>
      <path d="M78 174 L100 192 L122 174 L112 168 L100 182 L88 168 Z" fill="#e2e8f0"/>`,
    pastel_knit: `<path d="M52 184 Q100 174 148 184 L156 200 L44 200 Z" fill="${oc}"/>
      <path d="M84 176 Q100 190 116 176" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round"/>`,
    yukata_cross: `<path d="M48 184 Q100 172 152 184 L160 200 L40 200 Z" fill="${oc}"/>
      <path d="M76 172 L106 200 M124 172 L96 192" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/>`,
    sailor_fuku: `<path d="M48 184 Q100 174 152 184 L160 200 L40 200 Z" fill="#ffffff"/>
      <path d="M64 178 L100 196 L136 178 L128 172 L100 186 L72 172 Z" fill="${oc}"/>
      <polygon points="100,186 90,198 96,200 100,191 104,200 110,198" fill="#e11d48"/>`,
    miko_shrine: `<path d="M48 184 Q100 174 152 184 L160 200 L40 200 Z" fill="#ffffff"/>
      <path d="M78 174 L104 200 M122 174 L96 194" stroke="${oc}" stroke-width="6" stroke-linecap="round"/>`,
  };
  return map[outfitId] || map.kimono_sakura;
}

export function createCharData(
  name: string,
  desc: string,
  skinHex: string,
  hairColor: string,
  outfitColor: string,
  hairStyle: string,
  target: CharacterTarget,
  outfitStyle?: string,
  modelUrl?: string
): CharacterData {
  const resolvedOutfit = outfitStyle || inferDefaultOutfit(hairStyle);
  const hairSVGs = buildHairSVGById(hairStyle, hairColor);
  const outfitSVG = buildOutfitSVGById(resolvedOutfit, outfitColor);
  return {
    name,
    desc,
    skin: makeSkinFromHex(skinHex),
    hairColor,
    outfitColor,
    hairStyle,
    outfitStyle: resolvedOutfit,
    ...hairSVGs,
    outfitSVG,
    modelUrl,
    target,
  };
}

export const DEFAULT_CHARACTERS: CharacterData[] = [
  createCharData(
    "Sakura",
    "Nữ sinh CLB Trà đạo · Kyoto",
    "#ffe6dc",
    "#ffffff", // keeps original warm chestnut bob of AvatarSample_A
    "#ffffff", // keeps original cream cardigan + teal bows
    "sakura_bob",
    {
      brows: "brow_willow",
      eyes: "eye_anime_big",
      nose: "nose_dot",
      mouth: "mouth_smile_soft",
    },
    undefined,
    "/models/AvatarSample_A.vrm"
  ),
  createCharData(
    "Kenji",
    "Đội trưởng CLB Kiếm đạo Kendo",
    "#f8d7bc",
    "#ffffff", // keeps original dark brown hair of AvatarSample_C
    "#ffffff", // keeps original sleek black windbreaker
    "kenji_short",
    {
      brows: "brow_samurai",
      eyes: "eye_sharp",
      nose: "nose_slim",
      mouth: "mouth_serious",
    },
    undefined,
    "/models/AvatarSample_C.vrm"
  ),
  createCharData(
    "Yuki",
    "Thủ thư Học viện Mùa Đông",
    "#fff0ea",
    "#ffffff", // keeps original lavender-purple long hair of AvatarSample_B
    "#ffffff", // keeps original crisp white jacket
    "yuki_long",
    {
      brows: "brow_straight",
      eyes: "eye_gentle_droop",
      nose: "nose_curve",
      mouth: "mouth_o",
    },
    undefined,
    "/models/AvatarSample_B.vrm"
  ),
  createCharData(
    "Haruto",
    "Họa sĩ màu nước phố cổ Gion",
    "#f5d2b3",
    "#c97a40", // warm copper-amber hair
    "#38bdf8", // sky-teal jacket tint
    "haruto_curly",
    {
      brows: "brow_gentle_sad",
      eyes: "eye_glasses",
      nose: "nose_dash",
      mouth: "mouth_smile_soft",
    },
    undefined,
    "/models/AvatarSample_C.vrm"
  ),
  createCharData(
    "Aoi",
    "Giọng ca chính ban nhạc học đường",
    "#ffe8df",
    "#60a5fa", // ocean sapphire hair
    "#93c5fd", // cool azure jacket tint
    "aoi_halfup",
    {
      brows: "brow_short",
      eyes: "eye_wink",
      nose: "nose_dot",
      mouth: "mouth_cat",
    },
    undefined,
    "/models/AvatarSample_B.vrm"
  ),
  createCharData(
    "Ren",
    "Nghệ nhân sơn mài trẻ tuổi",
    "#f3d2b6",
    "#e11d48", // crimson-burgundy hair
    "#94a3b8", // slate-silver jacket tint
    "ren_mullet",
    {
      brows: "brow_sharp",
      eyes: "eye_sharp",
      nose: "nose_triangle",
      mouth: "mouth_smirk",
    },
    undefined,
    "/models/AvatarSample_C.vrm"
  ),
  createCharData(
    "Hina",
    "Vũ công lễ hội mùa hè Matsuri",
    "#ffe9de",
    "#f59e0b", // golden-blonde bob
    "#fda4af", // sakura-rose cardigan tint
    "hina_buns",
    {
      brows: "brow_willow",
      eyes: "eye_shoujo_lashes",
      nose: "nose_dot",
      mouth: "mouth_open_happy",
    },
    undefined,
    "/models/AvatarSample_A.vrm"
  ),
  createCharData(
    "Sota",
    "Thành viên CLB Thiên văn đêm",
    "#f6d6bc",
    "#cbd5e1", // silver-ash hair
    "#818cf8", // twilight indigo jacket tint
    "sota_bangs",
    {
      brows: "brow_straight",
      eyes: "eye_gentle_droop",
      nose: "nose_slim",
      mouth: "mouth_serious",
    },
    undefined,
    "/models/AvatarSample_C.vrm"
  ),
  createCharData(
    "Mei",
    "Cô chủ tiệm bánh Wagashi",
    "#ffece4",
    "#f472b6", // cherry-pink long hair
    "#fde68a", // warm matcha-cream jacket tint
    "mei_headband",
    {
      brows: "brow_short",
      eyes: "eye_starry",
      nose: "nose_curve",
      mouth: "mouth_cat",
    },
    undefined,
    "/models/AvatarSample_B.vrm"
  ),
  createCharData(
    "Kaito",
    "Vận động viên điền kinh toàn quốc",
    "#f3cfa9",
    "#34d399", // emerald-mint hair
    "#f59e0b", // amber-gold athletic jacket tint
    "kaito_spiky",
    {
      brows: "brow_samurai",
      eyes: "eye_wink",
      nose: "nose_dash",
      mouth: "mouth_fang",
    },
    undefined,
    "/models/AvatarSample_C.vrm"
  ),
  createCharData(
    "Linh",
    "Nàng thơ váy đen · Khuyên tai vàng",
    "#fff1ec",
    "#231d22", // sleek dark espresso-black real VRoid hair
    "#2d303c", // chic dark charcoal-black real VRoid ribbon outfit
    "linh_updo",
    {
      brows: "brow_willow",
      eyes: "eye_dark_pearl",
      nose: "nose_button_shine",
      mouth: "mouth_rose_gloss",
    },
    undefined,
    "/models/AvatarSample_A.vrm"
  ),
];

export function buildFaceSVGString(
  charObj: CharacterData,
  partsOverride?: Partial<{
    brows: string | null;
    eyes: string | null;
    nose: string | null;
    mouth: string | null;
  }>
): string {
  const skin = charObj.skin || makeSkinFromHex("#ffe6dc");
  const hairSVGs =
    charObj.hairBackSVG !== undefined && charObj.hairFrontSVG !== undefined
      ? { hairBackSVG: charObj.hairBackSVG, hairFrontSVG: charObj.hairFrontSVG }
      : buildHairSVGById(charObj.hairStyle, charObj.hairColor);
  const outfitSVG =
    charObj.outfitSVG ||
    buildOutfitSVGById(
      charObj.outfitStyle || inferDefaultOutfit(charObj.hairStyle),
      charObj.outfitColor
    );

  const browsId =
    partsOverride && "brows" in partsOverride
      ? partsOverride.brows
      : charObj.target.brows;
  const eyesId =
    partsOverride && "eyes" in partsOverride
      ? partsOverride.eyes
      : charObj.target.eyes;
  const noseId =
    partsOverride && "nose" in partsOverride
      ? partsOverride.nose
      : charObj.target.nose;
  const mouthId =
    partsOverride && "mouth" in partsOverride
      ? partsOverride.mouth
      : charObj.target.mouth;

  return `
    <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
      ${hairSVGs.hairBackSVG || ""}
      <rect x="82" y="156" width="36" height="30" rx="12" fill="${skin.shadow}"/>
      ${outfitSVG || ""}
      <circle cx="46" cy="108" r="13" fill="${skin.face}" stroke="${skin.shadow}" stroke-width="2"/>
      <circle cx="154" cy="108" r="13" fill="${skin.face}" stroke="${skin.shadow}" stroke-width="2"/>
      <ellipse cx="100" cy="108" rx="54" ry="60" fill="${skin.face}" stroke="${skin.shadow}" stroke-width="2.2"/>
      <ellipse cx="64" cy="126" rx="10.5" ry="6" fill="${skin.cheek}" opacity="0.5"/>
      <ellipse cx="136" cy="126" rx="10.5" ry="6" fill="${skin.cheek}" opacity="0.5"/>
      ${hairSVGs.hairFrontSVG || ""}
      <g>${browsId ? findPart("brows", browsId).svg : ""}</g>
      <g>${eyesId ? findPart("eyes", eyesId).svg : ""}</g>
      <g>${noseId ? findPart("nose", noseId).svg : ""}</g>
      <g>${mouthId ? findPart("mouth", mouthId).svg : ""}</g>
    </svg>
  `;
}

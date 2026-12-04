const SPRITE_SHEET_PATH = "/assets/sprites/Redspin.png";
const FRAME_WIDTH = 64;
const FRAME_HEIGHT = 64;
const SHEET_FRAMES = 8;

// 8 Pilihan Warna Primer karakter Redspin.png (badan atas, menggantikan #AC3232)
export const PRIMARY_COLORS = [
  { hex: "#AC3232", label: "Merah Marun" },
  { hex: "#3B6EF6", label: "Biru Laut" },
  { hex: "#22B573", label: "Hijau Zamrud" },
  { hex: "#F4C430", label: "Kuning Emas" },
  { hex: "#8B5CF6", label: "Ungu Violet" },
  { hex: "#F97316", label: "Oranye" },
  { hex: "#F06292", label: "Pink Coral" },
  { hex: "#2B2D42", label: "Hitam Slate" },
];

// 8 Pilihan Warna Sekunder karakter Redspin.png (perut & kaki, menggantikan #F3F1D8 dan shading #BFBEAA)
export const SECONDARY_COLORS = [
  { hex: "#F3F1D8", label: "Krem Klasik" },
  { hex: "#F8FAFC", label: "Putih Salju" },
  { hex: "#BBF7D0", label: "Mint Muda" },
  { hex: "#BAE6FD", label: "Biru Langit" },
  { hex: "#FBCFE8", label: "Pink Pastel" },
  { hex: "#FEF08A", label: "Kuning Mentega" },
  { hex: "#DDD6FE", label: "Lavender Muda" },
  { hex: "#D6D3D1", label: "Abu Hangat" },
];

export const DEFAULT_COLOR_PALETTE_ID = "#AC3232|#F3F1D8";

const PRIMARY_HEX_SET = new Set(PRIMARY_COLORS.map((c) => c.hex));
const SECONDARY_HEX_SET = new Set(SECONDARY_COLORS.map((c) => c.hex));

// Warna referensi eksak pada spritesheet Redspin.png
const SRC_PRIMARY_RGB = [172, 50, 50]; // #AC3232
const SRC_SECONDARY_RGB = [243, 241, 216]; // #F3F1D8
const SRC_SHADOW_RGB = [191, 190, 170]; // #BFBEAA

const staticFrameCache = new Map();
const spinSheetCache = new Map();
let spriteSheetPromise = null;

// Mengonversi kode hex (#RRGGBB) menjadi array [r, g, b]
function hexToRgb(hex) {
  const clean = String(hex || "").replace("#", "");
  if (clean.length !== 6) return [172, 50, 50];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

// Menghasilkan versi ~20% lebih gelap dari warna sekunder untuk menggantikan piksel shading #BFBEAA
function darkenRgb(rgb, factor = 0.8) {
  return [
    Math.max(0, Math.round(rgb[0] * factor)),
    Math.max(0, Math.round(rgb[1] * factor)),
    Math.max(0, Math.round(rgb[2] * factor)),
  ];
}

// Mengecek kedekatan warna piksel dengan toleransi RGB tipis (±8)
function isCloseRgb(r, g, b, target, tolerance = 8) {
  return (
    Math.abs(r - target[0]) <= tolerance &&
    Math.abs(g - target[1]) <= tolerance &&
    Math.abs(b - target[2]) <= tolerance
  );
}

// Mengurai string "PRIMER|SEKUNDER" menjadi objek warna yang aman (fallback ke default jika invalid)
export function parseColorPalette(colorPaletteId) {
  if (typeof colorPaletteId === "string" && colorPaletteId.includes("|")) {
    const [pRaw, sRaw] = colorPaletteId.split("|");
    const primaryColor = String(pRaw || "").trim().toUpperCase();
    const secondaryColor = String(sRaw || "").trim().toUpperCase();
    if (PRIMARY_HEX_SET.has(primaryColor) && SECONDARY_HEX_SET.has(secondaryColor)) {
      return {
        primaryColor,
        secondaryColor,
        colorPaletteId: `${primaryColor}|${secondaryColor}`,
      };
    }
  }
  return {
    primaryColor: "#AC3232",
    secondaryColor: "#F3F1D8",
    colorPaletteId: DEFAULT_COLOR_PALETTE_ID,
  };
}

// Menyusun string colorPaletteId baku dari pasangan hex primer & sekunder
export function buildColorPaletteId(primaryHex, secondaryHex) {
  return parseColorPalette(`${primaryHex}|${secondaryHex}`).colorPaletteId;
}

// Memuat spritesheet Redspin.png sekali saja lalu menyimpan Promise-nya di cache
function loadSpriteSheet() {
  if (!spriteSheetPromise) {
    spriteSheetPromise = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Gagal memuat spritesheet Redspin.png"));
      img.src = SPRITE_SHEET_PATH;
    });
  }
  return spriteSheetPromise;
}

// Melakukan palette swap pada ImageData kanvas tanpa menyentuh outline (#000000/#010501/#17181C) & putih mata (#FFFFFF)
function recolorImageData(ctx, width, height, primaryRgb, secondaryRgb, shadowRgb) {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    if (isCloseRgb(r, g, b, SRC_PRIMARY_RGB, 8)) {
      data[i] = primaryRgb[0];
      data[i + 1] = primaryRgb[1];
      data[i + 2] = primaryRgb[2];
    } else if (isCloseRgb(r, g, b, SRC_SECONDARY_RGB, 8)) {
      data[i] = secondaryRgb[0];
      data[i + 1] = secondaryRgb[1];
      data[i + 2] = secondaryRgb[2];
    } else if (isCloseRgb(r, g, b, SRC_SHADOW_RGB, 8)) {
      data[i] = shadowRgb[0];
      data[i + 1] = shadowRgb[1];
      data[i + 2] = shadowRgb[2];
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

// Merender Frame ke-1 (x:0, y:0, w:64, h:64) sebagai gambar ikon diam hasil dual-color palette swap
export async function renderAvatarDataUrl(colorPaletteId) {
  const parsed = parseColorPalette(colorPaletteId);
  if (staticFrameCache.has(parsed.colorPaletteId)) {
    return staticFrameCache.get(parsed.colorPaletteId);
  }

  try {
    const sheetImg = await loadSpriteSheet();
    const canvas = document.createElement("canvas");
    canvas.width = FRAME_WIDTH;
    canvas.height = FRAME_HEIGHT;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return SPRITE_SHEET_PATH;

    ctx.imageSmoothingEnabled = false;
    // Potong persis Frame ke-1 (menghadap ke depan)
    ctx.drawImage(
      sheetImg,
      0,
      0,
      FRAME_WIDTH,
      FRAME_HEIGHT,
      0,
      0,
      FRAME_WIDTH,
      FRAME_HEIGHT
    );

    const primaryRgb = hexToRgb(parsed.primaryColor);
    const secondaryRgb = hexToRgb(parsed.secondaryColor);
    const shadowRgb = darkenRgb(secondaryRgb, 0.8);

    recolorImageData(ctx, FRAME_WIDTH, FRAME_HEIGHT, primaryRgb, secondaryRgb, shadowRgb);

    const dataUrl = canvas.toDataURL("image/png");
    staticFrameCache.set(parsed.colorPaletteId, dataUrl);
    return dataUrl;
  } catch {
    return SPRITE_SHEET_PATH;
  }
}

// Merender seluruh 8 frame Redspin.png (512x64) hasil dual-color palette swap untuk animasi selebrasi/spin
export async function renderSpinSheetDataUrl(colorPaletteId) {
  const parsed = parseColorPalette(colorPaletteId);
  if (spinSheetCache.has(parsed.colorPaletteId)) {
    return spinSheetCache.get(parsed.colorPaletteId);
  }

  try {
    const sheetImg = await loadSpriteSheet();
    const totalWidth = FRAME_WIDTH * SHEET_FRAMES; // 512 px
    const canvas = document.createElement("canvas");
    canvas.width = totalWidth;
    canvas.height = FRAME_HEIGHT;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return SPRITE_SHEET_PATH;

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheetImg, 0, 0, totalWidth, FRAME_HEIGHT);

    const primaryRgb = hexToRgb(parsed.primaryColor);
    const secondaryRgb = hexToRgb(parsed.secondaryColor);
    const shadowRgb = darkenRgb(secondaryRgb, 0.8);

    recolorImageData(ctx, totalWidth, FRAME_HEIGHT, primaryRgb, secondaryRgb, shadowRgb);

    const dataUrl = canvas.toDataURL("image/png");
    spinSheetCache.set(parsed.colorPaletteId, dataUrl);
    return dataUrl;
  } catch {
    return SPRITE_SHEET_PATH;
  }
}

// Menerapkan Frame ke-1 hasil palette swap ke elemen <img> secara real-time
export async function applyAvatarToImg(imgElement, colorPaletteId) {
  if (!imgElement) return;
  const parsed = parseColorPalette(colorPaletteId);
  imgElement.classList.add("pixelated");
  imgElement.dataset.paletteId = parsed.colorPaletteId;

  const dataUrl = await renderAvatarDataUrl(parsed.colorPaletteId);
  if (imgElement.dataset.paletteId === parsed.colorPaletteId) {
    imgElement.src = dataUrl;
  }
}

// Membuat elemen <img> karakter diam (Frame ke-1 64x64) yang aman anti-XSS
export function createAvatarImg(
  colorPaletteId,
  { alt = "Avatar Pemain CHRONICA", className = "h-16 w-16" } = {}
) {
  const img = document.createElement("img");
  img.alt = alt;
  img.className = `pixelated object-contain ${className}`.trim();
  applyAvatarToImg(img, colorPaletteId);
  return img;
}

// Membuat elemen karakter berputar 8 frame (Redspin.png) untuk selebrasi Juara / Menang / Menipu
export function createSpinningAvatar(
  colorPaletteId,
  { alt = "Animasi Avatar Selebrasi CHRONICA", className = "h-24 w-24" } = {}
) {
  const parsed = parseColorPalette(colorPaletteId);

  const wrapper = document.createElement("div");
  wrapper.className = `relative shrink-0 overflow-hidden ${className}`.trim();

  const sheetImg = document.createElement("img");
  sheetImg.alt = alt;
  sheetImg.className =
    "pixelated animate-sprite-spin block h-full w-[800%] max-w-none";
  sheetImg.dataset.paletteId = parsed.colorPaletteId;

  renderSpinSheetDataUrl(parsed.colorPaletteId).then((dataUrl) => {
    if (sheetImg.dataset.paletteId === parsed.colorPaletteId) {
      sheetImg.src = dataUrl;
    }
  });

  wrapper.appendChild(sheetImg);
  return wrapper;
}

import { prisma } from "../config/db.js";

export const PROFANITY_CACHE_TTL_MS = 60 * 1000;
export const ERROR_RETRY_BACKOFF_MS = 5 * 1000;
export const PROFANITY_ERROR_MESSAGE =
  "Teks mengandung kata yang kurang pantas. Gunakan bahasa yang sopan.";

const LEET_MAP = {
  0: "o",
  1: "i",
  "!": "i",
  3: "e",
  4: "a",
  "@": "a",
  5: "s",
  $: "s",
  7: "t",
};

// Menormalkan teks untuk pencocokan kata terlarang (lowercase, leetspeak, hapus simbol intra-kata, rapatkan huruf kembar)
export function normalizeForFilter(text) {
  const raw = String(text || "").trim().toLowerCase();
  if (!raw) return "";

  const tokens = raw.split(/\s+/);
  const normalizedTokens = [];

  for (const token of tokens) {
    let mapped = "";
    for (const ch of token) {
      mapped += LEET_MAP[ch] ?? ch;
    }
    const stripped = mapped.replace(/[^a-z0-9]/g, "");
    const collapsed = stripped.replace(/(.)\1+/g, "$1");
    if (collapsed) {
      normalizedTokens.push(collapsed);
    }
  }

  return normalizedTokens.join(" ");
}

const defaultBannedWordsLoader = async () =>
  prisma.bannedWord.findMany({ select: { word: true } });

let cachedWordsSet = new Set();
let cachedPhrases = [];
let lastLoadedAt = 0;
let lastErrorAt = 0;
let inFlightRefresh = null;
let bannedWordsLoader = defaultBannedWordsLoader;

// Menerapkan daftar kata mentah dari DB ke cache memori secara atomik
function applyWordsToCache(rawWords, loadedAt) {
  const nextSet = new Set();
  const nextPhrases = [];
  const seenPhrases = new Set();

  for (const item of rawWords || []) {
    const rawWord = typeof item === "string" ? item : item?.word;
    const normalized = normalizeForFilter(rawWord);
    if (!normalized) continue;

    if (normalized.includes(" ")) {
      if (!seenPhrases.has(normalized)) {
        seenPhrases.add(normalized);
        nextPhrases.push(normalized);
      }
    } else {
      nextSet.add(normalized);
    }
  }

  cachedWordsSet = nextSet;
  cachedPhrases = nextPhrases;
  lastLoadedAt = loadedAt;
}

// Memuat ulang cache BannedWord dari Neon/PostgreSQL jika TTL 60 detik sudah lewat
export async function refreshBannedWordsCache({
  force = false,
  now = Date.now(),
  timeoutMs = 2000,
} = {}) {
  if (!force && lastLoadedAt > 0 && now - lastLoadedAt < PROFANITY_CACHE_TTL_MS) {
    return true;
  }

  if (!force && lastErrorAt > 0 && now - lastErrorAt < ERROR_RETRY_BACKOFF_MS) {
    return false;
  }

  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  inFlightRefresh = (async () => {
    let timeoutHandle = null;
    try {
      const timeoutPromise = new Promise((_, reject) => {
        timeoutHandle = setTimeout(() => {
          reject(new Error(`Timeout memuat BannedWord (${timeoutMs}ms)`));
        }, Math.max(100, Number(timeoutMs) || 2000));
        if (typeof timeoutHandle.unref === "function") {
          timeoutHandle.unref();
        }
      });

      const rows = await Promise.race([bannedWordsLoader(), timeoutPromise]);
      applyWordsToCache(rows, now);
      lastErrorAt = 0;
      return true;
    } catch (err) {
      console.warn(
        "[ProfanityFilter] Gagal memuat BannedWord dari DB, memakai cache terakhir:",
        err?.message || err
      );
      lastErrorAt = now;
      return false;
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
        timeoutHandle = null;
      }
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

function matchNormalizedString(normalizedStr) {
  if (!normalizedStr) return false;

  const tokens = normalizedStr.split(" ");
  for (const token of tokens) {
    if (cachedWordsSet.has(token)) {
      return true;
    }
  }

  if (cachedPhrases.length > 0) {
    const padded = ` ${normalizedStr} `;
    for (const phrase of cachedPhrases) {
      if (padded.includes(` ${phrase} `)) {
        return true;
      }
    }
  }

  return false;
}

// Memeriksa apakah teks mengandung kata terlarang secara sinkron menggunakan cache aktif
export function containsProfanitySync(text) {
  if (cachedWordsSet.size === 0 && cachedPhrases.length === 0) {
    return false;
  }

  const raw = String(text || "");
  if (!raw.trim()) return false;

  const candidates = new Set();

  const primary = normalizeForFilter(raw);
  if (primary) candidates.add(primary);

  if (raw.includes("!")) {
    const withoutTrailingBang = normalizeForFilter(
      raw.replace(/!+(?=\s|$)/g, " ")
    );
    if (withoutTrailingBang) candidates.add(withoutTrailingBang);
  }

  const delimiterSplit = normalizeForFilter(
    raw
      .replace(/[_\-,;:()[\]{}"'|\\/]+/g, " ")
      .replace(/!+(?=\s|$)/g, " ")
  );
  if (delimiterSplit) candidates.add(delimiterSplit);

  const separatorSplit = normalizeForFilter(
    raw.replace(/[^a-zA-Z0-9@$!]+/g, " ").replace(/!+(?=\s|$)/g, " ")
  );
  if (separatorSplit) candidates.add(separatorSplit);

  for (const candidate of candidates) {
    if (matchNormalizedString(candidate)) {
      return true;
    }
  }

  return false;
}

// Menyegarkan cache jika perlu lalu memeriksa teks terhadap daftar kata terlarang
export async function containsProfanity(text, options = {}) {
  await refreshBannedWordsCache(options);
  return containsProfanitySync(text);
}

// Helper khusus unit test untuk mengisi cache secara langsung
export function setBannedWordsCacheForTest(
  words = [],
  { loadedAt = Date.now() } = {}
) {
  applyWordsToCache(words, loadedAt);
  lastErrorAt = 0;
}

// Helper khusus unit test untuk mem-mock loader DB
export function setBannedWordsLoaderForTest(loaderFn) {
  bannedWordsLoader =
    typeof loaderFn === "function" ? loaderFn : defaultBannedWordsLoader;
}

// Mereset seluruh state cache & loader ke kondisi awal
export function resetProfanityFilterCache() {
  cachedWordsSet = new Set();
  cachedPhrases = [];
  lastLoadedAt = 0;
  lastErrorAt = 0;
  inFlightRefresh = null;
  bannedWordsLoader = defaultBannedWordsLoader;
}

// Mengambil metadata status cache saat ini (untuk inspeksi/unit test)
export function getProfanityCacheStatus() {
  return {
    wordCount: cachedWordsSet.size,
    phraseCount: cachedPhrases.length,
    lastLoadedAt,
    lastErrorAt,
  };
}

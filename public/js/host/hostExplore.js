import { authApi, quizApi } from "../shared/api.js";
import {
  DEFAULT_COLOR_PALETTE_ID,
  createAvatarImg,
  createSpinningAvatar,
  parseColorPalette,
} from "../shared/avatarRenderer.js";
import {
  clearElement,
  el,
  hideBanner,
  setButtonLoading,
  showBanner,
} from "../shared/domUtils.js";
import { initThemeToggle } from "../shared/theme.js";

const WORLD_WIDTH = 2400;
const WORLD_HEIGHT = 1440;

// 35 titik anchor tetap peta 2400x1440 (sinkron dengan src/game/exploreEngine.js)
const ANCHOR_POINTS = [
  { x: 240, y: 225 }, { x: 465, y: 210 }, { x: 705, y: 255 }, { x: 960, y: 210 },
  { x: 1200, y: 195 }, { x: 1440, y: 210 }, { x: 1710, y: 240 }, { x: 1965, y: 210 },
  { x: 2175, y: 255 }, { x: 225, y: 465 }, { x: 510, y: 450 }, { x: 780, y: 480 },
  { x: 1035, y: 435 }, { x: 1365, y: 435 }, { x: 1635, y: 465 }, { x: 1920, y: 450 },
  { x: 2190, y: 495 }, { x: 255, y: 720 }, { x: 540, y: 705 }, { x: 810, y: 735 },
  { x: 1590, y: 735 }, { x: 1875, y: 705 }, { x: 2160, y: 735 }, { x: 165, y: 990 },
  { x: 488, y: 885 }, { x: 810, y: 990 }, { x: 1065, y: 1005 }, { x: 1335, y: 1005 },
  { x: 1620, y: 975 }, { x: 1905, y: 990 }, { x: 2175, y: 975 }, { x: 360, y: 1298 },
  { x: 780, y: 1290 }, { x: 1200, y: 1230 }, { x: 1710, y: 1230 },
];

const POND_BOUNDS = {
  minX: 255,
  maxX: 705,
  minY: 975,
  maxY: 1215,
  bridgeMinX: 442,
  bridgeMaxX: 532,
};

const SRC_PRIMARY_RGB = [172, 50, 50]; // #AC3232
const SRC_SECONDARY_RGB = [243, 241, 216]; // #F3F1D8
const SRC_SHADOW_RGB = [191, 190, 170]; // #BFBEAA

const exploreState = {
  teacher: null,
  quizzes: [],
  pin: null,
  quizTitle: "",
  totalQuestions: 0,
  durationSec: 600,
  endsAt: null,
  chests: [],
  chestVisualStates: new Map(), // chestId -> { state, isCorrect }
  playersProgress: [],
  worldPlayers: new Map(), // playerId -> { x, y, targetX, targetY, dir, animState, nickname, colorPaletteId, isConnected }
  teacherAvatar: {
    x: WORLD_WIDTH / 2,
    y: WORLD_HEIGHT / 2,
    dir: "down",
    animState: "idle",
  },
  spectatePlayerId: null,
  unityBridge: null, // Jika build Unity WebGL tersedia di /explore-webgl/
  unityMsgListener: null,
  camera: {
    x: WORLD_WIDTH / 2,
    y: WORLD_HEIGHT / 2,
    zoom: 1,
    keysDown: new Set(),
    isDragging: false,
    dragStartX: 0,
    dragStartY: 0,
  },
  timerIntervalId: null,
  rafId: null,
};

// Cache spritesheet 4 arah + bayangan statis (deteksi jumlah frame otomatis dari width/height)
const spriteAssets = {
  loaded: false,
  directions: {}, // down|up|left|right -> { img, frameWidth, frameHeight, frameCount }
  shadow: null, // { canvas, frameWidth, frameHeight }
  recoloredCache: new Map(), // `${colorPaletteId}|${dir}` -> Offscreen/HTMLCanvas
};

function hexToRgb(hex) {
  const clean = String(hex || "").replace("#", "");
  if (clean.length !== 6) return [172, 50, 50];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function darkenRgb(rgb, factor = 0.8) {
  return [
    Math.max(0, Math.round(rgb[0] * factor)),
    Math.max(0, Math.round(rgb[1] * factor)),
    Math.max(0, Math.round(rgb[2] * factor)),
  ];
}

function isCloseRgb(r, g, b, target, tolerance = 8) {
  return (
    Math.abs(r - target[0]) <= tolerance &&
    Math.abs(g - target[1]) <= tolerance &&
    Math.abs(b - target[2]) <= tolerance
  );
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Gagal memuat sprite ${src}`));
    img.src = src;
  });
}

// Memuat spritesheet 4 arah dan menghitung jumlah frame otomatis dari dimensi asli (width / height)
async function loadExploreSpriteAssets() {
  if (spriteAssets.loaded) return;
  try {
    const [frontImg, backImg, leftImg, rightImg, shadowImg] = await Promise.all([
      loadImage("/assets/sprites/Redfront.png"),
      loadImage("/assets/sprites/Redback.png"),
      loadImage("/assets/sprites/Redleft.png"),
      loadImage("/assets/sprites/Redright.png"),
      loadImage("/assets/sprites/Shadow.png"),
    ]);

    const entries = [
      ["down", frontImg],
      ["up", backImg],
      ["left", leftImg],
      ["right", rightImg],
    ];

    for (const [dir, img] of entries) {
      const frameHeight = img.naturalHeight || 64;
      const frameWidth = frameHeight;
      const frameCount = Math.max(
        1,
        Math.round((img.naturalWidth || frameWidth) / frameHeight)
      );
      spriteAssets.directions[dir] = {
        img,
        frameWidth,
        frameHeight,
        frameCount,
      };
    }

    // Shadow.png dirender sebagai bayangan statis di bawah kaki karakter (potong frame ke-1)
    const shadowH = shadowImg.naturalHeight || 64;
    const shadowW = shadowH;
    const shadowCanvas = document.createElement("canvas");
    shadowCanvas.width = shadowW;
    shadowCanvas.height = shadowH;
    const sCtx = shadowCanvas.getContext("2d");
    if (sCtx) {
      sCtx.imageSmoothingEnabled = false;
      sCtx.drawImage(shadowImg, 0, 0, shadowW, shadowH, 0, 0, shadowW, shadowH);
    }
    spriteAssets.shadow = {
      canvas: shadowCanvas,
      frameWidth: shadowW,
      frameHeight: shadowH,
    };
    spriteAssets.loaded = true;
  } catch (err) {
    console.warn("[CHRONICA] Gagal memuat sebagian sprite fallback:", err);
  }
}

// Mendapatkan canvas spritesheet arah tertentu yang sudah menerapkan Dual-Color Palette Swap
function getRecoloredDirectionSheet(colorPaletteId, dir) {
  const safeDir = spriteAssets.directions[dir] ? dir : "down";
  const baseAsset = spriteAssets.directions[safeDir];
  if (!baseAsset) return null;

  const parsed = parseColorPalette(colorPaletteId || DEFAULT_COLOR_PALETTE_ID);
  const cacheKey = `${parsed.colorPaletteId}|${safeDir}`;
  if (spriteAssets.recoloredCache.has(cacheKey)) {
    return spriteAssets.recoloredCache.get(cacheKey);
  }

  const canvas = document.createElement("canvas");
  canvas.width = baseAsset.img.naturalWidth || baseAsset.frameWidth * baseAsset.frameCount;
  canvas.height = baseAsset.frameHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(baseAsset.img, 0, 0);

  const primaryRgb = hexToRgb(parsed.primaryColor);
  const secondaryRgb = hexToRgb(parsed.secondaryColor);
  const shadowRgb = darkenRgb(secondaryRgb, 0.8);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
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

  const result = {
    canvas,
    frameWidth: baseAsset.frameWidth,
    frameHeight: baseAsset.frameHeight,
    frameCount: baseAsset.frameCount,
  };
  spriteAssets.recoloredCache.set(cacheKey, result);
  return result;
}

function buildInitialPlayersSnapshot() {
  if (exploreState.worldPlayers.size > 0) {
    return Array.from(exploreState.worldPlayers.values()).map((p) => {
      const parsed = parseColorPalette(p.colorPaletteId || DEFAULT_COLOR_PALETTE_ID);
      const animState = p.animState || "idle";
      return {
        id: p.playerId,
        playerId: p.playerId,
        nickname: p.nickname,
        colorPaletteId: parsed.colorPaletteId,
        primaryColor: parsed.primaryColor,
        secondaryColor: parsed.secondaryColor,
        x: p.targetX ?? p.x ?? 1200,
        y: p.targetY ?? p.y ?? 720,
        dir: p.dir || "down",
        animState,
        isMoving: animState === "walk",
        isConnected: p.isConnected !== false,
      };
    });
  }
  return (exploreState.playersProgress || []).map((p) => {
    const parsed = parseColorPalette(p.colorPaletteId || DEFAULT_COLOR_PALETTE_ID);
    return {
      id: p.playerId,
      playerId: p.playerId,
      nickname: p.nickname,
      colorPaletteId: parsed.colorPaletteId,
      primaryColor: parsed.primaryColor,
      secondaryColor: parsed.secondaryColor,
      x: p.x ?? 1200,
      y: p.y ?? 720,
      dir: "down",
      animState: "idle",
      isMoving: false,
      isConnected: p.isConnected !== false,
    };
  });
}

// Memeriksa ketersediaan build Unity WebGL di /explore-webgl/
async function probeUnityWebglBuild(initPayload) {
  const unityContainer = document.getElementById("explore-unity-container");
  const canvasWrapper = document.getElementById("explore-canvas-wrapper");
  const runtimeBadge = document.getElementById("explore-runtime-badge");

  try {
    const res = await fetch("/explore-webgl/index.html", { method: "HEAD" });
    if (res.ok && unityContainer) {
      unityContainer.classList.remove("hidden");
      canvasWrapper?.classList.add("hidden");

      const iframe = el("iframe", {
        className: "h-full w-full border-0",
        attrs: {
          src: `/explore-webgl/index.html?role=HOST&pin=${encodeURIComponent(
            exploreState.pin || ""
          )}`,
          title: "Unity WebGL Mode Eksplorasi 2D CHRONICA",
        },
      });
      clearElement(unityContainer);
      unityContainer.appendChild(iframe);

      const postToIframe = (msg) => {
        try {
          iframe.contentWindow?.postMessage(msg, window.location.origin);
        } catch {
          // Abaikan jika iframe belum siap
        }
      };

      if (exploreState.unityMsgListener) {
        window.removeEventListener("message", exploreState.unityMsgListener);
      }

      const onWindowMsg = (event) => {
        if (event.origin !== window.location.origin) return;
        if (event.source !== iframe.contentWindow) return;
        const msgType = event.data?.type;
        if (msgType === "UNITY_READY") {
          const freshPlayers = buildInitialPlayersSnapshot();
          postToIframe({
            type: "UNITY_INIT_SESSION",
            payload: {
              ...initPayload,
              initialPlayers: freshPlayers,
            },
          });
          if (freshPlayers.length > 0) {
            postToIframe({
              type: "UNITY_WORLD_TICK",
              payload: {
                pin: exploreState.pin,
                serverTimeMs: Date.now(),
                endsAt: exploreState.endsAt || 0,
                players: freshPlayers,
              },
            });
          }
        } else if (msgType === "UNITY_SPECTATE_CLEARED") {
          clearSpectateBadgeOnly();
        }
      };
      exploreState.unityMsgListener = onWindowMsg;
      window.addEventListener("message", onWindowMsg);

      exploreState.unityBridge = {
        post: (type, payload) => {
          postToIframe({ type, payload });
        },
        sendMessage: (go, method, arg) => {
          postToIframe({ type: "UNITY_SEND_MESSAGE", go, method, arg });
        },
        focus: () => {
          try {
            iframe.focus();
            iframe.contentWindow?.focus();
          } catch {
            // Abaikan error fokus lintas frame
          }
        },
      };

      if (runtimeBadge) {
        runtimeBadge.textContent = "Peta Eksplorasi 2D Aktif • Pantau pergerakan siswa secara langsung";
      }
      return true;
    }
  } catch {
    // Gunakan fallback HTML5 Canvas jika build Unity belum ditempatkan
  }

  unityContainer?.classList.add("hidden");
  canvasWrapper?.classList.remove("hidden");
  if (runtimeBadge) {
    runtimeBadge.textContent = "Mode Tampilan Ringan Peta 2D Aktif";
  }
  return false;
}

function clearSpectateBadgeOnly() {
  if (!exploreState.spectatePlayerId) return;
  exploreState.spectatePlayerId = null;
  const labelEl = document.getElementById("explore-camera-mode-label");
  if (labelEl) {
    labelEl.textContent = "GURU PENGAWAS (WASD / GESER PETA)";
  }
  renderLiveStudentsList();
}

function setSpectateTarget(playerId) {
  exploreState.spectatePlayerId = playerId || null;
  const labelEl = document.getElementById("explore-camera-mode-label");

  if (playerId) {
    const player = exploreState.playersProgress.find((p) => p.playerId === playerId);
    if (labelEl) {
      labelEl.textContent = `MODE SPECTATE: ${player?.nickname || "Siswa"}`;
    }
    exploreState.unityBridge?.sendMessage("HostCamera", "FollowPlayer", playerId);
    exploreState.unityBridge?.focus?.();
  } else {
    if (labelEl) {
      labelEl.textContent = "GURU PENGAWAS (WASD / GESER PETA)";
    }
    exploreState.unityBridge?.sendMessage("HostCamera", "ClearFollow", "");
  }

  renderLiveStudentsList();
}

function renderLobbyPlayers() {
  const container = document.getElementById("explore-lobby-players");
  const counterEl = document.getElementById("explore-lobby-counter");
  const startBtn = document.getElementById("explore-start-btn");
  if (!container) return;

  const list = exploreState.playersProgress || [];
  if (counterEl) {
    counterEl.textContent = `${list.length} Pemain Bergabung`;
  }
  if (startBtn) {
    startBtn.disabled = list.length === 0;
  }

  clearElement(container);

  if (list.length === 0) {
    container.appendChild(
      el(
        "div",
        {
          className:
            "col-span-full rounded-chronica-xl border-2 border-dashed border-chronica-slate bg-chronica-white p-8 text-center text-sm text-chronica-textSecondary",
        },
        "Belum ada siswa di lobby. Siswa dapat memindai QR Code atau memasukkan PIN di aplikasi CHRONICA."
      )
    );
    return;
  }

  for (const p of list) {
    container.appendChild(
      el(
        "div",
        {
          className:
            "flex items-center gap-3 rounded-chronica-lg border-2 border-chronica-navy bg-chronica-white p-3 shadow-soft-sm",
        },
        createAvatarImg(p.colorPaletteId, {
          alt: `Avatar ${p.nickname}`,
          className: "h-11 w-11 shrink-0",
        }),
        el(
          "div",
          { className: "min-w-0 flex-1" },
          el("p", {
            className: "truncate font-pixel text-base font-bold text-chronica-navy",
            text: p.nickname,
          }),
          el("p", {
            className: "text-[11px] font-semibold text-chronica-success",
            text: "Siap Menjelajah",
          })
        )
      )
    );
  }
}

function renderLiveStudentsList() {
  const container = document.getElementById("explore-live-students");
  const countPill = document.getElementById("explore-live-count-pill");
  if (!container) return;

  const list = exploreState.playersProgress || [];
  if (countPill) countPill.textContent = String(list.length);

  clearElement(container);

  if (list.length === 0) {
    container.appendChild(
      el("p", {
        className: "py-6 text-center text-xs text-chronica-textSecondary",
        text: "Belum ada siswa terhubung.",
      })
    );
    return;
  }

  for (const p of list) {
    const isSpectating = exploreState.spectatePlayerId === p.playerId;
    const btn = el(
      "button",
      {
        className: isSpectating
          ? "flex w-full items-center gap-2.5 rounded-chronica-md border-2 border-chronica-navy bg-chronica-yellow/40 p-2.5 text-left transition-colors"
          : "flex w-full items-center gap-2.5 rounded-chronica-md border border-chronica-borderSubtle bg-chronica-creamSoft p-2.5 text-left transition-colors hover:border-chronica-navy hover:bg-chronica-cream",
        attrs: { type: "button" },
        on: {
          click: () => setSpectateTarget(isSpectating ? null : p.playerId),
        },
      },
      createAvatarImg(p.colorPaletteId, {
        alt: p.nickname,
        className: "h-9 w-9 shrink-0",
      }),
      el(
        "div",
        { className: "min-w-0 flex-1" },
        el(
          "div",
          { className: "flex items-center justify-between gap-1" },
          el("p", {
            className: "truncate text-xs font-extrabold text-chronica-navy",
            text: p.nickname,
          }),
          el("span", {
            className: "font-pixel text-xs font-bold text-chronica-coralHover",
            text: `${p.score} pts`,
          })
        ),
        el(
          "div",
          { className: "mt-0.5 flex items-center justify-between text-[11px] text-chronica-textSecondary" },
          el("span", {
            text: `${p.solvedCount}/${p.totalQuestions} Peti`,
          }),
          el("span", {
            className: p.isConnected
              ? "font-bold text-chronica-success"
              : "font-bold text-chronica-danger",
            text: p.isConnected ? (isSpectating ? "IKUTI" : "ONLINE") : "OFF",
          })
        )
      )
    );
    container.appendChild(btn);
  }
}

function startGlobalCountdownTimer() {
  if (exploreState.timerIntervalId) {
    clearInterval(exploreState.timerIntervalId);
    exploreState.timerIntervalId = null;
  }
  const timerEl = document.getElementById("explore-global-timer");

  if (exploreState.durationSec === 0 || !exploreState.endsAt) {
    if (timerEl) timerEl.textContent = "∞";
    return;
  }

  function tick() {
    if (!timerEl || !exploreState.endsAt) return;
    const remainingSec = Math.max(
      0,
      Math.ceil((exploreState.endsAt - Date.now()) / 1000)
    );
    const min = String(Math.floor(remainingSec / 60)).padStart(2, "0");
    const sec = String(remainingSec % 60).padStart(2, "0");
    timerEl.textContent = `${min}:${sec}`;
  }

  tick();
  exploreState.timerIntervalId = setInterval(tick, 500);
}

// Menggambar peta 2D Fallback Canvas bernuansa herobgslot (pastel pink-krem, hutan toska, reruntuhan ungu)
function startFallbackCanvasLoop() {
  const canvas = document.getElementById("explore-fallback-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  function resizeCanvas() {
    const rect = canvas.parentElement?.getBoundingClientRect();
    if (!rect) return;
    canvas.width = Math.max(320, Math.round(rect.width));
    canvas.height = Math.max(320, Math.round(rect.height));
  }
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);

  const activeAnchorSet = new Set(exploreState.chests.map((c) => c.anchorIndex));
  const chestByAnchor = new Map(exploreState.chests.map((c) => [c.anchorIndex, c]));

  function drawWorldBackdrop() {
    // Dasar rumput hijau toska pastel
    ctx.fillStyle = "#5B9A8B";
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Zona Padang Pastel Barat-Utara (krem-pink lembut, skala 1.5x)
    ctx.fillStyle = "#FBEAD6";
    ctx.fillRect(90, 90, 840, 390);
    ctx.fillStyle = "#EE8D96";
    ctx.fillRect(90, 90, 840, 36);

    // Zona Reruntuhan Batu Ungu (Timur-Utara, skala 1.5x)
    ctx.fillStyle = "#5E548E";
    ctx.fillRect(1470, 90, 840, 510);
    ctx.fillStyle = "#3E3561";
    ctx.fillRect(1530, 150, 180, 62);
    ctx.fillRect(1950, 315, 210, 62);

    // Jalur batu penghubung tengah (Alun-Alun, skala 1.5x)
    ctx.fillStyle = "#E8D5C4";
    ctx.fillRect(210, 645, 1980, 150);
    ctx.fillRect(1110, 165, 180, 1110);

    // Zona Danau Senja (Barat-Selatan) + Jembatan Kayu Penyeberangan
    ctx.fillStyle = "#4A8B9B";
    ctx.fillRect(
      POND_BOUNDS.minX,
      POND_BOUNDS.minY,
      POND_BOUNDS.maxX - POND_BOUNDS.minX,
      POND_BOUNDS.maxY - POND_BOUNDS.minY
    );
    ctx.strokeStyle = "#FBEAD6";
    ctx.lineWidth = 6;
    ctx.strokeRect(
      POND_BOUNDS.minX,
      POND_BOUNDS.minY,
      POND_BOUNDS.maxX - POND_BOUNDS.minX,
      POND_BOUNDS.maxY - POND_BOUNDS.minY
    );
    ctx.fillStyle = "#B5784B";
    ctx.fillRect(
      POND_BOUNDS.bridgeMinX,
      POND_BOUNDS.minY - 8,
      POND_BOUNDS.bridgeMaxX - POND_BOUNDS.bridgeMinX,
      POND_BOUNDS.maxY - POND_BOUNDS.minY + 16
    );

    // Bingkai batas dunia
    ctx.strokeStyle = "#17152A";
    ctx.lineWidth = 12;
    ctx.strokeRect(6, 6, WORLD_WIDTH - 12, WORLD_HEIGHT - 12);
  }

  function frame(now) {
    if (!document.getElementById("explore-live-view") || document.getElementById("explore-live-view").classList.contains("hidden")) {
      exploreState.rafId = null;
      return;
    }

    // Update kamera & Avatar Guru: WASD menggerakkan Avatar Guru + otomatis batal Spectate
    const keys = exploreState.camera.keysDown;
    let moveX = 0;
    let moveY = 0;
    if (keys.has("w") || keys.has("arrowup")) moveY -= 1;
    if (keys.has("s") || keys.has("arrowdown")) moveY += 1;
    if (keys.has("a") || keys.has("arrowleft")) moveX -= 1;
    if (keys.has("d") || keys.has("arrowright")) moveX += 1;

    if (moveX !== 0 || moveY !== 0) {
      if (exploreState.spectatePlayerId) {
        setSpectateTarget(null);
      }
      const len = Math.hypot(moveX, moveY) || 1;
      const teacherSpeed = 5.5;
      exploreState.teacherAvatar.x = Math.max(
        40,
        Math.min(WORLD_WIDTH - 40, exploreState.teacherAvatar.x + (moveX / len) * teacherSpeed)
      );
      exploreState.teacherAvatar.y = Math.max(
        40,
        Math.min(WORLD_HEIGHT - 40, exploreState.teacherAvatar.y + (moveY / len) * teacherSpeed)
      );
      exploreState.teacherAvatar.animState = "walk";
      exploreState.teacherAvatar.dir =
        Math.abs(moveX) >= Math.abs(moveY)
          ? moveX > 0
            ? "right"
            : "left"
          : moveY > 0
          ? "down"
          : "up";
      exploreState.camera.x += (exploreState.teacherAvatar.x - exploreState.camera.x) * 0.16;
      exploreState.camera.y += (exploreState.teacherAvatar.y - exploreState.camera.y) * 0.16;
    } else {
      exploreState.teacherAvatar.animState = "idle";
      if (exploreState.spectatePlayerId) {
        const target = exploreState.worldPlayers.get(exploreState.spectatePlayerId);
        if (target) {
          exploreState.camera.x += (target.x - exploreState.camera.x) * 0.14;
          exploreState.camera.y += (target.y - exploreState.camera.y) * 0.14;
        }
      }
    }

    exploreState.camera.x = Math.max(0, Math.min(WORLD_WIDTH, exploreState.camera.x));
    exploreState.camera.y = Math.max(0, Math.min(WORLD_HEIGHT, exploreState.camera.y));

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#17152A";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(exploreState.camera.zoom, exploreState.camera.zoom);
    ctx.translate(-exploreState.camera.x, -exploreState.camera.y);

    drawWorldBackdrop();

    // Gambar 35 titik anchor & peti aktif (beserta status terbuka)
    ANCHOR_POINTS.forEach((pt, idx) => {
      if (activeAnchorSet.has(idx)) {
        const chest = chestByAnchor.get(idx);
        const vis = chest ? exploreState.chestVisualStates.get(chest.chestId) : null;
        const isAnswered = vis?.state === "ANSWERED";
        ctx.fillStyle = "#1E1B2E";
        ctx.fillRect(pt.x - 18, pt.y - 14, 36, 28);
        ctx.fillStyle = isAnswered
          ? vis.isCorrect
            ? "#22B573"
            : "#EF4444"
          : "#FCD34D";
        ctx.fillRect(pt.x - 15, pt.y - 11, 30, 22);
        ctx.fillStyle = isAnswered ? "#1E1B2E" : "#AC3232";
        ctx.fillRect(pt.x - 15, pt.y - 2, 30, 4);
        ctx.fillStyle = "#1E1B2E";
        ctx.font = "bold 11px monospace";
        ctx.textAlign = "center";
        ctx.fillText(chest?.chestId?.replace("chest_", "#") || "", pt.x, pt.y - 20);
      } else {
        ctx.fillStyle = "rgba(23, 21, 42, 0.16)";
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Interpolasi & render seluruh avatar siswa + Avatar Guru Pengawas
    const teacherDto = {
      playerId: "__teacher__",
      nickname: "GURU",
      colorPaletteId: "#FCD34D|#1E1B2E",
      x: exploreState.teacherAvatar.x,
      y: exploreState.teacherAvatar.y,
      targetX: exploreState.teacherAvatar.x,
      targetY: exploreState.teacherAvatar.y,
      dir: exploreState.teacherAvatar.dir,
      animState: exploreState.teacherAvatar.animState,
      isTeacher: true,
    };
    const playersSorted = [
      ...Array.from(exploreState.worldPlayers.values()),
      teacherDto,
    ].sort((a, b) => a.y - b.y);

    for (const p of playersSorted) {
      if (!p.isTeacher) {
        p.x += (p.targetX - p.x) * 0.28;
        p.y += (p.targetY - p.y) * 0.28;
      }

      // 1. Render Shadow.png statis tepat di bawah kaki karakter
      if (spriteAssets.shadow?.canvas) {
        ctx.globalAlpha = 0.65;
        ctx.drawImage(
          spriteAssets.shadow.canvas,
          0,
          0,
          spriteAssets.shadow.frameWidth,
          spriteAssets.shadow.frameHeight,
          Math.round(p.x - 28),
          Math.round(p.y - 42),
          56,
          56
        );
        ctx.globalAlpha = 1;
      }

      // 2. Render spritesheet 4 arah dengan Dual-Color Palette Swap & frameCount otomatis
      const sheet = getRecoloredDirectionSheet(p.colorPaletteId, p.dir || "down");
      if (sheet) {
        const frameIdx =
          p.animState === "walk"
            ? Math.floor(now / 110) % sheet.frameCount
            : 0;
        ctx.drawImage(
          sheet.canvas,
          frameIdx * sheet.frameWidth,
          0,
          sheet.frameWidth,
          sheet.frameHeight,
          Math.round(p.x - 28),
          Math.round(p.y - 42),
          56,
          56
        );
      } else {
        ctx.fillStyle = "#EE8D96";
        ctx.beginPath();
        ctx.arc(p.x, p.y - 16, 16, 0, Math.PI * 2);
        ctx.fill();
      }

      // Label nama panggilan di atas karakter
      const isSpectated = exploreState.spectatePlayerId === p.playerId;
      ctx.font = "bold 12px Inter, sans-serif";
      ctx.textAlign = "center";
      const textWidth = ctx.measureText(p.nickname).width;
      ctx.fillStyle = isSpectated ? "#FFD84D" : "rgba(23, 21, 42, 0.85)";
      ctx.fillRect(
        Math.round(p.x - textWidth / 2 - 6),
        Math.round(p.y - 60),
        Math.round(textWidth + 12),
        18
      );
      ctx.fillStyle = isSpectated ? "#17152A" : "#FFF9EF";
      ctx.fillText(p.nickname, Math.round(p.x), Math.round(p.y - 47));
    }

    ctx.restore();
    exploreState.rafId = requestAnimationFrame(frame);
  }

  if (exploreState.rafId) cancelAnimationFrame(exploreState.rafId);
  exploreState.rafId = requestAnimationFrame(frame);
}

// Merender layar Podium Akhir Mode Eksplorasi
function renderExploreFinalPodium(summary) {
  if (exploreState.timerIntervalId) {
    clearInterval(exploreState.timerIntervalId);
    exploreState.timerIntervalId = null;
  }
  if (exploreState.rafId) {
    cancelAnimationFrame(exploreState.rafId);
    exploreState.rafId = null;
  }

  document.getElementById("explore-live-view")?.classList.add("hidden");
  document.getElementById("explore-lobby-view")?.classList.add("hidden");
  const podiumRoot = document.getElementById("explore-podium-view");
  const body = document.getElementById("explore-host-body");
  if (!podiumRoot) return;

  body?.classList.remove("bg-chronica-cream", "text-chronica-textPrimary");
  body?.classList.add("bg-chronica-navy", "text-chronica-cream");

  clearElement(podiumRoot);
  podiumRoot.classList.remove("hidden");

  const top3 = summary.top3 || [];
  const fullList = summary.fullLeaderboard || [];

  const podiumCards = el(
    "div",
    { className: "grid gap-5 md:grid-cols-3" },
    ...top3.map((p) => {
      const isFirst = p.rank === 1;
      return el(
        "article",
        {
          className: isFirst
            ? "flex flex-col items-center rounded-chronica-2xl border-[3px] border-chronica-coral bg-chronica-white p-6 text-center text-chronica-navy shadow-retro-lg"
            : "flex flex-col items-center rounded-chronica-2xl border-2 border-chronica-slate bg-chronica-creamSoft p-5 text-center text-chronica-navy shadow-soft-md",
        },
        el("span", {
          className: isFirst
            ? "rounded-full bg-chronica-yellow px-4 py-1 font-pixel text-xl font-bold text-chronica-navy"
            : "rounded-full bg-chronica-slate px-3 py-0.5 font-pixel text-base font-bold text-chronica-creamSoft",
          text: `JUARA #${p.rank}`,
        }),
        createSpinningAvatar(p.colorPaletteId, {
          alt: p.nickname,
          className: "mt-3 h-24 w-24",
        }),
        el("h3", {
          className: "mt-2 font-pixel text-2xl font-bold text-chronica-navy",
          text: p.nickname,
        }),
        p.awardTitle
          ? el("span", {
              className:
                "mt-1 rounded-full bg-chronica-coral/15 px-3 py-0.5 text-xs font-extrabold text-chronica-coralHover",
              text: p.awardTitle,
            })
          : null,
        el("p", {
          className: "mt-2 font-pixel text-3xl font-bold text-chronica-success",
          text: `${p.score} pts`,
        }),
        el("p", {
          className: "mt-1 text-xs font-semibold text-chronica-textSecondary",
          text: `Benar ${p.correctCount}/${p.totalQuestions}`,
        })
      );
    })
  );

  const tableRows = fullList.map((p) =>
    el(
      "tr",
      { className: "border-b border-chronica-borderSubtle" },
      el("td", {
        className: "px-3 py-2.5 font-pixel text-base font-bold text-chronica-navy",
        text: `#${p.rank}`,
      }),
      el("td", {
        className: "px-3 py-2.5 font-bold text-chronica-navy",
        text: p.nickname,
      }),
      el("td", {
        className: "px-3 py-2.5 font-pixel text-base font-bold text-chronica-coralHover",
        text: String(p.score),
      }),
      el("td", {
        className: "px-3 py-2.5 text-xs font-semibold text-chronica-success",
        text: `${p.correctCount}/${p.totalQuestions}`,
      }),
      el("td", {
        className: "px-3 py-2.5 text-xs text-chronica-textSecondary",
        text: p.awardTitle || "-",
      })
    )
  );

  podiumRoot.appendChild(
    el(
      "div",
      { className: "space-y-6" },
      el(
        "div",
        { className: "flex flex-wrap items-center justify-between gap-4" },
        el(
          "div",
          {},
          el("span", {
            className: "font-condensed text-sm font-bold uppercase tracking-widest text-chronica-yellow",
            text: `MODE EKSPLORASI 2D • ${summary.quizTitle}`,
          }),
          el("h1", {
            className: "font-pixel text-[44px] font-bold leading-tight text-chronica-coral",
            text: "PODIUM AKHIR EKSPLORASI",
          })
        ),
        el(
          "div",
          { className: "flex flex-wrap gap-2" },
          el("a", {
            className:
              "rounded-full border-2 border-chronica-creamSoft bg-chronica-coral px-5 py-2.5 font-pixel text-base font-bold text-chronica-creamSoft hover:bg-chronica-coralHover",
            text: "Lihat Analitik & Excel",
            attrs: { href: "/dashboard.html#analytics" },
          }),
          el("button", {
            className:
              "rounded-full border-2 border-chronica-slate bg-chronica-creamSoft px-5 py-2.5 font-pixel text-base font-bold text-chronica-navy hover:bg-chronica-yellow",
            text: "Buat Sesi Baru",
            attrs: { type: "button" },
            on: { click: () => window.location.reload() },
          })
        )
      ),
      podiumCards,
      el(
        "section",
        { className: "overflow-x-auto rounded-chronica-2xl border-2 border-chronica-slate bg-chronica-white p-5 text-chronica-navy" },
        el("h2", {
          className: "mb-3 font-sans text-lg font-bold text-chronica-navy",
          text: "Klasemen Lengkap Penjelajah",
        }),
        el(
          "table",
          { className: "w-full min-w-[640px] border-collapse text-left text-sm" },
          el(
            "thead",
            {},
            el(
              "tr",
              { className: "border-b-2 border-chronica-navy bg-chronica-surfaceMuted" },
              ...["Peringkat", "Nama", "Poin", "Benar", "Gelar"].map((h) =>
                el("th", { className: "px-3 py-2 text-xs font-extrabold uppercase", text: h })
              )
            )
          ),
          el("tbody", {}, ...tableRows)
        )
      )
    )
  );
}

async function initExploreHostPage() {
  initThemeToggle();
  const banner = document.getElementById("explore-banner");
  const selectEl = document.getElementById("explore-quiz-select");
  const setupView = document.getElementById("explore-setup-view");
  const lobbyView = document.getElementById("explore-lobby-view");
  const liveView = document.getElementById("explore-live-view");
  const setupForm = document.getElementById("explore-setup-form");
  const durationSlider = document.getElementById("explore-duration-slider");
  const durationLabel = document.getElementById("explore-duration-label");
  const createBtn = document.getElementById("explore-create-btn");
  const startBtn = document.getElementById("explore-start-btn");
  const endBtn = document.getElementById("explore-end-btn");
  const pinPill = document.getElementById("explore-pin-pill");
  const quizBadge = document.getElementById("explore-quiz-badge");
  const zoomInBtn = document.getElementById("explore-zoom-in-btn");
  const zoomOutBtn = document.getElementById("explore-zoom-out-btn");
  const zoomLabel = document.getElementById("explore-zoom-label");
  const canvasEl = document.getElementById("explore-fallback-canvas");

  try {
    const { teacher } = await authApi.me();
    if (!teacher) {
      window.location.replace("/login.html");
      return;
    }
    exploreState.teacher = teacher;

    const { quizzes } = await quizApi.list("EXPLORATION");
    exploreState.quizzes = quizzes || [];

    if (selectEl) {
      clearElement(selectEl);
      if (exploreState.quizzes.length === 0) {
        selectEl.appendChild(
          el("option", {
            attrs: { value: "" },
            text: "Belum ada paket soal Mode Eksplorasi (PG)",
          })
        );
      } else {
        const params = new URLSearchParams(window.location.search);
        const preselectedId = params.get("quizId");
        for (const q of exploreState.quizzes) {
          const opt = el("option", {
            text: `${q.isTemplate ? "[Template]" : "[Kustom]"} ${q.title} (${q.questionCount} soal)`,
            attrs: { value: q.id },
          });
          if (preselectedId && preselectedId === q.id) opt.selected = true;
          selectEl.appendChild(opt);
        }
      }
    }
  } catch (err) {
    if (err.status === 401) {
      window.location.replace("/login.html");
      return;
    }
    showBanner(banner, "error", err.message || "Gagal memuat halaman Host Eksplorasi.");
    return;
  }

  // Slider durasi 0 - 30 menit (0 = Tanpa Batas Waktu)
  function syncDurationSliderLabel() {
    const mins = Math.max(0, Math.min(30, Number(durationSlider?.value ?? 10)));
    if (durationLabel) {
      durationLabel.textContent =
        mins === 0 ? "Tanpa Batas Waktu (Akhiri Manual)" : `${mins} Menit`;
    }
  }
  durationSlider?.addEventListener("input", syncDurationSliderLabel);
  syncDurationSliderLabel();

  function forwardHostInputToUnity() {
    if (!exploreState.unityBridge || !liveView || liveView.classList.contains("hidden")) {
      return;
    }
    const keys = exploreState.camera.keysDown;
    let x = 0;
    let y = 0;
    if (keys.has("a") || keys.has("arrowleft")) x -= 1;
    if (keys.has("d") || keys.has("arrowright")) x += 1;
    if (keys.has("w") || keys.has("arrowup")) y += 1;
    if (keys.has("s") || keys.has("arrowdown")) y -= 1;
    exploreState.unityBridge.post?.("UNITY_HOST_INPUT", { x, y });
  }

  // Kontrol keyboard WASD / Arrow Keys & zoom untuk Avatar Guru + penerusan ke iframe Unity
  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
      if (liveView && !liveView.classList.contains("hidden")) {
        e.preventDefault();
      }
      exploreState.camera.keysDown.add(key);
      forwardHostInputToUnity();
    }
  });
  window.addEventListener("keyup", (e) => {
    const key = e.key.toLowerCase();
    if (exploreState.camera.keysDown.delete(key)) {
      forwardHostInputToUnity();
    }
  });
  window.addEventListener("blur", () => {
    if (exploreState.camera.keysDown.size > 0) {
      exploreState.camera.keysDown.clear();
      forwardHostInputToUnity();
    }
  });

  function updateZoom(delta) {
    exploreState.camera.zoom = Math.max(
      0.55,
      Math.min(2.2, Number((exploreState.camera.zoom + delta).toFixed(2)))
    );
    if (zoomLabel) {
      zoomLabel.textContent = `${Math.round(exploreState.camera.zoom * 100)}%`;
    }
  }

  zoomInBtn?.addEventListener("click", () => updateZoom(0.15));
  zoomOutBtn?.addEventListener("click", () => updateZoom(-0.15));
  canvasEl?.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      updateZoom(e.deltaY < 0 ? 0.1 : -0.1);
    },
    { passive: false }
  );

  // Drag peta dengan mouse untuk Roaming Bebas
  canvasEl?.addEventListener("mousedown", (e) => {
    exploreState.camera.isDragging = true;
    exploreState.camera.dragStartX = e.clientX;
    exploreState.camera.dragStartY = e.clientY;
    if (exploreState.spectatePlayerId) {
      setSpectateTarget(null);
    }
  });
  window.addEventListener("mousemove", (e) => {
    if (!exploreState.camera.isDragging) return;
    const dx = (e.clientX - exploreState.camera.dragStartX) / exploreState.camera.zoom;
    const dy = (e.clientY - exploreState.camera.dragStartY) / exploreState.camera.zoom;
    exploreState.camera.dragStartX = e.clientX;
    exploreState.camera.dragStartY = e.clientY;
    exploreState.camera.x -= dx;
    exploreState.camera.y -= dy;
  });
  window.addEventListener("mouseup", () => {
    exploreState.camera.isDragging = false;
  });

  const socket = window.io();

  socket.on("explore:progress-update", (data) => {
    exploreState.playersProgress = data.players || [];
    for (const p of exploreState.playersProgress) {
      const existing = exploreState.worldPlayers.get(p.playerId);
      if (!existing) {
        exploreState.worldPlayers.set(p.playerId, {
          playerId: p.playerId,
          nickname: p.nickname,
          colorPaletteId: p.colorPaletteId,
          x: p.x ?? 1200,
          y: p.y ?? 720,
          targetX: p.x ?? 1200,
          targetY: p.y ?? 720,
          dir: "down",
          animState: "idle",
        });
      }
    }
    if (data.phase === "LOBBY") {
      renderLobbyPlayers();
    } else {
      renderLiveStudentsList();
    }
  });

  socket.on("explore:world-tick", (tick) => {
    for (const p of tick.players || []) {
      const existing = exploreState.worldPlayers.get(p.playerId);
      if (existing) {
        existing.targetX = p.x;
        existing.targetY = p.y;
        existing.dir = p.dir || existing.dir;
        existing.animState = p.animState || "idle";
        existing.isConnected = p.isConnected !== false;
      } else {
        exploreState.worldPlayers.set(p.playerId, {
          playerId: p.playerId,
          nickname: p.nickname,
          colorPaletteId: p.colorPaletteId,
          x: p.x,
          y: p.y,
          targetX: p.x,
          targetY: p.y,
          dir: p.dir || "down",
          animState: p.animState || "idle",
          isConnected: p.isConnected !== false,
        });
      }
    }
    exploreState.unityBridge?.post?.("UNITY_WORLD_TICK", tick);
  });

  socket.on("explore:chest-update", (chestUpdate) => {
    if (!chestUpdate?.chestId) return;
    exploreState.chestVisualStates.set(chestUpdate.chestId, {
      state: chestUpdate.state,
      isCorrect: Boolean(chestUpdate.isCorrect),
    });
    exploreState.unityBridge?.post?.("UNITY_CHEST_UPDATE", chestUpdate);
  });

  socket.on("explore:start", async (payload) => {
    exploreState.chests = payload.chests || [];
    exploreState.chestVisualStates.clear();
    exploreState.endsAt = payload.endsAt;
    if (typeof payload.durationSec === "number") {
      exploreState.durationSec = payload.durationSec;
    }
    lobbyView?.classList.add("hidden");
    liveView?.classList.remove("hidden");

    startGlobalCountdownTimer();
    renderLiveStudentsList();

    const initPayload = {
      role: "HOST",
      pin: exploreState.pin,
      quizTitle: exploreState.quizTitle,
      totalQuestions: exploreState.totalQuestions,
      durationSec: exploreState.durationSec,
      initialPlayers: buildInitialPlayersSnapshot(),
      ...payload,
    };

    const hasUnity = await probeUnityWebglBuild(initPayload);
    if (!hasUnity) {
      await loadExploreSpriteAssets();
      startFallbackCanvasLoop();
    } else {
      exploreState.unityBridge?.post?.("UNITY_INIT_SESSION", initPayload);
    }
  });

  socket.on("explore:end", (summary) => {
    exploreState.unityBridge?.post?.("UNITY_SESSION_ENDED", summary);
    renderExploreFinalPodium(summary);
  });

  setupForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    hideBanner(banner);

    const quizId = setupForm.quizId?.value;
    const durationMinutes = Math.max(
      0,
      Math.min(30, Number(durationSlider?.value ?? 10))
    );
    const durationSec = Math.round(durationMinutes * 60);
    if (!quizId) {
      showBanner(banner, "error", "Pilih paket soal Eksplorasi terlebih dahulu.");
      return;
    }

    setButtonLoading(createBtn, true, "Membuka Lobby...");
    socket.emit(
      "explore:host-create",
      { quizId, durationSec, baseUrl: window.location.origin },
      (ack) => {
        setButtonLoading(createBtn, false);
        if (!ack?.ok) {
          showBanner(banner, "error", ack?.message || "Gagal membuka lobby eksplorasi.");
          return;
        }

        const info = ack.data;
        exploreState.pin = info.pin;
        exploreState.quizTitle = info.quizTitle;
        exploreState.totalQuestions = info.totalQuestions;
        exploreState.durationSec = info.durationSec;
        exploreState.chests = info.chests || [];
        exploreState.playersProgress = [];

        if (pinPill) {
          pinPill.textContent = `PIN: ${info.pin}`;
          pinPill.classList.remove("hidden");
        }
        if (quizBadge) quizBadge.textContent = info.quizTitle;

        const lobbyPinEl = document.getElementById("explore-lobby-pin");
        const lobbyQrEl = document.getElementById("explore-lobby-qr");
        const lobbyMetaEl = document.getElementById("explore-lobby-meta");

        if (lobbyPinEl) lobbyPinEl.textContent = info.pin;
        if (lobbyQrEl) lobbyQrEl.src = info.qrDataUrl;
        if (lobbyMetaEl) {
          const durationText =
            info.durationSec === 0
              ? "Tanpa Batas Waktu"
              : `Durasi ${Math.round(info.durationSec / 60)} Menit`;
          lobbyMetaEl.textContent = `${info.quizTitle} • ${info.totalQuestions} Peti Soal • ${durationText}`;
        }

        setupView?.classList.add("hidden");
        lobbyView?.classList.remove("hidden");
        renderLobbyPlayers();
      }
    );
  });

  startBtn?.addEventListener("click", () => {
    hideBanner(banner);
    setButtonLoading(startBtn, true, "Memulai Peta...");
    socket.emit("explore:start", { pin: exploreState.pin }, (ack) => {
      setButtonLoading(startBtn, false);
      if (!ack?.ok) {
        showBanner(banner, "error", ack?.message || "Gagal memulai eksplorasi.");
      }
    });
  });

  endBtn?.addEventListener("click", () => {
    const ok = window.confirm(
      "Akhiri sesi eksplorasi sekarang dan tampilkan Podium Akhir?"
    );
    if (!ok) return;

    setButtonLoading(endBtn, true, "Menyimpan...");
    socket.emit("explore:end", { pin: exploreState.pin }, (ack) => {
      setButtonLoading(endBtn, false);
      if (!ack?.ok) {
        showBanner(banner, "error", ack?.message || "Gagal mengakhiri sesi.");
      }
    });
  });
}

initExploreHostPage();

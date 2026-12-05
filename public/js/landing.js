import { authApi, roomApi } from "./shared/api.js";
import {
  hideBanner,
  setButtonLoading,
  showBanner,
  showExploreModeNotice,
} from "./shared/domUtils.js";
import { initThemeToggle } from "./shared/theme.js";

// Konfigurasi tautan unduh APK Android
export const APK_RELEASE_URL =
  "https://github.com/naufaladlie05-hub/Chronica/releases/latest/download/chronica-app.apk";

// Menampilkan fallback elegan jika foto anggota tim atau screenshot belum tersedia
function initImageFallbacks() {
  const images = document.querySelectorAll("img[data-fallback-img]");
  for (const img of images) {
    const fallbackBox = img.parentElement?.querySelector("[data-fallback-box]");
    const revealFallback = () => {
      img.classList.add("hidden");
      fallbackBox?.classList.remove("hidden");
      fallbackBox?.classList.add("flex");
    };

    img.addEventListener("error", revealFallback);
    if (img.complete && img.naturalWidth === 0) {
      revealFallback();
    }
  }
}

// Inisialisasi interaksi navbar dropdown, toggle tema, form join PIN mobile, & status guru
function initLandingPage() {
  initThemeToggle();
  initImageFallbacks();

  const menuBtn = document.getElementById("account-menu-btn");
  const dropdown = document.getElementById("account-dropdown");
  const btnLabel = document.getElementById("account-btn-label");
  const guestItems = document.getElementById("account-guest-items");
  const authItems = document.getElementById("account-auth-items");
  const teacherNameEl = document.getElementById("account-teacher-name");
  const teacherEmailEl = document.getElementById("account-teacher-email");
  const logoutBtn = document.getElementById("landing-logout-btn");
  const desktopHostBtn = document.getElementById("desktop-host-btn");
  const desktopCustomBtn = document.getElementById("desktop-custom-btn");
  const downloadApkBtn = document.getElementById("download-apk-btn");

  const mobileJoinForm = document.getElementById("mobile-join-form");
  const mobilePinInput = document.getElementById("mobile-pin-input");
  const mobileJoinBanner = document.getElementById("mobile-join-banner");
  const mobileScanQrBtn = document.getElementById("mobile-scan-qr-btn");

  if (downloadApkBtn) {
    downloadApkBtn.setAttribute("href", APK_RELEASE_URL);
  }

  function toggleDropdown(forceOpen) {
    if (!dropdown || !menuBtn) return;
    const isHidden = dropdown.classList.contains("hidden");
    const nextOpen = typeof forceOpen === "boolean" ? forceOpen : isHidden;

    dropdown.classList.toggle("hidden", !nextOpen);
    menuBtn.setAttribute("aria-expanded", String(nextOpen));
  }

  menuBtn?.addEventListener("click", (event) => {
    event.stopPropagation();
    toggleDropdown();
  });

  document.addEventListener("click", (event) => {
    if (!dropdown || !menuBtn) return;
    if (!dropdown.contains(event.target) && !menuBtn.contains(event.target)) {
      toggleDropdown(false);
    }
  });

  // Memperbarui UI jika guru sudah memiliki sesi login aktif
  async function syncAuthState() {
    try {
      const { teacher } = await authApi.me();
      if (!teacher) return;

      if (btnLabel) {
        btnLabel.textContent = teacher.fullName.split(" ")[0] || "Dashboard";
      }
      if (teacherNameEl) teacherNameEl.textContent = teacher.fullName;
      if (teacherEmailEl) teacherEmailEl.textContent = teacher.email;

      guestItems?.classList.add("hidden");
      authItems?.classList.remove("hidden");

      if (desktopHostBtn) desktopHostBtn.setAttribute("href", "/dashboard.html");
      if (desktopCustomBtn) {
        desktopCustomBtn.setAttribute("href", "/dashboard.html#upload");
      }
    } catch {
      // Abaikan jika pengunjung belum login
    }
  }

  logoutBtn?.addEventListener("click", async () => {
    try {
      await authApi.logout();
      window.location.reload();
    } catch {
      window.location.reload();
    }
  });

  // Validasi dan pengalihan form PIN cepat di layar Mobile
  mobilePinInput?.addEventListener("input", () => {
    mobilePinInput.value = mobilePinInput.value
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 4);
    hideBanner(mobileJoinBanner);
  });

  mobileJoinForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const pin = (mobilePinInput?.value || "").trim().toUpperCase();

    if (pin.length !== 4) {
      showBanner(
        mobileJoinBanner,
        "error",
        "Masukkan 4 huruf PIN lobby dari layar guru."
      );
      mobilePinInput?.focus();
      return;
    }

    const submitBtn = mobileJoinForm.querySelector('button[type="submit"]');
    hideBanner(mobileJoinBanner);

    try {
      setButtonLoading(submitBtn, true, "Memeriksa PIN...");
      const info = await roomApi.getInfo(pin);

      if (info.mode === "EXPLORATION") {
        showExploreModeNotice(mobileJoinBanner, pin, {
          apkHref: "#eksplorasi-app",
          onApkClick: (e) => {
            e.preventDefault();
            document
              .getElementById("eksplorasi-app")
              ?.scrollIntoView({ behavior: "smooth" });
          },
        });
        return;
      }

      window.location.href = `/play.html?pin=${encodeURIComponent(pin)}`;
    } catch (err) {
      showBanner(
        mobileJoinBanner,
        "error",
        err.message || "Lobby dengan PIN tersebut tidak ditemukan."
      );
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });

  mobileScanQrBtn?.addEventListener("click", () => {
    window.location.href = "/play.html";
  });

  syncAuthState();
}

initLandingPage();

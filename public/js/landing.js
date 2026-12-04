import { authApi } from "./shared/api.js";
import { hideBanner, showBanner } from "./shared/domUtils.js";

// Inisialisasi interaksi navbar dropdown, form join PIN mobile, dan cek status sesi guru
function initLandingPage() {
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

  const mobileJoinForm = document.getElementById("mobile-join-form");
  const mobilePinInput = document.getElementById("mobile-pin-input");
  const mobileJoinBanner = document.getElementById("mobile-join-banner");
  const mobileScanQrBtn = document.getElementById("mobile-scan-qr-btn");

  // Toggle buka/tutup menu dropdown Akun di navbar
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
      // Tidak perlu menampilkan error jika pengunjung belum login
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

  mobileJoinForm?.addEventListener("submit", (event) => {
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

    window.location.href = `/play.html?pin=${encodeURIComponent(pin)}`;
  });

  mobileScanQrBtn?.addEventListener("click", () => {
    window.location.href = "/play.html";
  });

  syncAuthState();
}

initLandingPage();

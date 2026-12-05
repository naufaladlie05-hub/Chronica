import { authApi } from "./shared/api.js";
import {
  hideBanner,
  setButtonLoading,
  showBanner,
} from "./shared/domUtils.js";
import { initThemeToggle } from "./shared/theme.js";

// Mengarahkan guru ke dashboard jika sesi login sudah aktif
async function redirectIfAuthenticated() {
  try {
    const { teacher } = await authApi.me();
    if (teacher) {
      const params = new URLSearchParams(window.location.search);
      const nextHash = params.get("next") === "upload" ? "#upload" : "";
      window.location.replace(`/dashboard.html${nextHash}`);
    }
  } catch {
    // Belum login, biarkan tetap berada di halaman login/register
  }
}

// Memasang tombol tampil/sembunyi pada seluruh input kata sandi
function initPasswordToggles() {
  const buttons = document.querySelectorAll("[data-toggle-password]");
  for (const button of buttons) {
    button.addEventListener("click", () => {
      const targetId = button.getAttribute("data-toggle-password");
      const input = targetId ? document.getElementById(targetId) : null;
      if (!input) return;

      const isHidden = input.type === "password";
      input.type = isHidden ? "text" : "password";
      button.textContent = isHidden ? "Tutup" : "Lihat";
    });
  }
}

// Menangani form login guru
function initLoginForm(banner) {
  const form = document.getElementById("login-form");
  if (!form) return;

  const submitBtn = document.getElementById("login-submit-btn");
  const forgotBtn = document.getElementById("forgot-password-btn");

  forgotBtn?.addEventListener("click", () => {
    showBanner(
      banner,
      "info",
      "Untuk reset kata sandi akun guru, silakan hubungi pengelola atau administrator sistem CHRONICA."
    );
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideBanner(banner);

    const email = form.email.value.trim();
    const password = form.password.value;
    const rememberMe = Boolean(form.rememberMe?.checked);

    if (!email || !password) {
      showBanner(banner, "error", "Email dan kata sandi wajib diisi.");
      return;
    }

    try {
      setButtonLoading(submitBtn, true, "Memeriksa...");
      await authApi.login({ email, password, rememberMe });
      const params = new URLSearchParams(window.location.search);
      const nextHash = params.get("next") === "upload" ? "#upload" : "";
      window.location.href = `/dashboard.html${nextHash}`;
    } catch (err) {
      showBanner(banner, "error", err.message || "Gagal login.");
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });
}

// Menangani form pendaftaran akun guru baru
function initRegisterForm(banner) {
  const form = document.getElementById("register-form");
  if (!form) return;

  const submitBtn = document.getElementById("register-submit-btn");

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideBanner(banner);

    const fullName = form.fullName.value.trim();
    const email = form.email.value.trim();
    const password = form.password.value;
    const confirmPassword = form.confirmPassword.value;
    const acceptedTerms = Boolean(form.terms?.checked);

    if (fullName.length < 2) {
      showBanner(banner, "error", "Nama lengkap minimal 2 karakter.");
      return;
    }

    if (!email) {
      showBanner(banner, "error", "Email wajib diisi.");
      return;
    }

    if (
      password.length < 8 ||
      !/[A-Za-z]/.test(password) ||
      !/[0-9]/.test(password)
    ) {
      showBanner(
        banner,
        "error",
        "Kata sandi minimal 8 karakter dengan kombinasi huruf dan angka."
      );
      return;
    }

    if (password !== confirmPassword) {
      showBanner(banner, "error", "Konfirmasi kata sandi tidak cocok.");
      return;
    }

    if (!acceptedTerms) {
      showBanner(
        banner,
        "error",
        "Silakan centang persetujuan Syarat & Ketentuan terlebih dahulu."
      );
      return;
    }

    try {
      setButtonLoading(submitBtn, true, "Mendaftarkan...");
      await authApi.register({ fullName, email, password, confirmPassword });
      window.location.href = "/dashboard.html";
    } catch (err) {
      showBanner(banner, "error", err.message || "Gagal membuat akun guru.");
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });
}

const banner = document.getElementById("auth-banner");
initThemeToggle();
redirectIfAuthenticated();
initPasswordToggles();
initLoginForm(banner);
initRegisterForm(banner);

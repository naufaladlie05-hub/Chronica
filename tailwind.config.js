// Konfigurasi Tailwind CSS untuk CHRONICA sesuai DESIGN_SYSTEM.md
export default {
  darkMode: "class",
  content: ["./public/**/*.html", "./public/js/**/*.js"],
  theme: {
    extend: {
      colors: {
        chronica: {
          // Warna Utama & Aksen
          coral: "#EE8D96",
          coralHover: "#F15F6C",
          slate: "#7AA4AD",
          yellow: "#FFD84D",
          // Warna Latar & Permukaan
          cream: "#FBEAD6",
          creamSoft: "#FFF9EF",
          white: "#FFFFFF",
          navy: "#17152A",
          surfaceMuted: "#F5F0E9",
          neutralHover: "#B9B3AA",
          neutralPlaceholder: "#D9D9D9",
          // Warna Teks
          textPrimary: "#17152A",
          textSecondary: "#6D6881",
          textMuted: "#444444",
          // Warna Semantik Status Permainan
          success: "#1E5F29",
          successBright: "#47FF4D",
          danger: "#FF6B67",
          dangerBright: "#FF474A",
          // Warna Border
          borderSubtle: "#DDD7D4",
        },
      },
      fontFamily: {
        pixel: ['"Chakra Petch"', "sans-serif"],
        monoPin: ['"JetBrains Mono"', "monospace"],
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        condensed: ['"Roboto Condensed"', "sans-serif"],
      },
      borderRadius: {
        "chronica-sm": "12px",
        "chronica-md": "16px",
        "chronica-lg": "20px",
        "chronica-xl": "24px",
        "chronica-2xl": "32px",
        "chronica-device": "40px",
      },
      boxShadow: {
        "retro-md": "0px 8px 0px 0px #17152A",
        "retro-lg": "0px 10px 0px 0px #17152A",
        "soft-sm": "0px 4px 12px 0px rgba(23, 21, 42, 0.10)",
        "soft-md": "0px 10px 24px 0px rgba(23, 21, 42, 0.10)",
        "soft-lg": "0px 18px 48px 0px rgba(0, 0, 0, 0.08)",
      },
    },
  },
  plugins: [],
};

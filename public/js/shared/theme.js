const THEME_STORAGE_KEY = "chronica_theme";
const SVG_NS = "http://www.w3.org/2000/svg";

function createThemeIcon(isDark) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2.2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "h-4 w-4 shrink-0");

  if (isDark) {
    // Ikon Matahari (saat ini Dark Mode -> klik untuk Mode Terang)
    const circle = document.createElementNS(SVG_NS, "circle");
    circle.setAttribute("cx", "12");
    circle.setAttribute("cy", "12");
    circle.setAttribute("r", "4");
    svg.appendChild(circle);

    const rays = [
      ["12", "2", "12", "4"],
      ["12", "20", "12", "22"],
      ["4.93", "4.93", "6.34", "6.34"],
      ["17.66", "17.66", "19.07", "19.07"],
      ["2", "12", "4", "12"],
      ["20", "12", "22", "12"],
      ["6.34", "17.66", "4.93", "19.07"],
      ["19.07", "4.93", "17.66", "6.34"],
    ];
    for (const [x1, y1, x2, y2] of rays) {
      const line = document.createElementNS(SVG_NS, "line");
      line.setAttribute("x1", x1);
      line.setAttribute("y1", y1);
      line.setAttribute("x2", x2);
      line.setAttribute("y2", y2);
      svg.appendChild(line);
    }
  } else {
    // Ikon Bulan (saat ini Light Mode -> klik untuk Mode Gelap)
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute(
      "d",
      "M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"
    );
    svg.appendChild(path);
  }

  return svg;
}

export function getSavedTheme() {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === "dark"
      ? "dark"
      : "light";
  } catch {
    return "light";
  }
}

export function applyTheme(theme) {
  const isDark = theme === "dark";
  document.documentElement.classList.toggle("dark", isDark);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, isDark ? "dark" : "light");
  } catch {
    // Abaikan jika storage diblokir
  }
  return isDark;
}

export function initThemeToggle(buttonId = "theme-toggle-btn") {
  const btn = document.getElementById(buttonId);
  if (!btn) return;

  function renderButton() {
    const isDark = document.documentElement.classList.contains("dark");
    while (btn.firstChild) {
      btn.removeChild(btn.firstChild);
    }
    btn.appendChild(createThemeIcon(isDark));
    const label = isDark ? "Aktifkan Mode Terang" : "Aktifkan Mode Gelap";
    btn.setAttribute("aria-label", label);
    btn.setAttribute("title", label);
  }

  // Pastikan class <html> sinkron dengan preferensi tersimpan
  applyTheme(getSavedTheme());
  renderButton();

  btn.addEventListener("click", () => {
    const nextTheme = document.documentElement.classList.contains("dark")
      ? "light"
      : "dark";
    applyTheme(nextTheme);
    renderButton();
  });
}

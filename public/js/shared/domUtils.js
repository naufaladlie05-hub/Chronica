// Menyisipkan child ke parent secara aman (mendukung Node, array bersarang, teks, serta mengabaikan null/boolean)
function appendSafeChild(parent, child) {
  if (child === null || child === undefined || typeof child === "boolean") {
    return;
  }

  if (Array.isArray(child)) {
    for (const item of child) {
      appendSafeChild(parent, item);
    }
    return;
  }

  if (child instanceof Node) {
    parent.appendChild(child);
    return;
  }

  parent.appendChild(document.createTextNode(String(child)));
}

// Helper DOM API aman anti-XSS (selalu memakai textContent, tanpa innerHTML)
export function el(tag, options = {}, ...children) {
  const node = document.createElement(tag);

  if (options.className) {
    node.className = options.className;
  }

  if (options.text !== undefined && options.text !== null) {
    node.textContent = String(options.text);
  }

  if (options.attrs) {
    for (const [key, value] of Object.entries(options.attrs)) {
      if (value !== undefined && value !== null && value !== false) {
        node.setAttribute(key, value === true ? "" : String(value));
      }
    }
  }

  if (options.value !== undefined && options.value !== null) {
    node.value = String(options.value);
  }

  if (options.dataset) {
    for (const [key, value] of Object.entries(options.dataset)) {
      if (value !== undefined && value !== null) {
        node.dataset[key] = String(value);
      }
    }
  }

  if (options.on) {
    for (const [eventName, handler] of Object.entries(options.on)) {
      node.addEventListener(eventName, handler);
    }
  }

  for (const child of children) {
    appendSafeChild(node, child);
  }

  return node;
}

// Mengosongkan isi elemen DOM secara bersih tanpa innerHTML
export function clearElement(node) {
  if (node) {
    node.replaceChildren();
  }
}

// Menampilkan banner pesan status (error, success, info) dengan teks murni anti-XSS
export function showBanner(container, type, message) {
  if (!container) return;

  const baseClass =
    "rounded-chronica-md border-2 px-4 py-3 text-sm font-medium transition-all";
  const typeClasses = {
    error:
      "border-chronica-danger bg-[#FFF0F0] text-[#9E1C1A]",
    success:
      "border-chronica-success bg-[#ECFDF0] text-chronica-success",
    info:
      "border-chronica-slate bg-[#EEF6F8] text-chronica-navy",
  };

  container.className = `${baseClass} ${typeClasses[type] || typeClasses.info}`;
  container.setAttribute("role", type === "error" ? "alert" : "status");
  container.setAttribute("aria-live", "polite");
  container.textContent = String(message || "");
  container.classList.remove("hidden");
}

// Menyembunyikan banner status
export function hideBanner(container) {
  if (!container) return;
  container.classList.add("hidden");
  container.replaceChildren();
}

// Menampilkan banner pemberitahuan khusus jika PIN berasal dari Mode Eksplorasi 2D (Android App)
export function showExploreModeNotice(
  container,
  pin,
  { apkHref = "/#eksplorasi-app", onApkClick } = {}
) {
  if (!container) return;

  container.className =
    "space-y-2.5 rounded-chronica-md border-2 border-chronica-navy bg-chronica-yellow/35 p-3.5 text-left text-chronica-navy transition-all";
  container.setAttribute("role", "status");
  container.setAttribute("aria-live", "polite");

  const msg = el("p", {
    className: "text-xs font-bold leading-relaxed text-chronica-navy sm:text-sm",
    text: `PIN ${String(pin || "").toUpperCase()} adalah ruang Mode Eksplorasi 2D! Mode ini dimainkan melalui Aplikasi Android CHRONICA.`,
  });

  const actionLink = el("a", {
    className:
      "inline-flex items-center justify-center rounded-chronica-sm border-2 border-chronica-navy bg-chronica-coral px-3.5 py-2 text-xs font-extrabold text-chronica-creamSoft shadow-soft-sm transition-colors hover:bg-chronica-coralHover",
    text: "Unduh Aplikasi Android (.apk) →",
    attrs: { href: apkHref },
    ...(typeof onApkClick === "function"
      ? {
          on: {
            click: (e) => onApkClick(e),
          },
        }
      : {}),
  });

  container.replaceChildren(msg, actionLink);
  container.classList.remove("hidden");
}

// Mengatur status loading pada tombol agar user tidak menekan berulang kali
export function setButtonLoading(button, isLoading, loadingLabel = "Memproses...") {
  if (!button) return;

  if (isLoading) {
    if (!button.dataset.originalText) {
      button.dataset.originalText = button.textContent || "";
    }
    button.disabled = true;
    button.textContent = loadingLabel;
  } else {
    button.disabled = false;
    if (button.dataset.originalText !== undefined) {
      button.textContent = button.dataset.originalText;
    }
  }
}

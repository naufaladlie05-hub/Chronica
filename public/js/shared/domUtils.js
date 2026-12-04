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
  container.textContent = "";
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

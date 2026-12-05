import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const webglSrc = path.join(rootDir, "public", "explore-webgl");
const webglDest = path.join(rootDir, "mobile_app", "assets", "unity_webgl");

const spriteSrc = path.join(rootDir, "public", "assets", "sprites", "Redspin.png");
const spriteDest = path.join(rootDir, "mobile_app", "assets", "sprites", "Redspin.png");

const fontsSrc = path.join(rootDir, "unity_exploration", "Assets", "Fonts");
const fontsDest = path.join(rootDir, "mobile_app", "assets", "fonts");

function syncDir(src, dest, label) {
  if (!fs.existsSync(src)) {
    console.warn(`[sync:unity] Melewati ${label}: folder sumber tidak ditemukan (${src})`);
    return false;
  }
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  fs.cpSync(src, dest, { recursive: true });
  console.log(`[sync:unity] Disalin ${label} -> ${path.relative(rootDir, dest)}`);
  return true;
}

if (!fs.existsSync(path.join(rootDir, "mobile_app"))) {
  console.error("[sync:unity] Folder mobile_app/ belum ada. Jalankan flutter create terlebih dahulu.");
  process.exit(1);
}

syncDir(webglSrc, webglDest, "Unity WebGL (public/explore-webgl)");

if (fs.existsSync(spriteSrc)) {
  fs.mkdirSync(path.dirname(spriteDest), { recursive: true });
  fs.copyFileSync(spriteSrc, spriteDest);
  console.log(`[sync:unity] Disalin Redspin.png -> ${path.relative(rootDir, spriteDest)}`);
} else {
  console.warn(`[sync:unity] Sprite tidak ditemukan: ${spriteSrc}`);
}

if (fs.existsSync(fontsSrc)) {
  fs.mkdirSync(fontsDest, { recursive: true });
  for (const file of fs.readdirSync(fontsSrc)) {
    if (file.toLowerCase().endsWith(".ttf")) {
      fs.copyFileSync(path.join(fontsSrc, file), path.join(fontsDest, file));
    }
  }
  console.log(`[sync:unity] Disalin font TTF -> ${path.relative(rootDir, fontsDest)}`);
}

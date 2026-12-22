// Copies Tesseract.js's worker, engine and English model into public/ocr/<version>/
// so screenshot import reads images entirely from this site: no CDN (the CSP
// allows only 'self'), and nothing about the user's images leaves the phone.
// Runs before `dev` and `build`; the output is gitignored.
import { createRequire } from "node:module";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const root = join(dirname(new URL(import.meta.url).pathname), "..");
const tessPkg = require.resolve("tesseract.js/package.json");
const version = JSON.parse(readFileSync(tessPkg, "utf8")).version;

// The client hard-codes the version in its asset paths; keep them in step.
const ocrTs = readFileSync(join(root, "features/variable/lib/import/ocr.ts"), "utf8");
if (!ocrTs.includes(`OCR_ASSET_VERSION = "${version}"`)) {
  console.error(`copy-ocr-assets: tesseract.js is ${version}; update OCR_ASSET_VERSION in features/variable/lib/import/ocr.ts`);
  process.exit(1);
}

const tessDir = dirname(tessPkg);
const coreDir = dirname(createRequire(tessPkg).resolve("tesseract.js-core/package.json"));
const langFile = require.resolve("@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz");

const out = join(root, "public/ocr");
const dest = join(out, version);
if (existsSync(join(dest, "lang/eng.traineddata.gz"))) process.exit(0);
rmSync(out, { recursive: true, force: true });
mkdirSync(join(dest, "core"), { recursive: true });
mkdirSync(join(dest, "lang"), { recursive: true });
copyFileSync(join(tessDir, "dist/worker.min.js"), join(dest, "worker.min.js"));
// LSTM-only engines: the worker picks one by the device's SIMD support.
for (const f of ["tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js"]) {
  copyFileSync(join(coreDir, f), join(dest, "core", f));
}
copyFileSync(langFile, join(dest, "lang/eng.traineddata.gz"));
console.log(`copy-ocr-assets: public/ocr/${version} ready`);

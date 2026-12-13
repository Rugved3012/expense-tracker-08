// Copies the OCR engine (tesseract.js worker, wasm core and English data)
// into public/ocr so the app can read screenshots offline, without a CDN.
import { cpSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const out = join(process.cwd(), 'public', 'ocr');
mkdirSync(out, { recursive: true });

const pick = (pkg) => dirname(require.resolve(`${pkg}/package.json`));
try {
  const tjs = pick('tesseract.js');
  cpSync(join(tjs, 'dist', 'worker.min.js'), join(out, 'worker.min.js'));
  const core = pick('tesseract.js-core');
  for (const f of readdirSync(core)) {
    if (/^tesseract-core.*lstm\.wasm\.js$/.test(f)) cpSync(join(core, f), join(out, f));
  }
  const eng = pick('@tesseract.js-data/eng');
  const data = ['4.0.0_best_int', '4.0.0'].map((d) => join(eng, d, 'eng.traineddata.gz')).find(existsSync);
  if (data) cpSync(data, join(out, 'eng.traineddata.gz'));
  console.log('OCR assets copied to public/ocr');
} catch (e) {
  console.warn('Could not copy OCR assets:', e.message);
}

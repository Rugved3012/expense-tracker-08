// Reads text from images on the phone itself. The OCR engine and English data
// are served from /ocr, so nothing is uploaded anywhere.
import { createWorker, type Worker } from 'tesseract.js';

let worker: Promise<Worker> | null = null;
let listener: ((p: number, status: string) => void) | null = null;

function getWorker() {
  if (!worker) {
    worker = createWorker('eng', 1, {
      workerPath: '/ocr/worker.min.js',
      corePath: '/ocr/',
      langPath: '/ocr',
      gzip: true,
      logger: (m: { status: string; progress: number }) => listener?.(m.progress, m.status),
    });
  }
  return worker;
}

/** Grey-scales the image, turns dark-mode screenshots light, and enlarges small ones. */
async function prepare(file: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = bmp.width < 900 ? 2 : 1;
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width * scale;
  canvas.height = bmp.height * scale;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = img.data;
  let total = 0;
  for (let i = 0; i < px.length; i += 4) {
    const g = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    px[i] = px[i + 1] = px[i + 2] = g;
    total += g;
  }
  if (total / (px.length / 4) < 110) for (let i = 0; i < px.length; i += 4) px[i] = px[i + 1] = px[i + 2] = 255 - px[i];
  ctx.putImageData(img, 0, 0);
  return new Promise((res) => canvas.toBlob((b) => res(b ?? file), 'image/png'));
}

export async function readImage(file: Blob, onProgress?: (p: number, status: string) => void): Promise<string> {
  listener = onProgress ?? null;
  const w = await getWorker();
  const img = await prepare(file).catch(() => file);
  const { data } = await w.recognize(img);
  listener = null;
  return data.text;
}

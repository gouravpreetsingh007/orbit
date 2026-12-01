/**
 * Free, on-device receipt reading. Images are read in the browser with
 * Tesseract (nothing is uploaded for OCR); text PDFs are read by the Orbit
 * server. The text is then turned into expense fields by the server's parser.
 */
import { api } from './api';

let workerPromise = null;

async function getWorker(onProgress) {
  if (!workerPromise) {
    workerPromise = import('tesseract.js').then(({ createWorker }) => createWorker('eng', 1, {
      logger: (m) => { if (m.status === 'recognizing text') workerPromise.onProgress?.(m.progress); },
    }));
  }
  workerPromise.onProgress = onProgress;
  return workerPromise;
}

/** Shrink big phone photos and boost contrast a little: faster and more accurate OCR. */
async function prepare(file) {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.filter = 'grayscale(1) contrast(1.35)';
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function readReceipt(file, onProgress = () => {}) {
  let text;
  if (file.type === 'application/pdf') {
    const fd = new FormData(); fd.append('file', file);
    onProgress(0.5);
    return api('/import/receipt-pdf', { method: 'POST', form: fd });
  }
  if (/heic|heif/i.test(file.type)) throw new Error('HEIC photos can’t be read in the browser. On iPhone, set Camera → Formats → Most Compatible, or share the photo as JPG.');
  const worker = await getWorker(onProgress);
  const { data } = await worker.recognize(await prepare(file));
  text = data.text;
  onProgress(1);
  return api('/import/receipt-text', { method: 'POST', body: { text } });
}

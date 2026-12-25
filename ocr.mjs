// OCR is lazy-loaded and entirely client-side. Never send the image or PDF to a service.
export const MAX_SCAN_PAGES = 20;
export const MAX_PIXELS = 6_000_000;
export const MAX_EDGE = 3000;

export function rasterSize(width, height, preferredScale = 1) {
  if (![width, height, preferredScale].every(n => Number.isFinite(n) && n > 0)) {
    throw new Error("Invalid image dimensions.");
  }
  const scale = Math.min(preferredScale, MAX_EDGE / width, MAX_EDGE / height,
    Math.sqrt(MAX_PIXELS / width / height));
  return { width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)), scale };
}

export function cleanText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

export function isImage(file) {
  return /\.(?:png|jpe?g|webp)$/i.test(file.name);
}

const assets = new URL("./ocr-assets/", import.meta.url);
const asset = name => new URL(name, assets).href;
export async function createLocalOCR(progress, signal) {
  const { default: Tesseract } = await import("./ocr-assets/tesseract.mjs");
  signal?.throwIfAborted();
  let worker;
  let rejectWorker;
  const failure = new Promise((_, reject) => { rejectWorker = reject; });
  // Worker errors may otherwise leave a recognition promise unresolved.
  failure.catch(() => {});
  const abort = () => {
    rejectWorker(new DOMException("Import cancelled.", "AbortError"));
    void worker?.terminate();
  };
  signal?.addEventListener("abort", abort, { once: true });
  try {
    const loading = Tesseract.createWorker("eng", 1, {
      workerPath: asset("worker.min.js"),
      corePath: asset("tesseract-core-lstm.js"),
      langPath: assets.href,
      workerBlobURL: false,
      cacheMethod: "none",
      logger: message => progress?.(message.status, message.progress),
      errorHandler: rejectWorker
    });
    loading.then(value => { if (signal?.aborted) void value.terminate(); }).catch(() => {});
    worker = await Promise.race([loading, failure]);
    return {
      async recognize(canvas) {
        signal?.throwIfAborted();
        const result = await Promise.race([worker.recognize(canvas), failure]);
        return cleanText(result.data.text);
      },
      async close() {
        signal?.removeEventListener("abort", abort);
        await worker.terminate();
      }
    };
  } catch (error) {
    signal?.removeEventListener("abort", abort);
    await worker?.terminate();
    throw error;
  }
}

export async function imageCanvas(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = rasterSize(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    return canvas;
  } finally { bitmap.close(); }
}

export async function pdfCanvas(page) {
  const base = page.getViewport({ scale: 1 });
  const { width, height, scale } = rasterSize(base.width, base.height, 2.5);
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  await page.render({ canvasContext: canvas.getContext("2d"),
    viewport: page.getViewport({ scale }), background: "white" }).promise;
  return canvas;
}

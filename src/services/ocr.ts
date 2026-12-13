import { parseReceiptText, type ParsedReceipt } from "../domain/receiptParser";

async function preprocessImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1.8, Math.max(1, 1200 / img.width));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        resolve(url);
        return;
      }
      ctx.filter = "grayscale(1) contrast(1.35)";
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/png");
      URL.revokeObjectURL(url);
      resolve(dataUrl);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

export async function runLocalReceiptOcr(
  file: File,
  onProgress?: (pct: number) => void
): Promise<ParsedReceipt & { rawText: string; previewUrl: string }> {
  const previewUrl = await preprocessImage(file);
  const { createWorker } = await import("tesseract.js");

  const worker = await createWorker("vie+eng", 1, {
    logger: (m: { status?: string; progress?: number }) => {
      if (m.status === "recognizing text" && typeof m.progress === "number") {
        onProgress?.(Math.round(m.progress * 100));
      }
    },
  });

  try {
    const {
      data: { text },
    } = await worker.recognize(previewUrl);
    const parsed = parseReceiptText(text);
    return { ...parsed, rawText: text, previewUrl };
  } finally {
    await worker.terminate();
  }
}

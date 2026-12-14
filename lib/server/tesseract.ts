import path from "node:path";
import fs from "node:fs";
import sharp from "sharp";
import { DATA_DIR } from "./db";
import type { LangCode } from "@/lib/shared/layout";

/**
 * Offline OCR with Tesseract (Sinhala, Tamil, English), used when no Claude API key is set.
 * Language data is downloaded once on first use and cached under data/tessdata.
 */
type Worker = Awaited<ReturnType<typeof import("tesseract.js").createWorker>>;
const g = globalThis as unknown as { __sdrTess?: Map<string, Promise<Worker>> };
g.__sdrTess ??= new Map();

const LANGS: Record<LangCode | "auto", string[]> = {
  si: ["sin", "eng"],
  ta: ["tam", "eng"],
  en: ["eng"],
  auto: ["sin", "tam", "eng"],
};

async function worker(lang: LangCode | "auto"): Promise<Worker> {
  const key = LANGS[lang].join("+");
  let w = g.__sdrTess!.get(key);
  if (!w) {
    const cachePath = path.join(DATA_DIR, "tessdata");
    fs.mkdirSync(cachePath, { recursive: true });
    const { createWorker } = await import("tesseract.js");
    w = createWorker(LANGS[lang], 1, { cachePath });
    w.catch(() => g.__sdrTess!.delete(key));
    g.__sdrTess!.set(key, w);
  }
  return w;
}

/**
 * Recognise one page image. Returns plain text with blank lines between paragraphs, and Tesseract's
 * mean word confidence (0-100). Handwriting typically scores far below 50: the text is then junk.
 */
export async function tesseractPage(image: Buffer, lang: LangCode | "auto"): Promise<{ text: string; confidence: number }> {
  // Greyscale, upright and at least ~2000 px wide gives Tesseract the best chance.
  const meta = await sharp(image).metadata();
  const prepared = await sharp(image)
    .rotate()
    .resize({ width: Math.max(meta.width ?? 0, 2000), withoutEnlargement: false })
    .greyscale()
    .normalize()
    .png()
    .toBuffer();
  const w = await worker(lang);
  const { data } = await w.recognize(prepared);
  const text = data.text
    .replace(/\r/g, "")
    .replace(/්‌/g, "්") // Tesseract adds a stray ZWNJ after al-lakuna (්)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { text, confidence: data.confidence ?? 0 };
}

import path from "node:path";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import { HttpError } from "./http";

type PdfJs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
let pdfjsPromise: Promise<PdfJs> | undefined;

function pdfjsDir() {
  return path.join(process.cwd(), "node_modules", "pdfjs-dist");
}

async function pdfjs(): Promise<PdfJs> {
  // pdfjs-dist is a server external package (next.config.ts), so it loads from node_modules
  // and finds its worker module next to itself.
  pdfjsPromise ??= import("pdfjs-dist/legacy/build/pdf.mjs");
  return pdfjsPromise;
}

async function openPdf(data: Buffer) {
  const lib = await pdfjs();
  const dir = pdfjsDir().replace(/\\/g, "/");
  const task = lib.getDocument({
    data: new Uint8Array(data),
    standardFontDataUrl: `${dir}/standard_fonts/`,
    cMapUrl: `${dir}/cmaps/`,
    cMapPacked: true,
  });
  const doc = await task.promise;
  return Object.assign(doc, { close: () => task.destroy() });
}

export async function pdfPageCount(data: Buffer): Promise<number> {
  const doc = await PDFDocument.load(data, { ignoreEncryption: true });
  return doc.getPageCount();
}

/** Parse "1-3,5,8-" into sorted 1-based page numbers within 1..total. Empty means all pages. */
export function parsePageRange(spec: string | undefined | null, total: number): number[] {
  if (!spec || !spec.trim()) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set<number>();
  for (const part of spec.split(/[,\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d*)\s*-\s*(\d*)$/);
    if (m) {
      const a = m[1] ? Number(m[1]) : 1;
      const b = m[2] ? Number(m[2]) : total;
      for (let p = Math.max(1, a); p <= Math.min(total, b); p++) pages.add(p);
    } else if (/^\d+$/.test(part)) {
      const p = Number(part);
      if (p >= 1 && p <= total) pages.add(p);
    } else {
      throw new HttpError(400, `INVALID_PAGE_RANGE:${part}`);
    }
  }
  if (!pages.size) throw new HttpError(400, "EMPTY_PAGE_RANGE");
  return [...pages].sort((a, b) => a - b);
}

/** New PDF containing only the given 1-based pages, in order. */
export async function extractPages(data: Buffer, pages: number[]): Promise<Buffer> {
  const src = await PDFDocument.load(data, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, pages.map((p) => p - 1));
  copied.forEach((p) => out.addPage(p));
  return Buffer.from(await out.save());
}

export async function mergePdfs(parts: Buffer[]): Promise<Buffer> {
  const out = await PDFDocument.create();
  for (const part of parts) {
    const src = await PDFDocument.load(part, { ignoreEncryption: true });
    const copied = await out.copyPages(src, src.getPageIndices());
    copied.forEach((p) => out.addPage(p));
  }
  return Buffer.from(await out.save());
}

export type RasterOptions = {
  dpi: number;
  format: "png" | "jpg" | "jpeg";
  /** JPEG quality 1-100 */
  quality: number;
  /** CSS colour, or "transparent" (PNG only) */
  background: string;
  pages?: number[];
};

const MAX_PIXELS = 160_000_000;

/** Render PDF pages to images. Page proportions are kept exactly: size = page size × dpi / 72. */
export async function rasterizePdf(
  data: Buffer,
  opts: RasterOptions,
  onPage?: (done: number, total: number) => void,
): Promise<{ page: number; data: Buffer; width: number; height: number }[]> {
  const doc = await openPdf(data);
  try {
    const pages = opts.pages ?? Array.from({ length: doc.numPages }, (_, i) => i + 1);
    const out: { page: number; data: Buffer; width: number; height: number }[] = [];
    const transparent = opts.background === "transparent" && opts.format === "png";
    for (const [i, pageNo] of pages.entries()) {
      const page = await doc.getPage(pageNo);
      const viewport = page.getViewport({ scale: opts.dpi / 72 });
      const w = Math.round(viewport.width);
      const h = Math.round(viewport.height);
      if (w * h > MAX_PIXELS) throw new HttpError(400, `PAGE_TOO_LARGE_AT_DPI:${opts.dpi}`);
      const factory = doc.canvasFactory as {
        create(w: number, h: number): { canvas: { toBuffer(m: string): Buffer }; context: unknown };
        destroy(c: unknown): void;
      };
      const cc = factory.create(w, h);
      await page.render({
        canvasContext: cc.context as CanvasRenderingContext2D,
        canvas: cc.canvas as unknown as HTMLCanvasElement,
        viewport,
        intent: "print",
        background: transparent ? "rgba(0,0,0,0)" : opts.background || "#ffffff",
      }).promise;
      const png = cc.canvas.toBuffer("image/png");
      factory.destroy(cc);
      page.cleanup();
      let img = sharp(png).withMetadata({ density: opts.dpi });
      if (opts.format === "png") {
        img = img.png({ compressionLevel: 9 });
      } else {
        img = img.flatten({ background: opts.background === "transparent" ? "#ffffff" : opts.background }).jpeg({
          quality: opts.quality,
          mozjpeg: true,
          chromaSubsampling: opts.quality >= 90 ? "4:4:4" : "4:2:0",
        });
      }
      out.push({ page: pageNo, data: await img.toBuffer(), width: w, height: h });
      onPage?.(i + 1, pages.length);
    }
    return out;
  } finally {
    await doc.close();
  }
}

/** Text layer of each page. Returns "" for pages without text (scanned images). */
export async function pdfTextPages(data: Buffer): Promise<string[]> {
  const doc = await openPdf(data);
  try {
    const pages: string[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      let text = "";
      let lastY: number | null = null;
      for (const item of tc.items) {
        if (!("str" in item)) continue;
        const y = item.transform[5];
        if (lastY !== null && Math.abs(y - lastY) > 2) text += "\n";
        text += item.str;
        if (item.hasEOL) text += "\n";
        lastY = y;
      }
      pages.push(text.replace(/\n{3,}/g, "\n\n").trim());
      page.cleanup();
    }
    return pages;
  } finally {
    await doc.close();
  }
}

/** Sinhala and Tamil text layers usually come out in visual glyph order, which isn't readable text. */
export function hasComplexScript(s: string) {
  return /[඀-෿஀-௿]/.test(s);
}

/** Normalise any supported image (incl. WEBP, multi-page TIFF) to PNG/JPEG page buffers. */
export async function imagePages(data: Buffer): Promise<Buffer[]> {
  const meta = await sharp(data).metadata();
  const n = meta.pages ?? 1;
  const out: Buffer[] = [];
  for (let i = 0; i < n; i++) {
    out.push(await sharp(data, { page: i }).rotate().png().toBuffer());
  }
  return out;
}

export type ImagesToPdfOptions = {
  /** "image": page size equals the image at `dpi`; otherwise the image is fitted onto that paper size. */
  pageSize: "image" | "A4" | "A3" | "Letter";
  orientation: "auto" | "portrait" | "landscape";
  dpi: number;
  marginMm: number;
};

const PAPER_PT: Record<string, [number, number]> = {
  A4: [595.28, 841.89],
  A3: [841.89, 1190.55],
  Letter: [612, 792],
};

/** Combine images into one PDF without re-encoding JPEGs, so quality is kept. */
export async function imagesToPdf(images: Buffer[], opts: ImagesToPdfOptions): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  for (const raw of images) {
    const meta = await sharp(raw).metadata();
    // An upright JPEG is embedded byte-for-byte; everything else goes in as lossless PNG.
    const rawJpeg = meta.format === "jpeg" && (meta.orientation ?? 1) === 1;
    const pageImages = rawJpeg ? [raw] : await imagePages(raw);
    for (const pageImg of pageImages) {
      const embedded = rawJpeg ? await pdf.embedJpg(pageImg) : await pdf.embedPng(pageImg);
      const imgW = (embedded.width * 72) / opts.dpi;
      const imgH = (embedded.height * 72) / opts.dpi;
      if (opts.pageSize === "image") {
        const page = pdf.addPage([imgW, imgH]);
        page.drawImage(embedded, { x: 0, y: 0, width: imgW, height: imgH });
        continue;
      }
      let [pw, ph] = PAPER_PT[opts.pageSize];
      const landscape =
        opts.orientation === "landscape" || (opts.orientation === "auto" && embedded.width > embedded.height);
      if (landscape) [pw, ph] = [ph, pw];
      const margin = (opts.marginMm * 72) / 25.4;
      const scale = Math.min((pw - 2 * margin) / embedded.width, (ph - 2 * margin) / embedded.height);
      const w = embedded.width * scale;
      const h = embedded.height * scale;
      const page = pdf.addPage([pw, ph]);
      page.drawImage(embedded, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
    }
  }
  return Buffer.from(await pdf.save());
}

export type ImageConvertOptions = {
  format: "png" | "jpg" | "jpeg";
  quality: number;
  dpi: number;
  background: string;
  /** Optional longest-edge limit in pixels */
  maxEdge?: number;
};

export async function convertImage(data: Buffer, opts: ImageConvertOptions): Promise<Buffer[]> {
  const out: Buffer[] = [];
  for (const page of await imagePages(data)) {
    let img = sharp(page);
    if (opts.maxEdge) img = img.resize(opts.maxEdge, opts.maxEdge, { fit: "inside", withoutEnlargement: true });
    img = img.withMetadata({ density: opts.dpi });
    if (opts.format === "png") {
      if (opts.background !== "transparent") img = img.flatten({ background: opts.background });
      out.push(await img.png({ compressionLevel: 9 }).toBuffer());
    } else {
      out.push(
        await img
          .flatten({ background: opts.background === "transparent" ? "#ffffff" : opts.background })
          .jpeg({ quality: opts.quality, mozjpeg: true })
          .toBuffer(),
      );
    }
  }
  return out;
}

/** Image prepared for Claude vision: long edge ≤ 2576 px, under 5 MB. */
export async function imageForVision(page: Buffer): Promise<{ data: string; mime: "image/jpeg" | "image/png" }> {
  let q = 90;
  let edge = 2576;
  for (;;) {
    const buf = await sharp(page)
      .resize(edge, edge, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: q })
      .toBuffer();
    if (buf.length < 4.5 * 1024 * 1024 || q < 50) return { data: buf.toString("base64"), mime: "image/jpeg" };
    q -= 10;
    edge = Math.round(edge * 0.85);
  }
}

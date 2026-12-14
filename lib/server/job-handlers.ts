import JSZip from "jszip";
import mammoth from "mammoth";
import { z } from "zod";
import { aiConfigured, ocr, transformHtml, type OcrPart, type TransformOp } from "./ai";
import { tesseractPage } from "./tesseract";
import { createVersion, docLayout, getDoc, getVersion } from "./documents";
import { docxToHtml, decodeText, pdfPagesToHtml } from "./extract";
import { htmlToDocx } from "./docx";
import { htmlToText, textToHtml, unverifiedNumbers } from "./html";
import { HttpError } from "./http";
import {
  extractPages,
  imageForVision,
  imagePages,
  imagesToPdf,
  mergePdfs,
  parsePageRange,
  pdfPageCount,
  pdfTextPages,
  rasterizePdf,
  convertImage,
} from "./pdf";
import { renderDocumentPdf } from "./render";
import { baseName, getFile, inputTypeOf, readFileData, safeName, saveFile, type FileKind } from "./storage";
import {
  DEFAULT_LAYOUT,
  normalizeLayout,
  REWRITE_STYLES,
  REWRITE_TASKS,
  type Layout,
} from "@/lib/shared/layout";

export type JobCtx = {
  userId: string;
  documentId: string | null;
  input: unknown;
  progress: (done: number, total: number, message?: string) => void;
  /** Queue a follow-up job for the same user and document. */
  enqueue: (type: JobType, input: unknown) => string;
};

export type JobType = "ocr" | "ai" | "export" | "convert";

type OutFile = { id: string; name: string; size: number; mime: string; group?: string };

const lang = z.enum(["si", "en", "ta"]);

// ------------------------------------------------------------------ OCR

/** Rewrite to run automatically once text has been extracted. */
export const AutoRewrite = z.object({
  style: z.enum(REWRITE_STYLES),
  task: z.enum(REWRITE_TASKS),
  target: z.union([lang, z.literal("same")]),
});

export const OcrInput = z.object({
  lang: z.union([lang, z.literal("auto")]).default("auto"),
  then: AutoRewrite.optional(),
});

/** OCR any image or PDF buffer into HTML, reporting progress per page batch. */
async function ocrBuffer(
  data: Buffer,
  type: "image" | "pdf",
  langHint: z.infer<typeof OcrInput>["lang"],
  progress: (done: number, total: number, msg?: string) => void,
): Promise<{ html: string; pages: number; engine: "claude" | "tesseract" }> {
  if (!aiConfigured()) return { ...(await tesseractBuffer(data, type, langHint, progress)), engine: "tesseract" };
  const htmlParts: string[] = [];
  if (type === "image") {
    const pages = await imagePages(data);
    for (const [i, page] of pages.entries()) {
      progress(i, pages.length, `page ${i + 1}/${pages.length}`);
      const img = await imageForVision(page);
      const res = await ocr([{ kind: "image", data: img.data, mime: img.mime }], langHint);
      htmlParts.push(res.html);
    }
    progress(pages.length, pages.length);
    return { html: htmlParts.join('\n<div data-page-break="true"></div>\n'), pages: pages.length, engine: "claude" };
  }
  const total = await pdfPageCount(data);
  const BATCH = 3;
  for (let start = 1; start <= total; start += BATCH) {
    const pages = Array.from({ length: Math.min(BATCH, total - start + 1) }, (_, i) => start + i);
    progress(start - 1, total, `pages ${pages[0]}-${pages[pages.length - 1]}/${total}`);
    const part = await extractPages(data, pages);
    const parts: OcrPart[] = [{ kind: "pdf", data: part.toString("base64") }];
    const res = await ocr(parts, langHint);
    htmlParts.push(res.html);
  }
  progress(total, total);
  return { html: htmlParts.join('\n<div data-page-break="true"></div>\n'), pages: total, engine: "claude" };
}

const MIN_TESSERACT_CONFIDENCE = 55;

/** Offline OCR path: page images (PDF pages rendered at 300 DPI) through Tesseract. */
async function tesseractBuffer(
  data: Buffer,
  type: "image" | "pdf",
  langHint: z.infer<typeof OcrInput>["lang"],
  progress: (done: number, total: number, msg?: string) => void,
): Promise<{ html: string; pages: number }> {
  const images = type === "image" ? await imagePages(data) : null;
  const total = images ? images.length : await pdfPageCount(data);
  const parts: string[] = [];
  let confSum = 0;
  for (let p = 1; p <= total; p++) {
    progress(p - 1, total, `page ${p}/${total} (Tesseract)`);
    const img = images
      ? images[p - 1]
      : (await rasterizePdf(data, { dpi: 300, format: "png", quality: 100, background: "#ffffff", pages: [p] }))[0].data;
    const { text, confidence } = await tesseractPage(img, langHint);
    confSum += confidence;
    parts.push(textToHtml(text));
  }
  progress(total, total);
  // Offline OCR reads printed text only. On handwriting it returns junk with very low confidence:
  // refuse to save that as if it were the document's text.
  if (total > 0 && confSum / total < MIN_TESSERACT_CONFIDENCE) throw new HttpError(422, "OCR_UNREADABLE");
  return { html: parts.join('\n<div data-page-break="true"></div>\n'), pages: total };
}

async function runOcr(ctx: JobCtx) {
  const input = OcrInput.parse(ctx.input);
  const doc = getDoc(ctx.documentId!, ctx.userId);
  const file = getFile(doc.original_file_id, ctx.userId);
  const type = inputTypeOf(file.name);
  if (type !== "image" && type !== "pdf") throw new HttpError(400, "OCR_NOT_APPLICABLE");
  const { html, pages, engine } = await ocrBuffer(readFileData(file), type, input.lang, ctx.progress);
  const v = createVersion({
    documentId: doc.id,
    kind: "ocr",
    html,
    meta: { lang: input.lang, pages, engine },
    setCurrent: true,
  });
  const rewriteJobId =
    input.then && aiConfigured() ? ctx.enqueue("ai", { op: "rewrite", sourceVersionId: v.id, ...input.then }) : null;
  return { versionId: v.id, rewriteJobId };
}

// ------------------------------------------------------------------ AI transforms

export const AiInput = z.discriminatedUnion("op", [
  z.object({ op: z.literal("correct"), sourceVersionId: z.string() }),
  z.object({
    op: z.literal("rewrite"),
    sourceVersionId: z.string(),
    style: z.enum(REWRITE_STYLES),
    task: z.enum(REWRITE_TASKS),
    target: z.union([lang, z.literal("same")]),
  }),
  z.object({
    op: z.literal("translate"),
    sourceVersionId: z.string(),
    target: lang,
    style: z.enum(REWRITE_STYLES).default("preserve"),
  }),
]);

async function runAi(ctx: JobCtx) {
  const input = AiInput.parse(ctx.input);
  const doc = getDoc(ctx.documentId!, ctx.userId);
  const source = getVersion(input.sourceVersionId, ctx.userId);
  if (source.document_id !== doc.id || !source.html) throw new HttpError(400, "BAD_SOURCE_VERSION");
  const { sourceVersionId: _ignored, ...op } = input;
  const html = await transformHtml(source.html, op as TransformOp, (d, t) => ctx.progress(d, t));
  const kind = input.op === "correct" ? "corrected" : input.op === "rewrite" ? "rewritten" : "translated";
  // Numbers/dates in the output that never appear in the source are flagged for the user to check.
  const flagged = unverifiedNumbers(source.text ?? "", htmlToText(html));
  const v = createVersion({
    documentId: doc.id,
    kind,
    html,
    parentId: source.id,
    meta: { ...op, sourceVersionId: source.id, unverifiedNumbers: flagged },
    setCurrent: true,
  });
  return { versionId: v.id, unverifiedNumbers: flagged };
}

// ------------------------------------------------------------------ export

const RasterOpts = z.object({
  dpi: z.number().int().min(36).max(600).default(300),
  quality: z.number().int().min(1).max(100).default(92),
  background: z.string().regex(/^(transparent|#[0-9a-fA-F]{3,8})$/).default("#ffffff"),
});

export const ExportInput = RasterOpts.extend({
  versionId: z.string(),
  format: z.enum(["pdf", "png", "jpg", "jpeg", "docx", "txt"]),
  pages: z.string().max(200).optional(),
  layout: z.unknown().optional(),
});

function saveOut(
  ctx: JobCtx,
  name: string,
  data: Buffer,
  kind: FileKind,
  group?: string,
): OutFile {
  const rec = saveFile({ userId: ctx.userId, name, data, kind, documentId: ctx.documentId });
  return { id: rec.id, name: rec.name, size: rec.size, mime: rec.mime, group };
}

async function zipFiles(files: { path: string; data: Buffer }[]) {
  const zip = new JSZip();
  for (const f of files) zip.file(f.path, f.data);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } });
}

const pad = (n: number, total: number) => String(n).padStart(String(total).length, "0");

async function runExport(ctx: JobCtx) {
  const input = ExportInput.parse(ctx.input);
  const doc = getDoc(ctx.documentId!, ctx.userId);
  const version = getVersion(input.versionId, ctx.userId);
  if (version.document_id !== doc.id || version.html == null) throw new HttpError(400, "BAD_VERSION");
  const layout: Layout = input.layout ? normalizeLayout(input.layout) : docLayout(doc);
  const title = safeName(doc.title);
  const files: OutFile[] = [];
  let main: OutFile;

  ctx.progress(0, 1, "render");
  if (input.format === "docx") {
    main = saveOut(ctx, `${title}.docx`, await htmlToDocx(version.html, layout, ctx.userId), "export");
  } else if (input.format === "txt") {
    main = saveOut(ctx, `${title}.txt`, Buffer.from("﻿" + htmlToText(version.html).replace(/\n/g, "\r\n"), "utf8"), "export");
  } else {
    let pdf = await renderDocumentPdf(version.html, layout, ctx.userId);
    const total = await pdfPageCount(pdf);
    const pages = parsePageRange(input.pages, total);
    if (input.format === "pdf") {
      if (input.pages) pdf = await extractPages(pdf, pages);
      main = saveOut(ctx, `${title}.pdf`, pdf, "export");
    } else {
      const ext = input.format;
      const images = await rasterizePdf(
        pdf,
        { dpi: input.dpi, format: ext, quality: input.quality, background: input.background, pages },
        (d, t) => ctx.progress(d, t, `page ${d}/${t}`),
      );
      for (const img of images) {
        files.push(saveOut(ctx, `${title}-page-${pad(img.page, total)}.${ext}`, img.data, "export"));
      }
      if (images.length === 1) {
        main = files[0];
      } else {
        const zip = await zipFiles(images.map((img) => ({ path: `${title}-page-${pad(img.page, total)}.${ext}`, data: img.data })));
        main = saveOut(ctx, `${title}-${ext}-${input.dpi}dpi.zip`, zip, "export");
      }
    }
  }
  if (!files.length) files.push(main);
  const v = createVersion({
    documentId: doc.id,
    kind: "export",
    fileId: main.id,
    parentId: version.id,
    meta: { format: input.format, dpi: input.dpi, pages: input.pages ?? null, files, sourceVersionId: version.id },
  });
  ctx.progress(1, 1);
  return { versionId: v.id, file: main, files };
}

// ------------------------------------------------------------------ conversion centre

export const ConvertInput = RasterOpts.extend({
  fileIds: z.array(z.string()).min(1).max(100),
  target: z.enum(["pdf", "png", "jpg", "jpeg", "docx", "txt"]),
  pages: z.string().max(200).optional(),
  /** images → one PDF, or PDFs merged into one */
  combine: z.boolean().default(false),
  /** PDF → PDF: one file per page */
  splitPages: z.boolean().default(false),
  pageSize: z.enum(["image", "A4", "A3", "Letter"]).default("A4"),
  orientation: z.enum(["auto", "portrait", "landscape"]).default("auto"),
  marginMm: z.number().min(0).max(50).default(10),
  ocr: z.enum(["auto", "always", "never"]).default("auto"),
  lang: z.union([lang, z.literal("auto")]).default("auto"),
  maxEdge: z.number().int().min(16).max(20000).optional(),
});
type ConvertOptions = z.infer<typeof ConvertInput>;

const plainLayout: Layout = { ...DEFAULT_LAYOUT, pageNumbers: false };

/** Text content of a PDF or image as HTML, using the text layer when it is reliable, AI OCR otherwise. */
async function readableHtml(
  data: Buffer,
  type: "pdf" | "image",
  o: ConvertOptions,
  progress: (d: number, t: number, m?: string) => void,
): Promise<{ html: string; method: "text-layer" | "ocr" }> {
  if (type === "pdf" && o.ocr !== "always") {
    const html = pdfPagesToHtml(await pdfTextPages(data));
    if (html) return { html, method: "text-layer" };
  }
  if (o.ocr === "never") {
    if (type === "image") throw new HttpError(400, "OCR_DISABLED_FOR_IMAGE");
    const pages = await pdfTextPages(data);
    return { html: textToHtml(pages.join("\n\n")), method: "text-layer" };
  }
  const res = await ocrBuffer(data, type, o.lang, progress);
  return { html: res.html, method: "ocr" };
}

async function runConvert(ctx: JobCtx) {
  const o = ConvertInput.parse(ctx.input);
  const sources = o.fileIds.map((id) => {
    const rec = getFile(id, ctx.userId);
    const type = inputTypeOf(rec.name);
    if (!type) throw new HttpError(400, `UNSUPPORTED_FILE:${rec.name}`);
    return { rec, type, data: readFileData(rec), base: safeName(baseName(rec.name)) };
  });
  const outputs: { group: string; name: string; data: Buffer }[] = [];
  const notes: string[] = [];
  const total = sources.length;
  const ext = o.target;

  // Combining images, or merging PDFs, into one PDF.
  if (o.target === "pdf" && o.combine) {
    ctx.progress(0, 1, "combine");
    const parts: Buffer[] = [];
    let imageRun: Buffer[] = [];
    const flushImages = async () => {
      if (imageRun.length) parts.push(await imagesToPdf(imageRun, { pageSize: o.pageSize, orientation: o.orientation, dpi: o.dpi, marginMm: o.marginMm }));
      imageRun = [];
    };
    for (const s of sources) {
      if (s.type === "image") {
        imageRun.push(s.data);
        continue;
      }
      await flushImages();
      if (s.type === "pdf") {
        const pages = o.pages ? parsePageRange(o.pages, await pdfPageCount(s.data)) : null;
        parts.push(pages ? await extractPages(s.data, pages) : s.data);
      } else {
        const html = s.type === "docx" ? await docxToHtml(s.data, ctx.userId, null) : textToHtml(decodeText(s.data));
        parts.push(await renderDocumentPdf(html, plainLayout, ctx.userId));
      }
    }
    await flushImages();
    outputs.push({ group: "", name: `combined-${sources.length}-files.pdf`, data: await mergePdfs(parts) });
  } else {
    for (const [i, s] of sources.entries()) {
      const step = (msg?: string) => ctx.progress(i, total, `${s.rec.name}${msg ? ` · ${msg}` : ""}`);
      step();
      const sub = (d: number, t: number, m?: string) => step(m ?? `${d}/${t}`);
      const push = (name: string, data: Buffer) => outputs.push({ group: s.base, name, data });

      if (o.target === "pdf") {
        if (s.type === "image") push(`${s.base}.pdf`, await imagesToPdf([s.data], { pageSize: o.pageSize, orientation: o.orientation, dpi: o.dpi, marginMm: o.marginMm }));
        else if (s.type === "pdf") {
          const count = await pdfPageCount(s.data);
          const pages = parsePageRange(o.pages, count);
          if (o.splitPages) {
            for (const p of pages) push(`${s.base}-page-${pad(p, count)}.pdf`, await extractPages(s.data, [p]));
          } else push(`${s.base}.pdf`, o.pages ? await extractPages(s.data, pages) : s.data);
        } else {
          const html = s.type === "docx" ? await docxToHtml(s.data, ctx.userId, null) : textToHtml(decodeText(s.data));
          push(`${s.base}.pdf`, await renderDocumentPdf(html, plainLayout, ctx.userId));
        }
      } else if (o.target === "png" || o.target === "jpg" || o.target === "jpeg") {
        const fmt = o.target;
        if (s.type === "image") {
          const imgs = await convertImage(s.data, { format: fmt, quality: o.quality, dpi: o.dpi, background: o.background, maxEdge: o.maxEdge });
          imgs.forEach((img, p) => push(imgs.length > 1 ? `${s.base}-page-${pad(p + 1, imgs.length)}.${ext}` : `${s.base}.${ext}`, img));
        } else {
          let pdf = s.data;
          if (s.type !== "pdf") {
            const html = s.type === "docx" ? await docxToHtml(s.data, ctx.userId, null) : textToHtml(decodeText(s.data));
            pdf = await renderDocumentPdf(html, plainLayout, ctx.userId);
          }
          const count = await pdfPageCount(pdf);
          const pages = parsePageRange(o.pages, count);
          const imgs = await rasterizePdf(pdf, { dpi: o.dpi, format: fmt, quality: o.quality, background: o.background, pages }, (d, t) => sub(d, t, `page ${d}/${t}`));
          imgs.forEach((img) => push(`${s.base}-page-${pad(img.page, count)}.${ext}`, img.data));
        }
      } else if (o.target === "txt") {
        let text: string;
        if (s.type === "txt") text = decodeText(s.data);
        else if (s.type === "docx") text = (await mammoth.extractRawText({ buffer: s.data })).value;
        else {
          const r = await readableHtml(s.data, s.type, o, sub);
          text = htmlToText(r.html);
          notes.push(`${s.rec.name}: ${r.method}`);
        }
        push(`${s.base}.txt`, Buffer.from("﻿" + text.replace(/\r?\n/g, "\r\n"), "utf8"));
      } else if (o.target === "docx") {
        if (s.type === "docx") push(`${s.base}.docx`, s.data);
        else {
          let html: string;
          if (s.type === "txt") html = textToHtml(decodeText(s.data));
          else {
            const r = await readableHtml(s.data, s.type, o, sub);
            html = r.html;
            notes.push(`${s.rec.name}: ${r.method}`);
          }
          push(`${s.base}.docx`, await htmlToDocx(html, plainLayout, ctx.userId));
        }
      }
    }
  }

  ctx.progress(total, total, "saving");
  const files = outputs.map((out) =>
    saveOut(ctx, out.name, out.data, "convert", out.group || undefined),
  );
  let zip: OutFile | null = null;
  if (outputs.length > 1) {
    // Organised export: one folder per source file.
    const multiSource = new Set(outputs.map((x) => x.group)).size > 1;
    const buf = await zipFiles(
      outputs.map((x) => ({ path: multiSource && x.group ? `${x.group}/${x.name}` : x.name, data: x.data })),
    );
    zip = saveOut(ctx, `converted-${o.target}-${new Date().toISOString().slice(0, 10)}.zip`, buf, "convert");
  }
  return { files, zip, notes };
}

export const HANDLERS: Record<JobType, (ctx: JobCtx) => Promise<unknown>> = {
  ocr: runOcr,
  ai: runAi,
  export: runExport,
  convert: runConvert,
};

import sharp from "sharp";
import mammoth from "mammoth";
import { hasComplexScript, pdfTextPages } from "./pdf";
import { escapeHtml, sanitize, textToHtml } from "./html";
import { saveFile, type InputType } from "./storage";

export type Extraction = {
  /** HTML extracted without AI, when the file carries real text. */
  html: string | null;
  /** Why AI OCR is needed (or null). */
  needsOcr: "image" | "scanned_pdf" | "complex_script_pdf" | null;
  previewPng: Buffer | null;
  pageCount: number | null;
};

export function decodeText(data: Buffer): string {
  // UTF-8 (with or without BOM) or UTF-16 with BOM.
  if (data[0] === 0xff && data[1] === 0xfe) return data.subarray(2).toString("utf16le");
  if (data[0] === 0xfe && data[1] === 0xff) {
    const swapped = Buffer.from(data.subarray(2));
    swapped.swap16();
    return swapped.toString("utf16le");
  }
  return data.toString("utf8").replace(/^﻿/, "");
}

export async function docxToHtml(data: Buffer, userId: string, documentId: string | null): Promise<string> {
  const result = await mammoth.convertToHtml(
    { buffer: data },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        const buf = Buffer.from(await image.read("base64"), "base64");
        const png = await sharp(buf).png().toBuffer();
        const rec = saveFile({ userId, name: "docx-image.png", data: png, kind: "asset", documentId });
        return { src: `/api/files/${rec.id}` };
      }),
    },
  );
  return sanitize(result.value);
}

/** Text of a PDF's text layer as HTML (one page-break between pages), or null if it isn't usable. */
export function pdfPagesToHtml(pages: string[]): string | null {
  const joined = pages.join("\n");
  if (joined.replace(/\s/g, "").length < 20 || hasComplexScript(joined)) return null;
  return pages
    .map((p) => textToHtml(p.replace(/(?<![.!?:;])\n(?!\n)/g, " ")))
    .join('\n<div data-page-break="true"></div>\n');
}

export async function extractOnUpload(
  type: InputType,
  data: Buffer,
  userId: string,
  documentId: string,
): Promise<Extraction> {
  switch (type) {
    case "txt":
      return { html: textToHtml(decodeText(data)) || "<p></p>", needsOcr: null, previewPng: null, pageCount: null };
    case "docx":
      return { html: (await docxToHtml(data, userId, documentId)) || "<p></p>", needsOcr: null, previewPng: null, pageCount: null };
    case "image": {
      const meta = await sharp(data).metadata();
      // Browsers can't show TIFF, so keep a PNG preview of the first page.
      const previewPng =
        meta.format === "tiff" || meta.format === "heif"
          ? await sharp(data, { page: 0 }).rotate().png().toBuffer()
          : null;
      return { html: null, needsOcr: "image", previewPng, pageCount: meta.pages ?? 1 };
    }
    case "pdf": {
      const pages = await pdfTextPages(data);
      const html = pdfPagesToHtml(pages);
      const joined = pages.join("");
      return {
        html,
        needsOcr: html ? null : hasComplexScript(joined) ? "complex_script_pdf" : "scanned_pdf",
        previewPng: null,
        pageCount: pages.length,
      };
    }
  }
}

export function plainParagraph(s: string) {
  return `<p>${escapeHtml(s)}</p>`;
}

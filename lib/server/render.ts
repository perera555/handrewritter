import type { Browser } from "puppeteer";
import { parse } from "node-html-parser";
import { escapeHtml } from "./html";
import { embeddedFontCss, familiesInHtml } from "./fonts";
import { getFile, readFileData } from "./storage";
import { fontStack, type Layout } from "@/lib/shared/layout";
import { printCss } from "@/lib/shared/doccss";

const g = globalThis as unknown as { __sdrBrowser?: Promise<Browser> };

async function browser(): Promise<Browser> {
  if (!g.__sdrBrowser) {
    g.__sdrBrowser = (async () => {
      const puppeteer = (await import("puppeteer")).default;
      const b = await puppeteer.launch({
        headless: "shell",
        args: ["--font-render-hinting=none", "--disable-gpu"],
      });
      b.on("disconnected", () => {
        g.__sdrBrowser = undefined;
      });
      return b;
    })();
    g.__sdrBrowser.catch(() => {
      g.__sdrBrowser = undefined;
    });
  }
  return g.__sdrBrowser;
}

/** Replace /api/files/<id> image URLs with data URIs, checking that the user owns each file. */
export function inlineImages(html: string, userId: string): string {
  return html.replace(/(<img[^>]*?\ssrc=")\/api\/files\/([\w-]+)[^"]*(")/g, (_m, pre, id, post) => {
    try {
      const rec = getFile(id, userId);
      return `${pre}data:${rec.mime};base64,${readFileData(rec).toString("base64")}${post}`;
    } catch {
      return `${pre}${post}`;
    }
  });
}

function logoDataUri(layout: Layout, userId: string): string | null {
  if (!layout.logoFileId) return null;
  try {
    const rec = getFile(layout.logoFileId, userId);
    return `data:${rec.mime};base64,${readFileData(rec).toString("base64")}`;
  } catch {
    return null;
  }
}

/** Complete printable HTML document for Chromium. */
export function buildPrintableHtml(contentHtml: string, layout: Layout, userId: string): string {
  const content = inlineImages(contentHtml, userId);
  const logo = logoDataUri(layout, userId);
  const families = [layout.fontFamily, ...familiesInHtml(content)];
  const titleBlock =
    layout.showTitle && (layout.title || logo)
      ? `<div class="doc-title-block">${logo ? `<img src="${logo}" alt="">` : ""}${
          layout.title ? `<h1>${escapeHtml(layout.title)}</h1>` : ""
        }</div>`
      : logo
        ? `<div class="doc-title-block"><img src="${logo}" alt=""></div>`
        : "";
  return `<!doctype html><html><head><meta charset="utf-8">
<style>${embeddedFontCss(families)}</style><style>${printCss(layout)}</style></head>
<body>${titleBlock}${content}</body></html>`;
}

function headerFooterTemplates(layout: Layout) {
  const fontCss = embeddedFontCss([layout.fontFamily]);
  const base = `font-family:${fontStack(layout.fontFamily)};font-size:8.5pt;color:#444;width:100%;
    padding:0 ${layout.margins.left}mm 0 ${layout.margins.left}mm;box-sizing:border-box;`;
  const header = layout.headerText
    ? `<div style="${base}text-align:center">${escapeHtml(layout.headerText)}</div>`
    : `<div></div>`;
  const pageNo = layout.pageNumbers
    ? layout.pageNumberFormat === "n_of_total"
      ? `<span class="pageNumber"></span> / <span class="totalPages"></span>`
      : `<span class="pageNumber"></span>`
    : "";
  const footerText = layout.footerText ? escapeHtml(layout.footerText) : "";
  const pos = layout.pageNumberPosition;
  const cell = (align: string, html: string) =>
    `<div style="flex:1;text-align:${align}">${html}</div>`;
  const footer =
    pageNo || footerText
      ? `<div style="${base}display:flex;gap:8px">${
          pos === "left"
            ? cell("left", pageNo) + cell("right", footerText)
            : pos === "right"
              ? cell("left", footerText) + cell("right", pageNo)
              : cell("left", footerText) + cell("center", pageNo) + cell("right", "")
        }</div>`
      : `<div></div>`;
  return {
    headerTemplate: `<style>${fontCss}</style>${header}`,
    footerTemplate: `<style>${fontCss}</style>${footer}`,
    hasHeaderFooter: Boolean(layout.headerText || layout.footerText || layout.pageNumbers),
  };
}

export async function htmlToPdf(fullHtml: string, layout: Layout | null): Promise<Buffer> {
  const b = await browser();
  const page = await b.newPage();
  try {
    await page.setContent(fullHtml, { waitUntil: "load", timeout: 120_000 });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const hf = layout ? headerFooterTemplates(layout) : null;
    const pdf = await page.pdf({
      preferCSSPageSize: true,
      printBackground: true,
      displayHeaderFooter: Boolean(hf?.hasHeaderFooter),
      headerTemplate: hf?.headerTemplate ?? "<div></div>",
      footerTemplate: hf?.footerTemplate ?? "<div></div>",
      timeout: 300_000,
    });
    return Buffer.from(pdf);
  } finally {
    await page.close().catch(() => {});
  }
}

export async function renderDocumentPdf(contentHtml: string, layout: Layout, userId: string) {
  return htmlToPdf(buildPrintableHtml(contentHtml, layout, userId), layout);
}

/** Simple PDF for converted plain text or DOCX HTML, with an A4 page and the default fonts. */
export async function simpleHtmlToPdf(bodyHtml: string, layout: Layout, userId: string) {
  return renderDocumentPdf(bodyHtml, layout, userId);
}

/** Collect visible text from HTML for quick checks. */
export function visibleText(html: string) {
  return parse(html).textContent.replace(/\s+/g, " ").trim();
}

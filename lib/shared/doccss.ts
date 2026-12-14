import { fontStack, pageSizeMm, type Layout } from "./layout";

/**
 * Typography for document content. Used by the PDF renderer (scope "body"), and by the
 * editor and previews in the app (scope ".doc-content"), so what you see is what prints.
 */
export function contentCss(layout: Layout, scope: string) {
  const s = (sel: string) =>
    sel
      .split(",")
      .map((x) => `${scope} ${x.trim()}`)
      .join(", ");
  const sp = layout.paragraphSpacing;
  return `
${scope} { font-family: ${fontStack(layout.fontFamily)}; font-size: ${layout.fontSize}pt;
  line-height: ${layout.lineHeight}; color: #111; text-align: ${layout.textAlign}; }
${s("p")} { margin: 0 0 ${sp}pt; orphans: 2; widows: 2; }
${s("h1, h2, h3, h4")} { line-height: 1.3; margin: ${sp * 1.5}pt 0 ${sp}pt; break-after: avoid; font-weight: 700; }
${s("h1")} { font-size: 1.9em; } ${s("h2")} { font-size: 1.5em; } ${s("h3")} { font-size: 1.25em; } ${s("h4")} { font-size: 1.1em; }
${s("ul, ol")} { margin: 0 0 ${sp}pt; padding-left: 1.6em; }
${s("ul")} { list-style: disc; } ${s("ol")} { list-style: decimal; }
${s("li > p")} { margin-bottom: 2pt; }
${s("blockquote")} { margin: 0 0 ${sp}pt; padding-left: 1em; border-left: 3px solid #bbb; color: #444; }
${s("table")} { border-collapse: collapse; width: 100%; margin: 0 0 ${sp}pt; table-layout: fixed; }
${s("th, td")} { border: 1px solid #555; padding: 4pt 6pt; vertical-align: top; text-align: left; }
${s("th")} { background: #eef0f3; font-weight: 700; }
${s("tr")} { break-inside: avoid; }
${s("td > p, th > p")} { margin: 0; }
${s("img")} { max-width: 100%; height: auto; }
${s("strong, b")} { font-weight: 700; }
${s("em, i")} { font-style: italic; }
${s("mark")} { background: #fff59d; }
${s("hr")} { border: 0; border-top: 1px solid #999; margin: ${sp}pt 0; }
`;
}

/** Full CSS for the printable HTML rendered by Chromium. */
export function printCss(layout: Layout) {
  const [w, h] = pageSizeMm(layout);
  const m = layout.margins;
  return `
@page { size: ${w}mm ${h}mm; margin: ${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm; }
html, body { margin: 0; padding: 0; }
body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
${contentCss(layout, "body")}
div[data-page-break] { break-after: page; height: 0; border: 0; }
.doc-title-block { text-align: center; margin-bottom: 14pt; }
.doc-title-block img { max-height: 28mm; max-width: 60mm; display: block; margin: 0 auto 8pt; }
.doc-title-block h1 { margin: 0; }
`;
}

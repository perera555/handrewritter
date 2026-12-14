import sanitizeHtml from "sanitize-html";
import { marked } from "marked";
import { parse, HTMLElement, TextNode, type Node } from "node-html-parser";

const STYLE_VALUE = [/^[#\w\s,.'"()%-]+$/];

/** Allowlist for document HTML coming from the editor, AI output or DOCX import. */
export function sanitize(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      "p", "h1", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "s", "span", "br", "ul", "ol", "li",
      "blockquote", "table", "thead", "tbody", "tr", "th", "td", "colgroup", "col", "img", "div", "hr",
      "a", "sub", "sup", "mark",
    ],
    allowedAttributes: {
      "*": ["style", "class", "data-page-break", "data-type", "dir"],
      img: ["src", "alt", "width", "height", "style"],
      td: ["colspan", "rowspan", "colwidth", "style"],
      th: ["colspan", "rowspan", "colwidth", "style"],
      col: ["style", "width"],
      a: ["href", "target", "rel"],
      ol: ["start"],
    },
    allowedSchemes: ["http", "https", "mailto", "data"],
    allowedSchemesByTag: { img: ["data"] },
    allowProtocolRelative: false,
    // Relative image URLs are only allowed for this app's authenticated file endpoint.
    exclusiveFilter: (frame) =>
      frame.tag === "img" &&
      !/^(\/api\/files\/[\w-]+|data:image\/(png|jpe?g|webp|gif);base64,)/.test(frame.attribs.src ?? ""),
    allowedStyles: {
      "*": {
        color: STYLE_VALUE,
        "background-color": STYLE_VALUE,
        "font-family": STYLE_VALUE,
        "font-size": STYLE_VALUE,
        "font-weight": STYLE_VALUE,
        "font-style": STYLE_VALUE,
        "text-decoration": STYLE_VALUE,
        "text-align": [/^(left|right|center|justify)$/],
        "line-height": STYLE_VALUE,
        "margin-top": STYLE_VALUE,
        "margin-bottom": STYLE_VALUE,
        width: STYLE_VALUE,
        height: STYLE_VALUE,
        "min-width": STYLE_VALUE,
      },
    },
  });
}

export function markdownToHtml(md: string): string {
  const html = marked.parse(md, { async: false, gfm: true, breaks: false }) as string;
  return sanitize(html);
}

export function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function textToHtml(text: string): string {
  const paras = text.replace(/\r\n?/g, "\n").split(/\n{2,}/);
  return paras
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
    .join("\n");
}

const BLOCK = new Set(["p", "h1", "h2", "h3", "h4", "li", "blockquote", "div", "tr", "table", "ul", "ol", "hr"]);

/** Plain-text rendering of document HTML: one paragraph per block, tables as tab-separated rows. */
export function htmlToText(html: string): string {
  const root = parse(html);
  const out: string[] = [];
  let line = "";
  const flush = () => {
    if (line.trim()) out.push(line.replace(/[ \t]+\n/g, "\n").trim());
    line = "";
  };
  const walk = (node: Node, listPrefix?: string) => {
    if (node instanceof TextNode) {
      line += node.text.replace(/\s+/g, " ");
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    const tag = node.rawTagName?.toLowerCase();
    if (tag === "br") {
      line += "\n";
      return;
    }
    if (tag === "div" && node.getAttribute("data-page-break") !== undefined) {
      flush();
      out.push("\f");
      return;
    }
    if (tag === "td" || tag === "th") {
      node.childNodes.forEach((c) => walk(c));
      line += "\t";
      return;
    }
    if (tag === "ol" || tag === "ul") {
      flush();
      let n = Number(node.getAttribute("start") ?? 1);
      for (const c of node.childNodes) {
        if (c instanceof HTMLElement && c.rawTagName?.toLowerCase() === "li") {
          walk(c, tag === "ol" ? `${n++}. ` : "• ");
        }
      }
      return;
    }
    const block = tag ? BLOCK.has(tag) : false;
    if (block) flush();
    if (listPrefix) line += listPrefix;
    node.childNodes.forEach((c) => walk(c));
    if (block) flush();
  };
  root.childNodes.forEach((c) => walk(c));
  flush();
  return out
    .join("\n\n")
    .replace(/\t\n/g, "\n")
    .replace(/\n\n\f\n\n/g, "\n\f\n")
    .trim();
}

/** Split document HTML into top-level blocks, grouped into chunks under `maxChars`. */
export function chunkHtml(html: string, maxChars: number): string[] {
  const root = parse(html);
  const chunks: string[] = [];
  let cur = "";
  for (const node of root.childNodes) {
    const s = node.toString();
    if (!s.trim()) continue;
    if (cur && cur.length + s.length > maxChars) {
      chunks.push(cur);
      cur = "";
    }
    cur += s + "\n";
  }
  if (cur.trim()) chunks.push(cur);
  return chunks.length ? chunks : [html];
}

/** Numbers, amounts and dates that appear in `output` but nowhere in `source`. */
export function unverifiedNumbers(source: string, output: string): string[] {
  const norm = (s: string) => s.replace(/[,\s]/g, "").replace(/\.0+$/, "");
  const grab = (s: string) => (s.match(/\d[\d,./:-]*\d|\d/g) ?? []).map(norm);
  const src = new Set(grab(source));
  return [...new Set(grab(output))].filter((n) => !src.has(n));
}

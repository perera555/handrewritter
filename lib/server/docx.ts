import sharp from "sharp";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  LineRuleType,
  Packer,
  PageBreak,
  PageNumber,
  PageOrientation,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  type IParagraphOptions,
  type IRunOptions,
  type ParagraphChild,
} from "docx";
import { parse, HTMLElement, TextNode, type Node } from "node-html-parser";
import { getFile, readFileData } from "./storage";
import { PAPER_SIZES_MM, type Align, type Layout } from "@/lib/shared/layout";

const MM_TO_TWIP = 56.6929;

type RunStyle = {
  bold?: boolean;
  italics?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  font?: string;
  sizePt?: number;
  highlight?: string;
};

type Ctx = {
  layout: Layout;
  userId: string;
  contentWidthPx: number;
  listInstance: number;
};

function parseStyle(el: HTMLElement): Record<string, string> {
  const out: Record<string, string> = {};
  for (const decl of (el.getAttribute("style") ?? "").split(";")) {
    const i = decl.indexOf(":");
    if (i > 0) out[decl.slice(0, i).trim().toLowerCase()] = decl.slice(i + 1).trim();
  }
  return out;
}

function cssColorToHex(c: string | undefined): string | undefined {
  if (!c) return undefined;
  const hex = c.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1];
    return (h.length === 3 ? h.split("").map((x) => x + x).join("") : h).toUpperCase();
  }
  const rgb = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (rgb) return rgb.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, "0")).join("").toUpperCase();
  return undefined;
}

function cssSizeToPt(s: string | undefined, basePt: number): number | undefined {
  if (!s) return undefined;
  const m = s.match(/^([\d.]+)\s*(pt|px|em|rem|%)?$/);
  if (!m) return undefined;
  const v = Number(m[1]);
  switch (m[2]) {
    case "px":
      return v * 0.75;
    case "em":
    case "rem":
      return v * basePt;
    case "%":
      return (v / 100) * basePt;
    default:
      return v;
  }
}

function firstFamily(s: string | undefined) {
  return s?.split(",")[0].replace(/['"]/g, "").trim() || undefined;
}

function runOptions(text: string, st: RunStyle, layout: Layout): IRunOptions {
  const font = st.font ?? layout.fontFamily;
  const half = Math.round((st.sizePt ?? layout.fontSize) * 2);
  // Sinhala and Tamil are complex scripts in Word: the cs* properties must be set too.
  return {
    text,
    bold: st.bold,
    boldComplexScript: st.bold,
    italics: st.italics,
    italicsComplexScript: st.italics,
    underline: st.underline ? {} : undefined,
    strike: st.strike,
    color: st.color,
    size: half,
    sizeComplexScript: half,
    font: { ascii: font, hAnsi: font, cs: font, eastAsia: font },
    shading: st.highlight ? { fill: st.highlight, type: "clear", color: "auto" } : undefined,
  };
}

function inherit(el: HTMLElement, st: RunStyle, layout: Layout): RunStyle {
  const tag = el.rawTagName?.toLowerCase();
  const css = parseStyle(el);
  const next: RunStyle = { ...st };
  if (tag === "strong" || tag === "b" || /^(bold|[6-9]00)$/.test(css["font-weight"] ?? "")) next.bold = true;
  if (tag === "em" || tag === "i" || css["font-style"] === "italic") next.italics = true;
  if (tag === "u" || (css["text-decoration"] ?? "").includes("underline")) next.underline = true;
  if (tag === "s" || (css["text-decoration"] ?? "").includes("line-through")) next.strike = true;
  if (tag === "mark") next.highlight = "FFF59D";
  const color = cssColorToHex(css.color);
  if (color) next.color = color;
  const bg = cssColorToHex(css["background-color"]);
  if (bg) next.highlight = bg;
  const font = firstFamily(css["font-family"]);
  if (font) next.font = font;
  const size = cssSizeToPt(css["font-size"], st.sizePt ?? layout.fontSize);
  if (size) next.sizePt = size;
  return next;
}

async function imageRun(src: string, ctx: Ctx, widthAttr?: string): Promise<ImageRun | null> {
  let data: Buffer | null = null;
  const fileMatch = src.match(/^\/api\/files\/([\w-]+)/);
  if (fileMatch) {
    try {
      data = readFileData(getFile(fileMatch[1], ctx.userId));
    } catch {
      return null;
    }
  } else {
    const dataMatch = src.match(/^data:image\/[\w+.-]+;base64,(.+)$/);
    if (dataMatch) data = Buffer.from(dataMatch[1], "base64");
  }
  if (!data) return null;
  const png = await sharp(data).rotate().png().toBuffer();
  const meta = await sharp(png).metadata();
  let w = Number(widthAttr) || meta.width || 300;
  let h = ((meta.height ?? 300) / (meta.width ?? 300)) * w;
  if (w > ctx.contentWidthPx) {
    h = (h * ctx.contentWidthPx) / w;
    w = ctx.contentWidthPx;
  }
  return new ImageRun({ type: "png", data: png, transformation: { width: Math.round(w), height: Math.round(h) } });
}

async function inlineChildren(nodes: Node[], st: RunStyle, ctx: Ctx): Promise<ParagraphChild[]> {
  const out: ParagraphChild[] = [];
  for (const node of nodes) {
    if (node instanceof TextNode) {
      const text = node.text.replace(/\s+/g, " ");
      if (text) out.push(new TextRun(runOptions(decodeEntities(text), st, ctx.layout)));
      continue;
    }
    if (!(node instanceof HTMLElement)) continue;
    const tag = node.rawTagName?.toLowerCase();
    if (tag === "br") {
      out.push(new TextRun({ ...runOptions("", st, ctx.layout), break: 1 }));
    } else if (tag === "img") {
      const img = await imageRun(node.getAttribute("src") ?? "", ctx, node.getAttribute("width"));
      if (img) out.push(img);
    } else {
      out.push(...(await inlineChildren(node.childNodes, inherit(node, st, ctx.layout), ctx)));
    }
  }
  return out;
}

function decodeEntities(s: string) {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");
}

const ALIGN: Record<Align, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED,
};

function paragraphProps(el: HTMLElement | null, ctx: Ctx): Partial<IParagraphOptions> {
  const css = el ? parseStyle(el) : {};
  const align = (css["text-align"] as Align | undefined) ?? ctx.layout.textAlign;
  const lh = Number(css["line-height"]) || ctx.layout.lineHeight;
  const after = cssSizeToPt(css["margin-bottom"], ctx.layout.fontSize) ?? ctx.layout.paragraphSpacing;
  return {
    alignment: ALIGN[align] ?? AlignmentType.LEFT,
    spacing: { after: Math.round(after * 20), line: Math.round(lh * 240), lineRule: LineRuleType.AUTO },
  };
}

const HEADINGS = {
  h1: { level: HeadingLevel.HEADING_1, scale: 1.9 },
  h2: { level: HeadingLevel.HEADING_2, scale: 1.5 },
  h3: { level: HeadingLevel.HEADING_3, scale: 1.25 },
  h4: { level: HeadingLevel.HEADING_4, scale: 1.1 },
} as const;

type Block = Paragraph | Table;

async function blocks(nodes: Node[], ctx: Ctx, list?: { ordered: boolean; level: number; instance: number }): Promise<Block[]> {
  const out: Block[] = [];
  let loose: Node[] = [];
  const flushLoose = async () => {
    if (loose.some((n) => n.textContent.trim() || (n instanceof HTMLElement && n.querySelector("img")))) {
      out.push(new Paragraph({ ...paragraphProps(null, ctx), children: await inlineChildren(loose, {}, ctx) }));
    }
    loose = [];
  };
  for (const node of nodes) {
    const el = node instanceof HTMLElement ? node : null;
    const tag = el?.rawTagName?.toLowerCase();
    const isBlock =
      tag && ["p", "h1", "h2", "h3", "h4", "ul", "ol", "li", "table", "blockquote", "div", "hr"].includes(tag);
    if (!el || !isBlock) {
      loose.push(node);
      continue;
    }
    await flushLoose();
    if (tag === "div" && el.getAttribute("data-page-break") !== undefined) {
      out.push(new Paragraph({ children: [new PageBreak()] }));
    } else if (tag === "hr") {
      out.push(
        new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "999999", space: 1 } } }),
      );
    } else if (tag === "p" || tag === "div" || tag === "blockquote") {
      const hasBlockChild = el.childNodes.some(
        (c) => c instanceof HTMLElement && ["p", "table", "ul", "ol", "h1", "h2", "h3"].includes(c.rawTagName?.toLowerCase()),
      );
      if (hasBlockChild) {
        out.push(...(await blocks(el.childNodes, ctx, list)));
      } else {
        out.push(
          new Paragraph({
            ...paragraphProps(el, ctx),
            indent: tag === "blockquote" ? { left: 567 } : undefined,
            children: await inlineChildren(el.childNodes, inherit(el, {}, ctx.layout), ctx),
          }),
        );
      }
    } else if (tag in HEADINGS) {
      const h = HEADINGS[tag as keyof typeof HEADINGS];
      out.push(
        new Paragraph({
          ...paragraphProps(el, ctx),
          heading: h.level,
          keepNext: true,
          children: await inlineChildren(
            el.childNodes,
            inherit(el, { bold: true, sizePt: ctx.layout.fontSize * h.scale, color: "111111" }, ctx.layout),
            ctx,
          ),
        }),
      );
    } else if (tag === "ul" || tag === "ol") {
      const level = list ? list.level + 1 : 0;
      const instance = tag === "ol" ? ++ctx.listInstance : 0;
      for (const li of el.childNodes) {
        if (li instanceof HTMLElement && li.rawTagName?.toLowerCase() === "li") {
          out.push(...(await listItem(li, ctx, { ordered: tag === "ol", level, instance })));
        }
      }
    } else if (tag === "li") {
      out.push(...(await listItem(el, ctx, list ?? { ordered: false, level: 0, instance: 0 })));
    } else if (tag === "table") {
      const t = await table(el, ctx);
      if (t) out.push(t, new Paragraph({ spacing: { after: 0 } }));
    }
  }
  await flushLoose();
  return out;
}

async function listItem(li: HTMLElement, ctx: Ctx, list: { ordered: boolean; level: number; instance: number }) {
  const inline: Node[] = [];
  const nested: Node[] = [];
  for (const c of li.childNodes) {
    const tag = c instanceof HTMLElement ? c.rawTagName?.toLowerCase() : "";
    if (tag === "ul" || tag === "ol") nested.push(c);
    else if (tag === "p") inline.push(...(c as HTMLElement).childNodes, new TextNode(" ", c.parentNode));
    else inline.push(c);
  }
  const para = new Paragraph({
    ...paragraphProps(null, ctx),
    spacing: { after: 60, line: Math.round(ctx.layout.lineHeight * 240), lineRule: LineRuleType.AUTO },
    ...(list.ordered
      ? { numbering: { reference: "ordered", level: Math.min(list.level, 8), instance: list.instance } }
      : { bullet: { level: Math.min(list.level, 8) } }),
    children: await inlineChildren(inline, {}, ctx),
  });
  return [para, ...(await blocks(nested, ctx, list))];
}

async function table(el: HTMLElement, ctx: Ctx): Promise<Table | null> {
  const rows = el.querySelectorAll("tr");
  if (!rows.length) return null;
  const cols = Math.max(...rows.map((r) => r.childNodes.filter((c) => c instanceof HTMLElement).length));
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: await Promise.all(
      rows.map(
        async (tr) =>
          new TableRow({
            cantSplit: true,
            children: await Promise.all(
              tr.childNodes
                .filter((c): c is HTMLElement => c instanceof HTMLElement && /^t[dh]$/i.test(c.rawTagName))
                .map(async (cell) => {
                  const header = cell.rawTagName.toLowerCase() === "th";
                  const inner = await blocks(
                    header ? [wrapBold(cell)] : cell.childNodes,
                    { ...ctx, contentWidthPx: ctx.contentWidthPx / cols },
                  );
                  return new TableCell({
                    columnSpan: Number(cell.getAttribute("colspan")) || undefined,
                    rowSpan: Number(cell.getAttribute("rowspan")) || undefined,
                    shading: header ? { fill: "EEF0F3", type: "clear", color: "auto" } : undefined,
                    margins: { top: 60, bottom: 60, left: 100, right: 100 },
                    children: inner.length ? inner : [new Paragraph("")],
                  });
                }),
            ),
          }),
      ),
    ),
  });
}

function wrapBold(cell: HTMLElement): HTMLElement {
  return parse(`<p><strong>${cell.innerHTML.replace(/<\/?p[^>]*>/g, " ")}</strong></p>`).firstChild as HTMLElement;
}

export async function htmlToDocx(html: string, layout: Layout, userId: string): Promise<Buffer> {
  const [pw, ph] = PAPER_SIZES_MM[layout.paper];
  const landscape = layout.orientation === "landscape";
  const contentWmm = (landscape ? ph : pw) - layout.margins.left - layout.margins.right;
  const ctx: Ctx = { layout, userId, contentWidthPx: (contentWmm / 25.4) * 96, listInstance: 0 };
  const root = parse(html);
  const body: Block[] = [];

  if (layout.logoFileId) {
    const logo = await imageRun(`/api/files/${layout.logoFileId}`, { ...ctx, contentWidthPx: 220 });
    if (logo) body.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [logo] }));
  }
  if (layout.showTitle && layout.title) {
    body.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        heading: HeadingLevel.TITLE,
        spacing: { after: 280 },
        children: [new TextRun(runOptions(layout.title, { bold: true, sizePt: layout.fontSize * 1.9 }, layout))],
      }),
    );
  }
  body.push(...(await blocks(root.childNodes, ctx)));

  const small = { sizePt: Math.max(8, layout.fontSize - 3), color: "444444" };
  const pageRuns: ParagraphChild[] = layout.pageNumbers
    ? [
        new TextRun({ ...runOptions("", small, layout), children: [PageNumber.CURRENT] }),
        ...(layout.pageNumberFormat === "n_of_total"
          ? [new TextRun({ ...runOptions("", small, layout), children: [" / ", PageNumber.TOTAL_PAGES] })]
          : []),
      ]
    : [];
  const footerParas: Paragraph[] = [];
  if (layout.footerText) {
    footerParas.push(
      new Paragraph({ alignment: AlignmentType.LEFT, children: [new TextRun(runOptions(layout.footerText, small, layout))] }),
    );
  }
  if (pageRuns.length) {
    footerParas.push(
      new Paragraph({
        alignment:
          layout.pageNumberPosition === "left"
            ? AlignmentType.LEFT
            : layout.pageNumberPosition === "right"
              ? AlignmentType.RIGHT
              : AlignmentType.CENTER,
        children: pageRuns,
      }),
    );
  }

  const doc = new Document({
    creator: "AI Smart Document Reader",
    title: layout.title || undefined,
    styles: {
      default: {
        document: {
          run: {
            font: { ascii: layout.fontFamily, hAnsi: layout.fontFamily, cs: layout.fontFamily, eastAsia: layout.fontFamily },
            size: layout.fontSize * 2,
            sizeComplexScript: layout.fontSize * 2,
          },
        },
      },
    },
    numbering: {
      config: [
        {
          reference: "ordered",
          levels: Array.from({ length: 9 }, (_, level) => ({
            level,
            format: [LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN][level % 3],
            text: `%${level + 1}.`,
            alignment: AlignmentType.START,
            style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
          })),
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: Math.round(pw * MM_TO_TWIP),
              height: Math.round(ph * MM_TO_TWIP),
              orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
            },
            margin: {
              top: Math.round(layout.margins.top * MM_TO_TWIP),
              right: Math.round(layout.margins.right * MM_TO_TWIP),
              bottom: Math.round(layout.margins.bottom * MM_TO_TWIP),
              left: Math.round(layout.margins.left * MM_TO_TWIP),
            },
          },
        },
        headers: layout.headerText
          ? {
              default: new Header({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [new TextRun(runOptions(layout.headerText, small, layout))],
                  }),
                ],
              }),
            }
          : undefined,
        footers: footerParas.length ? { default: new Footer({ children: footerParas }) } : undefined,
        children: body.length ? body : [new Paragraph("")],
      },
    ],
  });
  return Buffer.from(await Packer.toBuffer(doc));
}

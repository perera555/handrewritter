// Shared between client and server: page layout, fonts, languages and rewrite options.

export type PaperSize = "A4" | "A3" | "A5" | "Letter" | "Legal";
export type Orientation = "portrait" | "landscape";
export type Align = "left" | "center" | "right" | "justify";

export type Layout = {
  paper: PaperSize;
  orientation: Orientation;
  /** millimetres */
  margins: { top: number; right: number; bottom: number; left: number };
  fontFamily: string;
  /** points */
  fontSize: number;
  lineHeight: number;
  /** points after each paragraph */
  paragraphSpacing: number;
  textAlign: Align;
  title: string;
  showTitle: boolean;
  logoFileId: string | null;
  headerText: string;
  footerText: string;
  pageNumbers: boolean;
  pageNumberPosition: "left" | "center" | "right";
  pageNumberFormat: "n" | "n_of_total";
};

export const PAPER_SIZES_MM: Record<PaperSize, [number, number]> = {
  A4: [210, 297],
  A3: [297, 420],
  A5: [148, 210],
  Letter: [215.9, 279.4],
  Legal: [215.9, 355.6],
};

export function pageSizeMm(layout: Pick<Layout, "paper" | "orientation">): [number, number] {
  const [w, h] = PAPER_SIZES_MM[layout.paper];
  return layout.orientation === "landscape" ? [h, w] : [w, h];
}

export type FontDef = { family: string; label: string; scripts: string; bundled: boolean; serif: boolean };

/** Bundled fonts are embedded into PDFs, so Sinhala and Tamil always render the same. */
export const FONTS: FontDef[] = [
  { family: "Noto Sans Sinhala", label: "Noto Sans Sinhala", scripts: "si en", bundled: true, serif: false },
  { family: "Noto Serif Sinhala", label: "Noto Serif Sinhala", scripts: "si en", bundled: true, serif: true },
  { family: "Abhaya Libre", label: "Abhaya Libre", scripts: "si en", bundled: true, serif: true },
  { family: "Noto Sans Tamil", label: "Noto Sans Tamil", scripts: "ta en", bundled: true, serif: false },
  { family: "Noto Serif Tamil", label: "Noto Serif Tamil", scripts: "ta en", bundled: true, serif: true },
  { family: "Noto Sans", label: "Noto Sans", scripts: "en", bundled: true, serif: false },
  { family: "Noto Serif", label: "Noto Serif", scripts: "en", bundled: true, serif: true },
];

export const FONT_SIZES = [8, 9, 10, 10.5, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32, 36, 48];

/** CSS font stack: chosen font first, then fallbacks that cover Sinhala, Tamil and Latin. */
export function fontStack(family: string) {
  const def = FONTS.find((f) => f.family === family);
  const serif = def?.serif ?? false;
  const fallbacks = serif
    ? ["Noto Serif Sinhala", "Noto Serif Tamil", "Noto Serif"]
    : ["Noto Sans Sinhala", "Noto Sans Tamil", "Noto Sans"];
  const list = [family, ...fallbacks.filter((f) => f !== family)];
  return list.map((f) => `'${f.replace(/'/g, "")}'`).join(", ") + (serif ? ", serif" : ", sans-serif");
}

export const DEFAULT_LAYOUT: Layout = {
  paper: "A4",
  orientation: "portrait",
  margins: { top: 25, right: 20, bottom: 25, left: 20 },
  fontFamily: "Noto Sans Sinhala",
  fontSize: 12,
  lineHeight: 1.6,
  paragraphSpacing: 8,
  textAlign: "left",
  title: "",
  showTitle: false,
  logoFileId: null,
  headerText: "",
  footerText: "",
  pageNumbers: true,
  pageNumberPosition: "center",
  pageNumberFormat: "n_of_total",
};

export function normalizeLayout(raw: unknown): Layout {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Layout>;
  return {
    ...DEFAULT_LAYOUT,
    ...r,
    margins: { ...DEFAULT_LAYOUT.margins, ...(r.margins ?? {}) },
  };
}

export type LangCode = "si" | "en" | "ta";
export const LANGS: LangCode[] = ["si", "en", "ta"];

export const REWRITE_STYLES = [
  "preserve",
  "professional",
  "formal",
  "academic",
  "business",
  "simple",
  "concise",
  "detailed",
  "friendly",
  "official",
] as const;
export type RewriteStyle = (typeof REWRITE_STYLES)[number];

export const REWRITE_TASKS = [
  "improve_sentences",
  "rewrite_paragraphs",
  "professional_writing",
  "formal_letter",
  "academic_writing",
  "business_writing",
  "simple_language",
  "detailed_explanation",
  "summarise",
] as const;
export type RewriteTask = (typeof REWRITE_TASKS)[number];

/** Output language for AI operations. "same" keeps each passage in its own language (multilingual). */
export type TargetLang = LangCode | "same";

export type VersionKind =
  | "original_upload"
  | "ocr"
  | "corrected"
  | "rewritten"
  | "translated"
  | "edited"
  | "formatted"
  | "restored"
  | "export";

export const TEXT_VERSION_KINDS: VersionKind[] = [
  "ocr",
  "corrected",
  "rewritten",
  "translated",
  "edited",
  "formatted",
  "restored",
];

export type ExportFormat = "pdf" | "png" | "jpg" | "jpeg" | "docx" | "txt";
export const DPI_OPTIONS = [72, 150, 300, 600];

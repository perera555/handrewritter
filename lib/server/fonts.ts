import fs from "node:fs";
import path from "node:path";
import { FONTS } from "@/lib/shared/layout";

const PACKAGES: Record<string, string> = {
  "Noto Sans Sinhala": "noto-sans-sinhala",
  "Noto Serif Sinhala": "noto-serif-sinhala",
  "Abhaya Libre": "abhaya-libre",
  "Noto Sans Tamil": "noto-sans-tamil",
  "Noto Serif Tamil": "noto-serif-tamil",
  "Noto Sans": "noto-sans",
  "Noto Serif": "noto-serif",
};

const KEEP_SUBSETS = /-(sinhala|tamil|latin|latin-ext)-\d{3}-(normal|italic)\.woff2/;
const cache = new Map<string, string>();

function fontDir(pkg: string) {
  return path.join(process.cwd(), "node_modules", "@fontsource", pkg);
}

/**
 * @font-face rules with the font files inlined as data URIs, for one family.
 * Built from the fontsource CSS so each subset keeps its unicode-range.
 */
function familyCss(family: string): string {
  const hit = cache.get(family);
  if (hit !== undefined) return hit;
  const pkg = PACKAGES[family];
  if (!pkg) return "";
  const dir = fontDir(pkg);
  let css = "";
  for (const weight of ["400", "700"]) {
    const file = path.join(dir, `${weight}.css`);
    if (!fs.existsSync(file)) continue;
    const src = fs.readFileSync(file, "utf8");
    for (const block of src.match(/@font-face\s*{[^}]*}/g) ?? []) {
      const m = block.match(/url\(\.\/files\/([^)]+\.woff2)\)/);
      if (!m || !KEEP_SUBSETS.test(m[1])) continue;
      const data = fs.readFileSync(path.join(dir, "files", m[1])).toString("base64");
      // Drop the woff fallback; Chromium reads woff2.
      css += block
        .replace(/src:[^;]+;/, `src: url(data:font/woff2;base64,${data}) format('woff2');`)
        .replace(/font-display:[^;]+;/, "");
    }
  }
  cache.set(family, css);
  return css;
}

/** Font CSS for the families used in a document, plus the Sinhala/Tamil/Latin fallbacks. */
export function embeddedFontCss(families: Iterable<string>): string {
  const wanted = new Set<string>(["Noto Sans Sinhala", "Noto Sans Tamil", "Noto Sans"]);
  for (const f of families) {
    const clean = f.replace(/['"]/g, "").trim();
    if (PACKAGES[clean]) wanted.add(clean);
    const def = FONTS.find((d) => d.family === clean);
    if (def?.serif) ["Noto Serif Sinhala", "Noto Serif Tamil", "Noto Serif"].forEach((x) => wanted.add(x));
  }
  return [...wanted].map(familyCss).join("\n");
}

/** Every font-family named in inline styles of the HTML. */
export function familiesInHtml(html: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/font-family:\s*([^;"]+)/g)) {
    for (const part of m[1].split(",")) out.add(part.replace(/&quot;|['"]/g, "").trim());
  }
  return [...out];
}

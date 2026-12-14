import { requireUser } from "@/lib/server/auth";
import { all, newId, now, run } from "@/lib/server/db";
import { createVersion, docSummary, type DocRow } from "@/lib/server/documents";
import { extractOnUpload } from "@/lib/server/extract";
import { aiConfigured } from "@/lib/server/ai";
import { AutoRewrite } from "@/lib/server/job-handlers";
import { enqueue } from "@/lib/server/jobs";
import { HttpError, route } from "@/lib/server/http";
import { baseName, inputTypeOf, saveFile } from "@/lib/server/storage";
import { DEFAULT_LAYOUT } from "@/lib/shared/layout";

export const maxDuration = 300;
const MAX_BYTES = 100 * 1024 * 1024;

export const GET = route(async () => {
  const user = await requireUser();
  const docs = all<DocRow>("SELECT * FROM documents WHERE user_id = ? ORDER BY updated_at DESC", user.id);
  return Response.json({ documents: docs.map(docSummary) });
});

/** Upload a document: stores the original (never modified) and extracts text where no OCR is needed. */
export const POST = route(async (req) => {
  const user = await requireUser();
  const form = await req.formData();
  let file = form.get("file");
  const typed = form.get("text");
  if (!(file instanceof File) && typeof typed === "string") {
    // Manually typed document: stored as a UTF-8 .txt original, like an uploaded text file.
    if (!typed.trim()) throw new HttpError(400, "NO_TEXT");
    const name = String(form.get("title") ?? "").trim() || "document";
    file = new File([Buffer.from(typed, "utf8")], `${name.replace(/[\\/:*?"<>|]+/g, "_").slice(0, 100)}.txt`, {
      type: "text/plain",
    });
  }
  if (!(file instanceof File)) throw new HttpError(400, "NO_FILE");
  if (file.size > MAX_BYTES) throw new HttpError(413, "FILE_TOO_LARGE");
  const type = inputTypeOf(file.name);
  if (!type) throw new HttpError(415, "UNSUPPORTED_FILE_TYPE");
  const lang = String(form.get("lang") ?? "auto");
  const data = Buffer.from(await file.arrayBuffer());

  const docId = newId();
  const original = saveFile({ userId: user.id, name: file.name, data, kind: "upload", documentId: docId });
  const t = now();
  const title = String(form.get("title") ?? "").trim() || baseName(file.name);
  run(
    `INSERT INTO documents (id, user_id, title, source_lang, original_file_id, layout_json, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?)`,
    docId,
    user.id,
    title,
    ["si", "en", "ta"].includes(lang) ? lang : "auto",
    original.id,
    JSON.stringify({ ...DEFAULT_LAYOUT, title, fontFamily: lang === "ta" ? "Noto Sans Tamil" : lang === "en" ? "Noto Sans" : "Noto Sans Sinhala" }),
    t,
    t,
  );
  createVersion({ documentId: docId, kind: "original_upload", fileId: original.id, meta: { type, size: file.size } });

  let ex;
  try {
    ex = await extractOnUpload(type, data, user.id, docId);
  } catch (err) {
    console.error("extraction failed", err);
    throw new HttpError(422, "COULD_NOT_READ_FILE");
  }
  if (ex.previewPng) {
    const preview = saveFile({ userId: user.id, name: `${baseName(file.name)}-preview.png`, data: ex.previewPng, kind: "derived", documentId: docId });
    run("UPDATE documents SET preview_file_id = ? WHERE id = ?", preview.id, docId);
  }
  // Optional: rewrite the document's content automatically once its text is available.
  const rawAuto = form.get("autoRewrite");
  const then = typeof rawAuto === "string" && rawAuto ? AutoRewrite.parse(JSON.parse(rawAuto)) : undefined;
  let jobId: string | null = null;
  if (ex.html) {
    const v = createVersion({ documentId: docId, kind: "ocr", html: ex.html, meta: { engine: type === "pdf" ? "pdf-text-layer" : type }, setCurrent: true });
    if (then && aiConfigured()) jobId = enqueue(user.id, "ai", { op: "rewrite", sourceVersionId: v.id, ...then }, docId);
  } else if (ex.needsOcr) {
    // Images and scanned pages are read straight away (Claude, or offline Tesseract without a key).
    jobId = enqueue(user.id, "ocr", { lang: ["si", "en", "ta"].includes(lang) ? lang : "auto", then }, docId);
  }
  return Response.json({ id: docId, needsOcr: ex.needsOcr, pageCount: ex.pageCount, jobId });
});

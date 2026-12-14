import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, newId, now, one, run } from "./db";
import { HttpError } from "./http";

export type FileKind = "upload" | "derived" | "asset" | "export" | "convert";

export type FileRecord = {
  id: string;
  user_id: string;
  name: string;
  mime: string;
  size: number;
  path: string;
  kind: FileKind;
  document_id: string | null;
  created_at: string;
};

const EXT_MIME: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  tif: "image/tiff",
  tiff: "image/tiff",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain; charset=utf-8",
  zip: "application/zip",
  html: "text/html; charset=utf-8",
};

export const extOf = (name: string) => path.extname(name).slice(1).toLowerCase();

export function mimeFor(name: string, fallback = "application/octet-stream") {
  return EXT_MIME[extOf(name)] ?? fallback;
}

/** Input type detected from extension (the browser-provided MIME type is not trusted). */
export type InputType = "pdf" | "image" | "docx" | "txt";
export function inputTypeOf(name: string): InputType | null {
  const ext = extOf(name);
  if (ext === "pdf") return "pdf";
  if (["png", "jpg", "jpeg", "webp", "tif", "tiff"].includes(ext)) return "image";
  if (ext === "docx") return "docx";
  if (ext === "txt") return "txt";
  return null;
}

export function saveFile(opts: {
  userId: string;
  name: string;
  data: Buffer | Uint8Array;
  kind: FileKind;
  documentId?: string | null;
  mime?: string;
}): FileRecord {
  const id = newId();
  const ext = extOf(opts.name) || "bin";
  const dir = path.join(DATA_DIR, "files", opts.userId);
  fs.mkdirSync(dir, { recursive: true });
  const rel = path.join("files", opts.userId, `${id}.${ext}`);
  // Files are written once and never modified: originals are never overwritten.
  fs.writeFileSync(path.join(DATA_DIR, rel), opts.data, { flag: "wx" });
  const rec: FileRecord = {
    id,
    user_id: opts.userId,
    name: opts.name,
    mime: opts.mime ?? mimeFor(opts.name),
    size: opts.data.byteLength,
    path: rel,
    kind: opts.kind,
    document_id: opts.documentId ?? null,
    created_at: now(),
  };
  run(
    `INSERT INTO files (id, user_id, name, mime, size, path, kind, document_id, created_at)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    rec.id,
    rec.user_id,
    rec.name,
    rec.mime,
    rec.size,
    rec.path,
    rec.kind,
    rec.document_id,
    rec.created_at,
  );
  return rec;
}

export function getFile(id: string, userId: string): FileRecord {
  const rec = one<FileRecord>("SELECT * FROM files WHERE id = ? AND user_id = ?", id, userId);
  if (!rec) throw new HttpError(404, "FILE_NOT_FOUND");
  return rec;
}

export function readFileData(rec: FileRecord): Buffer {
  return fs.readFileSync(path.join(DATA_DIR, rec.path));
}

export function deleteFileData(rec: FileRecord) {
  fs.rmSync(path.join(DATA_DIR, rec.path), { force: true });
}

export function baseName(name: string) {
  return name.replace(/\.[^.]+$/, "");
}

/** Make a string safe to use as a file name on Windows, macOS and Linux. */
export function safeName(name: string) {
  return name.replace(/[\\/:*?"<>|\x00-\x1f]+/g, "_").trim().slice(0, 120) || "document";
}

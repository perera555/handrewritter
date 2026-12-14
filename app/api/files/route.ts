import sharp from "sharp";
import { requireUser } from "@/lib/server/auth";
import { all } from "@/lib/server/db";
import { getDoc } from "@/lib/server/documents";
import { HttpError, route } from "@/lib/server/http";
import { inputTypeOf, saveFile, type FileRecord } from "@/lib/server/storage";

export const maxDuration = 300;
const MAX_BYTES = 100 * 1024 * 1024;

/** Exported and converted files, newest first, for the Download Centre. */
export const GET = route(async (req) => {
  const user = await requireUser();
  const url = new URL(req.url);
  const kinds = (url.searchParams.get("kinds") ?? "export,convert").split(",").filter(Boolean);
  const docId = url.searchParams.get("documentId");
  const rows = all<FileRecord & { title: string | null }>(
    `SELECT f.*, d.title FROM files f LEFT JOIN documents d ON d.id = f.document_id
     WHERE f.user_id = ? AND f.kind IN (${kinds.map(() => "?").join(",")}) ${docId ? "AND f.document_id = ?" : ""}
     ORDER BY f.created_at DESC LIMIT 500`,
    user.id,
    ...kinds,
    ...(docId ? [docId] : []),
  );
  return Response.json({
    files: rows.map((f) => ({
      id: f.id,
      name: f.name,
      mime: f.mime,
      size: f.size,
      kind: f.kind,
      documentId: f.document_id,
      documentTitle: f.title,
      createdAt: f.created_at,
    })),
  });
});

/**
 * Upload files that are not documents: images for the editor, logos (purpose=asset)
 * and inputs for the conversion centre (purpose=convert).
 */
export const POST = route(async (req) => {
  const user = await requireUser();
  const form = await req.formData();
  const purpose = form.get("purpose") === "asset" ? "asset" : "convert";
  const documentId = form.get("documentId") ? String(form.get("documentId")) : null;
  if (documentId) getDoc(documentId, user.id);
  const saved = [];
  for (const entry of form.getAll("file")) {
    if (!(entry instanceof File)) continue;
    if (entry.size > MAX_BYTES) throw new HttpError(413, `FILE_TOO_LARGE:${entry.name}`);
    const type = inputTypeOf(entry.name);
    let data = Buffer.from(await entry.arrayBuffer());
    let name = entry.name;
    if (purpose === "asset") {
      if (type !== "image") throw new HttpError(415, "IMAGES_ONLY");
      // Editor images are normalised to PNG/JPEG so browsers, Chromium and Word can all show them.
      const meta = await sharp(data).metadata();
      if (!["png", "jpeg"].includes(meta.format ?? "")) {
        data = await sharp(data, { page: 0 }).rotate().png().toBuffer();
        name = name.replace(/\.[^.]+$/, "") + ".png";
      }
    } else if (!type) {
      throw new HttpError(415, `UNSUPPORTED_FILE_TYPE:${entry.name}`);
    }
    const rec = saveFile({ userId: user.id, name, data, kind: purpose, documentId });
    saved.push({ id: rec.id, name: rec.name, size: rec.size, mime: rec.mime, type: inputTypeOf(rec.name) });
  }
  if (!saved.length) throw new HttpError(400, "NO_FILE");
  return Response.json({ files: saved });
});

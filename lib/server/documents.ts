import { all, newId, now, one, run } from "./db";
import { HttpError } from "./http";
import { htmlToText, sanitize } from "./html";
import { normalizeLayout, TEXT_VERSION_KINDS, type Layout, type VersionKind } from "@/lib/shared/layout";

export type DocRow = {
  id: string;
  user_id: string;
  title: string;
  source_lang: string;
  original_file_id: string;
  preview_file_id: string | null;
  current_version_id: string | null;
  layout_json: string | null;
  created_at: string;
  updated_at: string;
};

export type VersionRow = {
  id: string;
  document_id: string;
  kind: VersionKind;
  name: string;
  html: string | null;
  text: string | null;
  file_id: string | null;
  meta_json: string | null;
  parent_id: string | null;
  created_at: string;
};

export function getDoc(id: string, userId: string): DocRow {
  const doc = one<DocRow>("SELECT * FROM documents WHERE id = ? AND user_id = ?", id, userId);
  if (!doc) throw new HttpError(404, "DOCUMENT_NOT_FOUND");
  return doc;
}

export function docLayout(doc: DocRow): Layout {
  const layout = normalizeLayout(doc.layout_json ? JSON.parse(doc.layout_json) : {});
  return layout;
}

export function getVersion(id: string, userId: string): VersionRow & { user_id: string } {
  const v = one<VersionRow & { user_id: string }>(
    `SELECT v.*, d.user_id FROM versions v JOIN documents d ON d.id = v.document_id WHERE v.id = ? AND d.user_id = ?`,
    id,
    userId,
  );
  if (!v) throw new HttpError(404, "VERSION_NOT_FOUND");
  return v;
}

/** The version the editor works on: the current version, or the newest text version. */
export function workingVersion(doc: DocRow): VersionRow | null {
  if (doc.current_version_id) {
    const v = one<VersionRow>("SELECT * FROM versions WHERE id = ?", doc.current_version_id);
    if (v) return v;
  }
  const kinds = TEXT_VERSION_KINDS.map(() => "?").join(",");
  return (
    one<VersionRow>(
      `SELECT * FROM versions WHERE document_id = ? AND kind IN (${kinds}) ORDER BY created_at DESC LIMIT 1`,
      doc.id,
      ...TEXT_VERSION_KINDS,
    ) ?? null
  );
}

export function latestOfKind(documentId: string, kind: VersionKind): VersionRow | null {
  return (
    one<VersionRow>(
      "SELECT * FROM versions WHERE document_id = ? AND kind = ? ORDER BY created_at DESC LIMIT 1",
      documentId,
      kind,
    ) ?? null
  );
}

export function createVersion(opts: {
  documentId: string;
  kind: VersionKind;
  name?: string;
  html?: string | null;
  fileId?: string | null;
  meta?: Record<string, unknown>;
  parentId?: string | null;
  setCurrent?: boolean;
}): VersionRow {
  const html = opts.html != null ? sanitize(opts.html) : null;
  const v: VersionRow = {
    id: newId(),
    document_id: opts.documentId,
    kind: opts.kind,
    name: opts.name ?? "",
    html,
    text: html != null ? htmlToText(html) : null,
    file_id: opts.fileId ?? null,
    meta_json: opts.meta ? JSON.stringify(opts.meta) : null,
    parent_id: opts.parentId ?? null,
    created_at: now(),
  };
  run(
    `INSERT INTO versions (id, document_id, kind, name, html, text, file_id, meta_json, parent_id, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    v.id,
    v.document_id,
    v.kind,
    v.name,
    v.html,
    v.text,
    v.file_id,
    v.meta_json,
    v.parent_id,
    v.created_at,
  );
  if (opts.setCurrent) {
    run("UPDATE documents SET current_version_id = ?, updated_at = ? WHERE id = ?", v.id, v.created_at, opts.documentId);
  } else {
    run("UPDATE documents SET updated_at = ? WHERE id = ?", v.created_at, opts.documentId);
  }
  return v;
}

/** True for the editor's rolling auto-save draft: the only kind of version ever updated in place. */
export function isAutosaveDraft(v: VersionRow | null | undefined): v is VersionRow {
  if (!v || v.kind !== "edited" || !v.meta_json) return false;
  try {
    return JSON.parse(v.meta_json).autosave === true;
  } catch {
    return false;
  }
}

/**
 * Update an auto-save draft in place. With `finalize`, it becomes a normal saved version
 * (of the given kind); after that it is never changed again.
 */
export function updateDraft(v: VersionRow, html: string, finalize?: { kind: "edited" | "formatted"; name?: string }): VersionRow {
  if (!isAutosaveDraft(v)) throw new HttpError(409, "NOT_A_DRAFT");
  const clean = sanitize(html);
  const at = now();
  const meta = finalize ? null : JSON.stringify({ autosave: true, savedAt: at });
  const kind = finalize?.kind ?? v.kind;
  const name = finalize?.name ?? v.name;
  run("UPDATE versions SET html = ?, text = ?, meta_json = ?, kind = ?, name = ? WHERE id = ?", clean, htmlToText(clean), meta, kind, name, v.id);
  run("UPDATE documents SET updated_at = ? WHERE id = ?", at, v.document_id);
  return one<VersionRow>("SELECT * FROM versions WHERE id = ?", v.id)!;
}

export function versionSummary(v: VersionRow) {
  return {
    id: v.id,
    kind: v.kind,
    name: v.name,
    fileId: v.file_id,
    meta: v.meta_json ? JSON.parse(v.meta_json) : null,
    parentId: v.parent_id,
    createdAt: v.created_at,
    chars: v.text?.length ?? 0,
  };
}

export function listVersions(documentId: string) {
  return all<VersionRow>("SELECT * FROM versions WHERE document_id = ? ORDER BY created_at DESC", documentId);
}

export function docSummary(doc: DocRow) {
  const original = one<{ name: string; mime: string; size: number }>(
    "SELECT name, mime, size FROM files WHERE id = ?",
    doc.original_file_id,
  );
  const counts = one<{ n: number }>("SELECT COUNT(*) AS n FROM versions WHERE document_id = ?", doc.id);
  return {
    id: doc.id,
    title: doc.title,
    sourceLang: doc.source_lang,
    originalFileId: doc.original_file_id,
    previewFileId: doc.preview_file_id,
    currentVersionId: doc.current_version_id,
    original,
    versionCount: counts?.n ?? 0,
    createdAt: doc.created_at,
    updatedAt: doc.updated_at,
  };
}

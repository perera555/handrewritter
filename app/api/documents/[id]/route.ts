import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { all, now, run } from "@/lib/server/db";
import {
  docLayout,
  docSummary,
  getDoc,
  getVersion,
  listVersions,
  versionSummary,
  workingVersion,
} from "@/lib/server/documents";
import { HttpError, readJson, route } from "@/lib/server/http";
import { deleteFileData, type FileRecord } from "@/lib/server/storage";
import { inputTypeOf } from "@/lib/server/storage";
import { normalizeLayout } from "@/lib/shared/layout";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const doc = getDoc(id, user.id);
  const working = workingVersion(doc);
  const original = all<FileRecord>("SELECT * FROM files WHERE id = ?", doc.original_file_id)[0];
  return Response.json({
    document: docSummary(doc),
    inputType: inputTypeOf(original.name),
    layout: docLayout(doc),
    versions: listVersions(doc.id).map(versionSummary),
    working: working ? { ...versionSummary(working), html: working.html } : null,
  });
});

const Patch = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  layout: z.unknown().optional(),
  currentVersionId: z.string().optional(),
});

export const PATCH = route<Ctx>(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const doc = getDoc(id, user.id);
  const body = await readJson(req, Patch);
  if (body.title) run("UPDATE documents SET title = ? WHERE id = ?", body.title, doc.id);
  if (body.layout !== undefined) {
    run("UPDATE documents SET layout_json = ? WHERE id = ?", JSON.stringify(normalizeLayout(body.layout)), doc.id);
  }
  if (body.currentVersionId) {
    const v = getVersion(body.currentVersionId, user.id);
    if (v.document_id !== doc.id || v.html == null) throw new HttpError(400, "BAD_VERSION");
    run("UPDATE documents SET current_version_id = ? WHERE id = ?", v.id, doc.id);
  }
  run("UPDATE documents SET updated_at = ? WHERE id = ?", now(), doc.id);
  return Response.json({ ok: true });
});

export const DELETE = route<Ctx>(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const doc = getDoc(id, user.id);
  const files = all<FileRecord>("SELECT * FROM files WHERE document_id = ? AND user_id = ?", doc.id, user.id);
  run("DELETE FROM documents WHERE id = ?", doc.id);
  for (const f of files) {
    deleteFileData(f);
    run("DELETE FROM files WHERE id = ?", f.id);
  }
  return Response.json({ ok: true });
});

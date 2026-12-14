import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { createVersion, getDoc, isAutosaveDraft, listVersions, updateDraft, versionSummary, type VersionRow } from "@/lib/server/documents";
import { one } from "@/lib/server/db";
import { readJson, route } from "@/lib/server/http";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const doc = getDoc(id, user.id);
  return Response.json({ versions: listVersions(doc.id).map(versionSummary), currentVersionId: doc.current_version_id });
});

const Body = z.object({
  html: z.string().max(20_000_000),
  kind: z.enum(["edited", "formatted"]).default("edited"),
  name: z.string().max(200).optional(),
  parentId: z.string().optional(),
  /** Auto-save: keep one rolling draft version instead of adding a version on every save. */
  autosave: z.boolean().optional(),
});

/**
 * Save editor content. A manual save adds a new version (or turns the current auto-save draft into one);
 * an auto-save updates the rolling draft. Original, OCR, rewritten and other versions are never changed.
 */
export const POST = route<Ctx>(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const doc = getDoc(id, user.id);
  const body = await readJson(req, Body);
  const current = doc.current_version_id ? (one<VersionRow>("SELECT * FROM versions WHERE id = ?", doc.current_version_id) ?? null) : null;
  const draft = isAutosaveDraft(current) ? current : null;

  let v: VersionRow;
  if (draft) {
    v = updateDraft(draft, body.html, body.autosave ? undefined : { kind: body.kind, name: body.name });
  } else {
    v = createVersion({
      documentId: doc.id,
      kind: body.autosave ? "edited" : body.kind,
      name: body.name,
      html: body.html,
      parentId: body.parentId ?? doc.current_version_id,
      meta: body.autosave ? { autosave: true, savedAt: new Date().toISOString() } : undefined,
      setCurrent: true,
    });
  }
  return Response.json({ version: versionSummary(v) });
});

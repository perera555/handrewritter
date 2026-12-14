import { requireUser } from "@/lib/server/auth";
import { createVersion, getVersion, versionSummary } from "@/lib/server/documents";
import { HttpError, route } from "@/lib/server/http";

type Ctx = { params: Promise<{ id: string }> };

/** Restore an earlier version by copying it into a new current version (history stays intact). */
export const POST = route<Ctx>(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const v = getVersion(id, user.id);
  if (v.html == null) throw new HttpError(400, "VERSION_HAS_NO_TEXT");
  const restored = createVersion({
    documentId: v.document_id,
    kind: "restored",
    html: v.html,
    parentId: v.id,
    meta: { restoredFrom: v.id, restoredKind: v.kind, restoredName: v.name, restoredCreatedAt: v.created_at },
    setCurrent: true,
  });
  return Response.json({ version: versionSummary(restored) });
});

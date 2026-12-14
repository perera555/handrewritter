import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { createVersion, getDoc, listVersions, versionSummary } from "@/lib/server/documents";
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
});

/** Save editor content as a new version. Earlier versions are never overwritten. */
export const POST = route<Ctx>(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const doc = getDoc(id, user.id);
  const body = await readJson(req, Body);
  const v = createVersion({
    documentId: doc.id,
    kind: body.kind,
    name: body.name,
    html: body.html,
    parentId: body.parentId ?? doc.current_version_id,
    setCurrent: true,
  });
  return Response.json({ version: versionSummary(v) });
});

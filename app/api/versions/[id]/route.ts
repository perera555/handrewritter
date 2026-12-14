import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { run } from "@/lib/server/db";
import { getVersion, versionSummary } from "@/lib/server/documents";
import { readJson, route } from "@/lib/server/http";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const v = getVersion(id, user.id);
  return Response.json({ version: { ...versionSummary(v), documentId: v.document_id, html: v.html, text: v.text } });
});

const Patch = z.object({ name: z.string().trim().max(200) });

export const PATCH = route<Ctx>(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const v = getVersion(id, user.id);
  const body = await readJson(req, Patch);
  run("UPDATE versions SET name = ? WHERE id = ?", body.name, v.id);
  return Response.json({ ok: true });
});

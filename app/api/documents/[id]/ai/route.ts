import { requireUser } from "@/lib/server/auth";
import { getDoc } from "@/lib/server/documents";
import { readJson, route } from "@/lib/server/http";
import { AiInput } from "@/lib/server/job-handlers";
import { enqueue } from "@/lib/server/jobs";

type Ctx = { params: Promise<{ id: string }> };

/** Whole-document correction, rewriting or translation, run as a background job. */
export const POST = route<Ctx>(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const doc = getDoc(id, user.id);
  const input = await readJson(req, AiInput);
  return Response.json({ jobId: enqueue(user.id, "ai", input, doc.id) });
});

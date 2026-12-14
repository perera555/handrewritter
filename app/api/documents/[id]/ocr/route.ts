import { requireUser } from "@/lib/server/auth";
import { getDoc } from "@/lib/server/documents";
import { readJson, route } from "@/lib/server/http";
import { OcrInput } from "@/lib/server/job-handlers";
import { enqueue } from "@/lib/server/jobs";

type Ctx = { params: Promise<{ id: string }> };

export const POST = route<Ctx>(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const doc = getDoc(id, user.id);
  const input = await readJson(req, OcrInput);
  return Response.json({ jobId: enqueue(user.id, "ocr", input, doc.id) });
});

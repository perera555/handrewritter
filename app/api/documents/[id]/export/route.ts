import { requireUser } from "@/lib/server/auth";
import { getDoc, workingVersion } from "@/lib/server/documents";
import { HttpError, route } from "@/lib/server/http";
import { ExportInput } from "@/lib/server/job-handlers";
import { enqueue } from "@/lib/server/jobs";

type Ctx = { params: Promise<{ id: string }> };

export const POST = route<Ctx>(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const doc = getDoc(id, user.id);
  const raw = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (!raw.versionId) {
    const v = workingVersion(doc);
    if (!v) throw new HttpError(400, "NO_TEXT_YET");
    raw.versionId = v.id;
  }
  const input = ExportInput.parse(raw);
  return Response.json({ jobId: enqueue(user.id, "export", input, doc.id) });
});

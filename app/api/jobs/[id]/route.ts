import { requireUser } from "@/lib/server/auth";
import { one } from "@/lib/server/db";
import { HttpError, route } from "@/lib/server/http";
import { jobView, type JobRow } from "@/lib/server/jobs";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const job = one<JobRow>("SELECT * FROM jobs WHERE id = ? AND user_id = ?", id, user.id);
  if (!job) throw new HttpError(404, "JOB_NOT_FOUND");
  return Response.json({ job: jobView(job) }, { headers: { "Cache-Control": "no-store" } });
});

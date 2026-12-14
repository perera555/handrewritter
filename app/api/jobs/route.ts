import { requireUser } from "@/lib/server/auth";
import { all } from "@/lib/server/db";
import { route } from "@/lib/server/http";
import { ConvertInput } from "@/lib/server/job-handlers";
import { enqueue, jobView, type JobRow } from "@/lib/server/jobs";
import { readJson } from "@/lib/server/http";

export const GET = route(async (req) => {
  const user = await requireUser();
  const type = new URL(req.url).searchParams.get("type");
  const rows = all<JobRow>(
    `SELECT * FROM jobs WHERE user_id = ? ${type ? "AND type = ?" : ""} ORDER BY created_at DESC LIMIT 50`,
    user.id,
    ...(type ? [type] : []),
  );
  return Response.json({ jobs: rows.map(jobView) });
});

/** Start a conversion job in the background. */
export const POST = route(async (req) => {
  const user = await requireUser();
  const input = await readJson(req, ConvertInput);
  return Response.json({ jobId: enqueue(user.id, "convert", input) });
});

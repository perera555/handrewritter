import { newId, now, one, run } from "./db";
import { HANDLERS, type JobType } from "./job-handlers";

export type JobRow = {
  id: string;
  user_id: string;
  document_id: string | null;
  type: JobType;
  status: "queued" | "running" | "done" | "failed";
  progress: number;
  total: number;
  message: string | null;
  input_json: string;
  result_json: string | null;
  error: string | null;
  created_at: string;
  updated_at: string;
};

// AI calls are slow, so they run in their own lane and never hold up file conversions.
const LANE: Record<JobType, "ai" | "files"> = { ocr: "ai", ai: "ai", export: "files", convert: "files" };

const g = globalThis as unknown as { __sdrLanes?: Record<string, boolean> };
g.__sdrLanes ??= {};

export function enqueue(userId: string, type: JobType, input: unknown, documentId: string | null = null): string {
  const id = newId();
  const t = now();
  run(
    `INSERT INTO jobs (id, user_id, document_id, type, status, progress, total, input_json, created_at, updated_at)
     VALUES (?,?,?,?, 'queued', 0, 0, ?, ?, ?)`,
    id,
    userId,
    documentId,
    type,
    JSON.stringify(input),
    t,
    t,
  );
  void drain(LANE[type]);
  return id;
}

async function drain(lane: "ai" | "files") {
  const lanes = g.__sdrLanes!;
  if (lanes[lane]) return;
  lanes[lane] = true;
  try {
    const types = (Object.keys(LANE) as JobType[]).filter((t) => LANE[t] === lane);
    for (;;) {
      const job = one<JobRow>(
        `SELECT * FROM jobs WHERE status = 'queued' AND type IN (${types.map(() => "?").join(",")})
         ORDER BY created_at LIMIT 1`,
        ...types,
      );
      if (!job) break;
      run("UPDATE jobs SET status = 'running', updated_at = ? WHERE id = ?", now(), job.id);
      try {
        const result = await HANDLERS[job.type]({
          userId: job.user_id,
          documentId: job.document_id,
          input: JSON.parse(job.input_json),
          enqueue: (type, input) => enqueue(job.user_id, type, input, job.document_id),
          progress: (done, total, message) =>
            run(
              "UPDATE jobs SET progress = ?, total = ?, message = ?, updated_at = ? WHERE id = ?",
              done,
              total,
              message ?? null,
              now(),
              job.id,
            ),
        });
        run(
          "UPDATE jobs SET status = 'done', result_json = ?, updated_at = ? WHERE id = ?",
          JSON.stringify(result ?? null),
          now(),
          job.id,
        );
      } catch (err) {
        console.error(`job ${job.id} (${job.type}) failed`, err);
        run(
          "UPDATE jobs SET status = 'failed', error = ?, updated_at = ? WHERE id = ?",
          err instanceof Error ? err.message : String(err),
          now(),
          job.id,
        );
      }
    }
  } finally {
    lanes[lane] = false;
  }
}

export function jobView(job: JobRow) {
  return {
    id: job.id,
    type: job.type,
    documentId: job.document_id,
    status: job.status,
    progress: job.progress,
    total: job.total,
    message: job.message,
    result: job.result_json ? JSON.parse(job.result_json) : null,
    error: job.error,
    createdAt: job.created_at,
    updatedAt: job.updated_at,
  };
}

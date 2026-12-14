import { requireUser } from "@/lib/server/auth";
import { run } from "@/lib/server/db";
import { contentDisposition, HttpError, route } from "@/lib/server/http";
import { deleteFileData, getFile, readFileData } from "@/lib/server/storage";

type Ctx = { params: Promise<{ id: string }> };

/** Authenticated file access: only the owner can read a file. */
export const GET = route<Ctx>(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const rec = getFile(id, user.id);
  const download = new URL(req.url).searchParams.has("download");
  return new Response(new Uint8Array(readFileData(rec)), {
    headers: {
      "Content-Type": rec.mime,
      "Content-Length": String(rec.size),
      "Content-Disposition": contentDisposition(rec.name, download),
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

/** Delete an exported or converted file. Uploaded originals can only go with their document. */
export const DELETE = route<Ctx>(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const rec = getFile(id, user.id);
  if (rec.kind === "upload") throw new HttpError(400, "ORIGINALS_ARE_KEPT");
  run("UPDATE versions SET file_id = NULL WHERE file_id = ?", rec.id);
  run("DELETE FROM files WHERE id = ?", rec.id);
  deleteFileData(rec);
  return Response.json({ ok: true });
});

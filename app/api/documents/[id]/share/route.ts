import crypto from "node:crypto";
import { z } from "zod";
import { requireUser, sha256 } from "@/lib/server/auth";
import { now, run } from "@/lib/server/db";
import { getDoc, getVersion, workingVersion } from "@/lib/server/documents";
import { HttpError, readJson, route } from "@/lib/server/http";

type Ctx = { params: Promise<{ id: string }> };
const Body = z.object({ versionId: z.string().optional(), days: z.number().int().min(1).max(30).default(7) });

/** Create a read-only, expiring share link for one version. Only a hash of the token is stored. */
export const POST = route<Ctx>(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const doc = getDoc(id, user.id);
  const body = await readJson(req, Body);
  const v = body.versionId ? getVersion(body.versionId, user.id) : workingVersion(doc);
  if (!v || v.document_id !== doc.id || v.html == null) throw new HttpError(400, "NO_TEXT_YET");
  const token = crypto.randomBytes(24).toString("base64url");
  const expires = new Date(Date.now() + body.days * 864e5).toISOString();
  run(
    "INSERT INTO shares (token_hash, document_id, version_id, user_id, expires_at, created_at) VALUES (?,?,?,?,?,?)",
    sha256(token),
    doc.id,
    v.id,
    user.id,
    expires,
    now(),
  );
  const origin = new URL(req.url).origin;
  return Response.json({ url: `${origin}/share?t=${token}`, expiresAt: expires });
});

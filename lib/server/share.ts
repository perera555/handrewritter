import { sha256 } from "./auth";
import { now, one } from "./db";
import type { DocRow, VersionRow } from "./documents";
import { HttpError } from "./http";

export function resolveShare(token: string) {
  const share = one<{ document_id: string; version_id: string; user_id: string; expires_at: string }>(
    "SELECT * FROM shares WHERE token_hash = ?",
    sha256(token),
  );
  if (!share || share.expires_at < now()) throw new HttpError(404, "SHARE_NOT_FOUND");
  const doc = one<DocRow>("SELECT * FROM documents WHERE id = ?", share.document_id);
  const version = one<VersionRow>("SELECT * FROM versions WHERE id = ?", share.version_id);
  if (!doc || !version?.html) throw new HttpError(404, "SHARE_NOT_FOUND");
  return { share, doc, version: version as VersionRow & { html: string } };
}

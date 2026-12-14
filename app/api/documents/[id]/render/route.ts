import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { docLayout, getDoc, getVersion, workingVersion } from "@/lib/server/documents";
import { sanitize } from "@/lib/server/html";
import { contentDisposition, HttpError, readJson, route } from "@/lib/server/http";
import { extractPages, parsePageRange, pdfPageCount } from "@/lib/server/pdf";
import { renderDocumentPdf } from "@/lib/server/render";
import { safeName } from "@/lib/server/storage";
import { normalizeLayout } from "@/lib/shared/layout";

type Ctx = { params: Promise<{ id: string }> };
export const maxDuration = 300;

const Body = z.object({
  versionId: z.string().optional(),
  /** Unsaved editor content, for previews */
  html: z.string().max(20_000_000).optional(),
  layout: z.unknown().optional(),
  pages: z.string().max(200).optional(),
});

/** Render a PDF for preview or printing. Nothing is stored. */
export const POST = route<Ctx>(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const doc = getDoc(id, user.id);
  const body = await readJson(req, Body);
  let html: string | null | undefined = body.html != null ? sanitize(body.html) : undefined;
  if (html === undefined) {
    const v = body.versionId ? getVersion(body.versionId, user.id) : workingVersion(doc);
    if (!v || v.document_id !== doc.id) throw new HttpError(404, "VERSION_NOT_FOUND");
    html = v.html;
  }
  if (html == null) throw new HttpError(400, "NO_TEXT_YET");
  const layout = body.layout !== undefined ? normalizeLayout(body.layout) : docLayout(doc);
  let pdf = await renderDocumentPdf(html, layout, user.id);
  const total = await pdfPageCount(pdf);
  if (body.pages) pdf = await extractPages(pdf, parsePageRange(body.pages, total));
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": contentDisposition(`${safeName(doc.title)}.pdf`, false),
      "X-Total-Pages": String(total),
      "Cache-Control": "no-store",
    },
  });
});

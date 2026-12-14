import { docLayout } from "@/lib/server/documents";
import { contentDisposition, route } from "@/lib/server/http";
import { renderDocumentPdf } from "@/lib/server/render";
import { safeName } from "@/lib/server/storage";
import { resolveShare } from "@/lib/server/share";

type Ctx = { params: Promise<{ token: string }> };
export const maxDuration = 300;

export const GET = route<Ctx>(async (_req, ctx) => {
  const { token } = await ctx.params;
  const { share, doc, version } = resolveShare(token);
  const pdf = await renderDocumentPdf(version.html, docLayout(doc), share.user_id);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": contentDisposition(`${safeName(doc.title)}.pdf`, true),
      "Cache-Control": "no-store",
    },
  });
});

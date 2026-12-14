import { docLayout } from "@/lib/server/documents";
import { route } from "@/lib/server/http";
import { inlineImages } from "@/lib/server/render";
import { resolveShare } from "@/lib/server/share";

type Ctx = { params: Promise<{ token: string }> };

/** Public, read-only view of a shared version. Images are inlined so no file URLs are exposed. */
export const GET = route<Ctx>(async (_req, ctx) => {
  const { token } = await ctx.params;
  const { share, doc, version } = resolveShare(token);
  return Response.json(
    {
      title: doc.title,
      html: inlineImages(version.html, share.user_id),
      layout: docLayout(doc),
      expiresAt: share.expires_at,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
});

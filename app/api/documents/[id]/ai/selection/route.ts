import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { AiError, transformText } from "@/lib/server/ai";
import { getDoc } from "@/lib/server/documents";
import { unverifiedNumbers } from "@/lib/server/html";
import { HttpError, readJson, route } from "@/lib/server/http";
import { REWRITE_STYLES, REWRITE_TASKS } from "@/lib/shared/layout";

type Ctx = { params: Promise<{ id: string }> };
export const maxDuration = 300;

const lang = z.enum(["si", "en", "ta"]);
const Body = z.object({
  text: z.string().min(1).max(40000),
  transform: z.discriminatedUnion("op", [
    z.object({ op: z.literal("correct") }),
    z.object({
      op: z.literal("rewrite"),
      style: z.enum(REWRITE_STYLES),
      task: z.enum(REWRITE_TASKS),
      target: z.union([lang, z.literal("same")]),
    }),
    z.object({ op: z.literal("translate"), target: lang, style: z.enum(REWRITE_STYLES).default("preserve") }),
  ]),
});

/** Rewrite or correct a selected passage in the editor. */
export const POST = route<Ctx>(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  getDoc(id, user.id);
  const body = await readJson(req, Body);
  try {
    const text = await transformText(body.text, body.transform);
    return Response.json({ text, unverifiedNumbers: unverifiedNumbers(body.text, text) });
  } catch (err) {
    if (err instanceof AiError) throw new HttpError(502, err.message);
    throw err;
  }
});

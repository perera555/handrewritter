import { z } from "zod";
import { purgeExpired, startSession, verifyLogin } from "@/lib/server/auth";
import { readJson, route } from "@/lib/server/http";

const Body = z.object({ email: z.string().max(200), password: z.string().max(200) });

export const POST = route(async (req) => {
  const body = await readJson(req, Body);
  const user = await verifyLogin(body.email, body.password);
  purgeExpired();
  await startSession(user.id);
  return Response.json({ user });
});

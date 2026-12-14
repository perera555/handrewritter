import { z } from "zod";
import { registerUser, startSession } from "@/lib/server/auth";
import { readJson, route } from "@/lib/server/http";

const Body = z.object({
  email: z.string().email().max(200),
  name: z.string().trim().min(1).max(100),
  password: z.string().min(8).max(200),
});

export const POST = route(async (req) => {
  const body = await readJson(req, Body);
  const user = await registerUser(body.email, body.name, body.password);
  await startSession(user.id);
  return Response.json({ user });
});

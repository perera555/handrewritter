import { requireUser } from "@/lib/server/auth";
import { aiConfigured } from "@/lib/server/ai";
import { route } from "@/lib/server/http";

export const GET = route(async () => {
  const user = await requireUser();
  return Response.json({ user, aiConfigured: aiConfigured() });
});

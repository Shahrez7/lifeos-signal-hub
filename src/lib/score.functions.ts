import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/middleware";
import { isOperatorOrAdmin } from "@/lib/auth/roles";
import { scoreSignalBatch } from "@/lib/server/score.server";

export const scoreSignals = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((i: { limit?: number }) =>
    z.object({ limit: z.number().int().min(1).max(50).default(10) }).parse(i)
  )
  .handler(async ({ data, context }) => {
    const ok = await isOperatorOrAdmin(context.userId);
    if (!ok) throw new Response("Forbidden", { status: 403 });
    return scoreSignalBatch(data.limit);
  });

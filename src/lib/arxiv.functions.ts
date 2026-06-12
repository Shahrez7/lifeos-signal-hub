import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/middleware";

const WORKER_URL = process.env.SYNTHESIS_WORKER_URL ?? "http://localhost:8001";

export const convertArxivToPrompt = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((i: unknown) =>
    z.object({
      arxivInput:     z.string().min(1),
      removeComments: z.boolean().default(true),
      removeAppendix: z.boolean().default(true),
      expandMacros:   z.boolean().default(false),
      abstractOnly:   z.boolean().default(false),
    }).parse(i)
  )
  .handler(async ({ data }) => {
    const resp = await fetch(`${WORKER_URL}/arxiv-to-prompt`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({
        arxiv_input:     data.arxivInput,
        remove_comments: data.removeComments,
        remove_appendix: data.removeAppendix,
        expand_macros:   data.expandMacros,
        abstract_only:   data.abstractOnly,
      }),
    });
    if (!resp.ok) {
      const msg = await resp.text().catch(() => "unknown error");
      throw new Error(msg);
    }
    return resp.json() as Promise<{
      arxiv_id:       string;
      mode:           "full" | "abstract";
      content:        string;
      char_count:     number;
      token_estimate: number;
      files_found:    number;
      main_file:      string;
    }>;
  });

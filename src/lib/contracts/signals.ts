import { z } from "zod";

export const SignalCategorySchema = z.enum([
  "Infrastructure", "Agents", "OSS", "Enterprise", "LLMs", "Uncategorized",
]);
export type SignalCategory = z.infer<typeof SignalCategorySchema>;

export const SourceKindSchema = z.enum(["arxiv", "github", "rss", "hackernews", "openalex"]);
export type SourceKind = z.infer<typeof SourceKindSchema>;

export const RawSignalSchema = z.object({
  external_id: z.string().min(1).max(512).optional(),
  title: z.string().min(1).max(1024),
  url: z.string().url().max(2048).optional(),
  summary: z.string().max(8000).optional(),
  category: SignalCategorySchema.optional(),
  published_at: z.string().datetime().optional(),
  raw: z.record(z.string(), z.any()).optional(),
});
export type RawSignal = z.infer<typeof RawSignalSchema>;

export const UpsertSignalsSchema = z.object({
  source_kind: SourceKindSchema,
  source_name: z.string().min(1).max(128).optional(),
  items: z.array(RawSignalSchema).min(1).max(500),
});

export const ContentTypeSchema = z.enum([
  "newsletter", "linkedin_post", "linkedin_article", "research_article",
]);
export type ContentTypeT = z.infer<typeof ContentTypeSchema>;

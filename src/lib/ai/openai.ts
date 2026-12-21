import "server-only";
import OpenAI from "openai";
import { z } from "zod";
import type { ArticleDraft } from "../types";
import { SYSTEM_PROMPT, buildUserPrompt, type GenerateArticleRequest } from "./prompt";

const DraftSchema = z.object({
  headline: z.string().min(5),
  subheadline: z.string().default(""),
  body: z.string().min(50),
  journalist: z.string().default("Staff Reporter"),
  publication: z.string().default("The Touchline"),
  category: z
    .enum(["Breaking News", "Match Report", "Transfer News", "Analysis", "Feature", "Opinion", "Injury Update", "Club Statement"])
    .catch("Breaking News"),
  tags: z.array(z.string()).default([]),
});

export function aiEnabled() {
  return Boolean(process.env.OPENAI_API_KEY);
}

/** Ask the model for a JSON object and validate it against a schema. */
export async function completeJSON<T>(system: string, user: string, schema: z.ZodType<T>): Promise<T> {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const completion = await client.chat.completions.create({
    model: process.env.OPENAI_MODEL || "gpt-5-mini",
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });
  const raw = completion.choices[0]?.message?.content ?? "{}";
  return schema.parse(JSON.parse(raw));
}

export async function generateWithOpenAI(req: GenerateArticleRequest): Promise<ArticleDraft> {
  return completeJSON(SYSTEM_PROMPT, buildUserPrompt(req), DraftSchema);
}

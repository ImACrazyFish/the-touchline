import { NextResponse } from "next/server";
import { z } from "zod";
import { writeDemoArticle } from "@/lib/ai/demo-writer";
import { generateWithOpenAI } from "@/lib/ai/openai";
import type { GenerateArticleRequest } from "@/lib/ai/prompt";
import { aiFallback, mayUseAI, withoutAI } from "@/lib/api";

// AI calls can take a while; the default limit on some Vercel plans is 10 seconds.
export const maxDuration = 60;

// Server-side only: the OpenAI key never reaches the browser.

const Body = z.object({
  save: z.object({ clubName: z.string(), managerName: z.string(), league: z.string() }).passthrough(),
  event: z.object({ id: z.string(), type: z.string(), title: z.string(), date: z.string() }).passthrough(),
  context: z.object({ storylines: z.array(z.string()), relevantEvents: z.array(z.any()), form: z.string(), streak: z.string().nullable(),
    insights: z.array(z.string()).optional(), facts: z.array(z.object({ kind: z.string(), text: z.string(), n: z.number().optional(), player: z.string().optional() })).optional(), next: z.string().nullable().optional(), threads: z.array(z.string().max(1000)).max(8).optional(), recent: z.string().max(80_000).optional() }),
  angle: z.enum(["news", "match_report", "transfer", "analysis", "opinion"]).optional(),
  variant: z.number().int().min(0).max(20).optional(),
  special: z.object({ kind: z.enum(["big_win", "upset", "title", "relegation", "cup_win"]), note: z.string().max(600) }).optional(),
  period: z.object({ months: z.union([z.literal(1), z.literal(3)]), label: z.string(), lines: z.array(z.string().max(1000)).max(30) }).passthrough().optional(),
  player: z.object({ name: z.string().max(120), facts: z.array(z.string().max(1000)).max(40), story: z.array(z.string().max(1500)).max(12) }).optional(),
});

export async function POST(req: Request) {
  let parsed: GenerateArticleRequest;
  try {
    parsed = Body.parse(await req.json()) as unknown as GenerateArticleRequest;
  } catch {
    return NextResponse.json({ error: "That event is missing some details." }, { status: 400 });
  }

  if (!(await mayUseAI(req))) {
    return withoutAI({ draft: writeDemoArticle(parsed) });
  }

  try {
    const draft = await generateWithOpenAI(parsed);
    return NextResponse.json({ draft, source: "ai" });
  } catch (err) {
    return aiFallback(err, "story", { draft: writeDemoArticle(parsed) });
  }
}

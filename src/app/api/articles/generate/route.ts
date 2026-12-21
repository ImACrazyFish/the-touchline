import { NextResponse } from "next/server";
import { z } from "zod";
import { writeDemoArticle } from "@/lib/ai/demo-writer";
import { aiEnabled, generateWithOpenAI } from "@/lib/ai/openai";
import type { GenerateArticleRequest } from "@/lib/ai/prompt";
import { aiFailed, requireUser } from "@/lib/api";

// Server-side only: the OpenAI key never reaches the browser.

const Body = z.object({
  save: z.object({ clubName: z.string(), managerName: z.string(), league: z.string() }).passthrough(),
  event: z.object({ id: z.string(), type: z.string(), title: z.string(), date: z.string() }).passthrough(),
  context: z.object({ storylines: z.array(z.string()), relevantEvents: z.array(z.any()), form: z.string(), streak: z.string().nullable(),
    insights: z.array(z.string()).optional(), facts: z.array(z.object({ kind: z.string(), text: z.string(), n: z.number().optional(), player: z.string().optional() })).optional(), next: z.string().nullable().optional() }),
  angle: z.enum(["news", "match_report", "transfer", "analysis", "opinion"]).optional(),
  variant: z.number().int().min(0).max(20).optional(),
});

export async function POST(req: Request) {
  const denied = await requireUser(req);
  if (denied) return denied;

  let parsed: GenerateArticleRequest;
  try {
    parsed = Body.parse(await req.json()) as unknown as GenerateArticleRequest;
  } catch {
    return NextResponse.json({ error: "That event is missing some details." }, { status: 400 });
  }

  if (!aiEnabled()) {
    return NextResponse.json({ draft: writeDemoArticle(parsed), source: "demo" });
  }

  try {
    const draft = await generateWithOpenAI(parsed);
    return NextResponse.json({ draft, source: "ai" });
  } catch (err) {
    return aiFailed(err, "story");
  }
}

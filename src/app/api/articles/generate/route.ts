import { NextResponse } from "next/server";
import { z } from "zod";
import { writeDemoArticle } from "@/lib/ai/demo-writer";
import { aiEnabled, generateWithOpenAI } from "@/lib/ai/openai";
import type { GenerateArticleRequest } from "@/lib/ai/prompt";
import { supabaseServerConfigured, userFromRequest } from "@/lib/supabase/server";

// Server-side only: the OpenAI key never reaches the browser.

const Body = z.object({
  save: z.object({ clubName: z.string(), managerName: z.string(), league: z.string() }).passthrough(),
  event: z.object({ id: z.string(), type: z.string(), title: z.string(), date: z.string() }).passthrough(),
  context: z.object({ storylines: z.array(z.string()), relevantEvents: z.array(z.any()), form: z.string(), streak: z.string().nullable() }),
  angle: z.enum(["news", "match_report", "transfer", "analysis", "opinion"]).optional(),
  variant: z.number().int().min(0).max(20).optional(),
});

export async function POST(req: Request) {
  if (supabaseServerConfigured()) {
    const userId = await userFromRequest(req);
    if (!userId) return NextResponse.json({ error: "Please sign in to generate stories." }, { status: 401 });
  }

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
    console.error("[generate] OpenAI failed", err);
    return NextResponse.json(
      { error: "The newsroom couldn't file this story right now. Please try again in a moment." },
      { status: 502 },
    );
  }
}

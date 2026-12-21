import { NextResponse } from "next/server";
import { z } from "zod";
import { aiEnabled, completeJSON } from "@/lib/ai/openai";
import { aiFallback, readJson, requireUser } from "@/lib/api";
import { CHAPTER_SYSTEM, RIVALRY_SYSTEM, docPrompt, writeDemoChapter, writeDemoRivalry, type DocWriteRequest } from "@/lib/documentary/writer";

// AI calls can take a while; the default limit on some Vercel plans is 10 seconds.
export const maxDuration = 60;

// Server-side only: the OpenAI key never reaches the browser.

const Draft = z.object({
  headline: z.string().min(2),
  subheadline: z.string().default(""),
  body: z.string().min(200),
  journalist: z.string().default("Staff Reporter"),
  publication: z.string().default("The Touchline"),
  category: z.literal("Feature").catch("Feature"),
  tags: z.array(z.string()).default([]),
});

export async function POST(req: Request) {
  const denied = await requireUser(req);
  if (denied) return denied;
  const body = await readJson<DocWriteRequest>(req);
  if (!body?.save || !body.context || !Array.isArray(body.facts) || (body.kind === "chapter" ? !body.chapter : body.kind === "rivalry" ? !body.report : true)) {
    return NextResponse.json({ error: "There's nothing to write about yet." }, { status: 400 });
  }
  body.facts = body.facts.slice(0, 20).map((f) => String(f).slice(0, 6000));

  if (!aiEnabled()) {
    const draft = body.kind === "chapter" ? writeDemoChapter(body) : writeDemoRivalry(body);
    return NextResponse.json({ draft, source: "demo" });
  }
  try {
    const draft = await completeJSON(body.kind === "chapter" ? CHAPTER_SYSTEM : RIVALRY_SYSTEM, docPrompt(body), Draft);
    if (body.kind === "chapter") {
      draft.publication = "The Touchline Films";
      if (!draft.tags.includes("Documentary")) draft.tags.unshift("Documentary");
    }
    if (body.kind === "rivalry" && !draft.tags.includes("Rivalry")) draft.tags.unshift("Rivalry");
    return NextResponse.json({ draft, source: "ai" });
  } catch (err) {
    return aiFallback(err, body.kind === "chapter" ? "chapter" : "rivalry feature", { draft: body.kind === "chapter" ? writeDemoChapter(body) : writeDemoRivalry(body) });
  }
}

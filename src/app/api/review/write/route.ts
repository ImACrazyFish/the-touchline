import { NextResponse } from "next/server";
import { z } from "zod";
import { aiEnabled, completeJSON } from "@/lib/ai/openai";
import { aiFallback, readJson, requireUser } from "@/lib/api";
import { REVIEW_SYSTEM, reviewPrompt, writeDemoReview, type ReviewWriteRequest } from "@/lib/review/review-writer";

// AI calls can take a while; the default limit on some Vercel plans is 10 seconds.
export const maxDuration = 60;

// Server-side only: the OpenAI key never reaches the browser.

const Draft = (category: "Feature" | "Opinion") => z.object({
  headline: z.string().min(5),
  subheadline: z.string().default(""),
  body: z.string().min(200),
  journalist: z.string().default("Staff Reporter"),
  publication: z.string().default("The Touchline"),
  category: z.literal(category).catch(category),
  tags: z.array(z.string()).default([]),
});
const Out = z.object({ verdict: Draft("Feature"), reportCard: Draft("Opinion") });

export async function POST(req: Request) {
  const denied = await requireUser(req);
  if (denied) return denied;
  const body = await readJson<ReviewWriteRequest>(req);
  if (!body?.save || !body.review?.record || !body.context) return NextResponse.json({ error: "That season has nothing to review yet." }, { status: 400 });

  if (!aiEnabled()) return NextResponse.json({ ...writeDemoReview(body), source: "demo" });
  try {
    const out = await completeJSON(REVIEW_SYSTEM, reviewPrompt(body), Out);
    return NextResponse.json({ ...out, source: "ai" });
  } catch (err) {
    return aiFallback(err, "Year in Review", writeDemoReview(body));
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { demoFanFeed } from "@/lib/ai/demo-media";
import { FAN_SYSTEM, MOODS, PERSONAS, fanPrompt, type FanFeedRequest } from "@/lib/ai/media";
import { aiEnabled, completeJSON } from "@/lib/ai/openai";
import { aiFallback, readJson, requireUser } from "@/lib/api";

// AI calls can take a while; the default limit on some Vercel plans is 10 seconds.
export const maxDuration = 60;

const Post = z.object({
  author: z.string(), handle: z.string().transform((h) => h.replace(/^@/, "").replace(/\s+/g, "")),
  persona: z.enum(PERSONAS as [string, ...string[]]).catch("Neutral"),
  mood: z.enum(MOODS as [string, ...string[]]).catch("Optimistic"),
  text: z.string().max(400),
  likes: z.coerce.number().int().nonnegative().catch(0),
  reposts: z.coerce.number().int().nonnegative().catch(0),
  minutesAgo: z.coerce.number().int().min(1).max(1440).catch(30),
});
const Out = z.object({ posts: z.array(Post).min(1) });

export async function POST(req: Request) {
  const denied = await requireUser(req);
  if (denied) return denied;
  const body = await readJson<FanFeedRequest>(req);
  if (!body?.save || !body.topic || !body.context) return NextResponse.json({ error: "Pick an event for the fans to react to." }, { status: 400 });
  body.count = Math.min(Math.max(body.count ?? 10, 4), 16);
  body.moods = (body.moods ?? []).filter((m) => MOODS.includes(m));

  if (!aiEnabled()) return NextResponse.json({ posts: demoFanFeed(body), source: "demo" });
  try {
    const { posts } = await completeJSON(FAN_SYSTEM, fanPrompt(body), Out);
    return NextResponse.json({ posts: posts.sort((a, b) => a.minutesAgo - b.minutesAgo), source: "ai" });
  } catch (err) {
    return aiFallback(err, "fan feed", { posts: demoFanFeed(body) });
  }
}

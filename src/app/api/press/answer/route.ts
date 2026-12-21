import { NextResponse } from "next/server";
import { z } from "zod";
import { demoPressAnswer } from "@/lib/ai/demo-media";
import { PRESS_ANSWER_SYSTEM, STYLES, pressAnswerPrompt, type PressAnswerRequest } from "@/lib/ai/media";
import { aiEnabled, completeJSON } from "@/lib/ai/openai";
import { aiFailed, readJson, requireUser } from "@/lib/api";

const Out = z.object({ answer: z.string().min(5) });

export async function POST(req: Request) {
  const denied = await requireUser(req);
  if (denied) return denied;
  const body = await readJson<PressAnswerRequest>(req);
  if (!body?.save || !body.question || !STYLES.includes(body.style)) return NextResponse.json({ error: "Missing answer details." }, { status: 400 });
  body.note = body.note?.slice(0, 400);
  body.previous = (body.previous ?? []).slice(-6);

  if (!aiEnabled()) return NextResponse.json({ answer: demoPressAnswer(body), source: "demo" });
  try {
    const { answer } = await completeJSON(PRESS_ANSWER_SYSTEM, pressAnswerPrompt(body), Out);
    return NextResponse.json({ answer, source: "ai" });
  } catch (err) {
    return aiFailed(err, "answer");
  }
}

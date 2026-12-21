import { NextResponse } from "next/server";
import { z } from "zod";
import { demoPressQuestions } from "@/lib/ai/demo-media";
import { PRESS_QUESTIONS_SYSTEM, pressQuestionsPrompt, type PressQuestionsRequest } from "@/lib/ai/media";
import { aiEnabled, completeJSON } from "@/lib/ai/openai";
import { aiFailed, readJson, requireUser } from "@/lib/api";

const Out = z.object({ questions: z.array(z.object({ journalist: z.string(), outlet: z.string(), question: z.string().min(5) })).min(1) });

export async function POST(req: Request) {
  const denied = await requireUser(req);
  if (denied) return denied;
  const body = await readJson<PressQuestionsRequest>(req);
  if (!body?.save || !body.kind || !body.context) return NextResponse.json({ error: "Missing press conference details." }, { status: 400 });

  if (!aiEnabled()) return NextResponse.json({ questions: demoPressQuestions(body), source: "demo" });
  try {
    const { questions } = await completeJSON(PRESS_QUESTIONS_SYSTEM, pressQuestionsPrompt(body), Out);
    return NextResponse.json({ questions: questions.slice(0, 5), source: "ai" });
  } catch (err) {
    return aiFailed(err, "questions");
  }
}

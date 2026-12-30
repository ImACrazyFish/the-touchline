import { NextResponse } from "next/server";
import { connection } from "next/server";
import { z } from "zod";
import { aiProblem, aiProvider, completeJSON, configuredModel } from "@/lib/ai/openai";
import { mayUseAI } from "@/lib/api";
import { supabaseServerConfigured } from "@/lib/supabase/server";

export const maxDuration = 60;

/** Which services are on. With ?check=1, also makes one tiny AI call to prove the key works. */
export async function GET(req: Request) {
  await connection(); // read env at request time, not at build time
  const provider = aiProvider();
  const base = { ai: provider !== null, provider, model: provider ? configuredModel() : null, database: supabaseServerConfigured() };
  if (!new URL(req.url).searchParams.has("check") || !provider) return NextResponse.json(base);
  if (!(await mayUseAI(req))) return NextResponse.json({ ...base, check: { ok: false, message: "This browser isn't linked to your clubs, so it uses the built-in writer." } });
  try {
    await completeJSON("Reply with JSON only.", 'Return {"ok": true}.', z.object({ ok: z.boolean() }));
    return NextResponse.json({ ...base, check: { ok: true } });
  } catch (err) {
    console.error("[ai] connection check failed", err);
    return NextResponse.json({ ...base, check: { ok: false, ...aiProblem(err) } });
  }
}

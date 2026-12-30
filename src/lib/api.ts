import "server-only";
import { NextResponse } from "next/server";
import { aiEnabled, aiProblem, type AiProblem } from "./ai/openai";
import { supabaseServerConfigured, userFromRequest } from "./supabase/server";

/**
 * May this request use the AI? With a database, only a browser linked to someone's clubs may spend the
 * AI allowance. The address is public, so everyone else gets the built-in writer.
 */
export async function mayUseAI(req: Request): Promise<boolean> {
  return aiEnabled() && (!supabaseServerConfigured() || (await userFromRequest(req)) !== null);
}

/** The answer when mayUseAI() says no. A linked browser should never get here, so it is told why. */
export function withoutAI<T extends object>(fallback: T) {
  const warning: AiProblem = { code: "not_linked", theirs: true, message: "The server couldn't confirm that this browser is linked to your clubs. Reload the page and try again." };
  return NextResponse.json({ ...fallback, source: "demo", ...(aiEnabled() ? { warning } : {}) });
}

/**
 * The AI failed: answer with what the built-in writer made instead, so nothing goes missing,
 * plus a warning the app shows once. The reason is logged for the Vercel function logs.
 */
export function aiFallback<T extends object>(err: unknown, what: string, fallback: T) {
  const problem = aiProblem(err);
  console.error(`[ai] ${what} failed (${problem.code}), used the built-in writer`, err);
  return NextResponse.json({ ...fallback, source: "demo", warning: problem });
}

export async function readJson<T>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}

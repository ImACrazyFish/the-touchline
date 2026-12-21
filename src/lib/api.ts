import "server-only";
import { NextResponse } from "next/server";
import { aiProblem } from "./ai/openai";
import { supabaseServerConfigured, userFromRequest } from "./supabase/server";

/** When accounts are on, only signed-in users may spend AI credit. Returns an error response or null. */
export async function requireUser(req: Request): Promise<NextResponse | null> {
  if (!supabaseServerConfigured()) return null;
  const userId = await userFromRequest(req);
  return userId ? null : NextResponse.json({ error: "Please sign in first." }, { status: 401 });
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

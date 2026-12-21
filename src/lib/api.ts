import "server-only";
import { NextResponse } from "next/server";
import { supabaseServerConfigured, userFromRequest } from "./supabase/server";

/** When accounts are on, only signed-in users may spend AI credit. Returns an error response or null. */
export async function requireUser(req: Request): Promise<NextResponse | null> {
  if (!supabaseServerConfigured()) return null;
  const userId = await userFromRequest(req);
  return userId ? null : NextResponse.json({ error: "Please sign in first." }, { status: 401 });
}

export function aiFailed(err: unknown, what: string) {
  console.error(`[ai] ${what} failed`, err);
  return NextResponse.json({ error: `The newsroom couldn't produce the ${what} right now. Please try again in a moment.` }, { status: 502 });
}

export async function readJson<T>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}

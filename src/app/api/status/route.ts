import { NextResponse } from "next/server";
import { connection } from "next/server";
import { aiEnabled } from "@/lib/ai/openai";
import { supabaseServerConfigured } from "@/lib/supabase/server";

export async function GET() {
  await connection(); // read env at request time, not at build time
  return NextResponse.json({ ai: aiEnabled(), database: supabaseServerConfigured() });
}

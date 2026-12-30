import { NextResponse } from "next/server";
import { z } from "zod";
import { aiEnabled, completeJSON } from "@/lib/ai/openai";
import { aiFallback, readJson, requireUser } from "@/lib/api";
import { PAPER_NAME, type PaperRequest } from "@/lib/newspaper/edition";
import { DERBY_SYSTEM, FRONT_SYSTEM, paperPrompt, writeDemoDerby, writeDemoFront } from "@/lib/newspaper/writer";

// AI calls can take a while; the default limit on some Vercel plans is 10 seconds.
export const maxDuration = 60;

const Piece = z.object({
  headline: z.string().min(5),
  subheadline: z.string().default(""),
  body: z.string().min(200),
  journalist: z.string().default("Staff Reporter"),
  tags: z.array(z.string()).default([]),
});
const Front = z.object({ lead: Piece, lines: z.record(z.string(), z.string()).catch({}) });

export async function POST(req: Request) {
  const denied = await requireUser(req);
  if (denied) return denied;
  const body = await readJson<PaperRequest>(req);
  if (!body?.edition?.lead || !Array.isArray(body.facts) || (body.kind === "derby" && !body.derby?.match)) {
    return NextResponse.json({ error: "There is nothing to print yet." }, { status: 400 });
  }

  if (body.kind === "derby") {
    const fallback = { report: writeDemoDerby(body.edition, body.derby) };
    if (!aiEnabled()) return NextResponse.json({ ...fallback, source: "demo" });
    try {
      const report = await completeJSON(DERBY_SYSTEM, paperPrompt(body), Piece);
      return NextResponse.json({ report: { ...report, publication: PAPER_NAME, category: "Match Report" }, source: "ai" });
    } catch (err) {
      return aiFallback(err, "League newspaper report", fallback);
    }
  }

  const fallback = writeDemoFront(body.edition);
  if (!aiEnabled()) return NextResponse.json({ ...fallback, source: "demo" });
  try {
    const { lead, lines } = await completeJSON(FRONT_SYSTEM, paperPrompt(body), Front);
    return NextResponse.json({ lead: { ...lead, publication: PAPER_NAME, category: "Feature" }, lines: { ...fallback.lines, ...lines }, source: "ai" });
  } catch (err) {
    return aiFallback(err, "League newspaper", fallback);
  }
}

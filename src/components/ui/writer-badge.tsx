import { Sparkles, Type } from "lucide-react";
import { Badge } from "./panel";

/** Shows which writer made a story: the AI, or the built-in desk writer (the fallback). */
export function WriterBadge({ source }: { source: "ai" | "demo" }) {
  return source === "ai" ? (
    <span title="Written by the AI"><Badge tone="green"><Sparkles className="size-3" /> AI</Badge></span>
  ) : (
    <span title="Written by the built-in writer, because the AI wasn't available"><Badge><Type className="size-3" /> Desk</Badge></span>
  );
}

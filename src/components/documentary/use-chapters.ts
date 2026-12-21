"use client";
import { useMemo } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { chapterArticle, chapterPlans, type ChapterPlan } from "@/lib/documentary/chapters";
import type { Article } from "@/lib/types";

export interface ChapterEntry {
  plan: ChapterPlan;
  number: number; // 1-based, prologue included
  article?: Article;
}

/** Every chapter the save has reached, oldest first, with its written article if any. */
export function useChapters(): ChapterEntry[] {
  const { save, events, articles } = useTouchline();
  return useMemo(() => {
    if (!save) return [];
    return chapterPlans(save, events).map((plan, i) => ({ plan, number: i + 1, article: chapterArticle(events, articles, plan.key) }));
  }, [save, events, articles]);
}

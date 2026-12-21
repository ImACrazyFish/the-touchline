import "server-only";
import OpenAI, { APIConnectionTimeoutError } from "openai";
import { z } from "zod";
import type { ArticleDraft } from "../types";
import { SYSTEM_PROMPT, buildUserPrompt, type GenerateArticleRequest } from "./prompt";

const DraftSchema = z.object({
  headline: z.string().min(5),
  subheadline: z.string().default(""),
  body: z.string().min(50),
  journalist: z.string().default("Staff Reporter"),
  publication: z.string().default("The Touchline"),
  category: z
    .enum(["Breaking News", "Match Report", "Transfer News", "Analysis", "Feature", "Opinion", "Injury Update", "Club Statement"])
    .catch("Breaking News"),
  tags: z.array(z.string()).default([]),
});

// Two providers behind one call. Google Gemini when GEMINI_API_KEY is set (it has a free tier),
// otherwise OpenAI when OPENAI_API_KEY is set. Both speak the OpenAI chat-completions API, so the
// same client works for both; only the base URL, key and models differ.

/**
 * OpenAI's default. gpt-5-mini was shut down by OpenAI on 11 December 2026 (it now answers
 * 404 model_not_found); gpt-6.1-terra is its replacement.
 */
export const DEFAULT_MODEL = "gpt-6.1-terra";

/**
 * Gemini models to try, best fit for the free tier first. Flash-Lite allows about 15 requests a
 * minute and 500 a day for free; Flash only 5 a minute and 20 a day. A model that is retired or
 * has no free allowance is skipped automatically.
 */
export const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.8-flash", "gemini-flash-lite-latest"];
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/openai/";

export type ProviderName = "gemini" | "openai";

export function aiProvider(): ProviderName | null {
  if (process.env.GEMINI_API_KEY?.trim()) return "gemini";
  if (process.env.OPENAI_API_KEY?.trim()) return "openai";
  return null;
}

export function aiEnabled() {
  return aiProvider() !== null;
}

export function configuredModel() {
  return aiProvider() === "gemini"
    ? process.env.GEMINI_MODEL?.trim() || GEMINI_MODELS[0]
    : process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
}

function modelsToTry(): string[] {
  if (aiProvider() === "gemini") {
    const own = process.env.GEMINI_MODEL?.trim();
    const list = Array.from(new Set([...(own ? [own] : []), ...GEMINI_MODELS]));
    // The model that last worked goes first, so dead ones are not retried on every call.
    return workingModel && list.includes(workingModel) ? [workingModel, ...list.filter((m) => m !== workingModel)] : list;
  }
  const own = process.env.OPENAI_MODEL?.trim();
  return Array.from(new Set([...(own ? [own] : []), DEFAULT_MODEL]));
}
let workingModel: string | null = null;

function client() {
  return aiProvider() === "gemini"
    ? new OpenAI({ apiKey: process.env.GEMINI_API_KEY, baseURL: GEMINI_BASE, timeout: 50_000, maxRetries: 0 })
    : new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 50_000, maxRetries: 1 });
}

/** Reasoning models write faster with less thinking, and a news story doesn't need much. */
const reasons = (model: string) => /^(gpt-[5-9]|o\d|gemini-[3-9])/.test(model);

/** Why an AI call failed, in words the user can act on. `theirs` = fixable on the user's side. */
export interface AiProblem { code: string; message: string; theirs: boolean }

const text = (err: InstanceType<typeof OpenAI.APIError>) => `${err.code ?? ""} ${err.message} ${JSON.stringify(err.error ?? "")}`;
/** A 429 that never clears: the model has no allowance on the free tier. */
const noAllowance = (err: unknown) => err instanceof OpenAI.APIError && err.status === 429 && /limit"?:\s*0\b|limit: 0/.test(text(err));
const perDay = (err: unknown) => err instanceof OpenAI.APIError && err.status === 429 && /PerDay|per day|daily/i.test(text(err));
const gone = (err: unknown) => err instanceof OpenAI.APIError && (err.status === 404 || /model_not_found|is not found|not supported for generateContent/i.test(text(err)));

export function aiProblem(err: unknown): AiProblem {
  const gemini = aiProvider() === "gemini";
  const who = gemini ? "Gemini" : "OpenAI";
  const keyVar = gemini ? "GEMINI_API_KEY" : "OPENAI_API_KEY";
  const model = configuredModel();
  if (err instanceof OpenAI.APIConnectionError && !(err instanceof OpenAI.APIConnectionTimeoutError)) {
    return { code: "unreachable", theirs: false, message: `Couldn't reach ${who}. Try again in a moment.` };
  }
  if (err instanceof OpenAI.APIConnectionTimeoutError || (err instanceof Error && /timed? ?out/i.test(err.message))) {
    return { code: "timeout", theirs: false, message: `${who} took too long to answer.` };
  }
  if (err instanceof OpenAI.APIError) {
    const t = text(err);
    if (err.status === 401 || /API key not valid|valid API key|API_KEY_INVALID|invalid api key|Incorrect API key/i.test(t)) return { code: "bad_key", theirs: true, message: `${who} rejected the API key. Check ${keyVar} in your Vercel project settings, then redeploy.` };
    if (err.status === 429 && /insufficient_quota|billing/i.test(t)) return { code: "no_credit", theirs: true, message: gemini ? "Gemini says this project needs billing for that model. Remove GEMINI_MODEL in Vercel to use the free Flash-Lite model." : "Your OpenAI account has no credit left. Add credit under Billing at platform.openai.com, or switch to Gemini's free tier with GEMINI_API_KEY." };
    if (noAllowance(err)) return { code: "no_free_model", theirs: true, message: "None of the Gemini models tried has a free allowance on your key. Set GEMINI_MODEL in Vercel to a free model listed at aistudio.google.com/rate-limit." };
    if (perDay(err)) return { code: "daily_limit", theirs: true, message: `${who}'s free daily limit is used up. It resets at midnight Pacific time (9:00 in the Netherlands). Until then the built-in writer takes over.` };
    if (err.status === 429) return { code: "rate_limited", theirs: false, message: `${who} is rate-limiting this key right now. Try again in a minute.` };
    if (gone(err)) return { code: "model_not_found", theirs: true, message: `The model "${model}" isn't available to your ${who} key. Remove ${gemini ? "GEMINI_MODEL" : "OPENAI_MODEL"} in Vercel to use the default.` };
    if (err.status === 403) return { code: "no_access", theirs: true, message: `Your ${who} key isn't allowed to use "${model}". ${gemini ? "Check the key at aistudio.google.com." : "Check the project's model access at platform.openai.com."}` };
    if (err.status && err.status >= 500) return { code: "provider_down", theirs: false, message: `${who} had a problem on their side. Try again in a moment.` };
    return { code: `http_${err.status ?? "error"}`, theirs: false, message: `${who} returned an error (${err.status ?? "unknown"}): ${err.message}` };
  }
  if (err instanceof z.ZodError || err instanceof SyntaxError) return { code: "bad_output", theirs: false, message: "The AI's answer couldn't be read." };
  return { code: "unknown", theirs: false, message: err instanceof Error ? err.message : "Unknown error." };
}

type Params = OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming;

/** One request, dropping an optional parameter the model refuses (and trying once more). */
/** Routes may run for 60 seconds: every AI call has to finish inside this budget, or the fallback never runs. */
const BUDGET_MS = 52_000;

async function create(c: OpenAI, params: Params, deadline: number) {
  const opts = () => {
    const left = deadline - Date.now();
    if (left < 3_000) throw new APIConnectionTimeoutError();
    return { timeout: left, maxRetries: 0 };
  };
  try {
    return await c.chat.completions.create(params, opts());
  } catch (err) {
    if (!(err instanceof OpenAI.APIError) || err.status !== 400) throw err;
    const p = { ...params };
    if (/reasoning_effort|thinking/i.test(err.message) && "reasoning_effort" in p) delete p.reasoning_effort;
    else if (/response_format|json_object|response_mime/i.test(err.message) && "response_format" in p) delete p.response_format;
    else throw err;
    return c.chat.completions.create(p, opts());
  }
}

/** Seconds Gemini asks us to wait before retrying, when it says. */
function retryAfter(err: unknown): number | null {
  if (!(err instanceof OpenAI.APIError) || err.status !== 429) return null;
  const m = /retry(?:Delay| in)"?:?\s*"?(\d+(?:\.\d+)?)s/i.exec(text(err));
  return m ? Number(m[1]) : null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Ask the model for a JSON object and validate it against a schema. */
export async function completeJSON<T>(system: string, user: string, schema: z.ZodType<T>): Promise<T> {
  const c = client();
  const deadline = Date.now() + BUDGET_MS;
  const ask = (model: string) => create(c, {
    model,
    response_format: { type: "json_object" },
    ...(reasons(model) ? { reasoning_effort: "low" as const } : {}),
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  }, deadline);
  let lastErr: unknown = null;
  for (const model of modelsToTry()) {
    try {
      let completion;
      try {
        completion = await ask(model);
      } catch (err) {
        // A per-minute limit: wait as long as the provider asks (within the time limit), once.
        const wait = retryAfter(err);
        if (wait === null || wait > 20 || noAllowance(err) || perDay(err) || Date.now() + wait * 1000 > deadline - 10_000) throw err;
        await sleep(wait * 1000 + 250);
        completion = await ask(model);
      }
      workingModel = model;
      const raw = completion.choices[0]?.message?.content ?? "{}";
      const json = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1) || "{}";
      return schema.parse(JSON.parse(json));
    } catch (err) {
      lastErr = err;
      // Retired, or no free allowance on this model: try the next one. Anything else is final.
      if (gone(err) || noAllowance(err) || perDay(err)) {
        console.warn(`[ai] ${model} unavailable (${aiProblem(err).code}), trying the next model`);
        continue;
      }
      throw err;
    }
  }
  throw lastErr ?? new Error("No AI model available.");
}

export async function generateWithOpenAI(req: GenerateArticleRequest): Promise<ArticleDraft> {
  return completeJSON(SYSTEM_PROMPT, buildUserPrompt(req), DraftSchema);
}

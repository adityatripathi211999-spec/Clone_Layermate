// ─────────────────────────────────────────────────────────────────────────────
// Layermate / src/llm.ts
// LLM provider seam. The default is the offline LocalProvider (keyword parser
// from src/prompts.ts). Plug in ClaudeProvider or OpenAIProvider by setting an
// API key in Settings — the seam is the same shape regardless of provider.
//
// Network access is opt-in: providers throw if `figma.ui` blocks `fetch` or if
// the manifest hasn't allowed the relevant domain. The dispatcher gracefully
// falls back to LocalProvider on any provider failure.
// ─────────────────────────────────────────────────────────────────────────────

import { ArtifactKind, PromptMode } from "./models";
import { ParsedIntent, parseIntent } from "./prompts";

// ─── Public types ────────────────────────────────────────────────────────

export type LLMProviderId = "local" | "claude" | "openai";

export interface LLMConfig {
  providerId: LLMProviderId;
  apiKey?: string;
  model?: string;
  temperature?: number;
}

export interface LLMRequest {
  prompt: string;
  mode?: PromptMode;
  templateId?: string;
  contextSummary?: string;       // serialized DesignContext for grounding
  selectionSummary?: string;     // names + types of selected nodes
}

/**
 * What the dispatcher asks the LLM for: a structured plan it can hand to the
 * concrete generators. Keeps the rendering pipeline deterministic — the LLM
 * decides *what*, the local generators decide *how*.
 */
export interface LLMPlan {
  intent: ParsedIntent;
  // Structured "outline" tokens the renderer can consume. Optional; today the
  // generators only need `intent`. Keeping room for richer plans later.
  outline?: PlanOutline;
  notes?: string[];
  rationale?: string;
}

export interface PlanOutline {
  artifactKind: ArtifactKind;
  title?: string;
  sections?: Array<{ title: string; body: string; kind?: string }>;
  fields?: string[];           // form fields, persona traits, etc.
  variants?: string[];         // human-readable labels for variant set members
  states?: string[];
  screens?: Array<{ title: string; purpose: string }>;
  copy?: { headline?: string; subhead?: string; cta?: string };
}

export interface LLMProvider {
  readonly id: LLMProviderId;
  readonly label: string;
  isAvailable(cfg: LLMConfig): boolean;
  plan(req: LLMRequest, cfg: LLMConfig): Promise<LLMPlan>;
}

// ─── LocalProvider (default, offline) ────────────────────────────────────

export const LocalProvider: LLMProvider = {
  id: "local",
  label: "Local (offline keyword parser)",

  isAvailable(_cfg: LLMConfig): boolean {
    return true;
  },

  async plan(req: LLMRequest, _cfg: LLMConfig): Promise<LLMPlan> {
    const intent = parseIntent(req.prompt);
    return {
      intent,
      outline: outlineFromIntent(intent, req),
      notes: [],
      rationale: "Local intent parser — no network call.",
    };
  },
};

// ─── ClaudeProvider (opt-in, requires manifest network access + API key) ──

export const ClaudeProvider: LLMProvider = {
  id: "claude",
  label: "Anthropic Claude",

  isAvailable(cfg: LLMConfig): boolean {
    return !!cfg.apiKey && cfg.providerId === "claude";
  },

  async plan(req: LLMRequest, cfg: LLMConfig): Promise<LLMPlan> {
    if (!cfg.apiKey) throw new Error("Claude API key not set.");
    const sys = systemPrompt();
    const user = userPrompt(req);
    const body = {
      model: cfg.model || "claude-sonnet-4-5",
      max_tokens: 1024,
      temperature: cfg.temperature ?? 0.4,
      system: sys,
      messages: [{ role: "user", content: user }],
    };
    const res = await safeFetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": cfg.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(body),
    });
    const text = extractClaudeText(res);
    return parsePlanResponse(text, req);
  },
};

// ─── OpenAIProvider (opt-in) ─────────────────────────────────────────────

export const OpenAIProvider: LLMProvider = {
  id: "openai",
  label: "OpenAI GPT",

  isAvailable(cfg: LLMConfig): boolean {
    return !!cfg.apiKey && cfg.providerId === "openai";
  },

  async plan(req: LLMRequest, cfg: LLMConfig): Promise<LLMPlan> {
    if (!cfg.apiKey) throw new Error("OpenAI API key not set.");
    const body = {
      model: cfg.model || "gpt-4o-mini",
      temperature: cfg.temperature ?? 0.4,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt() },
        { role: "user", content: userPrompt(req) },
      ],
    };
    const res = await safeFetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "authorization": `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify(body),
    });
    const text = extractOpenAIText(res);
    return parsePlanResponse(text, req);
  },
};

// ─── Registry + factory ──────────────────────────────────────────────────

const REGISTRY: Record<LLMProviderId, LLMProvider> = {
  local: LocalProvider,
  claude: ClaudeProvider,
  openai: OpenAIProvider,
};

export function getProvider(cfg: LLMConfig): LLMProvider {
  const p = REGISTRY[cfg.providerId];
  if (!p || !p.isAvailable(cfg)) return LocalProvider;
  return p;
}

/**
 * Make a plan with automatic fallback: try the configured provider, fall back
 * to LocalProvider on any failure. Returns the plan + which provider produced
 * it so the caller can surface telemetry to the user.
 */
export async function makePlan(req: LLMRequest, cfg: LLMConfig): Promise<{ plan: LLMPlan; usedProviderId: LLMProviderId; fellBack: boolean; error?: string }> {
  const primary = getProvider(cfg);
  if (primary.id === "local") {
    return { plan: await LocalProvider.plan(req, cfg), usedProviderId: "local", fellBack: false };
  }
  try {
    const plan = await primary.plan(req, cfg);
    return { plan, usedProviderId: primary.id, fellBack: false };
  } catch (e) {
    const plan = await LocalProvider.plan(req, cfg);
    return { plan, usedProviderId: "local", fellBack: true, error: errMsg(e) };
  }
}

// ─── Prompt helpers ──────────────────────────────────────────────────────

function systemPrompt(): string {
  return [
    "You are Layermate, an AI design partner that produces structured plans for a Figma plugin.",
    "Reply with strict JSON only, no prose, no markdown fences.",
    "Schema: {\"artifactKind\": one of [\"screen\",\"component\",\"variant-set\",\"flow\",\"persona\",\"journey-map\",\"kpi-tree\",\"insight-board\",\"prd-mockups\",\"state-set\",\"free-form\"], \"title\": string, \"sections\": [{\"title\":string,\"body\":string,\"kind\":string?}], \"variants\": [string]?, \"states\": [string]?, \"screens\": [{\"title\":string,\"purpose\":string}]?, \"copy\": {\"headline\":string,\"subhead\":string,\"cta\":string}?, \"notes\": [string]? }",
    "Keep titles short (≤6 words). Bodies should be production copy, not lorem ipsum. Match the user's domain (e-commerce, SaaS, fintech, etc.).",
  ].join("\n");
}

function userPrompt(req: LLMRequest): string {
  const lines: string[] = [];
  lines.push("Prompt: " + req.prompt);
  if (req.mode) lines.push("Mode: " + req.mode);
  if (req.templateId) lines.push("Template: " + req.templateId);
  if (req.contextSummary) lines.push("Design context: " + req.contextSummary);
  if (req.selectionSummary) lines.push("Selection: " + req.selectionSummary);
  lines.push("Return strict JSON matching the schema.");
  return lines.join("\n");
}

function parsePlanResponse(text: string, req: LLMRequest): LLMPlan {
  const intent = parseIntent(req.prompt); // base intent from local parser
  let outline: PlanOutline | undefined;
  const notes: string[] = [];
  try {
    const cleaned = stripFences(text).trim();
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === "object") {
      outline = sanitizeOutline(parsed);
      if (outline.artifactKind) intent.artifactKind = outline.artifactKind;
      if (Array.isArray(parsed.notes)) notes.push(...parsed.notes.map(String));
      if (Array.isArray(outline.variants) && outline.variants.length && !intent.variantCount) {
        intent.variantCount = outline.variants.length;
      }
      if (Array.isArray(outline.states) && outline.states.length && !intent.states) {
        intent.states = outline.states;
      }
      if (Array.isArray(outline.screens) && outline.screens.length && !intent.flowScreens) {
        intent.flowScreens = outline.screens.length;
      }
    }
  } catch {
    notes.push("LLM response was not valid JSON; fell back to local intent.");
  }
  return { intent, outline, notes };
}

function sanitizeOutline(raw: any): PlanOutline {
  const out: PlanOutline = { artifactKind: raw.artifactKind ?? "screen" };
  if (typeof raw.title === "string") out.title = raw.title;
  if (Array.isArray(raw.sections)) out.sections = raw.sections.filter(Boolean).map((s: any) => ({
    title: String(s.title ?? "").slice(0, 80),
    body:  String(s.body ?? "").slice(0, 400),
    kind:  s.kind ? String(s.kind).slice(0, 24) : undefined,
  }));
  if (Array.isArray(raw.variants)) out.variants = raw.variants.map((s: any) => String(s).slice(0, 60));
  if (Array.isArray(raw.states))   out.states   = raw.states.map((s: any) => String(s).slice(0, 24));
  if (Array.isArray(raw.fields))   out.fields   = raw.fields.map((s: any) => String(s).slice(0, 60));
  if (Array.isArray(raw.screens))  out.screens  = raw.screens.map((s: any) => ({
    title:   String(s.title ?? "").slice(0, 60),
    purpose: String(s.purpose ?? "").slice(0, 200),
  }));
  if (raw.copy && typeof raw.copy === "object") {
    out.copy = {
      headline: raw.copy.headline ? String(raw.copy.headline).slice(0, 120) : undefined,
      subhead:  raw.copy.subhead  ? String(raw.copy.subhead ).slice(0, 240) : undefined,
      cta:      raw.copy.cta      ? String(raw.copy.cta     ).slice(0, 40)  : undefined,
    };
  }
  return out;
}

function outlineFromIntent(intent: ParsedIntent, req: LLMRequest): PlanOutline {
  // Local heuristic outline so non-LLM runs still benefit from sectioning.
  const out: PlanOutline = { artifactKind: intent.artifactKind, title: intent.descriptor };
  if (intent.artifactKind === "screen") {
    out.sections = [
      { title: "Hero",      body: intent.descriptor },
      { title: "Why it matters", body: "Three short pillars that scan well." },
      { title: "Trust",     body: "Logos, quotes, or numbers to anchor credibility." },
      { title: "CTA",       body: "Primary action, secondary action." },
    ];
    out.copy = { headline: capitalize(intent.descriptor), subhead: "Start in seconds. Built for design teams.", cta: "Get started" };
  }
  if (intent.artifactKind === "flow" && intent.flowScreens) {
    out.screens = Array.from({ length: intent.flowScreens }, (_, i) => ({ title: `Step ${i + 1}`, purpose: intent.descriptor }));
  }
  if (intent.artifactKind === "variant-set" && intent.variantCount) {
    out.variants = Array.from({ length: intent.variantCount }, (_, i) => `v${i + 1}`);
  }
  if (intent.artifactKind === "state-set") {
    out.states = intent.states ?? ["default", "hover", "active", "focus", "error", "loading", "disabled", "empty"];
  }
  return out;
}

// ─── HTTP ────────────────────────────────────────────────────────────────

async function safeFetch(url: string, init: RequestInit): Promise<unknown> {
  // The plugin sandbox runs in a worker-like environment without a global
  // `fetch`. The UI iframe does. The dispatcher could route through the UI,
  // but to keep this file self-contained we rely on the sandbox having
  // `fetch` (modern Figma builds) and fail gracefully otherwise.
  if (typeof (globalThis as any).fetch !== "function") {
    throw new Error("fetch is not available in the plugin sandbox. Route LLM calls through the UI iframe or upgrade Figma.");
  }
  const res = await (globalThis as any).fetch(url, init);
  if (!res.ok) {
    const t = await safeText(res);
    throw new Error(`HTTP ${res.status}: ${t.slice(0, 240)}`);
  }
  return res.json();
}

async function safeText(res: Response): Promise<string> {
  try { return await res.text(); } catch { return ""; }
}

function extractClaudeText(res: any): string {
  // Anthropic shape: { content: [{ type:"text", text:"..." }, ...] }
  if (!res) return "";
  const blocks = res.content;
  if (!Array.isArray(blocks)) return "";
  return blocks.filter((b: any) => b?.type === "text").map((b: any) => String(b?.text ?? "")).join("");
}

function extractOpenAIText(res: any): string {
  if (!res || !Array.isArray(res.choices) || !res.choices[0]) return "";
  return String(res.choices[0]?.message?.content ?? "");
}

function stripFences(s: string): string {
  return s.replace(/^```(?:json)?\s*/i, "").replace(/```$/i, "");
}

function capitalize(s: string): string { return s.charAt(0).toUpperCase() + s.slice(1); }
function errMsg(e: unknown): string { return e instanceof Error ? e.message : String(e); }

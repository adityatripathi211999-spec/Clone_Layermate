// ─────────────────────────────────────────────────────────────────────────────
// Layermate / src/prompts.ts
// Local prompt parsing + intent detection. Layermate ships without a network
// dependency in the MVP, so we resolve intent from prompt text using keyword
// patterns and heuristics. The intent is then dispatched to a generator.
// ─────────────────────────────────────────────────────────────────────────────

import { ArtifactKind, PromptMode } from "./models";

export interface ParsedIntent {
  mode: PromptMode;
  artifactKind: ArtifactKind;
  variantCount?: number;
  flowScreens?: number;
  states?: string[];
  descriptor: string;          // cleaned-up subject (e.g. "pricing card")
  platform?: "mobile" | "desktop";
  stylePremium?: boolean;
  styleMinimal?: boolean;
  raw: string;
}

const VARIANT_RE = /\b(\d+)\s+(?:variants?|versions?|options?|alternatives?)\b/i;
const FLOW_RE    = /\b(?:flow|sequence|onboarding|user journey|funnel)\b/i;
const PERSONA_RE = /\bpersonas?\b/i;
const JOURNEY_RE = /\bjourney\s*map|customer\s*journey/i;
const KPI_RE     = /\bkpi|kgi|north\s*star|nsm|metric\s*tree/i;
const PRD_RE     = /\bprd|spec|requirements?\b/i;
const STATES_RE  = /\b(all\s+states|interaction\s+states|hover|focus|loading|empty|error|disabled)\b/i;
const NOTES_RE   = /\b(workshop|interview)\s*notes|transcripts?|insights?\b/i;

const STATE_KEYWORDS = ["default", "hover", "active", "focus", "error", "loading", "disabled", "empty"];

const MODIFY_VERBS = ["make", "increase", "decrease", "change", "update", "shrink", "enlarge", "tighten", "loosen", "soften", "harden", "align", "match", "rename", "rewrite", "tone", "remove", "delete", "swap", "replace"];

export function parseIntent(text: string): ParsedIntent {
  const raw = text.trim();
  const lower = raw.toLowerCase();

  // Variant count detection
  let variantCount: number | undefined;
  const m = raw.match(VARIANT_RE);
  if (m) variantCount = clamp(parseInt(m[1], 10), 1, 96);

  // Flow detection
  const flowMatch = raw.match(/\b(\d+)\s*screens?\b/i);
  const flowScreens = flowMatch ? clamp(parseInt(flowMatch[1], 10), 1, 24) : (FLOW_RE.test(lower) ? 5 : undefined);

  // Platform
  const platform: "mobile" | "desktop" | undefined =
    /\bmobile|ios|android|phone|app\b/i.test(lower) ? "mobile" :
    /\bdesktop|web|dashboard|landing|browser\b/i.test(lower) ? "desktop" :
    undefined;

  // States
  let states: string[] | undefined;
  if (STATES_RE.test(lower)) {
    const found = STATE_KEYWORDS.filter((k) => lower.includes(k));
    states = found.length ? Array.from(new Set(["default", ...found])) : ["default", "hover", "active", "focus", "error", "loading", "disabled", "empty"];
  }

  // Mode
  let mode: PromptMode = "create";
  if (PERSONA_RE.test(lower) || JOURNEY_RE.test(lower) || KPI_RE.test(lower) || NOTES_RE.test(lower)) mode = "structure";
  else if (PRD_RE.test(lower)) mode = "convert";
  else if (states) mode = "extend";
  else if (variantCount) mode = "extend";
  else if (MODIFY_VERBS.some((v) => lower.startsWith(v + " ") || lower.includes(` ${v} `))) mode = "modify";
  else if (/\banalyz|inspect|audit|critique|review\b/i.test(lower)) mode = "analyze";

  // Artifact kind
  let artifactKind: ArtifactKind = "screen";
  if (PERSONA_RE.test(lower)) artifactKind = "persona";
  else if (JOURNEY_RE.test(lower)) artifactKind = "journey-map";
  else if (KPI_RE.test(lower)) artifactKind = "kpi-tree";
  else if (NOTES_RE.test(lower)) artifactKind = "insight-board";
  else if (PRD_RE.test(lower)) artifactKind = "prd-mockups";
  else if (states) artifactKind = "state-set";
  else if (variantCount) artifactKind = "variant-set";
  else if (flowScreens || FLOW_RE.test(lower)) artifactKind = "flow";
  else if (/\bcomponent|button|card|input|chip|badge|tag|tab|toolbar|nav|modal|dialog|drawer|toast|menu\b/i.test(lower)) artifactKind = "component";
  else if (/\bscreen|page|layout|view|hero|section\b/i.test(lower)) artifactKind = "screen";
  else if (mode === "modify") artifactKind = "free-form";

  // Style hints
  const stylePremium = /\bpremium|luxury|elegant|sophisticated|refined\b/i.test(lower);
  const styleMinimal = /\bminimal|clean|simple|sparse|lean\b/i.test(lower);

  // Descriptor — strip count tokens
  const descriptor = raw
    .replace(VARIANT_RE, "")
    .replace(/\b\d+\s*screens?\b/i, "")
    .replace(/^\s*(create|make|build|design|generate|produce|draft)\s+/i, "")
    .trim() || "design";

  return { mode, artifactKind, variantCount, flowScreens, states, descriptor, platform, stylePremium, styleMinimal, raw };
}

export function summarizeIntent(intent: ParsedIntent): string {
  const bits: string[] = [];
  bits.push(intent.mode.toUpperCase());
  bits.push(intent.artifactKind);
  if (intent.variantCount) bits.push(`x${intent.variantCount}`);
  if (intent.flowScreens) bits.push(`${intent.flowScreens} screens`);
  if (intent.platform) bits.push(intent.platform);
  return bits.join(" · ");
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, isFinite(n) ? n : lo));
}

// Reusable prompt chips shown in the empty chat state.
export const PROMPT_CHIPS: { label: string; prompt: string }[] = [
  { label: "Pricing page",       prompt: "Create a 3-tier pricing page with monthly toggle and a recommended plan." },
  { label: "Mobile onboarding",  prompt: "Create a mobile onboarding flow with 5 screens for a habit tracker." },
  { label: "Dashboard",          prompt: "Create a desktop analytics dashboard with KPI cards, a chart, and a recent activity feed." },
  { label: "Button states",      prompt: "Create all interaction states for a primary button." },
  { label: "Card variants",      prompt: "Create 6 product card variants for an e-commerce app." },
  { label: "Persona",            prompt: "Create a persona for a busy parent who plans family trips." },
  { label: "Journey map",        prompt: "Create a customer journey map for booking a hotel on mobile." },
  { label: "KPI tree",           prompt: "Create a KPI tree for a B2B SaaS with NSM = weekly active workspaces." },
  { label: "Make it premium",    prompt: "Make the selection feel more premium." },
  { label: "Match style",        prompt: "Generate a settings screen that matches the selected design style." },
];

// ─────────────────────────────────────────────────────────────────────────────
// Layermate / src/generation.ts
// Top-level dispatcher. Translates a user prompt + design context into one or
// more concrete artifact-builder calls, then places the results, names them,
// and returns ArtifactRef descriptors.
// ─────────────────────────────────────────────────────────────────────────────

import {
  ArtifactKind, ArtifactRef, ChatMessage, DesignContext, PromptMode,
} from "./models";
import { ParsedIntent, parseIntent, summarizeIntent } from "./prompts";
import { TemplateDefinition, templateById } from "./templates";
import {
  buildDashboard, buildFlow, buildInsightBoard, buildJourneyMap, buildKpiTree,
  buildPersona, buildPrdMockups, buildScreen, buildTokenSheet,
  makeFrame, pickPalette,
} from "./artifacts";
import { generateStateSet } from "./states";
import { generateVariants } from "./variants";
import { applyNamingStyle } from "./naming";
import { bbox } from "./traversal";
import { applyNaturalLanguageEdit } from "./edits";
import { analyzeNodes, defaultLightContext } from "./analysis";
import { clampFlowScreens, clampVariantCount, PlanDefinition } from "./plans";
import { LLMConfig, LLMPlan, LLMProviderId, makePlan } from "./llm";

export interface GenerateInput {
  prompt: string;
  mode?: PromptMode;
  templateId?: string;
  selection: SceneNode[];
  ctx: DesignContext;
  plan: PlanDefinition;
  defaultPlatform: "mobile" | "desktop";
  styleMatch: boolean;
  rawPayload?: string; // PRD / notes when applicable
  llm?: LLMConfig;     // optional LLM config; falls back to local parser if absent
}

export interface GenerateOutput {
  intent: ParsedIntent;
  template?: TemplateDefinition;
  artifacts: ArtifactRef[];
  summary: string;
  status: ChatMessage["status"];
  notes: string[];
  /** Which provider produced the plan ("local" when offline / on fallback). */
  llmProviderUsed?: LLMProviderId;
  /** True if the configured remote provider failed and we fell back to local. */
  llmFellBack?: boolean;
}

export async function generate(input: GenerateInput): Promise<GenerateOutput> {
  const notes: string[] = [];
  const tpl = input.templateId ? templateById(input.templateId) : undefined;
  const promptText = tpl ? `${tpl.prompt}${input.prompt && input.prompt !== tpl.prompt ? "\n" + input.prompt : ""}` : input.prompt;

  // ─── Plan via LLM (with safe local fallback) ────────────────────────────
  const llmCfg: LLMConfig = input.llm ?? { providerId: "local" };
  const planResult = await makePlan({
    prompt: promptText,
    mode: input.mode,
    templateId: input.templateId,
    contextSummary: summarizeContextForLLM(input.ctx),
    selectionSummary: summarizeSelectionForLLM(input.selection),
  }, llmCfg);
  const llmPlan: LLMPlan = planResult.plan;
  const intent: ParsedIntent = llmPlan.intent;

  if (planResult.fellBack && planResult.error) {
    notes.push(`AI provider unavailable, used offline fallback (${planResult.error}).`);
  }
  if (Array.isArray(llmPlan.notes) && llmPlan.notes.length) {
    notes.push(...llmPlan.notes);
  }

  if (tpl) {
    if (!intent.variantCount && tpl.variantCount) intent.variantCount = tpl.variantCount;
    intent.artifactKind = tpl.artifactKind;
  }
  if (!intent.platform) intent.platform = input.defaultPlatform;

  const selection = input.selection;
  const ctxBase = input.styleMatch && selection.length ? input.ctx : (input.styleMatch ? input.ctx : defaultLightContext());

  // For "modify" mode we don't create a new artifact — we apply NL edits.
  if (intent.mode === "modify" && selection.length) {
    const res = await applyNaturalLanguageEdit(promptText, selection);
    return {
      intent,
      template: tpl,
      artifacts: [],
      summary: res.message,
      status: res.ok ? "ok" : "warn",
      notes: res.ok ? [] : [res.message],
    };
  }

  // For "analyze" we describe the selection without mutating.
  if (intent.mode === "analyze") {
    const summary = describeContext(ctxBase, selection);
    return { intent, template: tpl, artifacts: [], summary, status: "ok", notes: [] };
  }

  // Otherwise produce concrete artifacts.
  const artifacts: ArtifactRef[] = [];
  const created: SceneNode[] = [];
  const place = await ensurePlacementOrigin(selection);

  switch (intent.artifactKind) {
    case "persona": {
      const node = await buildPersona(intent.descriptor, ctxBase);
      created.push(node);
      break;
    }
    case "journey-map": {
      created.push(await buildJourneyMap(intent.descriptor, ctxBase));
      break;
    }
    case "kpi-tree": {
      created.push(await buildKpiTree(intent.descriptor, ctxBase));
      break;
    }
    case "insight-board": {
      created.push(await buildInsightBoard(input.rawPayload ?? input.prompt, ctxBase));
      break;
    }
    case "prd-mockups": {
      created.push(await buildPrdMockups(input.rawPayload ?? input.prompt, ctxBase, intent.platform ?? "desktop"));
      break;
    }
    case "flow": {
      const screens = clampFlowScreens(input.plan, intent.flowScreens ?? 5);
      created.push(await buildFlow(intent.descriptor, ctxBase, intent.platform ?? "desktop", screens));
      if (intent.flowScreens && screens !== intent.flowScreens) notes.push(`Capped at ${screens} screens for your plan.`);
      break;
    }
    case "variant-set": {
      const count = clampVariantCount(input.plan, intent.variantCount ?? llmPlan.outline?.variants?.length ?? 6);
      const labels = llmPlan.outline?.variants?.slice(0, count);
      created.push(await generateVariants({
        ctx: ctxBase, count,
        descriptor: intent.descriptor,
        seed: selection[0],
        valueLabels: labels && labels.length === count ? labels : undefined,
      }));
      if (intent.variantCount && count !== intent.variantCount) notes.push(`Capped at ${count} variants for your plan.`);
      break;
    }
    case "state-set": {
      const stateList = (intent.states && intent.states.length)
        ? intent.states
        : (llmPlan.outline?.states && llmPlan.outline.states.length ? llmPlan.outline.states : []);
      created.push(await generateStateSet({
        ctx: ctxBase,
        states: stateList,
        seedDescriptor: intent.descriptor,
        seed: selection[0],
      }));
      break;
    }
    case "screen": {
      // Special-cased: dashboard
      if (/dashboard|analytics/i.test(intent.descriptor)) {
        created.push(await buildDashboard(ctxBase));
      } else if (/style\s+token|tokens|palette/i.test(intent.descriptor)) {
        created.push(await buildTokenSheet(ctxBase));
      } else {
        created.push(await buildScreen({
          title: titleFromDescriptor(intent.descriptor),
          descriptor: intent.descriptor,
          ctx: ctxBase,
          platform: intent.platform ?? "desktop",
        }));
      }
      break;
    }
    case "component": {
      // Component-shaped output: render into a wrapper frame for tidy layout.
      const wrap = makeFrame({
        name: applyNamingStyle("Components: " + intent.descriptor, ctxBase.namingStyle),
        layout: "VERTICAL", padding: 24, gap: 16,
        primarySizing: "AUTO", counterSizing: "AUTO",
        fill: pickPalette(ctxBase).bg,
      });
      // Heuristic: if user mentioned "kpi", emit KPI row; else emit a small variant strip.
      const variants = await generateVariants({ ctx: ctxBase, count: 4, descriptor: intent.descriptor });
      wrap.appendChild(variants);
      created.push(wrap);
      break;
    }
    case "free-form":
    default: {
      // Fallback: generate a screen that documents what was asked.
      created.push(await buildScreen({
        title: titleFromDescriptor(intent.descriptor),
        descriptor: intent.descriptor,
        ctx: ctxBase,
        platform: intent.platform ?? "desktop",
      }));
      break;
    }
  }

  // Place created nodes on the page near origin.
  let cursorX = place.x, cursorY = place.y;
  for (const node of created) {
    figma.currentPage.appendChild(node);
    node.x = cursorX;
    node.y = cursorY;
    cursorX += (node as any).width + 48;
    artifacts.push({
      nodeId: node.id, name: node.name,
      kind: intent.artifactKind, pageId: figma.currentPage.id,
      createdAt: Date.now(),
    });
    // tag with relaunch button
    try { (node as any).setRelaunchData({ "from-selection": "Refine with Layermate" }); } catch { /* ignore */ }
  }

  // Frame viewport to the new artifacts
  if (created.length) {
    figma.currentPage.selection = created;
    figma.viewport.scrollAndZoomIntoView(created);
  }

  const provider = planResult.usedProviderId;
  const providerNote = provider !== "local" ? ` (planned via ${provider})` : "";
  const summary = `${summarizeIntent(intent)} → ${created.length} artifact${created.length === 1 ? "" : "s"}${providerNote}.`;
  return {
    intent, template: tpl, artifacts, summary, status: "ok", notes,
    llmProviderUsed: provider,
    llmFellBack: planResult.fellBack,
  };
}

// ─── helpers ──────────────────────────────────────────────────────────────

async function ensurePlacementOrigin(selection: SceneNode[]): Promise<{ x: number; y: number }> {
  if (selection.length) {
    const b = bbox(selection);
    return { x: b.x + b.w + 80, y: b.y };
  }
  // Place near current viewport center
  const c = figma.viewport.center;
  return { x: Math.round(c.x), y: Math.round(c.y) };
}

function titleFromDescriptor(descriptor: string): string {
  const cleaned = descriptor.trim().replace(/[\.\!\?]+$/, "");
  // Title-case the first 6 words
  return cleaned.split(/\s+/).slice(0, 6)
    .map((w, i) => i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w)
    .join(" ");
}

function describeContext(ctx: DesignContext, selection: SceneNode[]): string {
  const items: string[] = [];
  items.push(selection.length ? `Analyzed ${selection.length} selected layer${selection.length === 1 ? "" : "s"}.` : "Analyzed the current page.");
  items.push(`Naming style: ${ctx.namingStyle}.`);
  items.push(`Density: ${ctx.density}.`);
  if (ctx.palette[0]) {
    const dom = ctx.palette.slice(0, 4).map((c) => c.hex).join(", ");
    items.push(`Top colors: ${dom}.`);
  }
  if (ctx.typography[0]) {
    const t = ctx.typography[0];
    items.push(`Display type: ${t.family} ${t.weight} ${Math.round(t.size)}.`);
  }
  if (ctx.spacing.length) items.push(`Spacing scale: ${ctx.spacing.slice(0, 6).join(" / ")}.`);
  if (ctx.cornerRadius.length) items.push(`Radius scale: ${ctx.cornerRadius.slice(0, 4).join(" / ")}.`);
  return items.join(" ");
}

// Helper that the sandbox uses to derive context from current selection.
export function deriveContext(selection: ReadonlyArray<SceneNode>, fallback: DesignContext): DesignContext {
  if (!selection.length) return fallback;
  return analyzeNodes(selection);
}

// Compact, tokens-friendly summary the LLM can ground on. Keep this terse —
// most of these calls are billed per token, and the renderer only needs the
// LLM to pick a kind / outline, not to repeat the design system back.
function summarizeContextForLLM(ctx: DesignContext): string {
  const palette = ctx.palette.slice(0, 5).map((c) => `${c.role ?? "?"}:${c.hex}`).join(",");
  const display = ctx.typography.find((t) => t.role === "display");
  const body = ctx.typography.find((t) => t.role === "body");
  const type = [display, body].filter(Boolean).map((t) => `${t!.family} ${t!.weight} ${Math.round(t!.size)}`).join(" / ");
  return [
    `palette=${palette}`,
    `type=${type || "?"}`,
    `spacing=${ctx.spacing.slice(0, 6).join("/")}`,
    `radius=${ctx.cornerRadius.slice(0, 4).join("/")}`,
    `density=${ctx.density}`,
    `dark=${ctx.isDark}`,
    `naming=${ctx.namingStyle}`,
  ].join("; ");
}

function summarizeSelectionForLLM(selection: ReadonlyArray<SceneNode>): string {
  if (!selection.length) return "(empty)";
  return selection.slice(0, 6).map((n) => `${n.type}:${n.name}`).join(", ");
}

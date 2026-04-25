// ─────────────────────────────────────────────────────────────────────────────
// Layermate / src/states.ts
// Side-by-side interaction state generation. The user can either select a
// component / instance to use as the seed, or ask for canonical states for a
// generic primitive (button / input).
// ─────────────────────────────────────────────────────────────────────────────

import { DesignContext } from "./models";
import { applyNamingStyle } from "./naming";
import {
  buildButton, buildInput,
  makeFrame, makeText, pickPalette, pickSpacing,
} from "./artifacts";

export const ALL_STATES = ["default", "hover", "active", "focus", "error", "loading", "disabled", "empty"];

export async function generateStateSet(opts: {
  ctx: DesignContext;
  states: string[];
  seedDescriptor?: string;     // "primary button" | "input field" | etc.
  seed?: SceneNode;            // optional: clone-and-mutate this node
}): Promise<FrameNode> {
  const ctx = opts.ctx;
  const p = pickPalette(ctx);
  const wrap = makeFrame({
    name: applyNamingStyle("State set", ctx.namingStyle),
    layout: "HORIZONTAL", gap: pickSpacing(ctx, 16), padding: pickSpacing(ctx, 24),
    primarySizing: "AUTO", counterSizing: "AUTO",
    fill: ctx.isDark ? p.bg : "#ffffff", stroke: p.border, radius: 12,
  });
  const states = (opts.states && opts.states.length ? opts.states : ALL_STATES).slice(0, ALL_STATES.length);
  const isInput = (opts.seedDescriptor ?? "").toLowerCase().includes("input") || (opts.seedDescriptor ?? "").toLowerCase().includes("field");
  for (const state of states) {
    const cell = makeFrame({
      name: applyNamingStyle(state, ctx.namingStyle),
      layout: "VERTICAL", gap: 8, padding: pickSpacing(ctx, 12),
      primarySizing: "AUTO", counterSizing: "AUTO",
      fill: "none",
    });
    const label = makeFrame({ name: "label", layout: "HORIZONTAL", gap: 6, primarySizing: "AUTO", counterSizing: "AUTO", fill: "none", counterAlign: "CENTER" });
    label.appendChild(makeFrame({ name: "dot", w: 8, h: 8, radius: 999, fill: stateColor(state, p) }));
    label.appendChild(await makeText(state.toUpperCase(), { family: "Inter", weight: "Semibold", size: 11, color: p.muted }));
    cell.appendChild(label);

    let node: SceneNode;
    if (opts.seed) {
      const cloned = opts.seed.clone() as SceneNode;
      cloned.name = applyNamingStyle(`${opts.seed.name} – ${state}`, ctx.namingStyle);
      mutateForState(cloned, state, ctx);
      node = cloned;
    } else if (isInput) {
      node = await buildInput(opts.seedDescriptor ?? "Email", ctx, state);
    } else {
      const kind = (opts.seedDescriptor ?? "").toLowerCase().includes("ghost") ? "ghost" :
                    (opts.seedDescriptor ?? "").toLowerCase().includes("secondary") ? "secondary" :
                    "primary";
      node = await buildButton("Continue", ctx, kind as "primary" | "secondary" | "ghost", state);
    }
    cell.appendChild(node);
    wrap.appendChild(cell);
  }
  return wrap;
}

function stateColor(state: string, p: ReturnType<typeof pickPalette>): string {
  switch (state) {
    case "default":  return p.muted;
    case "hover":    return p.primary;
    case "active":   return p.accent;
    case "focus":    return p.primary;
    case "error":    return p.danger;
    case "loading":  return p.warning;
    case "disabled": return p.border;
    case "empty":    return p.muted;
    default:         return p.muted;
  }
}

function mutateForState(node: SceneNode, state: string, ctx: DesignContext): void {
  // Best-effort, undo-safe mutations for cloned seed nodes.
  const p = pickPalette(ctx);
  switch (state) {
    case "hover":
      multiplyFill(node, ctx.isDark ? 1.06 : 0.94);
      break;
    case "active":
      multiplyFill(node, ctx.isDark ? 0.88 : 0.84);
      break;
    case "focus":
      addStroke(node, p.primary, 2);
      break;
    case "error":
      addStroke(node, p.danger, 2);
      break;
    case "loading":
      node.opacity = 0.85;
      break;
    case "disabled":
      node.opacity = 0.45;
      break;
    case "empty":
      multiplyFill(node, 0.98);
      break;
  }
}

function multiplyFill(node: SceneNode, factor: number): void {
  const fills = (node as any).fills;
  if (!Array.isArray(fills)) return;
  const next: Paint[] = fills.map((f: Paint) => {
    if (f.type !== "SOLID") return f;
    const s = f as SolidPaint;
    return { ...s, color: { r: clamp01(s.color.r * factor), g: clamp01(s.color.g * factor), b: clamp01(s.color.b * factor) } };
  });
  try { (node as any).fills = next; } catch { /* read-only */ }
}

function addStroke(node: SceneNode, hex: string, weight: number): void {
  try {
    (node as any).strokes = [{ type: "SOLID", color: hexToRgb(hex) }];
    (node as any).strokeWeight = weight;
  } catch { /* read-only */ }
}

function clamp01(n: number): number { return Math.max(0, Math.min(1, n)); }
function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  return { r: parseInt(h.slice(0, 2), 16) / 255, g: parseInt(h.slice(2, 4), 16) / 255, b: parseInt(h.slice(4, 6), 16) / 255 };
}

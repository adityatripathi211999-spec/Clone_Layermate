// ─────────────────────────────────────────────────────────────────────────────
// Layermate / src/states.ts
// Side-by-side interaction state generation as a real ComponentSetNode with
// variant properties (State=default | hover | active | …). The set is built
// from individual COMPONENT nodes that are then combined via
// figma.combineAsVariants, so the result is dev-handoff ready and can be
// dropped into a design system as-is.
//
// Two modes:
//   1. seed = a user-selected node → cloned into each variant and mutated.
//   2. seedDescriptor = "primary button" / "input" / "ghost button" → built
//      from primitives.
//
// If combineAsVariants throws (rare — usually a parent or naming conflict),
// we fall back to a plain side-by-side FrameNode so the user still gets
// something visible. Both branches return a SceneNode the dispatcher can
// place and select.
// ─────────────────────────────────────────────────────────────────────────────

import { DesignContext } from "./models";
import { applyNamingStyle } from "./naming";
import {
  buildButton, buildInput,
  hexToRgb, makeFrame, makeText,
  pickPalette, pickRadius, pickSpacing, solid,
} from "./artifacts";

export const ALL_STATES = ["default", "hover", "active", "focus", "error", "loading", "disabled", "empty"];

export interface StateSetOptions {
  ctx: DesignContext;
  states: string[];
  seedDescriptor?: string;     // "primary button" | "input field" | etc.
  seed?: SceneNode;            // optional: clone-and-mutate this node
  showLabels?: boolean;        // default true — adds a tiny "DEFAULT" caption above each variant
  size?: "sm" | "md" | "lg";   // exposed as the Size variant property when set
  style?: "primary" | "secondary" | "ghost"; // exposed as the Style variant property when relevant
}

export type StateSetResult = ComponentSetNode | FrameNode;

export async function generateStateSet(opts: StateSetOptions): Promise<StateSetResult> {
  const ctx = opts.ctx;
  const p = pickPalette(ctx);
  const states = (opts.states && opts.states.length ? opts.states : ALL_STATES.slice());
  const showLabels = opts.showLabels !== false;

  const descriptor = (opts.seedDescriptor ?? "").toLowerCase();
  const isInput = /input|field|textbox|search/.test(descriptor);
  const inferredStyle: "primary" | "secondary" | "ghost" =
    opts.style
      ?? (descriptor.includes("ghost") ? "ghost"
        : descriptor.includes("secondary") ? "secondary"
        : "primary");
  const sizeKey = opts.size; // undefined → no Size axis

  const setLabel = applyNamingStyle(
    opts.seed?.name
      ?? (opts.seedDescriptor && opts.seedDescriptor.trim() ? opts.seedDescriptor : (isInput ? "Input" : "Button")),
    ctx.namingStyle,
  );
  const setName = applyNamingStyle(`${setLabel} states`, ctx.namingStyle);

  const components: ComponentNode[] = [];
  const parent = figma.currentPage;

  for (const state of states) {
    // Build the visible content for this variant.
    let inner: SceneNode;
    if (opts.seed) {
      const cloned = opts.seed.clone() as SceneNode;
      cloned.name = applyNamingStyle("content", ctx.namingStyle);
      mutateForState(cloned, state, ctx);
      inner = cloned;
    } else if (isInput) {
      inner = await buildInput(opts.seedDescriptor ?? "Email", ctx, state);
    } else {
      inner = await buildButton(buttonLabel(opts.seedDescriptor), ctx, inferredStyle, state);
    }

    // Component wrapper with auto-layout so the inner content is centred and
    // padded consistently. Padding is small because each variant should look
    // like a real component, not a card.
    const comp = figma.createComponent();
    comp.name = variantName({ state, style: inferredStyle, size: sizeKey });
    comp.layoutMode = "VERTICAL";
    comp.primaryAxisSizingMode = "AUTO";
    comp.counterAxisSizingMode = "AUTO";
    comp.itemSpacing = 8;
    comp.paddingTop = comp.paddingBottom = pickSpacing(ctx, 12);
    comp.paddingLeft = comp.paddingRight = pickSpacing(ctx, 12);
    comp.fills = [];
    comp.cornerRadius = pickRadius(ctx, 8);

    if (showLabels) {
      const label = makeFrame({
        name: applyNamingStyle("state-label", ctx.namingStyle),
        layout: "HORIZONTAL", gap: 6, padding: 0,
        primarySizing: "AUTO", counterSizing: "AUTO",
        fill: "none", counterAlign: "CENTER",
      });
      label.appendChild(makeFrame({
        name: applyNamingStyle("dot", ctx.namingStyle),
        w: 8, h: 8, radius: 999, fill: stateColor(state, p),
      }));
      label.appendChild(await makeText(state.toUpperCase(), {
        family: "Inter", weight: "Semibold", size: 11, color: p.muted,
      }));
      comp.appendChild(label);
    }
    comp.appendChild(inner);

    parent.appendChild(comp);
    components.push(comp);
  }

  // Combine the variant components into a real ComponentSetNode. This is the
  // step that makes the output a first-class design-system component (Figma
  // shows variant property controls in the right panel and devs get a clean
  // handoff).
  let result: StateSetResult;
  try {
    const set = figma.combineAsVariants(components, parent);
    set.name = setName;
    set.layoutMode = "HORIZONTAL";
    set.primaryAxisSizingMode = "AUTO";
    set.counterAxisSizingMode = "AUTO";
    set.itemSpacing = pickSpacing(ctx, 16);
    set.paddingTop = set.paddingBottom = pickSpacing(ctx, 24);
    set.paddingLeft = set.paddingRight = pickSpacing(ctx, 24);
    set.fills = [solid(ctx.isDark ? p.bg : "#ffffff")];
    set.strokes = [solid(p.border)];
    set.strokeWeight = 1;
    set.cornerRadius = 12;
    // Description that surfaces in the inspector / library publish dialog.
    try {
      set.description = `${setLabel} — ${states.length} interaction states generated by Layermate.`;
    } catch { /* description unavailable in some plugin contexts */ }
    result = set;
  } catch {
    // Fallback: if Figma refused to combine the components (e.g. document is
    // read-only on this page), present them in a wrapper frame so the user
    // still sees something.
    const wrap = makeFrame({
      name: setName,
      layout: "HORIZONTAL", gap: pickSpacing(ctx, 16), padding: pickSpacing(ctx, 24),
      primarySizing: "AUTO", counterSizing: "AUTO",
      fill: ctx.isDark ? p.bg : "#ffffff", stroke: p.border, radius: 12,
    });
    for (const c of components) wrap.appendChild(c);
    result = wrap;
  }

  return result;
}

// ─── helpers ──────────────────────────────────────────────────────────────

// Variant property naming. Figma infers props from the component name, so we
// emit "State=hover, Style=primary, Size=md" style strings. Keys are
// PascalCase by convention so the inspector reads cleanly.
function variantName(opts: { state: string; style?: string; size?: string }): string {
  const parts: string[] = [`State=${opts.state}`];
  if (opts.style)  parts.push(`Style=${opts.style}`);
  if (opts.size)   parts.push(`Size=${opts.size}`);
  return parts.join(", ");
}

function buttonLabel(descriptor?: string): string {
  if (!descriptor) return "Continue";
  // Pull the noun-y label out of the descriptor if the user gave us
  // something like "primary button labeled Sign up".
  const m = descriptor.match(/labe(?:l|lled|led)\s+(.+)$/i);
  if (m) return m[1].replace(/['"`]/g, "").trim();
  if (/sign\s*up/i.test(descriptor)) return "Sign up";
  if (/log\s*in|sign\s*in/i.test(descriptor)) return "Log in";
  if (/buy|checkout|purchase/i.test(descriptor)) return "Buy now";
  if (/save/i.test(descriptor)) return "Save";
  if (/submit/i.test(descriptor)) return "Submit";
  if (/cancel/i.test(descriptor)) return "Cancel";
  return "Continue";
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

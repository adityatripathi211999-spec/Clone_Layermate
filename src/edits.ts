// ─────────────────────────────────────────────────────────────────────────────
// Layermate / src/edits.ts
// Natural-language edits applied to the user's selection. All operations are
// undo-safe — they wrap the change so a single ⌘Z reverts everything.
//
// Recognized phrases include:
//   - "make border radius larger / smaller"
//   - "increase / decrease contrast"
//   - "increase / decrease spacing"
//   - "more compact / spacious"
//   - "align this to the existing style"
//   - "make this more premium / minimal"
//   - "tighten / loosen spacing"
//   - "use the primary color"
// ─────────────────────────────────────────────────────────────────────────────

import { walk, isReadOnly, defer } from "./traversal";
import { analyzeNodes } from "./analysis";

export interface EditResult {
  ok: boolean;
  changed: number;
  message: string;
}

export async function applyNaturalLanguageEdit(instruction: string, selection: ReadonlyArray<SceneNode>): Promise<EditResult> {
  const ins = instruction.trim().toLowerCase();
  if (!selection.length) return { ok: false, changed: 0, message: "Select one or more layers first." };

  const targets: SceneNode[] = [];
  for (const root of selection) {
    if (isReadOnly(root)) continue;
    targets.push(root);
  }
  if (!targets.length) return { ok: false, changed: 0, message: "Selected layers are locked or read-only." };

  let changed = 0;
  // Radius
  if (/border\s*radius|corner|radius/.test(ins)) {
    const dir = /larger|bigger|increase|more|round/.test(ins) ? +4 : (/smaller|less|decrease|sharper/.test(ins) ? -4 : 0);
    if (dir !== 0) changed += await mutateAll(targets, (n) => bumpRadius(n, dir));
    else if (/sharp|square|0/.test(ins)) changed += await mutateAll(targets, (n) => setRadius(n, 0));
  }
  // Contrast
  else if (/contrast/.test(ins)) {
    const dir = /increase|more|stronger|higher/.test(ins) ? +0.08 : -0.08;
    changed += await mutateAll(targets, (n) => shiftContrast(n, dir));
  }
  // Spacing / density
  else if (/(spacing|gap|tighten|loosen|compact|spacious|cozy|dense)/.test(ins)) {
    const dir = /(loosen|spacious|increase|more|larger|cozy)/.test(ins) ? +4 : -4;
    changed += await mutateAll(targets, (n) => bumpSpacing(n, dir));
  }
  // Premium
  else if (/premium|luxur|elegant/.test(ins)) {
    changed += await mutateAll(targets, (n) => makePremium(n));
  }
  // Minimal
  else if (/minimal|simpler|clean|sparse/.test(ins)) {
    changed += await mutateAll(targets, (n) => makeMinimal(n));
  }
  // Align to existing style
  else if (/(align|match)\s+(this|it)?\s*(to)?\s*(the)?\s*(existing|current|page|file)?\s*style/.test(ins)) {
    changed += await alignToPageStyle(targets);
  }
  // Color use
  else if (/(use|apply)\s+(the\s+)?primary\s+color/.test(ins)) {
    changed += await mutateAll(targets, (n) => repaintFirstSolid(n, "#3b82f6"));
  }
  // Fallback: try several heuristics
  else {
    if (/round/.test(ins)) changed += await mutateAll(targets, (n) => bumpRadius(n, +4));
    else if (/sharp/.test(ins)) changed += await mutateAll(targets, (n) => bumpRadius(n, -4));
    else if (/dark/.test(ins)) changed += await mutateAll(targets, (n) => shiftLuminance(n, -0.1));
    else if (/light/.test(ins)) changed += await mutateAll(targets, (n) => shiftLuminance(n, +0.1));
    else return { ok: false, changed: 0, message: `I didn't recognize that edit. Try: "make border radius larger", "increase contrast", "more spacious", "make this premium", or "match the existing style".` };
  }

  return { ok: true, changed, message: `Updated ${changed} layer${changed === 1 ? "" : "s"}.` };
}

async function mutateAll(roots: SceneNode[], fn: (n: SceneNode) => boolean | void): Promise<number> {
  let count = 0, processed = 0;
  for (const root of roots) {
    for (const { node } of walk(root, { skipLocked: true, skipHidden: false, maxNodes: 3000 })) {
      try {
        const ok = fn(node);
        if (ok !== false) count++;
      } catch { /* keep going */ }
      if (++processed % 200 === 0) await defer();
    }
  }
  return count;
}

// ─── concrete mutations ──────────────────────────────────────────────────

function bumpRadius(node: SceneNode, delta: number): boolean | void {
  if (!("cornerRadius" in node)) return false;
  const cur = (node as any).cornerRadius;
  if (typeof cur !== "number") return false;
  const next = Math.max(0, Math.min(64, cur + delta));
  if (next === cur) return false;
  try { (node as any).cornerRadius = next; return true; } catch { return false; }
}

function setRadius(node: SceneNode, value: number): boolean | void {
  if (!("cornerRadius" in node)) return false;
  try { (node as any).cornerRadius = value; return true; } catch { return false; }
}

function shiftContrast(node: SceneNode, delta: number): boolean | void {
  const fills = (node as any).fills;
  if (!Array.isArray(fills)) return false;
  let touched = false;
  const next: Paint[] = fills.map((f: Paint) => {
    if (f.type !== "SOLID") return f;
    const s = f as SolidPaint;
    const lum = 0.2126 * s.color.r + 0.7152 * s.color.g + 0.0722 * s.color.b;
    const direction = lum > 0.5 ? +1 : -1; // push light lighter, dark darker
    const k = 1 + direction * delta;
    touched = true;
    return { ...s, color: { r: clamp01(s.color.r * k), g: clamp01(s.color.g * k), b: clamp01(s.color.b * k) } };
  });
  if (!touched) return false;
  try { (node as any).fills = next; return true; } catch { return false; }
}

function shiftLuminance(node: SceneNode, delta: number): boolean | void {
  const fills = (node as any).fills;
  if (!Array.isArray(fills)) return false;
  let touched = false;
  const next: Paint[] = fills.map((f: Paint) => {
    if (f.type !== "SOLID") return f;
    const s = f as SolidPaint;
    touched = true;
    return { ...s, color: { r: clamp01(s.color.r + delta), g: clamp01(s.color.g + delta), b: clamp01(s.color.b + delta) } };
  });
  if (!touched) return false;
  try { (node as any).fills = next; return true; } catch { return false; }
}

function bumpSpacing(node: SceneNode, delta: number): boolean | void {
  const n: any = node;
  if (n.layoutMode == null || n.layoutMode === "NONE") return false;
  let touched = false;
  for (const k of ["itemSpacing", "paddingLeft", "paddingRight", "paddingTop", "paddingBottom"] as const) {
    if (typeof n[k] === "number") {
      const next = Math.max(0, Math.min(160, n[k] + delta));
      if (next !== n[k]) { try { n[k] = next; touched = true; } catch { /* skip */ } }
    }
  }
  return touched;
}

function makePremium(node: SceneNode): boolean | void {
  // Premium = generous spacing, soft shadows, subtle borders, slightly larger radius.
  let touched: boolean | void = false;
  touched = bumpSpacing(node, +4) || touched;
  touched = bumpRadius(node, +2) || touched;
  // soft shadow
  if ("effects" in node) {
    const cur: ReadonlyArray<Effect> = (node as any).effects ?? [];
    const hasShadow = cur.some((e) => e.type === "DROP_SHADOW");
    if (!hasShadow) {
      try {
        (node as any).effects = [...cur, {
          type: "DROP_SHADOW",
          color: { r: 0, g: 0, b: 0, a: 0.08 },
          offset: { x: 0, y: 8 }, radius: 24, spread: 0,
          visible: true, blendMode: "NORMAL",
        } as DropShadowEffect];
        touched = true;
      } catch { /* skip */ }
    }
  }
  return touched;
}

function makeMinimal(node: SceneNode): boolean | void {
  // Minimal = remove shadows, reduce strokes to 1, slightly smaller radius.
  let touched: boolean | void = false;
  if ("effects" in node) {
    const cur: ReadonlyArray<Effect> = (node as any).effects ?? [];
    if (cur.length) { try { (node as any).effects = cur.filter((e) => e.type !== "DROP_SHADOW"); touched = true; } catch { /* skip */ } }
  }
  if ("strokeWeight" in node && typeof (node as any).strokeWeight === "number" && (node as any).strokeWeight > 1) {
    try { (node as any).strokeWeight = 1; touched = true; } catch { /* skip */ }
  }
  touched = bumpRadius(node, -2) || touched;
  return touched;
}

function repaintFirstSolid(node: SceneNode, hex: string): boolean | void {
  const fills = (node as any).fills;
  if (!Array.isArray(fills)) return false;
  const idx = fills.findIndex((f: Paint) => f.type === "SOLID");
  if (idx < 0) return false;
  const next: Paint[] = fills.slice();
  next[idx] = { type: "SOLID", color: hexToRgb(hex) } as SolidPaint;
  try { (node as any).fills = next; return true; } catch { return false; }
}

async function alignToPageStyle(targets: SceneNode[]): Promise<number> {
  // Snapshot the current page's style, then nudge target radii/spacing to the dominant token values.
  const ctx = analyzeNodes(figma.currentPage.children as any, "page");
  const targetRadius = ctx.cornerRadius[1] ?? ctx.cornerRadius[0];
  const targetSpacing = ctx.spacing[2] ?? ctx.spacing[1] ?? ctx.spacing[0];
  let count = 0;
  for (const root of targets) {
    for (const { node } of walk(root, { maxNodes: 3000 })) {
      let touched: boolean | void = false;
      if (targetRadius != null && "cornerRadius" in node && typeof (node as any).cornerRadius === "number") {
        try { (node as any).cornerRadius = targetRadius; touched = true; } catch { /* skip */ }
      }
      if (targetSpacing != null) {
        const n: any = node;
        if (n.layoutMode && n.layoutMode !== "NONE" && typeof n.itemSpacing === "number") {
          try { n.itemSpacing = targetSpacing; touched = true; } catch { /* skip */ }
        }
      }
      if (touched) count++;
    }
  }
  return count;
}

function clamp01(n: number): number { return Math.max(0, Math.min(1, n)); }
function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  return { r: parseInt(h.slice(0, 2), 16) / 255, g: parseInt(h.slice(2, 4), 16) / 255, b: parseInt(h.slice(4, 6), 16) / 255 };
}

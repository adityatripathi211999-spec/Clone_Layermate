// ─────────────────────────────────────────────────────────────────────────────
// Layermate / src/analysis.ts
// Analyzes a selection (or the active page) to derive a DesignContext —
// palette, typography, spacing, radius, shadows, layout patterns. Everything
// here is local and read-only; nothing mutates the document.
// ─────────────────────────────────────────────────────────────────────────────

import { ColorToken, DesignContext, ShadowToken, TypeToken } from "./models";
import { detectNamingStyle } from "./naming";
import { walk } from "./traversal";

export function analyzeNodes(roots: ReadonlyArray<SceneNode>, source: DesignContext["source"] = "selection"): DesignContext {
  const palette = new Map<string, ColorToken>();
  const types = new Map<string, TypeToken>();
  const spacing = new Map<number, number>();
  const radius = new Map<number, number>();
  const shadows = new Map<string, ShadowToken>();
  const layouts = new Map<string, number>();
  const componentNames: string[] = [];
  const allNames: string[] = [];

  for (const root of roots) {
    for (const { node } of walk(root, { skipLocked: false, skipHidden: true, maxNodes: 4000 })) {
      allNames.push(node.name);

      // Palette via fills + strokes
      collectColors(node, palette);
      collectStrokeColors(node, palette);

      // Typography
      if (node.type === "TEXT") collectText(node as TextNode, types);

      // Spacing & radius
      collectSpacing(node, spacing);
      collectRadius(node, radius);

      // Shadows
      collectShadows(node, shadows);

      // Layout pattern
      const pat = layoutPattern(node);
      if (pat) layouts.set(pat, (layouts.get(pat) ?? 0) + 1);

      // Components
      if (node.type === "COMPONENT" || node.type === "COMPONENT_SET" || node.type === "INSTANCE") {
        componentNames.push(node.name);
      }
    }
  }

  const sortedColors = [...palette.values()].sort((a, b) => b.count - a.count);
  assignColorRoles(sortedColors);

  const sortedTypes = [...types.values()].sort((a, b) => b.size - a.size);
  assignTypeRoles(sortedTypes);

  const spacingArr = [...spacing.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([v]) => v).sort((a, b) => a - b);
  const radiusArr  = [...radius.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([v]) => v).sort((a, b) => a - b);
  const shadowArr  = [...shadows.values()].sort((a, b) => b.count - a.count).slice(0, 4);

  const layoutArr  = [...layouts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([v]) => v);
  const namingStyle = detectNamingStyle(allNames);

  const isDark = inferDarkMode(sortedColors);
  const density = inferDensity(spacingArr);

  return {
    source,
    collectedAt: Date.now(),
    palette: sortedColors.slice(0, 12),
    typography: sortedTypes.slice(0, 8),
    spacing: spacingArr,
    cornerRadius: radiusArr,
    shadows: shadowArr,
    layoutPatterns: layoutArr,
    componentNames: dedupe(componentNames).slice(0, 24),
    namingStyle,
    density,
    isDark,
  };
}

// ─── color helpers ────────────────────────────────────────────────────────
function rgbToHex(c: { r: number; g: number; b: number }): string {
  const v = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 255).toString(16).padStart(2, "0");
  return `#${v(c.r)}${v(c.g)}${v(c.b)}`.toLowerCase();
}

function collectColors(node: SceneNode, out: Map<string, ColorToken>) {
  const fills = (node as any).fills;
  if (!Array.isArray(fills)) return;
  for (const f of fills as Paint[]) {
    if (f.visible === false) continue;
    if (f.type === "SOLID") bump(out, rgbToHex(f.color));
    else if (f.type === "GRADIENT_LINEAR" || f.type === "GRADIENT_RADIAL" || f.type === "GRADIENT_ANGULAR" || f.type === "GRADIENT_DIAMOND") {
      for (const stop of (f as GradientPaint).gradientStops) bump(out, rgbToHex(stop.color));
    }
  }
}
function collectStrokeColors(node: SceneNode, out: Map<string, ColorToken>) {
  const strokes = (node as any).strokes;
  if (!Array.isArray(strokes)) return;
  for (const f of strokes as Paint[]) {
    if (f.visible === false) continue;
    if (f.type === "SOLID") bump(out, rgbToHex(f.color), "border");
  }
}
function bump(out: Map<string, ColorToken>, hex: string, role?: ColorToken["role"]) {
  const e = out.get(hex);
  if (e) { e.count++; if (role && !e.role) e.role = role; }
  else   { out.set(hex, { hex, count: 1, role }); }
}

function assignColorRoles(sorted: ColorToken[]) {
  // Heuristic: brightest dominant chroma → primary, near-white/black → surface/text.
  let primaryAssigned = false;
  for (const c of sorted) {
    if (c.role) continue;
    const { r, g, b } = hexToRgb(c.hex);
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const sat = chroma(r, g, b);
    if (!primaryAssigned && sat > 0.25 && lum > 0.18 && lum < 0.82) {
      c.role = "primary"; primaryAssigned = true;
    } else if (lum > 0.94) c.role = "surface";
    else if (lum < 0.18)   c.role = "text";
    else if (sat < 0.08)   c.role = "muted";
    else                   c.role = "accent";
  }
}

function assignTypeRoles(sorted: TypeToken[]) {
  // sorted descending by size
  if (sorted[0]) sorted[0].role = "display";
  if (sorted[1]) sorted[1].role = "title";
  for (const t of sorted.slice(2)) {
    if (t.role) continue;
    if (t.size >= 14) t.role = "body";
    else if (t.size >= 11) t.role = "label";
    else t.role = "caption";
    if (/mono|code|consolas|menlo/i.test(t.family)) t.role = "code";
  }
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace("#", "");
  return {
    r: parseInt(h.slice(0, 2), 16) / 255,
    g: parseInt(h.slice(2, 4), 16) / 255,
    b: parseInt(h.slice(4, 6), 16) / 255,
  };
}
function chroma(r: number, g: number, b: number): number {
  return Math.max(r, g, b) - Math.min(r, g, b);
}

// ─── type ─────────────────────────────────────────────────────────────────
function collectText(node: TextNode, out: Map<string, TypeToken>) {
  const fontName = node.fontName;
  if (typeof fontName === "symbol") return;
  const family = (fontName as FontName).family;
  const weight = (fontName as FontName).style;
  const size = typeof node.fontSize === "number" ? node.fontSize : 14;
  const key = `${family}|${weight}|${size}`;
  const e = out.get(key);
  if (e) { e.count++; }
  else   { out.set(key, { family, weight, size, count: 1 }); }
}

// ─── spacing & radius ─────────────────────────────────────────────────────
function collectSpacing(node: SceneNode, out: Map<number, number>) {
  const n: any = node;
  const candidates: Array<number | undefined> = [
    n.itemSpacing, n.paddingLeft, n.paddingRight, n.paddingTop, n.paddingBottom,
  ];
  for (const v of candidates) {
    if (typeof v === "number" && v > 0 && v < 200) {
      const r = Math.round(v);
      out.set(r, (out.get(r) ?? 0) + 1);
    }
  }
}
function collectRadius(node: SceneNode, out: Map<number, number>) {
  const n: any = node;
  const v = n.cornerRadius;
  if (typeof v === "number" && v >= 0 && v < 200) {
    const r = Math.round(v);
    out.set(r, (out.get(r) ?? 0) + 1);
  }
}

// ─── shadows ──────────────────────────────────────────────────────────────
function collectShadows(node: SceneNode, out: Map<string, ShadowToken>) {
  const effects: ReadonlyArray<Effect> | undefined = (node as any).effects;
  if (!effects) return;
  for (const e of effects) {
    if (e.type !== "DROP_SHADOW" || e.visible === false) continue;
    const ds = e as DropShadowEffect;
    const key = `${Math.round(ds.radius)}|${Math.round(ds.offset.y)}|${Math.round(ds.spread ?? 0)}|${ds.color.a.toFixed(2)}`;
    const exists = out.get(key);
    if (exists) exists.count++;
    else out.set(key, {
      blur: ds.radius,
      offsetY: ds.offset.y,
      spread: ds.spread ?? 0,
      alpha: ds.color.a,
      count: 1,
    });
  }
}

// ─── layout pattern ───────────────────────────────────────────────────────
function layoutPattern(node: SceneNode): string | null {
  const n: any = node;
  if (!n.layoutMode || n.layoutMode === "NONE") return null;
  const mode = n.layoutMode === "HORIZONTAL" ? "row" : "col";
  const align = (n.primaryAxisAlignItems || "MIN").toLowerCase();
  const cross = (n.counterAxisAlignItems || "MIN").toLowerCase();
  return `${mode}/${align}/${cross}`;
}

// ─── inference ────────────────────────────────────────────────────────────
function inferDarkMode(palette: ColorToken[]): boolean {
  const surface = palette.find((c) => c.role === "surface");
  if (!surface) return false;
  const { r, g, b } = hexToRgb(surface.hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.5;
}
function inferDensity(spacing: number[]): DesignContext["density"] {
  if (!spacing.length) return "comfortable";
  const median = spacing[Math.floor(spacing.length / 2)];
  if (median <= 6) return "compact";
  if (median >= 16) return "spacious";
  return "comfortable";
}

function dedupe<T>(arr: T[]): T[] {
  const seen = new Set<T>();
  const out: T[] = [];
  for (const v of arr) if (!seen.has(v)) { seen.add(v); out.push(v); }
  return out;
}

// ─── default fallbacks (used when selection is empty) ─────────────────────
export function defaultLightContext(): DesignContext {
  return {
    source: "page",
    collectedAt: Date.now(),
    palette: [
      { hex: "#0f172a", count: 1, role: "text" },
      { hex: "#ffffff", count: 1, role: "surface" },
      { hex: "#3b82f6", count: 1, role: "primary" },
      { hex: "#e2e8f0", count: 1, role: "border" },
      { hex: "#64748b", count: 1, role: "muted" },
      { hex: "#22c55e", count: 1, role: "success" },
      { hex: "#ef4444", count: 1, role: "danger" },
    ],
    typography: [
      { family: "Inter", weight: "Bold",    size: 32, count: 1, role: "display" },
      { family: "Inter", weight: "Semibold", size: 20, count: 1, role: "title"  },
      { family: "Inter", weight: "Regular", size: 14, count: 1, role: "body"   },
      { family: "Inter", weight: "Medium",  size: 12, count: 1, role: "label"  },
    ],
    spacing: [4, 8, 12, 16, 24, 32],
    cornerRadius: [4, 8, 12],
    shadows: [{ blur: 16, offsetY: 4, spread: 0, alpha: 0.08, count: 1 }],
    layoutPatterns: ["col/min/min", "row/min/center"],
    componentNames: [],
    namingStyle: "sentence",
    density: "comfortable",
    isDark: false,
  };
}

export function colorByRole(ctx: DesignContext, role: NonNullable<ColorToken["role"]>, fallback: string): string {
  const c = ctx.palette.find((p) => p.role === role);
  return c ? c.hex : fallback;
}

export function typeByRole(ctx: DesignContext, role: NonNullable<TypeToken["role"]>, fallback: TypeToken): TypeToken {
  return ctx.typography.find((t) => t.role === role) ?? fallback;
}

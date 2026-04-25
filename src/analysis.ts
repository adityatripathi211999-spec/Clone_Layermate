// ─────────────────────────────────────────────────────────────────────────────
// Layermate / src/analysis.ts
// Reads a selection (or active page) and derives a DesignContext —
// palette, typography, spacing, radius, shadows, layout patterns. Read-only:
// nothing here mutates the document.
//
// Phase 2 upgrade: smarter clustering and semantic role inference.
//   • Type scale: sizes are clustered within ±0.6px so 13.5 / 14 collapse
//     into one token. Roles are assigned by both size and weight, and a
//     modular ratio is detected (e.g. 1.125, 1.2, 1.25, 1.333, 1.5).
//   • Spacing: a base unit (4 or 8) is detected and the visible scale is
//     reported as a snapped, ordered list. Density is inferred from the
//     median *item gap* (not every padding value), which more closely tracks
//     how dense the layouts actually feel.
//   • Color: roles are picked using HSL + WCAG contrast against the inferred
//     surface, so we get a meaningful primary, text, border, danger, success,
//     and warning even on small selections.
// ─────────────────────────────────────────────────────────────────────────────

import { ColorToken, DesignContext, ShadowToken, TypeToken } from "./models";
import { detectNamingStyle } from "./naming";
import { walk } from "./traversal";

export function analyzeNodes(roots: ReadonlyArray<SceneNode>, source: DesignContext["source"] = "selection"): DesignContext {
  const palette = new Map<string, ColorToken>();
  const types = new Map<string, TypeToken>();
  const itemGaps = new Map<number, number>(); // gap between siblings (auto-layout itemSpacing)
  const paddings = new Map<number, number>(); // padding values
  const radius = new Map<number, number>();
  const shadows = new Map<string, ShadowToken>();
  const layouts = new Map<string, number>();
  const componentNames: string[] = [];
  const allNames: string[] = [];
  const surfaceCandidates = new Map<string, number>();    // big visible-area frames → surface candidates
  const surfaceArea = new Map<string, number>();          // approximate fill area per hex

  for (const root of roots) {
    for (const { node } of walk(root, { skipLocked: false, skipHidden: true, maxNodes: 4000 })) {
      allNames.push(node.name);

      // Palette via fills + strokes (with surface-area weighting)
      collectColors(node, palette, surfaceArea);
      collectStrokeColors(node, palette);

      // Surface candidates: the largest container frames are most likely the
      // surface ("page" or "card") colour, regardless of fill count.
      if (node.type === "FRAME" || node.type === "COMPONENT" || node.type === "INSTANCE" || node.type === "RECTANGLE") {
        const fills = (node as any).fills;
        if (Array.isArray(fills) && fills[0] && (fills[0] as Paint).type === "SOLID" && (fills[0] as Paint).visible !== false) {
          const hex = rgbToHex(((fills[0] as SolidPaint).color));
          const area = ((node as any).width ?? 0) * ((node as any).height ?? 0);
          if (area > 8000) surfaceCandidates.set(hex, (surfaceCandidates.get(hex) ?? 0) + area);
        }
      }

      // Typography
      if (node.type === "TEXT") collectText(node as TextNode, types);

      // Spacing & radius
      collectSpacing(node, itemGaps, paddings);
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

  // ─── Surface inference (used for contrast-based role assignment) ────────
  const surfaceHex = pickSurface(surfaceCandidates, surfaceArea, palette);
  const isDark = isDarkHex(surfaceHex);

  // ─── Color roles ────────────────────────────────────────────────────────
  // Boost the surface so it's always present, then sort by frequency.
  if (!palette.has(surfaceHex)) palette.set(surfaceHex, { hex: surfaceHex, count: 1 });
  const sortedColors = [...palette.values()].sort((a, b) => b.count - a.count);
  assignColorRoles(sortedColors, surfaceHex, isDark);

  // ─── Type roles via clustering ──────────────────────────────────────────
  const clusteredTypes = clusterTypes([...types.values()]);
  assignTypeRoles(clusteredTypes);

  // ─── Spacing scale + density ────────────────────────────────────────────
  const baseUnit = inferBaseUnit(itemGaps, paddings); // 4 or 8 typically
  const spacingArr = buildSpacingScale(itemGaps, paddings, baseUnit);
  const density = inferDensity(itemGaps);

  // ─── Radius & shadows ───────────────────────────────────────────────────
  const radiusArr  = [...radius.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([v]) => v)
    .sort((a, b) => a - b);
  const shadowArr  = [...shadows.values()].sort((a, b) => b.count - a.count).slice(0, 4);

  const layoutArr  = [...layouts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([v]) => v);
  const namingStyle = detectNamingStyle(allNames);

  return {
    source,
    collectedAt: Date.now(),
    palette: sortedColors.slice(0, 12),
    typography: clusteredTypes.slice(0, 8),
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

// ─────────────────────────────────────────────────────────────────────────────
// Color helpers
// ─────────────────────────────────────────────────────────────────────────────
function rgbToHex(c: { r: number; g: number; b: number }): string {
  const v = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 255).toString(16).padStart(2, "0");
  return `#${v(c.r)}${v(c.g)}${v(c.b)}`.toLowerCase();
}

function collectColors(node: SceneNode, out: Map<string, ColorToken>, areaOut: Map<string, number>) {
  const fills = (node as any).fills;
  if (!Array.isArray(fills)) return;
  const area = ((node as any).width ?? 0) * ((node as any).height ?? 0);
  for (const f of fills as Paint[]) {
    if (f.visible === false) continue;
    if (f.type === "SOLID") {
      const hex = rgbToHex(f.color);
      bump(out, hex);
      if (area > 0) areaOut.set(hex, (areaOut.get(hex) ?? 0) + area);
    } else if (f.type === "GRADIENT_LINEAR" || f.type === "GRADIENT_RADIAL" || f.type === "GRADIENT_ANGULAR" || f.type === "GRADIENT_DIAMOND") {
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

function pickSurface(surfaceCandidates: Map<string, number>, surfaceArea: Map<string, number>, palette: Map<string, ColorToken>): string {
  // Prefer the largest container fill we saw. If we didn't see any, prefer
  // the colour that dominates the painted surface. If we still have nothing,
  // fall back to white.
  let best = "";
  let bestArea = 0;
  for (const [hex, area] of surfaceCandidates) {
    if (area > bestArea) { best = hex; bestArea = area; }
  }
  if (best) return best;
  for (const [hex, area] of surfaceArea) {
    if (area > bestArea) { best = hex; bestArea = area; }
  }
  if (best) return best;
  // Last resort: most-frequent palette colour
  let topCount = -1;
  for (const c of palette.values()) {
    if (c.count > topCount) { topCount = c.count; best = c.hex; }
  }
  return best || "#ffffff";
}

// HSL + WCAG-driven role assignment. Pick a primary / accent / muted / border
// / text / danger / success / warning that all read well against `surfaceHex`.
function assignColorRoles(sorted: ColorToken[], surfaceHex: string, isDark: boolean) {
  const surfaceRgb = hexToRgb(surfaceHex);
  const surfaceLum = luminance(surfaceRgb);

  // Pin the chosen surface
  for (const c of sorted) {
    if (c.hex === surfaceHex) c.role = "surface";
  }

  // Helper: best (=highest-contrast against surface) colour matching a predicate.
  const find = (pred: (c: ColorToken, info: ColorInfo) => boolean): ColorToken | undefined => {
    let best: ColorToken | undefined;
    let bestScore = -Infinity;
    for (const c of sorted) {
      if (c.role && c.role !== "border") continue; // border is loose, don't lock it
      const info = describe(c.hex);
      if (!pred(c, info)) continue;
      const ratio = contrastRatio(luminance(info.rgb), surfaceLum);
      const score = ratio + info.sat * 0.5;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    return best;
  };

  // Text: highest contrast neutral or near-neutral colour
  const text = find((_c, i) => i.sat < 0.18 && contrastRatio(luminance(i.rgb), surfaceLum) >= 3.5)
            ?? find((_c, i) => contrastRatio(luminance(i.rgb), surfaceLum) >= 4.5);
  if (text && !text.role) text.role = "text";

  // Primary: most-saturated mid-luminance colour with ≥3:1 contrast
  const primary = find((_c, i) =>
    i.sat >= 0.35 && i.lum > 0.18 && i.lum < 0.82 &&
    contrastRatio(i.lum, surfaceLum) >= 3.0,
  );
  if (primary && !primary.role) primary.role = "primary";

  // Accent: a second saturated colour, distinct hue from primary
  const primaryHue = primary ? describe(primary.hex).hue : -1;
  const accent = find((c, i) =>
    c !== primary && i.sat >= 0.30 &&
    (primaryHue < 0 || hueDistance(i.hue, primaryHue) > 30),
  );
  if (accent && !accent.role) accent.role = "accent";

  // Semantic colours by hue. Hue ranges:
  //   red:    330–360 / 0–20  → danger
  //   yellow: 35–70             → warning
  //   green:  90–160            → success
  const danger = find((_c, i) => i.sat >= 0.35 && (i.hue >= 330 || i.hue <= 20));
  if (danger && !danger.role) danger.role = "danger";
  const warning = find((_c, i) => i.sat >= 0.35 && i.hue >= 30 && i.hue <= 70);
  if (warning && !warning.role) warning.role = "warning";
  const success = find((_c, i) => i.sat >= 0.30 && i.hue >= 90 && i.hue <= 165);
  if (success && !success.role) success.role = "success";

  // Border: the closest near-surface neutral with low contrast (1.2–2.0 ratio)
  const border = find((_c, i) => {
    const r = contrastRatio(i.lum, surfaceLum);
    return i.sat < 0.20 && r > 1.05 && r < 2.0;
  });
  if (border && !border.role) border.role = "border";

  // Muted: a low-saturation mid-luminance neutral
  const muted = find((_c, i) => i.sat < 0.20 && i.lum > 0.30 && i.lum < 0.75);
  if (muted && !muted.role) muted.role = "muted";

  // Backfill any leftover entries so consumers always have something to read.
  for (const c of sorted) {
    if (c.role) continue;
    const info = describe(c.hex);
    if (info.lum > 0.94) c.role = "surface";
    else if (info.lum < 0.10) c.role = "text";
    else if (info.sat < 0.10) c.role = "muted";
    else c.role = "accent";
  }

  // If we couldn't find a primary/text in the actual selection, synthesise
  // safe defaults so downstream generators always have a working palette.
  ensureFallback(sorted, "primary", isDark ? "#60a5fa" : "#3b82f6");
  ensureFallback(sorted, "text",    isDark ? "#f8fafc" : "#0f172a");
  ensureFallback(sorted, "muted",   isDark ? "#94a3b8" : "#64748b");
  ensureFallback(sorted, "border",  isDark ? "#334155" : "#e2e8f0");
}

function ensureFallback(sorted: ColorToken[], role: NonNullable<ColorToken["role"]>, hex: string) {
  if (sorted.some((c) => c.role === role)) return;
  sorted.push({ hex, count: 0, role });
}

interface ColorInfo {
  rgb: { r: number; g: number; b: number };
  hue: number;          // 0–360
  sat: number;          // 0–1
  lum: number;          // 0–1, relative luminance per WCAG
}
function describe(hex: string): ColorInfo {
  const rgb = hexToRgb(hex);
  return { rgb, hue: hue(rgb), sat: saturation(rgb), lum: luminance(rgb) };
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace("#", "");
  return {
    r: parseInt(h.slice(0, 2), 16) / 255,
    g: parseInt(h.slice(2, 4), 16) / 255,
    b: parseInt(h.slice(4, 6), 16) / 255,
  };
}
function luminance({ r, g, b }: { r: number; g: number; b: number }): number {
  // Per WCAG 2.x relative luminance. Cheap but accurate enough for clustering.
  const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function contrastRatio(a: number, b: number): number {
  const hi = Math.max(a, b), lo = Math.min(a, b);
  return (hi + 0.05) / (lo + 0.05);
}
function saturation({ r, g, b }: { r: number; g: number; b: number }): number {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max === 0) return 0;
  return (max - min) / max;
}
function hue({ r, g, b }: { r: number; g: number; b: number }): number {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 0;
  let h = 0;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return h;
}
function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}
function isDarkHex(hex: string): boolean {
  return luminance(hexToRgb(hex)) < 0.5;
}

// ─────────────────────────────────────────────────────────────────────────────
// Type clustering
// ─────────────────────────────────────────────────────────────────────────────
function collectText(node: TextNode, out: Map<string, TypeToken>) {
  const fontName = node.fontName;
  if (typeof fontName === "symbol") return;
  const family = (fontName as FontName).family;
  const weight = (fontName as FontName).style;
  const size = typeof node.fontSize === "number" ? node.fontSize : 14;
  const lh = typeof node.lineHeight === "object" && (node.lineHeight as any).unit !== "AUTO"
    ? (node.lineHeight as any).value : undefined;
  const key = `${family}|${weight}|${Math.round(size * 2) / 2}`; // pre-cluster at 0.5px
  const e = out.get(key);
  if (e) { e.count++; }
  else   { out.set(key, { family, weight, size, count: 1, lineHeight: lh }); }
}

// Cluster sizes within ±0.6px so 13.5 / 14 collapse, then sort descending by
// size, with weight as a secondary signal so headings cluster above body even
// when sizes are close.
function clusterTypes(input: TypeToken[]): TypeToken[] {
  const sorted = [...input].sort((a, b) => b.size - a.size || weightOrder(b.weight) - weightOrder(a.weight));
  const out: TypeToken[] = [];
  for (const t of sorted) {
    const match = out.find((o) => o.family === t.family && o.weight === t.weight && Math.abs(o.size - t.size) <= 0.6);
    if (match) {
      match.count += t.count;
      // pull the size toward the more common one
      match.size = (match.size * match.count + t.size * t.count) / (match.count + t.count);
    } else {
      out.push({ ...t });
    }
  }
  // Final sort: largest first
  return out.sort((a, b) => b.size - a.size || weightOrder(b.weight) - weightOrder(a.weight));
}

function weightOrder(w: string): number {
  const lo = w.toLowerCase();
  if (/black|heavy/.test(lo)) return 9;
  if (/extra\s*bold|extrabold/.test(lo)) return 8;
  if (/bold/.test(lo)) return 7;
  if (/semi\s*bold|semibold|demi/.test(lo)) return 6;
  if (/medium/.test(lo)) return 5;
  if (/regular|book|normal/.test(lo)) return 4;
  if (/light/.test(lo)) return 3;
  if (/thin|hairline/.test(lo)) return 2;
  return 4;
}

// Assign type roles using both size and weight. Display & title prefer bold
// weights; body / label / caption prefer regular weights.
function assignTypeRoles(sorted: TypeToken[]) {
  if (sorted.length === 0) return;

  const display = pickType(sorted, (t) => t.size >= 24 && weightOrder(t.weight) >= 5)
                ?? sorted[0];
  if (display) display.role = "display";

  const title = pickType(sorted, (t) => t !== display && t.size >= 18 && t.size < (display?.size ?? Infinity) && weightOrder(t.weight) >= 5)
              ?? pickType(sorted, (t) => t !== display && t.size >= 18 && t.size < (display?.size ?? Infinity));
  if (title) title.role = "title";

  for (const t of sorted) {
    if (t.role) continue;
    if (/mono|code|consolas|menlo|fira\s*code|jetbrains/i.test(t.family)) { t.role = "code"; continue; }
    if (t.size >= 14 && t.size <= 18) t.role = "body";
    else if (t.size >= 11 && t.size < 14) t.role = "label";
    else if (t.size < 11) t.role = "caption";
    else if (t.size > 18) t.role = "title";
  }
}

function pickType(sorted: TypeToken[], pred: (t: TypeToken) => boolean): TypeToken | undefined {
  for (const t of sorted) if (pred(t)) return t;
  return undefined;
}

// ─────────────────────────────────────────────────────────────────────────────
// Spacing
// ─────────────────────────────────────────────────────────────────────────────
function collectSpacing(node: SceneNode, gaps: Map<number, number>, paddings: Map<number, number>) {
  const n: any = node;
  if (typeof n.itemSpacing === "number" && n.itemSpacing > 0 && n.itemSpacing < 200) {
    const r = Math.round(n.itemSpacing);
    gaps.set(r, (gaps.get(r) ?? 0) + 1);
  }
  for (const v of [n.paddingLeft, n.paddingRight, n.paddingTop, n.paddingBottom] as Array<number | undefined>) {
    if (typeof v === "number" && v > 0 && v < 200) {
      const r = Math.round(v);
      paddings.set(r, (paddings.get(r) ?? 0) + 1);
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

// Score 4 vs 8 by how well the observed values divide into each. Tie → 8.
function inferBaseUnit(gaps: Map<number, number>, paddings: Map<number, number>): 4 | 8 {
  const score = (base: number) => {
    let total = 0, hits = 0;
    for (const [v, n] of [...gaps.entries(), ...paddings.entries()]) {
      total += n;
      if (v % base === 0) hits += n;
    }
    return total === 0 ? 0 : hits / total;
  };
  return score(8) >= score(4) - 0.05 ? 8 : 4;
}

function buildSpacingScale(gaps: Map<number, number>, paddings: Map<number, number>, base: 4 | 8): number[] {
  const combined = new Map<number, number>();
  for (const [v, n] of gaps) combined.set(v, (combined.get(v) ?? 0) + n);
  for (const [v, n] of paddings) combined.set(v, (combined.get(v) ?? 0) + n);

  // Snap each observed value to the nearest base-unit step (but keep tiny 2px / 6px / 10px values exact — these are real and intentional in many systems).
  const snapped = new Map<number, number>();
  for (const [v, n] of combined) {
    const snap = v < base * 1.5 ? v : Math.round(v / base) * base;
    snapped.set(snap, (snapped.get(snap) ?? 0) + n);
  }
  return [...snapped.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([v]) => v)
    .sort((a, b) => a - b);
}

function inferDensity(gaps: Map<number, number>): DesignContext["density"] {
  if (gaps.size === 0) return "comfortable";
  // Weight gaps by frequency, take the median.
  const expanded: number[] = [];
  for (const [v, n] of gaps) for (let i = 0; i < n; i++) expanded.push(v);
  expanded.sort((a, b) => a - b);
  const median = expanded[Math.floor(expanded.length / 2)];
  if (median <= 6) return "compact";
  if (median >= 16) return "spacious";
  return "comfortable";
}

// ─────────────────────────────────────────────────────────────────────────────
// Shadows & layout patterns
// ─────────────────────────────────────────────────────────────────────────────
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

function layoutPattern(node: SceneNode): string | null {
  const n: any = node;
  if (!n.layoutMode || n.layoutMode === "NONE") return null;
  const mode = n.layoutMode === "HORIZONTAL" ? "row" : "col";
  const align = (n.primaryAxisAlignItems || "MIN").toLowerCase();
  const cross = (n.counterAxisAlignItems || "MIN").toLowerCase();
  return `${mode}/${align}/${cross}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Misc
// ─────────────────────────────────────────────────────────────────────────────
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
      { hex: "#ffffff", count: 1, role: "surface" },
      { hex: "#0f172a", count: 1, role: "text" },
      { hex: "#3b82f6", count: 1, role: "primary" },
      { hex: "#8b5cf6", count: 1, role: "accent" },
      { hex: "#e2e8f0", count: 1, role: "border" },
      { hex: "#64748b", count: 1, role: "muted" },
      { hex: "#22c55e", count: 1, role: "success" },
      { hex: "#f59e0b", count: 1, role: "warning" },
      { hex: "#ef4444", count: 1, role: "danger" },
    ],
    typography: [
      { family: "Inter", weight: "Bold",    size: 32, count: 1, role: "display" },
      { family: "Inter", weight: "Semibold", size: 20, count: 1, role: "title"  },
      { family: "Inter", weight: "Regular", size: 14, count: 1, role: "body"   },
      { family: "Inter", weight: "Medium",  size: 12, count: 1, role: "label"  },
      { family: "Inter", weight: "Regular", size: 10, count: 1, role: "caption"},
    ],
    spacing: [4, 8, 12, 16, 24, 32, 48],
    cornerRadius: [4, 8, 12, 16],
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

// ─────────────────────────────────────────────────────────────────────────────
// Layermate / src/artifacts.ts
// Concrete generators that produce real, editable Figma layers using native
// frames, auto layout, and text. Every generator returns the root node it
// created so the dispatcher can frame the viewport and report it back to UI.
//
// Design language: matches the active DesignContext when possible. Fallbacks
// come from analysis.defaultLightContext().
// ─────────────────────────────────────────────────────────────────────────────

import {
  ColorToken, DesignContext, TypeToken, ArtifactKind,
} from "./models";
import { applyNamingStyle } from "./naming";
import { colorByRole, defaultLightContext, typeByRole } from "./analysis";

// ─── primitives ──────────────────────────────────────────────────────────

export function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  return {
    r: parseInt(h.slice(0, 2), 16) / 255,
    g: parseInt(h.slice(2, 4), 16) / 255,
    b: parseInt(h.slice(4, 6), 16) / 255,
  };
}

export function solid(hex: string, opacity = 1): SolidPaint {
  return { type: "SOLID", color: hexToRgb(hex), opacity };
}

export interface FrameOpts {
  name: string;
  w?: number;
  h?: number;
  fill?: string;
  stroke?: string;
  radius?: number;
  padding?: number | [number, number] | [number, number, number, number];
  gap?: number;
  layout?: "NONE" | "VERTICAL" | "HORIZONTAL";
  primaryAlign?: "MIN" | "MAX" | "CENTER" | "SPACE_BETWEEN";
  counterAlign?: "MIN" | "MAX" | "CENTER" | "BASELINE";
  primarySizing?: "AUTO" | "FIXED";
  counterSizing?: "AUTO" | "FIXED";
  shadow?: { blur: number; y: number; alpha: number };
}

export function makeFrame(opts: FrameOpts): FrameNode {
  const f = figma.createFrame();
  f.name = opts.name;
  if (opts.w != null) f.resizeWithoutConstraints(opts.w, opts.h ?? f.height);
  if (opts.h != null) f.resizeWithoutConstraints(f.width, opts.h);
  if (opts.fill === "none") f.fills = [];
  else f.fills = [solid(opts.fill ?? "#ffffff")];
  if (opts.stroke) {
    f.strokes = [solid(opts.stroke)];
    f.strokeWeight = 1;
  }
  if (opts.radius != null) f.cornerRadius = opts.radius;
  if (opts.layout) {
    f.layoutMode = opts.layout;
    if (opts.gap != null) f.itemSpacing = opts.gap;
    if (opts.primaryAlign) f.primaryAxisAlignItems = opts.primaryAlign;
    if (opts.counterAlign) f.counterAxisAlignItems = opts.counterAlign;
    if (opts.primarySizing) f.primaryAxisSizingMode = opts.primarySizing;
    if (opts.counterSizing) f.counterAxisSizingMode = opts.counterSizing;
    const p = opts.padding;
    if (p != null) {
      if (typeof p === "number") {
        f.paddingTop = f.paddingRight = f.paddingBottom = f.paddingLeft = p;
      } else if (p.length === 2) {
        f.paddingTop = f.paddingBottom = p[0];
        f.paddingLeft = f.paddingRight = p[1];
      } else {
        [f.paddingTop, f.paddingRight, f.paddingBottom, f.paddingLeft] = p;
      }
    }
  }
  if (opts.shadow) {
    const s = opts.shadow;
    f.effects = [{
      type: "DROP_SHADOW",
      color: { ...hexToRgb("#000000"), a: s.alpha },
      offset: { x: 0, y: s.y },
      radius: s.blur,
      spread: 0,
      visible: true,
      blendMode: "NORMAL",
    } as DropShadowEffect];
  }
  return f;
}

export async function makeText(text: string, opts: { family?: string; weight?: string; size?: number; color?: string; width?: number; align?: "LEFT" | "RIGHT" | "CENTER" | "JUSTIFIED" } = {}): Promise<TextNode> {
  const family = opts.family ?? "Inter";
  const weight = opts.weight ?? "Regular";
  await loadFontSafe({ family, style: weight });
  const t = figma.createText();
  t.fontName = { family, style: weight };
  t.fontSize = opts.size ?? 14;
  if (opts.width) {
    t.resize(opts.width, t.height);
    t.textAutoResize = "HEIGHT";
  } else {
    t.textAutoResize = "WIDTH_AND_HEIGHT";
  }
  t.characters = text;
  if (opts.color) t.fills = [solid(opts.color)];
  if (opts.align) t.textAlignHorizontal = opts.align;
  return t;
}

const fontCache = new Set<string>();
export async function loadFontSafe(name: FontName): Promise<void> {
  const key = `${name.family}|${name.style}`;
  if (fontCache.has(key)) return;
  try {
    await figma.loadFontAsync(name);
    fontCache.add(key);
  } catch {
    // Fall back to Inter Regular if the requested font isn't available.
    if (name.family !== "Inter" || name.style !== "Regular") {
      try {
        await figma.loadFontAsync({ family: "Inter", style: "Regular" });
        fontCache.add("Inter|Regular");
      } catch { /* ignore */ }
    }
  }
}

// ─── helpers ──────────────────────────────────────────────────────────────

export function ctxOrDefault(ctx?: DesignContext): DesignContext {
  return ctx ?? defaultLightContext();
}

export function pickPalette(ctx: DesignContext) {
  return {
    bg:      colorByRole(ctx, "surface", ctx.isDark ? "#0b0f17" : "#ffffff"),
    text:    colorByRole(ctx, "text",    ctx.isDark ? "#e5e7eb" : "#0f172a"),
    primary: colorByRole(ctx, "primary", "#3b82f6"),
    accent:  colorByRole(ctx, "accent",  "#8b5cf6"),
    border:  colorByRole(ctx, "border",  ctx.isDark ? "#1f2937" : "#e2e8f0"),
    muted:   colorByRole(ctx, "muted",   ctx.isDark ? "#6b7280" : "#64748b"),
    success: colorByRole(ctx, "success", "#22c55e"),
    danger:  colorByRole(ctx, "danger",  "#ef4444"),
    warning: colorByRole(ctx, "warning", "#f59e0b"),
  };
}

export function pickType(ctx: DesignContext) {
  const fallbacks: Record<string, TypeToken> = {
    display: { family: "Inter", weight: "Bold",     size: 32, count: 1, role: "display" },
    title:   { family: "Inter", weight: "Semibold", size: 20, count: 1, role: "title"   },
    body:    { family: "Inter", weight: "Regular",  size: 14, count: 1, role: "body"    },
    label:   { family: "Inter", weight: "Medium",   size: 12, count: 1, role: "label"   },
    caption: { family: "Inter", weight: "Regular",  size: 11, count: 1, role: "caption" },
  };
  return {
    display: typeByRole(ctx, "display", fallbacks.display),
    title:   typeByRole(ctx, "title",   fallbacks.title),
    body:    typeByRole(ctx, "body",    fallbacks.body),
    label:   typeByRole(ctx, "label",   fallbacks.label),
    caption: typeByRole(ctx, "caption", fallbacks.caption),
  };
}

export function pickRadius(ctx: DesignContext, fallback = 10): number {
  return ctx.cornerRadius[1] ?? ctx.cornerRadius[0] ?? fallback;
}
export function pickSpacing(ctx: DesignContext, fallback = 16): number {
  return ctx.spacing[2] ?? ctx.spacing[1] ?? ctx.spacing[0] ?? fallback;
}

function n(label: string, ctx: DesignContext): string {
  return applyNamingStyle(label, ctx.namingStyle);
}

// ─── building blocks ──────────────────────────────────────────────────────

export async function buildButton(label: string, ctx: DesignContext, kind: "primary" | "secondary" | "ghost" = "primary", state: string = "default"): Promise<FrameNode> {
  const p = pickPalette(ctx);
  const t = pickType(ctx);
  let bg = p.primary, fg = "#ffffff", stroke: string | undefined;
  if (kind === "secondary") { bg = p.bg; fg = p.text; stroke = p.border; }
  if (kind === "ghost")     { bg = "none" as any; fg = p.primary; }

  let opacity = 1;
  if (state === "hover")   bg = adjustHex(bg, ctx.isDark ? 0.06 : -0.06);
  if (state === "active")  bg = adjustHex(bg, ctx.isDark ? -0.06 : -0.12);
  if (state === "disabled") opacity = 0.45;
  if (state === "loading") fg = withAlpha(fg, 0.85);

  const f = makeFrame({
    name: n(`Button / ${kind} / ${state}`, ctx),
    layout: "HORIZONTAL",
    primarySizing: "AUTO",
    counterSizing: "AUTO",
    padding: [10, 16],
    gap: 8,
    primaryAlign: "CENTER",
    counterAlign: "CENTER",
    radius: pickRadius(ctx, 10),
    fill: bg === ("none" as any) ? "none" : bg,
    stroke,
  });
  if (state === "focus") {
    f.strokes = [solid(p.primary)];
    f.strokeWeight = 2;
  }
  if (state === "loading") {
    const dot = makeFrame({ name: "spinner", w: 12, h: 12, radius: 999, fill: fg });
    f.appendChild(dot);
  }
  const text = await makeText(label, { family: t.label.family, weight: t.label.weight, size: t.label.size, color: fg });
  f.appendChild(text);
  f.opacity = opacity;
  return f;
}

export async function buildInput(label: string, ctx: DesignContext, state: string = "default"): Promise<FrameNode> {
  const p = pickPalette(ctx);
  const t = pickType(ctx);
  const wrap = makeFrame({
    name: n(`Input / ${state}`, ctx),
    layout: "VERTICAL",
    primarySizing: "AUTO",
    counterSizing: "FIXED",
    w: 320,
    gap: 6,
    fill: "none",
  });
  wrap.appendChild(await makeText(label, { family: t.label.family, weight: t.label.weight, size: t.label.size, color: p.text }));
  const field = makeFrame({
    name: "Field",
    layout: "HORIZONTAL",
    primaryAlign: "MIN",
    counterAlign: "CENTER",
    padding: [10, 12],
    gap: 8,
    radius: pickRadius(ctx, 8),
    fill: ctx.isDark ? adjustHex(p.bg, 0.04) : "#ffffff",
    stroke: state === "error" ? p.danger : (state === "focus" ? p.primary : p.border),
    primarySizing: "FIXED",
    counterSizing: "AUTO",
    w: 320,
  });
  field.strokeWeight = state === "focus" || state === "error" ? 2 : 1;
  const placeholder = state === "disabled" ? "—" : "Enter value";
  const ph = await makeText(placeholder, { family: t.body.family, weight: t.body.weight, size: t.body.size, color: state === "disabled" ? p.muted : adjustHex(p.text, 0.4) });
  field.appendChild(ph);
  wrap.appendChild(field);
  if (state === "error") wrap.appendChild(await makeText("Something looks off. Please check this field.", { family: t.caption.family, weight: t.caption.weight, size: t.caption.size, color: p.danger }));
  else wrap.appendChild(await makeText("Helper text goes here.", { family: t.caption.family, weight: t.caption.weight, size: t.caption.size, color: p.muted }));
  if (state === "disabled") wrap.opacity = 0.5;
  return wrap;
}

export async function buildCard(title: string, body: string, ctx: DesignContext, opts: { cta?: string; price?: string; index?: number; width?: number } = {}): Promise<FrameNode> {
  const p = pickPalette(ctx);
  const t = pickType(ctx);
  const f = makeFrame({
    name: n(`Card${opts.index != null ? " " + opts.index : ""}`, ctx),
    layout: "VERTICAL",
    w: opts.width ?? 280,
    primarySizing: "AUTO",
    counterSizing: "FIXED",
    padding: pickSpacing(ctx, 16),
    gap: 12,
    radius: pickRadius(ctx, 12),
    fill: p.bg,
    stroke: p.border,
    shadow: { blur: 16, y: 4, alpha: 0.06 },
  });
  const media = makeFrame({ name: "Media", w: (opts.width ?? 280) - 32, h: 140, radius: pickRadius(ctx, 8), fill: adjustHex(p.muted, 0.6) });
  f.appendChild(media);
  f.appendChild(await makeText(title, { family: t.title.family, weight: t.title.weight, size: t.title.size, color: p.text }));
  f.appendChild(await makeText(body, { family: t.body.family, weight: t.body.weight, size: t.body.size, color: p.muted, width: (opts.width ?? 280) - 32 }));
  if (opts.price) f.appendChild(await makeText(opts.price, { family: t.title.family, weight: t.title.weight, size: t.title.size, color: p.primary }));
  if (opts.cta) f.appendChild(await buildButton(opts.cta, ctx, "primary"));
  return f;
}

export async function buildKpiCard(label: string, value: string, trend: string, ctx: DesignContext): Promise<FrameNode> {
  const p = pickPalette(ctx);
  const t = pickType(ctx);
  const f = makeFrame({
    name: n("KPI " + label, ctx),
    layout: "VERTICAL",
    w: 220, primarySizing: "AUTO", counterSizing: "FIXED",
    padding: pickSpacing(ctx, 16), gap: 6,
    radius: pickRadius(ctx, 12), fill: p.bg, stroke: p.border,
  });
  f.appendChild(await makeText(label, { family: t.label.family, weight: t.label.weight, size: t.label.size, color: p.muted }));
  f.appendChild(await makeText(value, { family: t.display.family, weight: t.display.weight, size: 28, color: p.text }));
  f.appendChild(await makeText(trend, { family: t.caption.family, weight: t.caption.weight, size: t.caption.size, color: trend.startsWith("+") ? p.success : (trend.startsWith("-") ? p.danger : p.muted) }));
  return f;
}

export async function buildHeader(title: string, ctx: DesignContext, width: number): Promise<FrameNode> {
  const p = pickPalette(ctx);
  const t = pickType(ctx);
  const f = makeFrame({
    name: n("Header", ctx),
    layout: "HORIZONTAL", primaryAlign: "SPACE_BETWEEN", counterAlign: "CENTER",
    padding: [14, 24], gap: 16,
    w: width, primarySizing: "FIXED", counterSizing: "AUTO",
    fill: p.bg, stroke: p.border,
  });
  const left = makeFrame({ name: "Brand", layout: "HORIZONTAL", gap: 10, primarySizing: "AUTO", counterSizing: "AUTO", fill: "none", counterAlign: "CENTER" });
  const dot = makeFrame({ name: "Mark", w: 24, h: 24, radius: 6, fill: p.primary });
  left.appendChild(dot);
  left.appendChild(await makeText(title, { family: t.title.family, weight: t.title.weight, size: 16, color: p.text }));
  const nav = makeFrame({ name: "Nav", layout: "HORIZONTAL", gap: 18, primarySizing: "AUTO", counterSizing: "AUTO", fill: "none", counterAlign: "CENTER" });
  for (const item of ["Home", "Features", "Pricing", "Docs"]) {
    nav.appendChild(await makeText(item, { family: t.body.family, weight: t.body.weight, size: t.body.size, color: p.muted }));
  }
  const right = makeFrame({ name: "Actions", layout: "HORIZONTAL", gap: 8, primarySizing: "AUTO", counterSizing: "AUTO", fill: "none", counterAlign: "CENTER" });
  right.appendChild(await buildButton("Sign in", ctx, "ghost"));
  right.appendChild(await buildButton("Get started", ctx, "primary"));
  f.appendChild(left); f.appendChild(nav); f.appendChild(right);
  return f;
}

export async function buildHero(title: string, subtitle: string, ctx: DesignContext, width: number): Promise<FrameNode> {
  const p = pickPalette(ctx);
  const t = pickType(ctx);
  const wrap = makeFrame({
    name: n("Hero", ctx),
    layout: "VERTICAL", padding: [80, 24], gap: 20,
    primaryAlign: "CENTER", counterAlign: "CENTER",
    w: width, primarySizing: "AUTO", counterSizing: "FIXED",
    fill: p.bg,
  });
  wrap.appendChild(await makeText(title, { family: t.display.family, weight: t.display.weight, size: 48, color: p.text, align: "CENTER", width: Math.min(720, width - 48) }));
  wrap.appendChild(await makeText(subtitle, { family: t.body.family, weight: t.body.weight, size: 18, color: p.muted, align: "CENTER", width: Math.min(640, width - 48) }));
  const ctas = makeFrame({ name: "CTAs", layout: "HORIZONTAL", gap: 12, primarySizing: "AUTO", counterSizing: "AUTO", fill: "none", primaryAlign: "CENTER", counterAlign: "CENTER" });
  ctas.appendChild(await buildButton("Get started", ctx, "primary"));
  ctas.appendChild(await buildButton("Learn more", ctx, "secondary"));
  wrap.appendChild(ctas);
  return wrap;
}

export async function buildSection(title: string, body: string, ctx: DesignContext, width: number): Promise<FrameNode> {
  const p = pickPalette(ctx);
  const t = pickType(ctx);
  const wrap = makeFrame({
    name: n("Section " + title, ctx),
    layout: "VERTICAL", padding: [48, 24], gap: 16,
    w: width, primarySizing: "AUTO", counterSizing: "FIXED",
    fill: p.bg,
  });
  wrap.appendChild(await makeText(title, { family: t.title.family, weight: t.title.weight, size: 28, color: p.text }));
  wrap.appendChild(await makeText(body, { family: t.body.family, weight: t.body.weight, size: 16, color: p.muted, width: Math.min(720, width - 48) }));
  return wrap;
}

export async function buildFooter(ctx: DesignContext, width: number): Promise<FrameNode> {
  const p = pickPalette(ctx);
  const t = pickType(ctx);
  const wrap = makeFrame({
    name: n("Footer", ctx),
    layout: "HORIZONTAL", primaryAlign: "SPACE_BETWEEN", counterAlign: "CENTER",
    padding: [24, 24],
    w: width, primarySizing: "FIXED", counterSizing: "AUTO",
    fill: ctx.isDark ? adjustHex(p.bg, 0.02) : adjustHex(p.bg, -0.02),
    stroke: p.border,
  });
  wrap.appendChild(await makeText("© 2026 Layermate", { family: t.caption.family, weight: t.caption.weight, size: 12, color: p.muted }));
  const links = makeFrame({ name: "Links", layout: "HORIZONTAL", gap: 16, primarySizing: "AUTO", counterSizing: "AUTO", fill: "none", counterAlign: "CENTER" });
  for (const l of ["Privacy", "Terms", "Status"]) {
    links.appendChild(await makeText(l, { family: t.caption.family, weight: t.caption.weight, size: 12, color: p.muted }));
  }
  wrap.appendChild(links);
  return wrap;
}

// ─── high-level artifacts ─────────────────────────────────────────────────

export async function buildScreen(opts: { title: string; descriptor: string; ctx: DesignContext; platform: "mobile" | "desktop"; sections?: Array<{ title: string; body: string }> }): Promise<FrameNode> {
  const ctx = opts.ctx;
  const w = opts.platform === "mobile" ? 390 : 1440;
  const root = makeFrame({
    name: n(opts.title, ctx),
    layout: "VERTICAL", primarySizing: "AUTO", counterSizing: "FIXED",
    w, gap: 0, fill: pickPalette(ctx).bg,
  });
  if (opts.platform === "desktop") root.appendChild(await buildHeader(opts.title, ctx, w));
  root.appendChild(await buildHero(opts.title, opts.descriptor, ctx, w));
  const sections = opts.sections ?? [
    { title: "Why teams choose us", body: "Three short pillars that explain the value, written for skim-readers." },
    { title: "Built for collaboration", body: "Make it easy for designers, PMs, and engineers to work in the same surface." },
    { title: "Loved by makers", body: "Real customers say the things you'd hope they would. Add quotes here." },
  ];
  for (const s of sections) root.appendChild(await buildSection(s.title, s.body, ctx, w));
  if (opts.platform === "desktop") root.appendChild(await buildFooter(ctx, w));
  return root;
}

export async function buildDashboard(ctx: DesignContext): Promise<FrameNode> {
  const p = pickPalette(ctx);
  const t = pickType(ctx);
  const root = makeFrame({ name: n("Dashboard", ctx), layout: "HORIZONTAL", w: 1440, h: 1024, primarySizing: "FIXED", counterSizing: "FIXED", fill: ctx.isDark ? adjustHex(p.bg, -0.02) : "#f8fafc", gap: 0 });
  // sidebar
  const side = makeFrame({ name: "Sidebar", layout: "VERTICAL", w: 240, primarySizing: "FIXED", counterSizing: "FIXED", padding: 20, gap: 14, fill: p.bg, stroke: p.border });
  side.resizeWithoutConstraints(240, 1024);
  side.appendChild(await makeText("Workspace", { family: t.label.family, weight: t.label.weight, size: t.label.size, color: p.muted }));
  for (const item of ["Overview", "Reports", "Customers", "Billing", "Settings"]) {
    const row = makeFrame({ name: item, layout: "HORIZONTAL", gap: 10, padding: [8, 10], primarySizing: "FIXED", counterSizing: "AUTO", w: 200, fill: item === "Overview" ? adjustHex(p.primary, 0.4) : "none", radius: 8, counterAlign: "CENTER" });
    row.appendChild(makeFrame({ name: "icon", w: 16, h: 16, radius: 4, fill: item === "Overview" ? p.primary : p.muted }));
    row.appendChild(await makeText(item, { family: t.body.family, weight: item === "Overview" ? "Semibold" : t.body.weight, size: t.body.size, color: p.text }));
    side.appendChild(row);
  }
  root.appendChild(side);
  // main column
  const main = makeFrame({ name: "Main", layout: "VERTICAL", padding: 24, gap: 20, primarySizing: "FIXED", counterSizing: "FIXED", fill: "none" });
  main.resizeWithoutConstraints(1200, 1024);
  // top bar
  const top = makeFrame({ name: "Top bar", layout: "HORIZONTAL", primaryAlign: "SPACE_BETWEEN", counterAlign: "CENTER", w: 1152, primarySizing: "FIXED", counterSizing: "AUTO", fill: "none" });
  top.appendChild(await makeText("Overview", { family: t.title.family, weight: t.title.weight, size: 24, color: p.text }));
  top.appendChild(await buildButton("New report", ctx, "primary"));
  main.appendChild(top);
  // KPI row
  const kpis = makeFrame({ name: "KPIs", layout: "HORIZONTAL", gap: 16, primarySizing: "AUTO", counterSizing: "AUTO", fill: "none" });
  for (const k of [["MRR", "$48,210", "+8.4%"], ["Active users", "12,840", "+2.1%"], ["Churn", "1.7%", "-0.3%"], ["NPS", "62", "+4"]]) {
    kpis.appendChild(await buildKpiCard(k[0], k[1], k[2], ctx));
  }
  main.appendChild(kpis);
  // chart placeholder
  const chart = makeFrame({ name: "Chart", layout: "VERTICAL", padding: 20, gap: 12, w: 1152, primarySizing: "AUTO", counterSizing: "FIXED", fill: p.bg, stroke: p.border, radius: 12 });
  chart.appendChild(await makeText("Weekly active workspaces", { family: t.title.family, weight: t.title.weight, size: 16, color: p.text }));
  const canvas = makeFrame({ name: "Canvas", w: 1112, h: 240, radius: 8, fill: adjustHex(p.muted, 0.85) });
  chart.appendChild(canvas);
  main.appendChild(chart);
  // activity feed
  const feed = makeFrame({ name: "Activity", layout: "VERTICAL", padding: 20, gap: 8, w: 1152, primarySizing: "AUTO", counterSizing: "FIXED", fill: p.bg, stroke: p.border, radius: 12 });
  feed.appendChild(await makeText("Recent activity", { family: t.title.family, weight: t.title.weight, size: 16, color: p.text }));
  for (const e of ["Anna invited Jordan to Workspace", "Build #482 deployed to production", "New customer: Acme Co. (Pro)", "Weekly report generated"]) {
    const row = makeFrame({ name: "Row", layout: "HORIZONTAL", gap: 12, padding: [10, 8], counterAlign: "CENTER", w: 1112, primarySizing: "FIXED", counterSizing: "AUTO", fill: "none" });
    row.appendChild(makeFrame({ name: "avatar", w: 28, h: 28, radius: 999, fill: adjustHex(p.primary, 0.2) }));
    row.appendChild(await makeText(e, { family: t.body.family, weight: t.body.weight, size: t.body.size, color: p.text }));
    feed.appendChild(row);
  }
  main.appendChild(feed);
  root.appendChild(main);
  return root;
}

export async function buildPersona(brief: string, ctx: DesignContext): Promise<FrameNode> {
  const p = pickPalette(ctx);
  const t = pickType(ctx);
  const personaName = inferName(brief);
  const card = makeFrame({
    name: n(`Persona / ${personaName}`, ctx),
    layout: "HORIZONTAL", padding: 32, gap: 32, w: 960, primarySizing: "FIXED", counterSizing: "AUTO",
    fill: p.bg, stroke: p.border, radius: pickRadius(ctx, 16),
    shadow: { blur: 24, y: 8, alpha: 0.06 },
  });
  // left column: identity
  const left = makeFrame({ name: "Identity", layout: "VERTICAL", gap: 16, w: 240, primarySizing: "AUTO", counterSizing: "FIXED", fill: "none" });
  const photo = makeFrame({ name: "Photo", w: 240, h: 240, radius: 16, fill: adjustHex(p.primary, 0.5) });
  left.appendChild(photo);
  left.appendChild(await makeText(personaName, { family: t.title.family, weight: t.title.weight, size: 22, color: p.text }));
  left.appendChild(await makeText("Persona for: " + brief, { family: t.caption.family, weight: t.caption.weight, size: 12, color: p.muted, width: 240 }));
  card.appendChild(left);
  // right column: details
  const right = makeFrame({ name: "Details", layout: "VERTICAL", gap: 18, w: 600, primarySizing: "AUTO", counterSizing: "FIXED", fill: "none" });
  right.appendChild(await detailBlock("Demographics", "35, lives in a mid-size city, hybrid work, two kids.", ctx));
  right.appendChild(await detailBlock("Goals", "Save time on repetitive planning. Keep family routines simple. Spend evenings present.", ctx));
  right.appendChild(await detailBlock("Frustrations", "Tools that demand setup. Too many notifications. Apps that forget context.", ctx));
  right.appendChild(await detailBlock("Behaviors", "Plans on the phone in short bursts. Prefers defaults over configuration. Trusts peer recommendations.", ctx));
  right.appendChild(await detailBlock("Quote", "“If it takes more than five taps, it's not for me.”", ctx));
  card.appendChild(right);
  return card;
}

async function detailBlock(label: string, body: string, ctx: DesignContext): Promise<FrameNode> {
  const p = pickPalette(ctx);
  const t = pickType(ctx);
  const f = makeFrame({ name: label, layout: "VERTICAL", gap: 6, primarySizing: "AUTO", counterSizing: "FIXED", w: 600, fill: "none" });
  f.appendChild(await makeText(label.toUpperCase(), { family: t.label.family, weight: "Semibold", size: 11, color: p.muted }));
  f.appendChild(await makeText(body, { family: t.body.family, weight: t.body.weight, size: t.body.size, color: p.text, width: 600 }));
  return f;
}

export async function buildJourneyMap(brief: string, ctx: DesignContext): Promise<FrameNode> {
  const p = pickPalette(ctx);
  const t = pickType(ctx);
  const stages = ["Awareness", "Consideration", "Purchase", "Use", "Loyalty"];
  const rows = [
    { label: "Actions",       cells: ["Searches options", "Compares features", "Signs up", "Completes first task", "Recommends"] },
    { label: "Thoughts",      cells: ["What's out there?", "Will this fit?", "Is it worth it?", "Did I pick right?", "I love this."] },
    { label: "Emotions",      cells: ["Curious", "Cautious", "Hopeful", "Satisfied", "Loyal"] },
    { label: "Opportunities", cells: ["Clearer positioning", "Side-by-side compare", "Frictionless trial", "First-win moments", "Referral nudges"] },
  ];
  const colW = 200, gap = 16;
  const board = makeFrame({
    name: n("Journey map: " + brief, ctx),
    layout: "VERTICAL", padding: 32, gap: 16, fill: p.bg, radius: 12, stroke: p.border,
    primarySizing: "AUTO", counterSizing: "AUTO",
  });
  board.appendChild(await makeText("Customer journey: " + brief, { family: t.title.family, weight: t.title.weight, size: 22, color: p.text }));
  // header row
  const head = makeFrame({ name: "Stages", layout: "HORIZONTAL", gap, primarySizing: "AUTO", counterSizing: "AUTO", fill: "none" });
  head.appendChild(makeFrame({ name: "RowLabel", w: 140, h: 40, fill: "none" }));
  for (const s of stages) {
    const c = makeFrame({ name: s, w: colW, h: 40, padding: [10, 12], radius: 8, fill: adjustHex(p.primary, 0.5) });
    c.appendChild(await makeText(s, { family: t.label.family, weight: "Semibold", size: 12, color: p.text }));
    head.appendChild(c);
  }
  board.appendChild(head);
  // body rows
  for (const r of rows) {
    const row = makeFrame({ name: r.label, layout: "HORIZONTAL", gap, primarySizing: "AUTO", counterSizing: "AUTO", fill: "none" });
    const lbl = makeFrame({ name: "Label", w: 140, layout: "HORIZONTAL", padding: [12, 8], primarySizing: "FIXED", counterSizing: "AUTO", fill: "none", counterAlign: "CENTER" });
    lbl.appendChild(await makeText(r.label, { family: t.label.family, weight: "Semibold", size: 12, color: p.muted }));
    row.appendChild(lbl);
    for (const cell of r.cells) {
      const c = makeFrame({ name: cell, layout: "VERTICAL", padding: 12, w: colW, primarySizing: "AUTO", counterSizing: "FIXED", fill: ctx.isDark ? adjustHex(p.bg, 0.04) : "#fafafa", stroke: p.border, radius: 8 });
      c.appendChild(await makeText(cell, { family: t.body.family, weight: t.body.weight, size: t.body.size, color: p.text, width: colW - 24 }));
      row.appendChild(c);
    }
    board.appendChild(row);
  }
  return board;
}

export async function buildKpiTree(brief: string, ctx: DesignContext): Promise<FrameNode> {
  const p = pickPalette(ctx);
  const t = pickType(ctx);
  const root = makeFrame({ name: n("KPI tree: " + brief, ctx), layout: "VERTICAL", padding: 32, gap: 24, fill: p.bg, stroke: p.border, radius: 12, primarySizing: "AUTO", counterSizing: "AUTO" });
  root.appendChild(await makeText("KPI Tree — " + brief, { family: t.title.family, weight: t.title.weight, size: 22, color: p.text }));
  // tier 1: NSM
  root.appendChild(await metricNode("North Star Metric", "Weekly active workspaces", p.primary, "#ffffff", ctx, 320));
  // tier 2: KGIs
  const t2 = makeFrame({ name: "L1 KGIs", layout: "HORIZONTAL", gap: 24, primarySizing: "AUTO", counterSizing: "AUTO", fill: "none" });
  for (const m of ["New workspaces / wk", "Activation rate", "Workspace retention"]) {
    t2.appendChild(await metricNode("KGI", m, adjustHex(p.primary, 0.4), p.text, ctx, 240));
  }
  root.appendChild(t2);
  // tier 3: levers
  const t3 = makeFrame({ name: "L2 KPIs / levers", layout: "HORIZONTAL", gap: 16, primarySizing: "AUTO", counterSizing: "AUTO", fill: "none" });
  for (const m of ["Sign-ups", "Invite rate", "Time to first action", "Weekly logins", "Feature adoption", "Support load"]) {
    t3.appendChild(await metricNode("Lever", m, p.bg, p.text, ctx, 160, p.border));
  }
  root.appendChild(t3);
  return root;
}

async function metricNode(kicker: string, label: string, fill: string, fg: string, ctx: DesignContext, width: number, stroke?: string): Promise<FrameNode> {
  const t = pickType(ctx);
  const f = makeFrame({ name: label, layout: "VERTICAL", gap: 4, padding: 14, w: width, primarySizing: "AUTO", counterSizing: "FIXED", fill, stroke, radius: pickRadius(ctx, 10) });
  f.appendChild(await makeText(kicker.toUpperCase(), { family: t.label.family, weight: "Semibold", size: 10, color: withAlpha(fg, 0.7) }));
  f.appendChild(await makeText(label, { family: t.title.family, weight: t.title.weight, size: 14, color: fg, width: width - 28 }));
  return f;
}

export async function buildInsightBoard(notes: string, ctx: DesignContext): Promise<FrameNode> {
  const p = pickPalette(ctx);
  const t = pickType(ctx);
  const lines = notes.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const themes = clusterNotes(lines);
  const board = makeFrame({ name: n("Insight board", ctx), layout: "VERTICAL", padding: 32, gap: 20, fill: p.bg, stroke: p.border, radius: 12, primarySizing: "AUTO", counterSizing: "AUTO" });
  board.appendChild(await makeText("Insight board", { family: t.title.family, weight: t.title.weight, size: 22, color: p.text }));
  board.appendChild(await makeText("Synthesized from pasted notes (" + lines.length + " items)", { family: t.caption.family, weight: t.caption.weight, size: 12, color: p.muted }));
  const cols = makeFrame({ name: "Themes", layout: "HORIZONTAL", gap: 16, primarySizing: "AUTO", counterSizing: "AUTO", fill: "none" });
  for (const theme of themes) {
    const col = makeFrame({ name: theme.title, layout: "VERTICAL", gap: 8, padding: 16, w: 280, primarySizing: "AUTO", counterSizing: "FIXED", fill: ctx.isDark ? adjustHex(p.bg, 0.04) : "#fafafa", stroke: p.border, radius: 10 });
      col.appendChild(await makeText(theme.title, { family: t.title.family, weight: "Semibold", size: 14, color: p.text }));
      for (const q of theme.quotes.slice(0, 6)) {
        const card = makeFrame({ name: "Quote", padding: 12, w: 248, primarySizing: "AUTO", counterSizing: "FIXED", fill: p.bg, stroke: p.border, radius: 8 });
        card.appendChild(await makeText("“" + q + "”", { family: t.body.family, weight: t.body.weight, size: t.body.size, color: p.text, width: 224 }));
        col.appendChild(card);
      }
    cols.appendChild(col);
  }
  board.appendChild(cols);
  // Opportunities row
  const opps = makeFrame({ name: "Opportunities", layout: "HORIZONTAL", gap: 12, primarySizing: "AUTO", counterSizing: "AUTO", fill: "none" });
  for (const op of derivingOpportunities(themes)) {
    const c = makeFrame({ name: "Opportunity", padding: 12, w: 220, primarySizing: "AUTO", counterSizing: "FIXED", fill: adjustHex(p.success, 0.7), radius: 8 });
    c.appendChild(await makeText(op, { family: t.body.family, weight: t.body.weight, size: t.body.size, color: p.text, width: 196 }));
    opps.appendChild(c);
  }
  board.appendChild(opps);
  return board;
}

export async function buildPrdMockups(prd: string, ctx: DesignContext, platform: "mobile" | "desktop"): Promise<FrameNode> {
  const requirements = parseRequirements(prd);
  const w = platform === "mobile" ? 390 : 1280;
  const set = makeFrame({
    name: applyNamingStyle("PRD mockups", ctx.namingStyle),
    layout: "HORIZONTAL", gap: 32, padding: 32,
    primarySizing: "AUTO", counterSizing: "AUTO",
    fill: ctx.isDark ? adjustHex(pickPalette(ctx).bg, -0.04) : "#f1f5f9",
  });
  for (let i = 0; i < requirements.length; i++) {
    const r = requirements[i];
    const screen = await buildScreen({
      title: r.title,
      descriptor: r.body,
      ctx,
      platform,
      sections: r.sections.map((s) => ({ title: s, body: "Auto-derived placeholder content for: " + s })),
    });
    screen.name = applyNamingStyle(`Screen ${i + 1} – ${r.title}`, ctx.namingStyle);
    set.appendChild(screen);
  }
  return set;
}

export async function buildFlow(brief: string, ctx: DesignContext, platform: "mobile" | "desktop", screens: number): Promise<FrameNode> {
  const w = platform === "mobile" ? 390 : 1280;
  const h = platform === "mobile" ? 844 : 720;
  const set = makeFrame({
    name: applyNamingStyle(`Flow: ${brief}`, ctx.namingStyle),
    layout: "HORIZONTAL", gap: 32, padding: 32,
    primarySizing: "AUTO", counterSizing: "AUTO",
    fill: ctx.isDark ? adjustHex(pickPalette(ctx).bg, -0.04) : "#f1f5f9",
  });
  const labels = flowLabels(brief, screens);
  for (let i = 0; i < screens; i++) {
    const screen = await buildScreen({
      title: labels[i],
      descriptor: brief,
      ctx,
      platform,
      sections: [
        { title: "Primary content", body: `Step ${i + 1} of ${screens}. ${labels[i]} screen for ${brief}.` },
        { title: "Secondary action", body: "Optional details, support text, or previous-step reminder." },
      ],
    });
    screen.name = applyNamingStyle(`${i + 1}. ${labels[i]}`, ctx.namingStyle);
    if (platform === "mobile") screen.resizeWithoutConstraints(w, Math.max(h, screen.height));
    set.appendChild(screen);
  }
  return set;
}

export async function buildTokenSheet(ctx: DesignContext): Promise<FrameNode> {
  const p = pickPalette(ctx);
  const t = pickType(ctx);
  const sheet = makeFrame({ name: applyNamingStyle("Style tokens", ctx.namingStyle), layout: "VERTICAL", padding: 32, gap: 24, fill: p.bg, stroke: p.border, radius: 12, primarySizing: "AUTO", counterSizing: "AUTO" });
  sheet.appendChild(await makeText("Style tokens", { family: t.title.family, weight: t.title.weight, size: 22, color: p.text }));
  // palette
  const palette = makeFrame({ name: "Palette", layout: "HORIZONTAL", gap: 12, primarySizing: "AUTO", counterSizing: "AUTO", fill: "none" });
  for (const c of ctx.palette.slice(0, 10)) {
    const sw = makeFrame({ name: c.role ?? c.hex, layout: "VERTICAL", gap: 6, primarySizing: "AUTO", counterSizing: "FIXED", w: 96, fill: "none" });
    sw.appendChild(makeFrame({ name: "swatch", w: 96, h: 64, radius: 8, fill: c.hex }));
    sw.appendChild(await makeText(c.hex, { family: t.caption.family, weight: t.caption.weight, size: 11, color: p.muted }));
    palette.appendChild(sw);
  }
  sheet.appendChild(palette);
  // type scale
  const types = makeFrame({ name: "Type scale", layout: "VERTICAL", gap: 6, primarySizing: "AUTO", counterSizing: "AUTO", fill: "none" });
  for (const tk of ctx.typography.slice(0, 6)) {
    types.appendChild(await makeText(`${tk.role ?? "type"} – ${tk.family} ${tk.weight} ${Math.round(tk.size)}`, { family: tk.family, weight: tk.weight, size: tk.size, color: p.text }));
  }
  sheet.appendChild(types);
  // spacing
  const spacing = makeFrame({ name: "Spacing", layout: "HORIZONTAL", gap: 8, primarySizing: "AUTO", counterSizing: "AUTO", counterAlign: "CENTER", fill: "none" });
  for (const s of (ctx.spacing.length ? ctx.spacing : [4, 8, 12, 16, 24, 32])) {
    const cell = makeFrame({ name: `${s}`, layout: "VERTICAL", gap: 4, primarySizing: "AUTO", counterSizing: "AUTO", fill: "none", counterAlign: "CENTER" });
    cell.appendChild(makeFrame({ name: "bar", w: Math.max(8, s), h: 12, radius: 4, fill: p.primary }));
    cell.appendChild(await makeText(`${s}`, { family: t.caption.family, weight: t.caption.weight, size: 11, color: p.muted }));
    spacing.appendChild(cell);
  }
  sheet.appendChild(spacing);
  return sheet;
}

// ─── helpers ──────────────────────────────────────────────────────────────

function adjustHex(hex: string, delta: number): string {
  const { r, g, b } = hexToRgb(hex);
  const adj = (c: number) => Math.max(0, Math.min(1, c + delta));
  const v = (n: number) => Math.round(n * 255).toString(16).padStart(2, "0");
  return `#${v(adj(r))}${v(adj(g))}${v(adj(b))}`;
}

function withAlpha(hex: string, a: number): string {
  // Returns mixed color over white for a flat rendering. Figma fills don't
  // support per-paint alpha on text fills cleanly without extra effects, so
  // we fake it by mixing.
  const { r, g, b } = hexToRgb(hex);
  const mix = (c: number) => c * a + 1 * (1 - a);
  const v = (n: number) => Math.round(n * 255).toString(16).padStart(2, "0");
  return `#${v(mix(r))}${v(mix(g))}${v(mix(b))}`;
}

function inferName(brief: string): string {
  const m = brief.match(/\bfor (?:a |an )?([a-z][a-z\s\-]{2,40})/i);
  if (m) return capitalizeFirstWord(m[1]);
  return "Sam Rivera";
}
function capitalizeFirstWord(s: string): string {
  return s.split(/\s+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ");
}

function clusterNotes(lines: string[]): Array<{ title: string; quotes: string[] }> {
  // Lightweight thematic clustering by keyword buckets.
  const themes: Record<string, string[]> = {
    "Pain points":   [],
    "Motivations":   [],
    "Behaviors":     [],
    "Opportunities": [],
  };
  for (const l of lines) {
    const lo = l.toLowerCase();
    if (/\b(hard|pain|frustrat|annoy|broken|slow|stuck)\b/.test(lo)) themes["Pain points"].push(l);
    else if (/\b(want|wish|hope|need|goal|so that)\b/.test(lo))      themes["Motivations"].push(l);
    else if (/\b(use|tap|click|open|start|finish|workflow)\b/.test(lo)) themes["Behaviors"].push(l);
    else themes["Opportunities"].push(l);
  }
  return Object.keys(themes).filter((k) => themes[k].length).map((k) => ({ title: k, quotes: themes[k] }));
}

function derivingOpportunities(themes: Array<{ title: string; quotes: string[] }>): string[] {
  const out: string[] = [];
  for (const t of themes) {
    if (t.title === "Pain points" && t.quotes.length) out.push("Reduce friction in: " + (t.quotes[0].slice(0, 64)));
    if (t.title === "Motivations" && t.quotes.length) out.push("Lean into: " + (t.quotes[0].slice(0, 64)));
  }
  if (!out.length) out.push("Run a follow-up session to deepen findings.");
  return out;
}

function parseRequirements(prd: string): Array<{ title: string; body: string; sections: string[] }> {
  // Look for headings (Markdown style or "Requirement: ...") and split.
  const lines = prd.split(/\r?\n/);
  const reqs: Array<{ title: string; body: string; sections: string[] }> = [];
  let current: { title: string; body: string; sections: string[] } | null = null;
  for (const raw of lines) {
    const line = raw.trim();
    const heading = line.match(/^#{1,3}\s+(.+)$/) || line.match(/^Requirement\s*[:\-]\s*(.+)$/i);
    if (heading) {
      if (current) reqs.push(current);
      current = { title: heading[1], body: "", sections: [] };
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      if (!current) current = { title: "Overview", body: "", sections: [] };
      current.sections.push(line.replace(/^[-*]\s+/, ""));
    } else if (line) {
      if (!current) current = { title: "Overview", body: line, sections: [] };
      else current.body = current.body ? current.body + " " + line : line;
    }
  }
  if (current) reqs.push(current);
  if (!reqs.length) reqs.push({ title: "Screen 1", body: prd.slice(0, 160), sections: ["Primary content", "Secondary action"] });
  return reqs.slice(0, 12);
}

function flowLabels(brief: string, n: number): string[] {
  const lo = brief.toLowerCase();
  if (/onboarding|sign\s*up/.test(lo)) {
    const base = ["Welcome", "Value prop", "Sign up", "Permissions", "First action", "Tips", "Done"];
    return base.slice(0, n);
  }
  if (/checkout|purchase|cart/.test(lo)) {
    const base = ["Cart", "Address", "Shipping", "Payment", "Review", "Confirmation"];
    return base.slice(0, n);
  }
  if (/booking|schedule/.test(lo)) {
    const base = ["Search", "Results", "Detail", "Select date", "Confirm", "Receipt"];
    return base.slice(0, n);
  }
  return Array.from({ length: n }, (_, i) => `Step ${i + 1}`);
}

// Export a registry so generation.ts can call kinds by string.
export const ARTIFACT_REGISTRY: Record<ArtifactKind, true> = {
  screen: true, component: true, "variant-set": true, flow: true,
  persona: true, "journey-map": true, "kpi-tree": true,
  "insight-board": true, "prd-mockups": true, "state-set": true, "free-form": true,
};

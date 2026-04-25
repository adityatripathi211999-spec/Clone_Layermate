// ─────────────────────────────────────────────────────────────────────────────
// Layermate / src/variants.ts
// Bulk variant generation. Two paths:
//   1. With a seed selection: clone the seed N times and apply structured
//      mutations (radius / color / density / weight) so variants stay related.
//   2. Without a seed: generate N descriptor-shaped variants from primitives.
// Variants are arranged side-by-side under a parent frame for easy compare.
// ─────────────────────────────────────────────────────────────────────────────

import { DesignContext } from "./models";
import { applyNamingStyle } from "./naming";
import {
  buildButton, buildCard, buildKpiCard,
  makeFrame, makeText, pickPalette, pickSpacing,
} from "./artifacts";

export interface VariantOptions {
  ctx: DesignContext;
  count: number;
  descriptor?: string;        // free-form: "pricing card", "modal", etc.
  seed?: SceneNode;
}

export async function generateVariants(opts: VariantOptions): Promise<FrameNode> {
  const ctx = opts.ctx;
  const p = pickPalette(ctx);
  const wrap = makeFrame({
    name: applyNamingStyle(`Variants${opts.descriptor ? ": " + opts.descriptor : ""}`, ctx.namingStyle),
    layout: "HORIZONTAL", gap: pickSpacing(ctx, 16), padding: pickSpacing(ctx, 24),
    primarySizing: "AUTO", counterSizing: "AUTO",
    fill: ctx.isDark ? p.bg : "#fafafa", stroke: p.border, radius: 12,
  });

  for (let i = 0; i < opts.count; i++) {
    let node: SceneNode;
    if (opts.seed) {
      const cloned = opts.seed.clone() as SceneNode;
      cloned.name = applyNamingStyle(`${opts.seed.name} – v${i + 1}`, ctx.namingStyle);
      mutateVariant(cloned, i, ctx);
      node = cloned;
    } else {
      node = await buildDescriptorVariant(opts.descriptor ?? "card", i, ctx);
    }
    const cell = makeFrame({
      name: applyNamingStyle(`Variant ${i + 1}`, ctx.namingStyle),
      layout: "VERTICAL", gap: 8, padding: pickSpacing(ctx, 8),
      primarySizing: "AUTO", counterSizing: "AUTO",
      fill: "none",
    });
    cell.appendChild(await label(`v${i + 1}`, ctx));
    cell.appendChild(node);
    wrap.appendChild(cell);
  }
  return wrap;
}

async function buildDescriptorVariant(descriptor: string, idx: number, ctx: DesignContext): Promise<SceneNode> {
  const lo = descriptor.toLowerCase();
  if (/(button)/.test(lo)) {
    const kinds: Array<"primary" | "secondary" | "ghost"> = ["primary", "secondary", "ghost"];
    return buildButton(["Continue", "Get started", "Try free", "Sign up", "Buy now", "Learn more"][idx % 6], ctx, kinds[idx % 3]);
  }
  if (/(kpi|metric)/.test(lo)) {
    const kpis = [["MRR", "$48,210", "+8.4%"], ["Active users", "12,840", "+2.1%"], ["Churn", "1.7%", "-0.3%"], ["NPS", "62", "+4"], ["Sign-ups / day", "210", "+12%"], ["Trial → paid", "18%", "+1.4pp"]];
    const k = kpis[idx % kpis.length];
    return buildKpiCard(k[0], k[1], k[2], ctx);
  }
  // default → product / pricing card variations
  const titles = ["Starter", "Standard", "Pro", "Team", "Business", "Enterprise"];
  const prices = ["$0", "$9", "$29", "$49", "$79", "Custom"];
  const ctas   = ["Get started", "Choose Standard", "Choose Pro", "Choose Team", "Talk to sales", "Contact us"];
  const bodies = [
    "Everything you need to start.",
    "Most popular for individuals.",
    "Power features for power users.",
    "Built for collaboration.",
    "Advanced controls and SSO.",
    "Custom terms and onboarding.",
  ];
  return buildCard(titles[idx % titles.length], bodies[idx % bodies.length], ctx, {
    cta: ctas[idx % ctas.length], price: prices[idx % prices.length], index: idx + 1,
  });
}

async function label(text: string, ctx: DesignContext): Promise<TextNode> {
  const p = pickPalette(ctx);
  return makeText(text, { family: "Inter", weight: "Semibold", size: 11, color: p.muted });
}

function mutateVariant(node: SceneNode, idx: number, ctx: DesignContext): void {
  const p = pickPalette(ctx);
  const radii = [4, 8, 12, 16, 20, 24];
  const palette = [p.primary, p.accent, p.success, p.warning, p.danger, p.muted];
  // radius
  if ("cornerRadius" in node) {
    try { (node as any).cornerRadius = radii[idx % radii.length]; } catch { /* read-only */ }
  }
  // tint primary fills via the first solid fill
  const fills = (node as any).fills;
  if (Array.isArray(fills)) {
    const next: Paint[] = fills.map((f: Paint, i: number) => {
      if (i === 0 && f.type === "SOLID") {
        return { type: "SOLID", color: hexToRgb(palette[idx % palette.length]) } as SolidPaint;
      }
      return f;
    });
    try { (node as any).fills = next; } catch { /* read-only */ }
  }
}

function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  return { r: parseInt(h.slice(0, 2), 16) / 255, g: parseInt(h.slice(2, 4), 16) / 255, b: parseInt(h.slice(4, 6), 16) / 255 };
}

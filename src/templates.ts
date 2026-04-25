// ─────────────────────────────────────────────────────────────────────────────
// Layermate / src/templates.ts
// Built-in template library. Each template bundles a prompt, expected
// structure, target artifact kind, and optional state/style constraints.
// ─────────────────────────────────────────────────────────────────────────────

import { TemplateDefinition } from "./models";

export const TEMPLATES: TemplateDefinition[] = [
  // ─── UI/UX Design ────────────────────────────────────────────────────────
  {
    id: "ux.landing",
    title: "SaaS landing page",
    category: "UI/UX Design",
    tags: ["landing", "marketing", "hero"],
    prompt: "Create a modern SaaS landing page with hero, social proof, three feature blocks, pricing teaser, FAQ, and footer.",
    artifactKind: "screen",
    expectedStructure: ["Nav", "Hero", "Logo cloud", "Features (3)", "Testimonial", "CTA banner", "Footer"],
    description: "Conversion-oriented marketing page tuned for first-time visitors.",
    screenSize: { w: 1440, h: 3200 },
    styleConstraints: { density: "spacious" },
  },
  {
    id: "ux.dashboard",
    title: "Analytics dashboard",
    category: "UI/UX Design",
    tags: ["dashboard", "analytics", "desktop"],
    prompt: "Create a desktop analytics dashboard with sidebar nav, top bar, four KPI cards, a primary chart, and a recent activity feed.",
    artifactKind: "screen",
    expectedStructure: ["Sidebar", "Top bar", "KPI cards", "Chart", "Activity feed"],
    description: "Information-dense workspace with stable navigation and scannable cards.",
    screenSize: { w: 1440, h: 1024 },
  },
  {
    id: "ux.mobile-onboarding",
    title: "Mobile onboarding",
    category: "UI/UX Design",
    tags: ["mobile", "onboarding", "flow"],
    prompt: "Create a mobile onboarding flow with 5 screens: welcome, value prop, sign up, permission, and first action.",
    artifactKind: "flow",
    expectedStructure: ["Welcome", "Value prop", "Sign up", "Permission", "First action"],
    description: "Five-screen onboarding flow for a mobile app.",
    screenSize: { w: 390, h: 844 },
  },
  {
    id: "ux.settings",
    title: "Settings screen",
    category: "UI/UX Design",
    tags: ["settings", "preferences", "account"],
    prompt: "Create a settings screen with grouped sections for profile, notifications, billing, integrations, and danger zone.",
    artifactKind: "screen",
    expectedStructure: ["Header", "Section list", "Form rows", "Danger zone"],
    description: "Structured settings layout with grouped form rows.",
    screenSize: { w: 960, h: 1024 },
  },
  {
    id: "ux.empty-states",
    title: "Empty state set",
    category: "UI/UX Design",
    tags: ["empty", "states", "illustration"],
    prompt: "Create empty states for: no results, no items yet, no permissions, and offline.",
    artifactKind: "state-set",
    expectedStructure: ["No results", "No items", "No permissions", "Offline"],
    states: ["empty", "error", "loading"],
    description: "Standardized empty-state set for product use.",
  },

  // ─── Components ─────────────────────────────────────────────────────────
  {
    id: "cmp.button",
    title: "Button system",
    category: "Components",
    tags: ["button", "states", "tokens"],
    prompt: "Create a button system with primary, secondary, and ghost styles, each with default/hover/active/focus/disabled/loading states.",
    artifactKind: "variant-set",
    expectedStructure: ["Primary", "Secondary", "Ghost"],
    states: ["default", "hover", "active", "focus", "disabled", "loading"],
    description: "Full button family with style and state matrix.",
  },
  {
    id: "cmp.input",
    title: "Input field",
    category: "Components",
    tags: ["input", "form", "states"],
    prompt: "Create an input field with label, helper text, error text, and states: default, focus, error, disabled.",
    artifactKind: "variant-set",
    expectedStructure: ["Label", "Field", "Helper", "Error"],
    states: ["default", "focus", "error", "disabled"],
    description: "Production-grade form field with helper and error.",
  },
  {
    id: "cmp.card",
    title: "Product card",
    category: "Components",
    tags: ["card", "ecommerce", "variants"],
    prompt: "Create 6 product card variants with image, title, price, rating, and a CTA.",
    artifactKind: "variant-set",
    expectedStructure: ["Media", "Title", "Meta", "CTA"],
    description: "Variant set for product catalogues.",
    variantCount: 6,
  },
  {
    id: "cmp.modal",
    title: "Modal patterns",
    category: "Components",
    tags: ["modal", "dialog", "overlay"],
    prompt: "Create modal patterns: confirm, form, info, and full-screen.",
    artifactKind: "variant-set",
    expectedStructure: ["Header", "Body", "Footer actions"],
    description: "Common modal templates with consistent header/body/footer.",
    variantCount: 4,
  },
  {
    id: "cmp.nav",
    title: "Top navigation",
    category: "Components",
    tags: ["nav", "header", "menu"],
    prompt: "Create a top navigation bar with brand, primary nav, search, notifications, and avatar menu.",
    artifactKind: "component",
    expectedStructure: ["Brand", "Primary nav", "Search", "Actions", "Avatar"],
    description: "Standard product top bar.",
  },

  // ─── Visuals ────────────────────────────────────────────────────────────
  {
    id: "viz.kpi-cards",
    title: "KPI card row",
    category: "Visuals",
    tags: ["kpi", "metrics", "cards"],
    prompt: "Create a row of 4 KPI cards with label, value, trend, and sparkline placeholder.",
    artifactKind: "component",
    expectedStructure: ["Card x4"],
    description: "Quick KPI row for dashboards or reports.",
  },
  {
    id: "viz.illustration-grid",
    title: "Illustration grid",
    category: "Visuals",
    tags: ["illustration", "grid", "placeholders"],
    prompt: "Create a 3x2 grid of illustration placeholders with captions.",
    artifactKind: "component",
    expectedStructure: ["Illustration", "Caption"],
    description: "Placeholder grid for marketing or product visuals.",
  },

  // ─── Style ──────────────────────────────────────────────────────────────
  {
    id: "style.tokens",
    title: "Style token sheet",
    category: "Style",
    tags: ["tokens", "design system", "palette"],
    prompt: "Create a style token sheet with palette swatches, type scale, spacing scale, and radius scale.",
    artifactKind: "component",
    expectedStructure: ["Palette", "Type scale", "Spacing scale", "Radius scale"],
    description: "Token visualization for the active design context.",
  },
  {
    id: "style.theme-pair",
    title: "Light/dark pair",
    category: "Style",
    tags: ["theme", "dark mode", "pair"],
    prompt: "Create a light/dark pair of the selected screen, preserving structure and tokens.",
    artifactKind: "variant-set",
    expectedStructure: ["Light", "Dark"],
    description: "Mirror a screen across themes for review.",
    seedSelectionRequired: true,
    variantCount: 2,
  },

  // ─── Research ───────────────────────────────────────────────────────────
  {
    id: "res.persona",
    title: "Persona",
    category: "Research",
    tags: ["persona", "research", "user"],
    prompt: "Create a persona card with photo placeholder, demographics, goals, frustrations, behaviors, and quote.",
    artifactKind: "persona",
    expectedStructure: ["Identity", "Goals", "Frustrations", "Behaviors", "Quote"],
    description: "Standardized persona card for research artifacts.",
  },
  {
    id: "res.journey",
    title: "Customer journey map",
    category: "Research",
    tags: ["journey", "map", "research"],
    prompt: "Create a customer journey map across Awareness, Consideration, Purchase, Use, and Loyalty.",
    artifactKind: "journey-map",
    expectedStructure: ["Stages", "Actions", "Thoughts", "Emotions", "Opportunities"],
    description: "Five-stage journey with rows for actions, thoughts, emotions, and opportunities.",
  },
  {
    id: "res.kpi-tree",
    title: "KPI / KGI / NSM tree",
    category: "Research",
    tags: ["kpi", "north star", "tree"],
    prompt: "Create a KPI tree from a North Star Metric down to leading indicators and team-owned levers.",
    artifactKind: "kpi-tree",
    expectedStructure: ["NSM", "L1 KGIs", "L2 KPIs", "L3 levers"],
    description: "Three-tier metric tree for a product strategy.",
  },
  {
    id: "res.notes-to-insights",
    title: "Notes → insight board",
    category: "Research",
    tags: ["notes", "synthesis", "research"],
    prompt: "Convert pasted workshop notes into a structured insight board with themes, quotes, and opportunities.",
    artifactKind: "insight-board",
    expectedStructure: ["Themes", "Quotes", "Opportunities"],
    description: "Take raw research notes and synthesize them into a board.",
  },

  // ─── Presentation ──────────────────────────────────────────────────────
  {
    id: "pres.deck",
    title: "Pitch deck skeleton",
    category: "Presentation",
    tags: ["deck", "pitch", "skeleton"],
    prompt: "Create a pitch deck skeleton with 10 slides covering problem, solution, market, product, traction, model, GTM, team, ask, and appendix.",
    artifactKind: "flow",
    expectedStructure: ["Title", "Problem", "Solution", "Market", "Product", "Traction", "Model", "GTM", "Team", "Ask"],
    description: "Standard 10-slide pitch deck skeleton.",
    screenSize: { w: 1280, h: 720 },
  },
  {
    id: "pres.prd-to-mockups",
    title: "PRD → rough mockups",
    category: "Presentation",
    tags: ["prd", "mockups", "convert"],
    prompt: "Convert a pasted PRD into rough screen mockups with one frame per major requirement.",
    artifactKind: "prd-mockups",
    expectedStructure: ["Header", "Hero", "Sections per requirement"],
    description: "Spin up a quick set of rough screens from a PRD.",
  },
];

export function templateById(id: string): TemplateDefinition | undefined {
  return TEMPLATES.find((t) => t.id === id);
}

export function templatesByCategory(): Record<string, TemplateDefinition[]> {
  const out: Record<string, TemplateDefinition[]> = {};
  for (const t of TEMPLATES) (out[t.category] ||= []).push(t);
  return out;
}

export function searchTemplates(query: string): TemplateDefinition[] {
  const q = query.trim().toLowerCase();
  if (!q) return TEMPLATES;
  return TEMPLATES.filter((t) => {
    if (t.title.toLowerCase().includes(q)) return true;
    if (t.description.toLowerCase().includes(q)) return true;
    if (t.category.toLowerCase().includes(q)) return true;
    return t.tags.some((tag) => tag.toLowerCase().includes(q));
  });
}

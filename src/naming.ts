// ─────────────────────────────────────────────────────────────────────────────
// Layermate / src/naming.ts
// Naming-style detection, normalization, and generation. Layermate tries to
// match the naming convention already in use so generated layers look native.
// ─────────────────────────────────────────────────────────────────────────────

import { DesignContext } from "./models";

const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)+$/;
const SNAKE = /^[a-z0-9]+(?:_[a-z0-9]+)+$/;
const CAMEL = /^[a-z][a-zA-Z0-9]*[A-Z][a-zA-Z0-9]*$/;
const PASCAL = /^[A-Z][a-zA-Z0-9]*$/;
const SENTENCE = /^[A-Z][a-z0-9]+(?:\s+[A-Za-z0-9]+)+$/;

export function detectNamingStyle(names: string[]): DesignContext["namingStyle"] {
  if (names.length === 0) return "sentence";
  const counts: Record<DesignContext["namingStyle"], number> = {
    kebab: 0, snake: 0, camel: 0, pascal: 0, sentence: 0, mixed: 0,
  };
  for (const raw of names) {
    const n = raw.trim();
    if (!n) continue;
    if (KEBAB.test(n)) counts.kebab++;
    else if (SNAKE.test(n)) counts.snake++;
    else if (CAMEL.test(n)) counts.camel++;
    else if (PASCAL.test(n)) counts.pascal++;
    else if (SENTENCE.test(n) || /\s/.test(n)) counts.sentence++;
    else counts.mixed++;
  }
  let best: DesignContext["namingStyle"] = "sentence";
  let bestVal = -1;
  for (const k of Object.keys(counts) as Array<DesignContext["namingStyle"]>) {
    if (counts[k] > bestVal) { bestVal = counts[k]; best = k; }
  }
  return best;
}

export function applyNamingStyle(label: string, style: DesignContext["namingStyle"]): string {
  const tokens = tokenize(label);
  switch (style) {
    case "kebab":  return tokens.map(t => t.toLowerCase()).join("-");
    case "snake":  return tokens.map(t => t.toLowerCase()).join("_");
    case "camel":  return tokens.map((t, i) => i === 0 ? t.toLowerCase() : capitalize(t)).join("");
    case "pascal": return tokens.map(capitalize).join("");
    case "sentence":
    case "mixed":
    default:       return tokens.map((t, i) => i === 0 ? capitalize(t) : t.toLowerCase()).join(" ");
  }
}

export function tokenize(s: string): string[] {
  return s
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_\-\/\.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

export function uniqueName(base: string, existing: Set<string>): string {
  if (!existing.has(base)) return base;
  let i = 2;
  while (existing.has(`${base} ${i}`)) i++;
  return `${base} ${i}`;
}

export function frameLabel(kind: string, idx?: number, style: DesignContext["namingStyle"] = "sentence"): string {
  const base = idx == null ? kind : `${kind} ${idx}`;
  return applyNamingStyle(base, style);
}

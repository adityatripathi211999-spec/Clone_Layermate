# Layermate — AI Design Partner for Figma

Layermate is a Figma plugin that turns chat prompts and your existing selection into real, editable Figma layers — frames, auto-layout, components, variants, and instances. Everything stays native and handoff-ready: no images, no flattened shapes, no messy nests.

> The MVP runs **fully offline** inside the Figma sandbox. There is no network call, no payment UI, and no card collection. Plan tiers (Free, Pro, Team, Enterprise) are wired into the architecture so they can be turned on later without UI surgery.

## Features

- **Chat-first interface** with prompt modes: `create`, `modify`, `extend`, `analyze`, `structure`, `convert`.
- **Selection-aware generation** — Layermate analyzes your selection's palette, type scale, spacing, radius, shadows, layout patterns, and naming style before producing anything.
- **Template library** grouped by *UI/UX Design*, *Components*, *Visuals*, *Style*, *Research*, and *Presentation*. Each template bundles a prompt, structure, states, and style constraints.
- **Bulk variant generation** — `create N variants` produces a side-by-side comparison set with shared tokens preserved.
- **Design-system extension** — generated elements stay consistent with your existing tokens and component naming.
- **Natural-language edits** — `make border radius larger`, `increase contrast`, `more compact`, `match the existing style`, `make this more premium`, `make this more minimal`. Undo-safe.
- **Full flows** — multi-screen sets for onboarding, checkout, booking, etc., on mobile or desktop, with consistent navigation/IA.
- **Research artifacts** — personas, journey maps, KPI / KGI / NSM trees, insight boards from pasted notes, and PRD-to-mockups.
- **Interaction states** — generate `default / hover / active / focus / error / loading / disabled / empty` side by side.
- **Support & account structure** — in-product bug / feature / billing / contact tickets, settings panel, plan badge, usage indicator, sharing toggle.

## Project layout

```
layermate_extensions_plugin/
├── manifest.json              # Figma plugin manifest
├── code.ts                    # Sandbox entry — wires UI ↔ generators
├── ui.html                    # Sidebar markup
├── ui.css                     # Sidebar styles (themed via figma-color tokens)
├── ui.js                      # Sidebar logic (plain JS, no build step)
├── package.json               # esbuild + TypeScript dev deps
├── tsconfig.json              # TS config for typecheck
└── src/
    ├── models.ts              # Shared types & postMessage envelopes
    ├── plans.ts               # Free / Pro / Team / Enterprise definitions + quota
    ├── state.ts               # Persistence (history, settings, usage, favorites)
    ├── naming.ts              # Naming-style detection & normalization
    ├── traversal.ts           # Safe scenegraph traversal
    ├── analysis.ts            # DesignContext extraction (palette, type, spacing…)
    ├── prompts.ts             # Local intent parser + reusable prompt chips
    ├── templates.ts           # Built-in template library
    ├── artifacts.ts           # Concrete builders (screen, dashboard, persona, …)
    ├── states.ts              # Side-by-side interaction state generation
    ├── variants.ts            # Bulk variant generation
    ├── edits.ts               # Natural-language edits applied to selection
    ├── support.ts             # Ticket creation + persistence
    └── generation.ts          # Top-level dispatcher
```

## Build

```bash
npm install
npm run build      # bundles code.ts + src/* into dist/code.js via esbuild
npm run watch      # rebuild on change
npm run typecheck  # tsc --noEmit
```

`dist/code.js` is the file Figma loads (declared in `manifest.json`).

## Run in Figma

1. Open **Figma desktop** (web doesn't support dev plugins).
2. Top menu → **Plugins → Development → Import plugin from manifest…**
3. Pick `manifest.json` from this folder.
4. Open any design file, then **Plugins → Development → Layermate — AI Design Partner → Open Layermate**.

## Smoke test

- Empty selection → click the **Dashboard** prompt chip → Send. A dashboard frame appears and the viewport zooms to it.
- Select any frame → type `make this more premium`. Selected frame gets softer shadow, more padding, slightly larger radius.
- Select a button-shaped frame → click **All interaction states** quick action.
- Type `create 6 product card variants`. Six cards appear in a row.
- Templates tab → open *Customer journey map* → **Launch template**.

## Architecture notes

- The sandbox (`code.ts`) talks to the UI (`ui.js`) via discriminated `UiToCodeMessage` / `CodeToUiMessage` envelopes (see `src/models.ts`). No untyped `any` crossing the bridge.
- The intent parser is keyword-driven and entirely local. To plug in an LLM later, replace `parseIntent` and / or `generate` in `src/generation.ts` — the UI contract doesn't change.
- All mutations go through `safeRemove`, `loadFontSafe`, and traversal limits to keep big files responsive.
- Plans, quotas, sharing, and workspace history are all data-shaped today and inert. Flip `Settings.enableQuota` to test capped behavior; switch `Store.setPlan('pro')` to preview Pro caps.

## License

MIT — see [LICENSE](./LICENSE).
